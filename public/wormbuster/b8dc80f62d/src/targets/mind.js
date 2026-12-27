/*
 * mind.js: what one man does about the drone. Nothing here is scripted for
 * the player: he hears a noise, finds where it is and does what a man of
 * his nerve does about it.
 *
 *   createMind(plan, rng, tuning) -> mind       private to people.js; tuning
 *                                               as in tuning.js, complete
 *   think(world, person, mind, seconds) -> bool  one tick for a man on foot;
 *                                               true if he shot the drone down
 *   crawl(world, person, mind, seconds)         one tick for a wounded man
 *   panic(mind, from, stun, seconds)            after a blast or a jump: lie
 *                                               stunned, then run from there
 *
 *   world = { nav, terrain, drone, list, emit(type, person, extra) }
 *           and for a man with a part (act.js) time, poseOf(slot), stopped(slot)
 *   plan  = his entry in placeHunt's people; one with `stands` never sits, one
 *           with `plays` has a part, and goes back to it
 *
 * A plan with `rounds`, [{ x, y, heading, thing }], is a man with a foot pump: he
 * runs from one to the next and pumps, person.tends being the thing he is at. He
 * has eight tanks to keep up and no time for a drone, unless something goes off
 * beside him; afterwards he goes on.
 *
 * What he may be doing (mind.act):
 *   calm      walks his path in short bounds, stops and looks back, or plays his
 *             part
 *   freeze    stands or squats and stares at it
 *   hide      behind the nearest trunk, keeping the trunk between them
 *   prone     flat in the snow, or down in his hole
 *   aim       stops and shoots
 *   run       in a jinking line, off the drone's line of flight
 *   handsup   has had enough
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { setPose, stride, runSpeed, WALK_SPEED, CRAWL_SPEED } from './body.js';
import { floorAt } from '../world/deck.js';
import { TRUNK_CLEAR } from './nav.js';
import { perform, caught } from './act.js';
import { MEN_TUNING } from './tuning.js';

/* Metres at which he hears it, and how much further off he has lost it
 * again. */
export const HEAR_RADIUS = MEN_TUNING.hearRadius;
const LOSE_FACTOR = 165 / 130;
/* It is coming for HIM: this near whatever it does, or on a line that
 * passes this close within this many seconds. */
const TOO_CLOSE = 16;
const LINE_MISS = 9;
const LINE_SECONDS = 3.5;

const FIGHTER_NERVE = 0.6;
const SHOOT_RADIUS = 45;
const SHOT_SECONDS = 1 / 3;
/* A drone at this many metres a second halves the chance of a hit. */
const SPOILS = 10;

const MEEK_NERVE = 0.35;

const FLAIL_RADIUS = 5;
const DIVE_RADIUS = 10;
/* Against the trunk, from its centre line. */
const HIDE_OFF = TRUNK_CLEAR + 0.12;
/* The man with the foot pump: so near is there, metres; so long at each, seconds;
 * and how fast he has to run between them, m/s. */
const AT_WORK = 0.35;
const PUMP_SECONDS = [4, 6.5];
const ERRAND_SPEED = 3.6;
const TURN_RATE = 5.5;
const ACCEL = 7;

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createMind(plan, rng, tuning = MEN_TUNING) {
  return {
    rng, tuning, stands: Boolean(plan.stands), act: 'calm',
    path: plan.path.map(({ x, y }) => ({ x, y })), at: 1, stalled: 0, nearest: Infinity,
    patrols: plan.trail.length > 0 && plan.path.length > 0 && plan.path.length < 9,
    bound: rng.range(4, 14), rest: 0, restPose: 'crouch', look: 0, hurry: 0,
    react: null, hold: 0, bucket: false, stare: 'walk',
    side: rng.sign(), jink: 0, jinkFor: 0, breath: 1, dived: false, dive: 0,
    tree: null, from: null, stun: 0, quiet: 0, patience: rng.range(9, 18),
    rounds: plan.rounds ?? null, round: 0, work: PUMP_SECONDS[1],
    meek: 0, shotIn: 0, burst: rng.int(3, 6), bleed: Infinity, jump: null, shoutIn: 0,
    plays: plan.plays ?? null, home: { x: plan.x, y: plan.y, heading: plan.heading }, up: false, late: 0,
    /* What he knows of the drone, refreshed every tick. */
    d: Infinity, speed: 0, closing: 0, coming: false, hears: false,
  };
}

