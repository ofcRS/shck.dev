/*
 * people.js: the men, alive. Holds what everyone else may know about them
 * and applies what is done to them; what they do about it is mind.js.
 * Everything comes from the seed and the drone's motion, so the same flight
 * gives the same hunt.
 *
 *   createPeople(terrain, hunt, seed, { shout, tuning }) -> {
 *     list,                      [person], in hunt.people's order
 *     vehicles,                  one per hunt.vehicles, how it is driven
 *                                (drive.js): { state, speed, speeds, stopped,
 *                                verdict }; verdict of the worst strike on
 *                                it, or null
 *     step(seconds, drone, poses),  one tick. drone: null with no bird up, else
 *                                { x, y, z, vx, vy, vz, armed }; a drone with
 *                                its motors off is not heard. poses: where the
 *                                vehicles are (flight.vehiclePoses); without
 *                                it their place is estimated. Returns the id
 *                                of the man whose bullet brought the drone
 *                                down this tick, or null
 *     ride(poses),               put the men aboard where the vehicle is
 *     blast(pos, { direct, sheltered }),    the warhead went off at pos; direct: id of
 *                                the man struck bodily, or null. Close enough
 *                                to a vehicle it disables that too, else
 *                                it only drives on, faster. Returns
 *                                [{ id, before, after, distance, surrendered,
 *                                how }] for every man near enough to notice;
 *                                before and after are healths, how is 'direct'
 *                                or 'blast'. sheltered: a Set of the vehicles
 *                                that something built round them has kept it from
 *                                (props.js): they drive on faster, and nobody
 *                                aboard is any the worse for it
 *     wreck(slot, verdict, pos), his vehicle was hit, there. Call it before
 *                                blast, which then leaves the men aboard
 *                                alone. Returns the same list, how 'vehicle'.
 *                                Unless it is only 'damaged' it runs out from
 *                                here on, and whoever can gets off once it
 *                                has all but stopped
 *     givingUp(pos),             id of the nearest man standing with his hands
 *                                up within TAKE_RADIUS of pos, or null
 *     capture(id) -> bool,       true if he was surrendering
 *     takeEvents() -> [event],   since the last call
 *   }
 * tuning is the sortie's level.men (src/mission/ladder.js), whole or in
 * part: how well they hear, run and shoot (tuning.js). Without it they are
 * themselves. A hunt with nobody in it is allowed: the list is empty.
 *
 *   person = {
 *     id, x, y, z,     z is what he stands, sits or lies on: the ground, a
 *                      roof (deck.js), or the deck of a tank he rides on. A man on a motorcycle
 *                      or in a van has the road under it
 *     heading, speed,
 *     pose,            'walk' (speed 0: standing) | 'run' | 'crouch' | 'prone'
 *                      | 'aim' | 'handsup' | 'crawl' | 'dead' | 'ride' | 'sit'
 *                      | 'flail' | 'pump' (his foot on it), and of a man with a
 *                      part (act.js) 'salute' | 'saluteleft' | 'raise' | 'stoop' |
 *                      'film' | 'direct' | 'despair'
 *     phase,           gait angle, radians, grows with the ground covered
 *     poseTime,        seconds in this pose
 *     health,          'ok' | 'wounded' | 'dead'
 *     how,             what killed or wounded him last: 'direct' | 'blast' |
 *                      'vehicle' | 'bled', or null
 *     heat,            0..1 on the thermal picture
 *     vehicle, seat, armed, nerve, kit, cloak,
 *     smoking,         seconds for which his coat still smokes, or 0
 *     tends,           the id of the thing he is pumping up, or null
 *     captured, surrendered,     surrendered: his hands were up at least once
 *     lean,            0 the flag he has put up stands, 1 it lies; everybody
 *                      else's is 0
 *     thrown,          null, or { x, y }, the unit direction he was blown
 *     severed,         null, or what the warhead took off him: see limbs.js
 *     height, radius,  collision size now (src/targets/body.js)
 *   }
 *
 *   event = { type, id, line }: 'spotted' he hears it, 'shot' (with hit),
 *     'droneHit', 'surrender', 'died', 'dismount', 'shout'. For men who
 *     are driven 'spotted' comes once, from the first of them, when the driver
 *     puts his foot down; 'dismount' from each who gets off unhurt. line is what
 *     shout(type, seed, n, company) gave for it ({ ru, en }), or null;
 *     company is how many men are still about. A man killed outright says
 *     nothing, nor does one who had surrendered.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { createRng } from '../util/rng.js';
import { judgeBlast, WOUND_RADIUS } from '../mission/blast.js';
import { shout as shoutWords } from '../mission/dossier.js';
import { VEHICLE_LAYOUT } from './layout.js';
import { routePose } from './route.js';
import { createDrive, gearsFor, DRIVER_HEARS } from './drive.js';
import { floorAt } from '../world/deck.js';
import { navFor } from './nav.js';
import { setPose, isLying } from './body.js';
import { createMind, think, crawl, panic } from './mind.js';
import { tuningFor } from './tuning.js';
import { severLimbs } from './limbs.js';
import { fall } from './act.js';

/* He has to be able to tell that it is him the drone means. */
export const TAKE_RADIUS = 60;
/* A wounded man may bleed out, somewhere in this many seconds. */
const BLEED_CHANCE = 0.6;
const BLEED_SECONDS = [40, 120];
/* What a strike on a vehicle does to a man aboard it: chance of dead, then
 * of wounded if not dead. Whoever is left over runs, once it lets him. */