export function panic(mind, from, stun, seconds) {
  mind.act = 'run';
  mind.from = { x: from.x, y: from.y };
  mind.stun = stun;
  mind.hold = seconds;
  mind.bucket = false;
  mind.quiet = 0;
  mind.tree = null;
  mind.dive = 0;
}

function sense(person, mind, drone, dt) {
  mind.d = Infinity;
  mind.coming = false;
  if (!drone || !drone.armed) {
    mind.hears = false;
    mind.quiet += dt;
    return;
  }
  const rx = drone.x - person.x;
  const ry = drone.y - person.y;
  const rz = drone.z - person.z - 1;
  const v2 = drone.vx * drone.vx + drone.vy * drone.vy + drone.vz * drone.vz;
  const along = rx * drone.vx + ry * drone.vy + rz * drone.vz;
  mind.d = Math.hypot(rx, ry, rz);
  mind.speed = Math.sqrt(v2);
  mind.closing = mind.d > 0.01 ? -along / mind.d : 0;
  const t = v2 > 1 ? Math.max(0, -along / v2) : 0;
  const miss = Math.hypot(rx + drone.vx * t, ry + drone.vy * t, rz + drone.vz * t);
  mind.coming = mind.d < TOO_CLOSE || (mind.closing > 5 && miss < LINE_MISS && mind.d / mind.closing < LINE_SECONDS);
  mind.hears = mind.d < mind.tuning.hearRadius * (mind.hears ? LOSE_FACTOR : 1);
  mind.quiet = mind.hears ? 0 : mind.quiet + dt;
  if (mind.hears) {
    mind.from ??= { x: 0, y: 0 };
    mind.from.x = drone.x;
    mind.from.y = drone.y;
  }
}

/* Turn toward a heading, on the spot. */
function face(person, heading, dt, rate = TURN_RATE) {
  const off = wrap(heading - person.heading);
  const most = rate * dt;
  person.heading = wrap(person.heading + (off > most ? most : off < -most ? -most : off));
}

function stand(person, pose) {
  setPose(person, pose);
  person.speed = 0;
}

/* One after the other, and then from the first again. */
function tend(world, person, mind, dt) {
  const spot = mind.rounds[mind.round];
  if (Math.hypot(spot.x - person.x, spot.y - person.y) > AT_WORK) {
    person.tends = null;
    go(world, person, mind, toward(person, spot), ERRAND_SPEED, 'run', dt);
    return;
  }
  stand(person, 'pump');
  face(person, spot.heading, dt);
  person.tends = spot.thing;
  mind.work -= dt;
  if (mind.work > 0) return;
  mind.work = mind.rng.range(...PUMP_SECONDS);
  mind.round = (mind.round + 1) % mind.rounds.length;
}

const toward = (person, spot) => Math.atan2(spot.y - person.y, spot.x - person.x);

/* One tick of walking or running along a wanted heading, round what is in
 * the way. */
function go(world, person, mind, heading, speed, pose, dt) {
  setPose(person, pose);
  const { nav, terrain } = world;
  const clear = nav.steer(person.x, person.y, heading, mind.side);
  face(person, clear, dt, pose === 'crawl' ? 1.2 : TURN_RATE);
  const want = nav.hole(person.x, person.y) > 0 ? 0.75 * speed : speed;
  const most = ACCEL * dt;
  person.speed += Math.max(-2 * most, Math.min(most, want - person.speed));
  const before = { x: person.x, y: person.y };
  person.x += person.speed * dt * Math.cos(person.heading);
  person.y += person.speed * dt * Math.sin(person.heading);
  nav.settle(person, before);
  person.z = floorAt(terrain, person.x, person.y);
  stride(person, Math.hypot(person.x - before.x, person.y - before.y));
}

/* Nobody about: walk a while, stop, look back, walk on. */
function stroll(world, person, mind, dt) {
  const { rng, path } = mind;
  mind.hurry = Math.max(0, mind.hurry - dt);
  mind.breath = Math.min(1, mind.breath + dt / 25);
  const goal = path[mind.at];
  if (!goal) {
    /* Where he meant to be. In a hole he keeps moving about in it. */
    mind.rest -= dt;
    person.speed = 0;
    if (mind.rest > 0) {
      stand(person, mind.restPose);
      face(person, mind.look, dt, 1.5);
      return;
    }
    if (mind.patrols && mind.at > 0 && rng.chance(0.4)) {
      path.reverse();
      mind.at = 1;
    }
    mind.restPose = rng.pick(['sit', 'crouch', 'sit', 'walk']);
    if (mind.stands) mind.restPose = 'walk';
    mind.rest = rng.range(8, 28);
    mind.look = person.heading + rng.range(-1.5, 1.5);
    return;
  }
  if (mind.rest > 0) {
    mind.rest -= dt;
    stand(person, mind.restPose);
    face(person, mind.look, dt, 2.2);
    return;
  }
  mind.bound -= dt;
  if (mind.bound <= 0) {
    mind.bound = rng.range(7, 18);
    mind.rest = rng.range(1.6, 5);
    mind.restPose = rng.chance(0.55) ? 'crouch' : 'walk';
    /* Over his shoulder, or up. */
    mind.look = person.heading + rng.sign() * rng.range(1.9, Math.PI);
    return;
  }
  /* The man in front has stopped: so does he. */
  for (const other of world.list) {
    if (other === person || other.health === 'dead' || other.vehicle !== null) continue;
    const dx = other.x - person.x;
    const dy = other.y - person.y;
    if (dx * dx + dy * dy < 9 && dx * Math.cos(person.heading) + dy * Math.sin(person.heading) > 0 && other.id < person.id) {
      stand(person, 'walk');
      return;
    }
  }
  const left = Math.hypot(goal.x - person.x, goal.y - person.y);
  if (left < mind.nearest - 0.3) {
    mind.nearest = left;
    mind.stalled = 0;
  } else {
    mind.stalled += dt;
  }
  if (left < 1.2 || mind.stalled > 7) {
    /* Not getting there: try the other way round, then the next point. */
    if (left >= 1.2) mind.side = -mind.side;
    mind.at += 1;
    mind.stalled = 0;
    mind.nearest = Infinity;
    return;
  }
  const hurrying = mind.hurry > 0;
  go(world, person, mind, toward(person, goal), hurrying ? 3 * mind.tuning.runScale : WALK_SPEED * (mind.patrols ? 0.65 : 1), hurrying ? 'run' : 'walk', dt);
}

/* His part, or first the way back to where he plays it. */
function play(world, person, mind, dt) {
  mind.breath = Math.min(1, mind.breath + dt / 25);
  const off = Math.hypot(mind.home.x - person.x, mind.home.y - person.y);
  if (off > (person.speed > 0 ? 0.15 : 0.6)) go(world, person, mind, toward(person, mind.home), Math.min(2, 0.4 + off), 'walk', dt);
  else perform(world, person, mind, dt);
}

/* Back to his errand: on from the nearest point of it. */
function calmDown(person, mind) {
  mind.act = 'calm';
  mind.react = null;
  mind.meek = 0;
  mind.rest = 0;
  mind.hurry = mind.rng.range(6, 16);
  mind.bound = mind.hurry + 4;
  mind.nearest = Infinity;
  mind.stalled = 0;
  let best = Infinity;
  mind.path.forEach((p, i) => {
    const d = Math.hypot(p.x - person.x, p.y - person.y);
    if (d < best) {
      best = d;
      mind.at = Math.max(mind.at, Math.min(mind.path.length - 1, i + 1));
    }
  });
}

/* A trunk to get behind: near, and not toward the noise unless he can be
 * behind it long before the noise is there. */