const ABOARD = { destroyed: [0.8, 0.6], disabled: [0.4, 0.5], damaged: [0.1, 0.4] };
const ABOARD_KILL = 2;
/* A crowd is not left to chance man by man: of a full truck about eleven
 * die, two get away unhurt and the rest are hurt, and the nearest to the
 * charge come off worst. A charge beside an open truck that only stops it is
 * nearly as bad for them: fifteen are out of it, more or less, and the rest run.
 * Shares of dead and of unhurt; more than CROWD
 * aboard is a crowd. */
const CROWD = 6;
const CROWD_SHARES = { destroyed: [0.61, 0.11], disabled: [0.4, 0.17], damaged: [0.1, 0.7] };
/* How close to its hull a charge must go off to disable each, metres; for
 * what is not armour times the sortie's blastScale. The museum's tank was built
 * against rifles, by people who did not expect it to be used. */
const DISABLES = { moto: 2.4, van: 2.8, truck: 2, apc: 1, tank: 0.6, oldtank: 2.6, shed: 0.6 };
const SOFT = new Set(['moto', 'van', 'truck']);
/* The same with that already in it: how near does something to it, metres. */
export const disablesAt = (type, scale) => DISABLES[type] * (SOFT.has(type) ? scale : 1);
/* Closer than that and he drives as if he had heard it. */
const STARTLES = 60;
/* They get off when it goes no faster than this, m/s, each after a moment. */
const LEAVE_SPEED = 1.2;
const LEAVE_AFTER = [0.15, 0.8];
/* One who gets out of a burning wreck may be alight himself, a little. */
const SMOKES = 0.55;
const SMOKING_SECONDS = [7, 18];
/* How warm he looks: moving, still, and lying under a thermal poncho. */
const HEAT = { run: 1, walk: 0.9, prone: 0.7, dead: 0.12 };
const CLOAK_LYING = 0.15;
const CLOAK_UP = 0.5;
const COOLING_SECONDS = 90;
/* A charge no higher than this over what he stands or sits on, metres, goes
 * for his legs. */
const KNEES = 0.7;
/* Whoever goes over the edge of a roof comes down this far from the wall. */
const OVER = 1.6;

const canTake = (p) => p.pose === 'handsup' && !p.captured && p.health !== 'dead';

function makePerson(plan, terrain) {
  const person = {
    id: plan.id, x: plan.x, y: plan.y, z: floorAt(terrain, plan.x, plan.y), heading: plan.heading, speed: 0,
    pose: '', phase: 0, poseTime: 0, health: 'ok', how: null, heat: 0.9,
    vehicle: plan.vehicle, seat: plan.seat, armed: plan.armed, kit: plan.kit, cloak: plan.cloak, nerve: plan.nerve,
    smoking: 0, tends: null, captured: false, surrendered: false, thrown: null, severed: null, height: 0, radius: 0, lean: 0,
  };
  setPose(person, plan.vehicle === null ? 'walk' : 'ride');
  return person;
}