function findTree(world, person, mind, reach) {
  const { from } = mind;
  return world.nav.nearestTree(person.x, person.y, reach, (tree, d) => {
    if (!from || d < 3) return true;
    const ax = person.x - from.x;
    const ay = person.y - from.y;
    const far = Math.hypot(ax, ay) || 1;
    return d < 0.3 * far || (tree.x - person.x) * ax + (tree.y - person.y) * ay > -0.25 * far * d;
  });
}

/* Choose what to do next. Held for a while, so he is not a machine that
 * re-decides every tick; a change in whether it is coming at him cuts the
 * old choice short. */
function decide(world, person, mind) {
  const { rng, d } = mind;
  const roll = rng.float();
  const fighter = person.armed && person.nerve > FIGHTER_NERVE;
  const dug = world.nav.hole(person.x, person.y) > 0;
  const was = mind.act;
  mind.bucket = mind.coming;
  const choose = (act, lo, hi) => {
    mind.act = act;
    mind.hold = rng.range(lo, hi);
  };
  if (!mind.hears) {
    /* Lost it, or it is gone. */
    mind.tree = findTree(world, person, mind, 40);
    if (dug) choose('prone', 4, 9);
    else if (mind.tree) choose('hide', 6, 14);
    else choose(roll < 0.6 ? 'prone' : 'freeze', 4, 9);
    return;
  }
  if (mind.coming) {
    if (fighter && d > 12 && roll < 0.6) choose('aim', 0.8, 1.8);
    else if (person.nerve < 0.2 && roll < 0.35) choose('freeze', 1, 2.2);
    else if (was === 'prone' && (dug || person.cloak) && d > 14 && roll < 0.6) choose('prone', 1, 2);
    else if (dug && roll < 0.35) choose('prone', 1.5, 3);
    else choose('run', 2.5, 5);
    return;
  }
  if (fighter && d < 75 && roll < 0.7) {
    choose('aim', 2, 4);
    return;
  }
  if (was === 'run' && d < 60 && roll < 0.6) {
    choose('run', 1.5, 3.5);
    return;
  }
  mind.tree = dug ? null : findTree(world, person, mind, 45);
  if (dug) choose('prone', 5, 10);
  else if (mind.tree && roll < 0.85) choose('hide', 6, 12);
  else if (person.cloak || roll < 0.5) choose('prone', 5, 10);
  else if (roll < 0.7) choose('freeze', 1.5, 4);
  else choose('run', 3, 6);
}

/* Behind the trunk, on the side away from the drone, and round it as the
 * drone goes round. */
function hide(world, person, mind, dt) {
  const { tree, from } = mind;
  if (!tree) {
    mind.hold = 0;
    return;
  }
  const seen = from ?? { x: tree.x + 1, y: tree.y };
  const want = Math.atan2(tree.y - seen.y, tree.x - seen.x);
  const off = Math.hypot(person.x - tree.x, person.y - tree.y);
  if (off > 1.7) {
    const spot = { x: tree.x + HIDE_OFF * Math.cos(want), y: tree.y + HIDE_OFF * Math.sin(want) };
    go(world, person, mind, toward(person, spot), mind.tuning.runScale * runSpeed(mind.breath), 'run', dt);
    mind.breath = Math.max(0, mind.breath - dt / 35);
    return;
  }
  const now = Math.atan2(person.y - tree.y, person.x - tree.x);
  const turn = wrap(want - now);
  const most = (1.5 / HIDE_OFF) * dt;
  const next = now + Math.max(-most, Math.min(most, turn));
  const r = off + Math.max(-2 * dt, Math.min(2 * dt, HIDE_OFF - off));
  const x = tree.x + r * Math.cos(next);
  const y = tree.y + r * Math.sin(next);
  const moved = Math.hypot(x - person.x, y - person.y);
  const before = { x: person.x, y: person.y };
  person.x = x;
  person.y = y;
  world.nav.settle(person, before);
  person.z = floorAt(world.terrain, person.x, person.y);
  setPose(person, 'crouch');
  person.speed = moved / dt;
  stride(person, moved);
  face(person, toward(person, seen), dt);
}

function run(world, person, mind, dt) {
  const { rng, from, d, coming } = mind;
  const { drone, nav } = world;
  mind.breath = Math.max(0, mind.breath - dt / 35);

  /* The last moment: throw himself down and sideways. */
  if (coming && d < DIVE_RADIUS && mind.closing > 7 && !mind.dived) {
    mind.dived = true;
    if (rng.chance(0.5)) mind.dive = 1.8;
  }
  if (d > 35) mind.dived = false;

  let ax = Math.cos(person.heading);
  let ay = Math.sin(person.heading);
  if (from) {
    const far = Math.hypot(person.x - from.x, person.y - from.y);
    if (far > 1) {
      ax = (person.x - from.x) / far;
      ay = (person.y - from.y) / far;
    }
  }
  const fast = drone && mind.hears ? Math.hypot(drone.vx, drone.vy) : 0;
  if (coming && fast > 8) {
    /* Off its line rather than along it. */
    const ux = drone.vx / fast;
    const uy = drone.vy / fast;
    const off = ux * (person.y - drone.y) - uy * (person.x - drone.x);
    const s = Math.abs(off) > 1.5 ? Math.sign(off) : mind.side;
    ax = 0.4 * ax - 0.9 * s * uy;
    ay = 0.4 * ay + 0.9 * s * ux;
  }
  mind.jinkFor -= dt;
  if (mind.jinkFor <= 0) {
    mind.jinkFor = rng.range(0.5, 1.4);
    mind.jink = -(Math.sign(mind.jink) || mind.side) * rng.range(0.35, 0.95);
    mind.tree = findTree(world, person, mind, 35);
  }
  const { tree } = mind;
  if (tree) {
    const td = Math.hypot(tree.x - person.x, tree.y - person.y);
    if (td < 1.6 && d > 9) {
      mind.act = 'hide';
      mind.hold = Math.max(mind.hold, 1.5);
      return;
    }
    if (td > 0.1) {
      ax += (1.1 * (tree.x - person.x)) / td;
      ay += (1.1 * (tree.y - person.y)) / td;
    }
  }
  const jinks = mind.hears && d < 60 && !(tree && d > 40);
  go(world, person, mind, Math.atan2(ay, ax) + (jinks ? mind.jink : 0.25 * mind.jink), mind.tuning.runScale * runSpeed(mind.breath), 'run', dt);
  if (nav.hole(person.x, person.y) > 0 && !mind.hears && mind.hold < 2) mind.hold = 0;
}

/* Three a second in short bursts. True when one of them brings it down. */
function shoot(world, person, mind, dt) {
  mind.shotIn -= dt;
  if (mind.d > SHOOT_RADIUS || mind.shotIn > 0 || person.poseTime < 0.35) return false;
  mind.shotIn = SHOT_SECONDS;
  mind.burst -= 1;
  if (mind.burst <= 0) {
    mind.burst = mind.rng.int(3, 6);
    mind.shotIn = mind.rng.range(0.7, 1.5);
  }
  const [shaky, sure] = mind.tuning.shotChance;
  const steady = shaky + (sure - shaky) * person.nerve;
  const hit = mind.rng.float() < steady / (1 + (mind.speed / SPOILS) ** 2);
  world.emit('shot', person, { hit });
  return hit;
}