export function createPeople(terrain, hunt, seed, { shout = shoutWords, tuning = null } = {}) {
  const tuned = tuningFor(tuning);
  const rng = createRng(seed, 'people');
  /* A vehicle nobody drives any more is in the men's way, as a house is. */
  const hulls = [];
  const nav = navFor(terrain).withHulls(hulls);
  const list = hunt.people.map((plan) => makePerson(plan, terrain));
  const minds = hunt.people.map((plan, i) => createMind(plan, rng.fork(`mind${i}`), tuned));
  const fate = hunt.people.map((_, i) => rng.fork(`fate${i}`));
  const limbs = hunt.people.map((_, i) => rng.fork(`limbs${i}`));
  const gears = gearsFor(terrain, hunt.vehicles);
  const vehicles = hunt.vehicles.map((v) => createDrive(v, { gears }));
  /* Where a vehicle is when nobody hands in its pose. */
  const guessed = hunt.vehicles.map(() => ({}));
  const driven = hunt.vehicles.map(() => 0);
  const seatOf = (p) => VEHICLE_LAYOUT[hunt.vehicles[p.vehicle].type].seats[p.seat];
  const inTheOpen = (p) => VEHICLE_LAYOUT[hunt.vehicles[p.vehicle].type].open;
  /* Sheet metal round him, for what it is worth. */
  const holds = (p) => p.vehicle !== null && Boolean(VEHICLE_LAYOUT[hunt.vehicles[p.vehicle].type].holds);
  const world = { nav, terrain, list, drone: null, emit, time: 0, poseOf: vehiclePose, stopped: (slot) => runsOut(slot) };
  /* Struck by wreck since the last tick, so blast must not count them twice:
   * the men, and the vehicles. */
  const spared = new Set();
  const hit = new Set();
  let poses = null;
  let events = [];
  let said = 0;

  /* words: what the shout is about, when that is not the event itself. */
  function emit(type, person, extra, words = type) {
    const company = list.filter((p) => p.health !== 'dead' && !p.captured).length;
    const event = { type, id: person.id, line: shout ? shout(words, seed, said, company) ?? null : null, ...extra };
    said += 1;
    events.push(event);
  }

  function vehiclePose(slot) {
    if (poses && poses[slot] && poses[slot].on) return poses[slot];
    const v = hunt.vehicles[slot];
    return routePose(terrain.roads[v.road], v.startDistance + driven[slot], guessed[slot]);
  }

  function seat(p) {
    const pose = vehiclePose(p.vehicle);
    const at = seatOf(p);
    p.x = pose.x + at.along * pose.hx - at.across * pose.hy;
    p.y = pose.y + at.along * pose.hy + at.across * pose.hx;
    p.z = pose.z + (inTheOpen(p) ? at.up : 0);
    p.heading = Math.atan2(pose.hy, pose.hx) + (at.turn ?? 0);
    p.speed = pose.speed ?? vehicles[p.vehicle].speed;
  }

  const armoured = (slot) => !SOFT.has(hunt.vehicles[slot].type);
  const runsOut = (slot) => vehicles[slot].state === 'rolling' || vehicles[slot].stopped;
  const aboard = (slot) => list.filter((p) => p.vehicle === slot && p.health !== 'dead');
  /* The man at the wheel, if he is one of the list: nobody sees a tank's. */
  const wheel = hunt.vehicles.map((_, slot) => (armoured(slot) ? null : list.find((p) => p.vehicle === slot && p.seat === 0) ?? null));
  const isDriven = (slot) => wheel[slot] === null || (wheel[slot].vehicle === slot && wheel[slot].health !== 'dead');

  /* Nobody drives it: where it is now, and in the way. */
  function block(slot) {
    const { x, y, hx, hy } = vehiclePose(slot);
    const { length, width } = hunt.vehicles[slot];
    let hull = hulls.find((h) => h.slot === slot);
    if (!hull) hulls.push(hull = { slot });
    Object.assign(hull, { x, y, hx, hy, length, width });
    /* Whoever lies in its way is shoved aside, dead or alive. */
    for (const p of list) {
      if (p.vehicle !== null) continue;
      nav.settle(p, { x: p.x, y: p.y });
      p.z = floorAt(terrain, p.x, p.y);
    }
  }

  /* One tick of the man at the wheel, and of what is left of it. */
  function driveOn(slot, seconds, drone) {
    const drive = vehicles[slot];
    const stood = drive.stopped;
    if (!stood) {
      const pose = vehiclePose(slot);
      if (!isDriven(slot)) drive.roll(pose.speed);
      const near = Math.min(tuned.hearRadius, DRIVER_HEARS);
      const hears = Boolean(drone && drone.armed) && Math.hypot(drone.x - pose.x, drone.y - pose.y, drone.z - pose.z) < near;
      const first = drive.step(seconds, hears) && aboard(slot)[0];
      if (first) emit('spotted', first, {}, 'driven');
    }
    if (runsOut(slot) && !stood) block(slot);
  }

  /* Off the vehicle and onto the ground beside it: to his own side, or the
   * other one if that is a wall. */
  function putBeside(p) {
    const slot = p.vehicle;
    const pose = vehiclePose(slot);
    const at = seatOf(p);
    const out = hunt.vehicles[slot].width / 2 + 0.7;
    const left = at.across !== 0 ? Math.sign(at.across) : p.seat % 2 === 0 ? 1 : -1;
    const spot = {};
    for (const side of [left, -left]) {
      spot.x = pose.x + at.along * pose.hx - side * out * pose.hy;
      spot.y = pose.y + at.along * pose.hy + side * out * pose.hx;
      if (nav.free(spot.x, spot.y, spot)) break;
    }
    p.vehicle = null;
    p.seat = null;
    p.speed = 0;
    p.x = spot.x;
    p.y = spot.y;
    nav.settle(p, spot);
    p.z = floorAt(terrain, p.x, p.y);
  }

  /* He gets down by himself, now that it lets him. */
  function leave(p, from) {
    const mind = minds[p.id];
    putBeside(p);
    if (p.health === 'wounded') {
      setPose(p, 'crawl');
      return;
    }
    setPose(p, 'prone');
    panic(mind, from, 0.3, mind.rng.range(6, 11));
    emit('dismount', p);
  }

  function rideOn(p, mind, dt) {
    seat(p);
    if (p.health === 'wounded') {
      mind.bleed -= dt;
      if (mind.bleed <= 0) {
        putBeside(p);
        kill(p, 'bled');
        return;
      }
    }
    if (!runsOut(p.vehicle) || p.speed > LEAVE_SPEED) return;
    /* The tailgate is only so wide. */
    mind.jump ??= mind.rng.range(...LEAVE_AFTER) + 0.12 * mind.rng.float() * aboard(p.vehicle).length;
    mind.jump -= dt;
    if (mind.jump <= 0) leave(p, world.drone ?? mind.from ?? vehiclePose(p.vehicle));
  }

  function kill(p, how) {
    p.health = 'dead';
    p.how = how;
    p.speed = 0;
    setPose(p, 'dead');
    /* Only a man who takes his time about it has anything to say, and not
     * one who had put his hands up. */
    emit('died', p, how === 'bled' && !p.surrendered ? {} : { line: null });
  }

  function wound(p, how) {
    const mind = minds[p.id];
    p.health = 'wounded';
    p.how = how;
    p.speed = 0;
    p.armed = false;
    const bleeds = fate[p.id].chance(BLEED_CHANCE);
    const after = fate[p.id].range(...BLEED_SECONDS);
    mind.bleed = bleeds ? after : Infinity;
    mind.rest = mind.rng.range(0.8, 2.5);
    mind.bound = mind.rng.range(5, 9);
    mind.act = 'crawl';
    if (p.vehicle === null) setPose(p, 'crawl');
  }

  /* Blown off his feet: he lands a little way from where he stood, and what
   * he was riding on gives him its speed to take along. */
  function throwFrom(p, pos, metres, along = null, over = false) {
    const dx = p.x - pos.x + (along ? 0.12 * along.vx : 0);
    const dy = p.y - pos.y + (along ? 0.12 * along.vy : 0);
    const d = Math.hypot(dx, dy);
    p.thrown = d > 0.05 ? { x: dx / d, y: dy / d } : { x: Math.cos(p.heading), y: Math.sin(p.heading) };
    for (let done = 0; done < metres; done += 0.3) {
      const x = p.x + 0.3 * p.thrown.x;
      const y = p.y + 0.3 * p.thrown.y;
      if (!nav.free(x, y, p)) {
        /* Off the edge of a roof there is nothing to hold him. */
        if (over && nav.edge(x, y, p)) {
          p.x = x + OVER * p.thrown.x;
          p.y = y + OVER * p.thrown.y;
          nav.settle(p);
        }
        break;
      }
      p.x = x;
      p.y = y;
    }
    p.z = floorAt(terrain, p.x, p.y);
  }

  /* What the charge takes off him, going off there. */
  function sever(p, how, pos, distance) {
    const [hx, hy] = [Math.cos(p.heading), Math.sin(p.heading)];
    const left = (pos.y - p.y) * hx - (pos.x - p.x) * hy > 0;
    /* A man who lies has his legs behind him, not under him. */
    const low = isLying(p) ? (pos.x - p.x) * hx + (pos.y - p.y) * hy < 0 : pos.z < p.z + KNEES;
    return severLimbs({ rng: limbs[p.id], how, distance, left, low });
  }

  /* point: where the charge was, when pos is only what he runs from. */
  function apply(p, verdict, how, pos, distance, point = pos) {
    const before = p.health;
    const { surrendered } = p;
    const mind = minds[p.id];
    /* Before he is thrown: it is about where he was. */
    if (verdict === 'dead') p.severed = sever(p, how, point, distance);
    mind.from = { x: pos.x, y: pos.y };
    /* The dead are thrown off. Of the living only those with nothing round
     * them fall; the others hold on until it stops. */
    let along = null;
    const falls = p.vehicle !== null && (verdict === 'dead' || (verdict === 'wounded' && !holds(p)));
    if (falls) {
      const { hx, hy, speed = 0 } = vehiclePose(p.vehicle);
      along = { vx: hx * speed, vy: hy * speed };
      putBeside(p);
    }
    if (verdict === 'dead' || verdict === 'wounded') {
      /* No two of them land alike. */
      const carried = along ? 0.15 * Math.hypot(along.vx, along.vy) * fate[p.id].range(0.3, 1.8) + fate[p.id].range(0, 0.9) : 0;
      if (p.vehicle === null) throwFrom(p, pos, carried + Math.max(0.3, (verdict === 'dead' ? 2.2 : 1.2) * (1 - distance / WOUND_RADIUS)), along, verdict === 'dead');
      if (verdict === 'dead') kill(p, how);
      else wound(p, how);
    } else if (p.vehicle !== null) {
      /* Shaken, and still aboard. */
    } else if (p.health === 'ok' && !p.captured) {
      panic(mind, pos, mind.rng.range(0.8, 2.4), mind.rng.range(6, 12));
      setPose(p, 'prone');
    }
    return { id: p.id, before, after: p.health, distance, surrendered, how };
  }

  /* From the charge to the nearest part of him. */
  function reach(p, pos) {
    const plan = Math.max(0, Math.hypot(pos.x - p.x, pos.y - p.y) - p.radius);
    const up = Math.max(0, p.z - pos.z, pos.z - p.z - p.height);
    return Math.hypot(plan, up);
  }

  /* Down in a hole, with the charge not in it. */
  function dugIn(p, pos) {
    if (nav.hole(p.x, p.y) === 0) return false;
    const depth = nav.hole(pos.x, pos.y);
    return depth === 0 || pos.z > terrain.heightAt(pos.x, pos.y) + depth;
  }

  /* From the charge to the nearest part of its hull. */
  function toHull(slot, pos) {
    const { x, y, z, hx, hy } = vehiclePose(slot);
    const { length, width, height, clearance } = hunt.vehicles[slot];
    const dx = pos.x - x;
    const dy = pos.y - y;
    const along = Math.max(0, Math.abs(dx * hx + dy * hy) - length / 2);
    const across = Math.max(0, Math.abs(dy * hx - dx * hy) - width / 2);
    const up = Math.max(0, z + clearance - pos.z, pos.z - z - clearance - height);
    return Math.hypot(along, across, up);
  }

  /* What it does to each of those aboard: [{ p, distance, verdict }]. */
  function judgeAboard(slot, verdict, pos, direct) {
    const men = aboard(slot).map((p) => ({ p, distance: p.id === direct ? 0 : reach(p, pos), verdict: 'shaken' }));
    if (men.length > CROWD) {
      const [dead, unhurt] = CROWD_SHARES[verdict] ?? CROWD_SHARES.damaged;
      const luck = fate[men[0].p.id];
      const dies = Math.round(dead * men.length) + luck.int(-1, 1);
      const away = Math.round(unhurt * men.length) + luck.int(-1, 1);
      const order = men.map((m) => ({ m, far: m.distance + fate[m.p.id].range(0, 3) })).sort((a, b) => a.far - b.far || a.m.p.id - b.m.p.id);
      order.forEach(({ m }, i) => {
        if (i < dies || m.p.id === direct) m.verdict = 'dead';
        else if (i < men.length - away) m.verdict = 'wounded';
      });
      return men;
    }
    const [dead, wounded] = ABOARD[verdict] ?? ABOARD.damaged;
    for (const m of men) {
      const kills = fate[m.p.id].chance(dead) || m.p.id === direct || (inTheOpen(m.p) && m.distance < ABOARD_KILL);
      const hurts = fate[m.p.id].chance(wounded);
      m.verdict = kills ? 'dead' : hurts ? 'wounded' : 'shaken';
    }
    return men;
  }

  function strike(slot, verdict, pos, direct = null) {
    const out = [];
    const drive = vehicles[slot];
    const centre = { ...vehiclePose(slot) };
    if (drive.verdict !== 'destroyed') drive.verdict = drive.verdict === 'disabled' && verdict === 'damaged' ? 'disabled' : verdict;
    hit.add(slot);
    if (verdict === 'damaged') drive.alarm();
    else drive.roll(centre.speed);
    for (const { p, distance, verdict: his } of judgeAboard(slot, verdict, pos, direct)) {
      out.push(apply(p, his, p.id === direct ? 'direct' : 'vehicle', centre, distance, pos));
      spared.add(p.id);
      if (verdict === 'destroyed' && p.health !== 'dead' && fate[p.id].chance(SMOKES)) p.smoking = fate[p.id].range(...SMOKING_SECONDS);
    }
    return out;
  }

  function warm(p, dt) {
    let want = HEAT[p.pose] ?? HEAT.walk;
    if (p.cloak && p.health !== 'dead') want = isLying(p) ? CLOAK_LYING : CLOAK_UP;
    p.heat += (want - p.heat) * Math.min(1, dt / (p.health === 'dead' ? COOLING_SECONDS : 1.2));
  }

  return {
    list,
    vehicles,

    step(seconds, drone, vehiclePoses = null) {
      let shooter = null;
      world.drone = drone ?? null;
      world.time += seconds;
      poses = vehiclePoses;
      spared.clear();
      hit.clear();
      vehicles.forEach((v, slot) => {
        driven[slot] += v.speed * seconds;
        driveOn(slot, seconds, world.drone);
      });
      list.forEach((p, i) => {
        const mind = minds[i];
        p.poseTime += seconds;
        if (p.vehicle === null) p.smoking = Math.max(0, p.smoking - seconds);
        if (p.health !== 'dead') {
          if (p.vehicle !== null) rideOn(p, mind, seconds);
          else if (p.health === 'wounded') {
            mind.bleed -= seconds;
            if (mind.bleed <= 0) kill(p, 'bled');
            else crawl(world, p, mind, seconds);
          } else if (think(world, p, mind, seconds)) {
            shooter = p.id;
            emit('droneHit', p);
          }
        }
        warm(p, seconds);
        /* Nobody holds it any more. */
        if (mind.plays?.role === 'actor' && (p.health !== 'ok' || mind.act !== 'calm')) p.lean = fall(p.lean, seconds);
      });
      return shooter;
    },

    ride(vehiclePoses) {
      poses = vehiclePoses;
      for (const p of list) if (p.vehicle !== null && p.health !== 'dead') seat(p);
    },

    blast(pos, { direct = null, sheltered = null } = {}) {
      const out = [];
      vehicles.forEach((v, slot) => {
        if (hit.has(slot) || runsOut(slot)) return;
        if (sheltered?.has(slot)) {
          v.alarm();
          return;
        }
        const { type } = hunt.vehicles[slot];
        const off = toHull(slot, pos);
        if (off < disablesAt(type, tuned.blastScale)) out.push(...strike(slot, 'disabled', pos, direct));
        else if (off < STARTLES) v.alarm();
      });
      for (const p of list) {
        if (p.health === 'dead' || spared.has(p.id) || (p.vehicle !== null && sheltered?.has(p.vehicle))) continue;
        const distance = p.id === direct ? 0 : reach(p, pos);
        const verdict = judgeBlast({
          distance, direct: p.id === direct, covered: isLying(p) || dugIn(p, pos) || holds(p), wounded: p.health === 'wounded', scale: tuned.blastScale, rng: fate[p.id],
        });
        if (verdict) out.push(apply(p, verdict, p.id === direct ? 'direct' : 'blast', pos, distance));
      }
      spared.clear();
      hit.clear();
      return out;
    },

    wreck: (slot, verdict, pos = vehiclePose(slot)) => strike(slot, verdict, pos),

    givingUp(pos) {
      let best = null;
      let near = TAKE_RADIUS;
      for (const p of list) {
        const d = Math.hypot(p.x - pos.x, p.y - pos.y, p.z - pos.z);
        if (canTake(p) && d < near) {
          near = d;
          best = p.id;
        }
      }
      return best;
    },

    capture(id) {
      const p = list[id];
      if (!p || !canTake(p)) return false;
      p.captured = true;
      return true;
    },

    takeEvents() {
      const out = events;
      events = [];
      return out;
    },
  };
}