export function think(world, person, mind, dt) {
  const { drone } = world;
  sense(person, mind, drone, dt);
  mind.shoutIn -= dt;

  if (mind.stun > 0) {
    mind.stun -= dt;
    stand(person, 'prone');
    return false;
  }
  if (person.captured) {
    stand(person, 'handsup');
    if (drone) face(person, toward(person, drone), dt, 2);
    return false;
  }

  if (mind.rounds && mind.act === 'calm') {
    tend(world, person, mind, dt);
    return false;
  }
  person.tends = null;

  /* Enough. A slow drone looking at him for a while does it. */
  if (person.nerve < MEEK_NERVE && mind.act !== 'handsup') {
    const [near, slow, enough] = mind.tuning.meek;
    if (mind.d < near && mind.speed < slow) mind.meek += dt;
    else mind.meek = Math.max(0, mind.meek - 0.5 * dt);
    if (mind.meek >= enough) {
      mind.act = 'handsup';
      person.surrendered = true;
      person.armed = false;
      world.emit('surrender', person);
    }
  }
  if (mind.act === 'handsup') {
    stand(person, 'handsup');
    if (mind.hears) face(person, toward(person, mind.from), dt, 3);
    /* It left. He is not going to stand there until it comes back. */
    if (mind.quiet > 5) panic(mind, mind.from ?? person, 0, 6);
    return false;
  }

  if (mind.act === 'calm') {
    if (!mind.hears) {
      mind.react = null;
      if (mind.plays) play(world, person, mind, dt);
      else stroll(world, person, mind, dt);
      return false;
    }
    if (mind.react === null) {
      mind.react = mind.rng.range(...mind.tuning.reactSeconds) + (mind.plays?.late ?? 0);
      world.emit('spotted', person);
    }
    mind.react -= dt;
    if (mind.plays) caught(world, person, mind, dt);
    else {
      stand(person, person.pose === 'sit' || person.pose === 'crouch' ? 'crouch' : 'walk');
      face(person, toward(person, mind.from), dt, 3);
    }
    if (mind.react <= 0) decide(world, person, mind);
    return false;
  }

  mind.hold -= dt;
  if (mind.quiet > mind.patience) {
    calmDown(person, mind);
    return false;
  }
  if (mind.hold <= 0 || (mind.hears && mind.coming !== mind.bucket)) {
    const was = mind.act;
    if (mind.act === 'freeze') mind.stare = mind.rng.chance(0.5) ? 'walk' : 'crouch';
    decide(world, person, mind);
    if (mind.act === 'run' && was !== 'run' && mind.shoutIn <= 0) {
      mind.shoutIn = 9;
      world.emit('shout', person);
    }
  }
  if (mind.dive > 0) {
    mind.dive -= dt;
    if (mind.dive > 1.4) go(world, person, mind, person.heading, 4.5, 'prone', dt);
    else stand(person, 'prone');
    return false;
  }
  /* In reach of the rifle itself. */
  if (person.armed && mind.d < FLAIL_RADIUS && mind.act !== 'prone' && person.nerve > 0.3) {
    stand(person, 'flail');
    face(person, toward(person, drone), dt, 8);
    return false;
  }
  switch (mind.act) {
    case 'hide': hide(world, person, mind, dt); return false;
    case 'run': run(world, person, mind, dt); return false;
    case 'aim':
      stand(person, 'aim');
      face(person, toward(person, mind.from), dt, 4);
      return mind.hears && shoot(world, person, mind, dt);
    case 'freeze':
      stand(person, mind.stare);
      if (mind.from) face(person, toward(person, mind.from), dt, 3);
      break;
    default:
      stand(person, 'prone');
  }
  mind.breath = Math.min(1, mind.breath + dt / 25);
  return false;
}

/* Toward the other man if there is one, or to cover, a few metres and a
 * rest at a time. */
export function crawl(world, person, mind, dt) {
  setPose(person, 'crawl');
  person.speed = 0;
  if (mind.rest > 0) {
    mind.rest -= dt;
    return;
  }
  mind.bound -= dt;
  if (mind.bound <= 0) {
    mind.bound = mind.rng.range(4, 9);
    mind.rest = mind.rng.range(1.5, 4);
    mind.tree = findTree(world, person, mind, 30);
    return;
  }
  const other = world.list.find((o) => o !== person && o.health !== 'dead' && o.vehicle === null && Math.hypot(o.x - person.x, o.y - person.y) < 40);
  const goal = other ?? mind.tree;
  if (goal && Math.hypot(goal.x - person.x, goal.y - person.y) < 1.4) return;
  let heading = person.heading;
  if (goal) heading = toward(person, goal);
  else if (mind.from) heading = toward(mind.from, person);
  go(world, person, mind, heading, CRAWL_SPEED, 'crawl', dt);
}
