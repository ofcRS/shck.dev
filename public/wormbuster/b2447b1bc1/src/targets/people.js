/*
 * people.js: the men, alive. Holds what everyone else may know about them
 * and applies what is done to them; what they do about it is mind.js.
 * Everything comes from the seed and the drone's motion, so the same flight
 * gives the same hunt.
 *
 *   createPeople(terrain, hunt, seed, { shout, tuning }) -> {
 *     list,                      [person], in hunt.people's order
 *     vehicles,                  [{ stopped, verdict }], one per hunt.vehicles:
 *                                stopped once anyone has jumped off or it was
 *                                struck; verdict of the strike, or null
 *     step(seconds, drone, poses),  one tick. drone: null with no bird up, else
 *                                { x, y, z, vx, vy, vz, armed }; a drone with
 *                                its motors off is not heard. poses: where the
 *                                vehicles are (flight.vehiclePoses); without
 *                                it their place is estimated. Returns the id
 *                                of the man whose bullet brought the drone
 *                                down this tick, or null
 *     ride(poses),               put the men aboard where the vehicle is
 *     blast(pos, { direct }),    the warhead went off at pos; direct: id of
 *                                the man struck bodily, or null. Returns
 *                                [{ id, before, after, distance, surrendered,
 *                                how }] for every man near enough to notice;
 *                                before and after are healths, how is 'direct'
 *                                or 'blast'
 *     wreck(slot, verdict, pos), his vehicle was hit, there. Call it before
 *                                blast, which then leaves the men aboard
 *                                alone. Returns the same list, how 'vehicle'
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
 *     id, x, y, z,     z is what he stands, sits or lies on: the ground, or
 *                      the deck of a tank he rides on. A man on a motorcycle
 *                      or in a van has the road under it
 *     heading, speed,
 *     pose,            'walk' (speed 0: standing) | 'run' | 'crouch' | 'prone'
 *                      | 'aim' | 'handsup' | 'crawl' | 'dead' | 'ride' | 'sit'
 *                      | 'flail'
 *     phase,           gait angle, radians, grows with the ground covered
 *     poseTime,        seconds in this pose
 *     health,          'ok' | 'wounded' | 'dead'
 *     how,             what killed or wounded him last: 'direct' | 'blast' |
 *                      'vehicle' | 'bled', or null
 *     heat,            0..1 on the thermal picture
 *     vehicle, seat, armed, nerve, kit, cloak,
 *     captured, surrendered,     surrendered: his hands were up at least once
 *     thrown,          null, or { x, y }, the unit direction he was blown
 *     height, radius,  collision size now (src/targets/body.js)
 *   }
 *
 *   event = { type, id, line }: 'spotted' he hears it, 'shot' (with hit),
 *     'droneHit', 'surrender', 'died', 'dismount', 'shout'. line is what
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
import { navFor } from './nav.js';
import { setPose, isLying } from './body.js';
import { createMind, think, crawl, panic } from './mind.js';
import { tuningFor } from './tuning.js';

/* The drone this near makes riders jump. */
export const DISMOUNT_RADIUS = 40;
/* He has to be able to tell that it is him the drone means. */
export const TAKE_RADIUS = 60;
/* A wounded man may bleed out, somewhere in this many seconds. */
const BLEED_CHANCE = 0.6;
const BLEED_SECONDS = [40, 120];
/* What a strike on a vehicle does to a man aboard it: chance of dead, then
 * of wounded if not dead. */
const ABOARD = { destroyed: [0.85, 1], disabled: [0.25, 0.7], damaged: [0.1, 0.5] };
const ABOARD_KILL = 2;
/* How warm he looks: moving, still, and lying under a thermal poncho. */
const HEAT = { run: 1, walk: 0.9, prone: 0.7, dead: 0.12 };
const CLOAK_LYING = 0.15;
const CLOAK_UP = 0.5;
const COOLING_SECONDS = 90;

const canTake = (p) => p.pose === 'handsup' && !p.captured && p.health !== 'dead';

function makePerson(plan, terrain) {
  const person = {
    id: plan.id, x: plan.x, y: plan.y, z: terrain.heightAt(plan.x, plan.y), heading: plan.heading, speed: 0,
    pose: '', phase: 0, poseTime: 0, health: 'ok', how: null, heat: 0.9,
    vehicle: plan.vehicle, seat: plan.seat, armed: plan.armed, kit: plan.kit, cloak: plan.cloak, nerve: plan.nerve,
    captured: false, surrendered: false, thrown: null, height: 0, radius: 0,
  };
  setPose(person, plan.vehicle === null ? 'walk' : 'ride');
  return person;
}

export function createPeople(terrain, hunt, seed, { shout = shoutWords, tuning = null } = {}) {
  const tuned = tuningFor(tuning);
  const rng = createRng(seed, 'people');
  /* A vehicle that stands is in the men's way, as a house is. */
  const hulls = [];
  const nav = navFor(terrain).withHulls(hulls);
  const list = hunt.people.map((plan) => makePerson(plan, terrain));
  const minds = hunt.people.map((plan, i) => createMind(plan, rng.fork(`mind${i}`), tuned));
  const fate = hunt.people.map((_, i) => rng.fork(`fate${i}`));
  const vehicles = hunt.vehicles.map(() => ({ stopped: false, verdict: null }));
  /* Where a vehicle is when nobody hands in its pose. */
  const guessed = hunt.vehicles.map(() => ({}));
  const driven = hunt.vehicles.map(() => 0);
  const seatOf = (p) => VEHICLE_LAYOUT[hunt.vehicles[p.vehicle].type].seats[p.seat];
  const inTheOpen = (p) => VEHICLE_LAYOUT[hunt.vehicles[p.vehicle].type].open;
  const world = { nav, terrain, list, drone: null, emit };
  /* Struck by wreck since the last tick, so blast must not count them twice. */
  const spared = new Set();
  let poses = null;
  let events = [];
  let said = 0;

  function emit(type, person, extra) {
    const company = list.filter((p) => p.health !== 'dead' && !p.captured).length;
    const event = { type, id: person.id, line: shout ? shout(type, seed, said, company) ?? null : null, ...extra };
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
    p.heading = Math.atan2(pose.hy, pose.hx);
    p.speed = vehicles[p.vehicle].stopped ? 0 : pose.speed ?? hunt.vehicles[p.vehicle].speed;
  }

  /* It stands from now on: where it is, and in the way. */
  function halt(slot) {
    vehicles[slot].stopped = true;
    const { x, y, hx, hy } = vehiclePose(slot);
    const { length, width } = hunt.vehicles[slot];
    hulls[slot] = Object.assign(hulls[slot] ?? {}, { x, y, hx, hy, length, width });
  }

  /* Off the vehicle and onto the ground beside it: to his own side, or the
   * other one if that is a wall. */
  function leave(p, from, stun) {
    const slot = p.vehicle;
    const pose = vehiclePose(slot);
    const at = seatOf(p);
    const out = hunt.vehicles[slot].width / 2 + 0.7;
    halt(slot);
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
    p.z = terrain.heightAt(p.x, p.y);
    setPose(p, 'prone');
    panic(minds[p.id], from, stun, minds[p.id].rng.range(4, 7));
    emit('dismount', p);
  }

  function rideOn(p, mind, dt) {
    seat(p);
    const { drone } = world;
    if (mind.jump === null) {
      const near = drone && drone.armed && Math.hypot(drone.x - p.x, drone.y - p.y, drone.z - p.z) < DISMOUNT_RADIUS;
      if (near || vehicles[p.vehicle].stopped) {
        mind.jump = mind.rng.range(0.15, 0.7);
        if (near) emit('spotted', p);
      }
      return;
    }
    mind.jump -= dt;
    if (mind.jump <= 0) leave(p, drone ?? vehiclePose(p.vehicle), p.speed > 3 ? 0.6 : 0.2);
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
    setPose(p, 'crawl');
  }

  /* Blown off his feet: he lands a little way from where he stood. */
  function throwFrom(p, pos, metres) {
    const dx = p.x - pos.x;
    const dy = p.y - pos.y;
    const d = Math.hypot(dx, dy);
    p.thrown = d > 0.05 ? { x: dx / d, y: dy / d } : { x: Math.cos(p.heading), y: Math.sin(p.heading) };
    for (let done = 0; done < metres; done += 0.3) {
      const x = p.x + 0.3 * p.thrown.x;
      const y = p.y + 0.3 * p.thrown.y;
      if (!nav.free(x, y, p)) break;
      p.x = x;
      p.y = y;
    }
    p.z = terrain.heightAt(p.x, p.y);
  }

  function apply(p, verdict, how, pos, distance) {
    const before = p.health;
    const { surrendered } = p;
    const mind = minds[p.id];
    mind.from = { x: pos.x, y: pos.y };
    if (p.vehicle !== null) leave(p, pos, 1.5);
    if (verdict === 'dead' || verdict === 'wounded') {
      throwFrom(p, pos, Math.max(0.3, (verdict === 'dead' ? 2.2 : 1.2) * (1 - distance / WOUND_RADIUS)));
      if (verdict === 'dead') kill(p, how);
      else wound(p, how);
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
      poses = vehiclePoses;
      spared.clear();
      vehicles.forEach((v, slot) => {
        /* A struck one rolls on until the physics hears of it. */
        if (v.stopped) halt(slot);
        else driven[slot] += hunt.vehicles[slot].speed * seconds;
      });
      list.forEach((p, i) => {
        const mind = minds[i];
        p.poseTime += seconds;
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
      });
      return shooter;
    },

    ride(vehiclePoses) {
      poses = vehiclePoses;
      for (const p of list) if (p.vehicle !== null && p.health !== 'dead') seat(p);
    },

    blast(pos, { direct = null } = {}) {
      const out = [];
      for (const p of list) {
        if (p.health === 'dead' || spared.has(p.id)) continue;
        const distance = p.id === direct ? 0 : reach(p, pos);
        const verdict = judgeBlast({
          distance, direct: p.id === direct, covered: isLying(p) || dugIn(p, pos), wounded: p.health === 'wounded', scale: tuned.blastScale, rng: fate[p.id],
        });
        if (verdict) out.push(apply(p, verdict, p.id === direct ? 'direct' : 'blast', pos, distance));
      }
      spared.clear();
      return out;
    },

    wreck(slot, verdict, pos = vehiclePose(slot)) {
      const out = [];
      const [dead, wounded] = ABOARD[verdict] ?? ABOARD.damaged;
      halt(slot);
      vehicles[slot].verdict = verdict;
      const centre = vehiclePose(slot);
      for (const p of list) {
        if (p.vehicle !== slot || p.health === 'dead') continue;
        const distance = reach(p, pos);
        const kills = fate[p.id].chance(dead) || (inTheOpen(p) && distance < ABOARD_KILL);
        const hurts = fate[p.id].chance(wounded);
        out.push(apply(p, kills ? 'dead' : hurts ? 'wounded' : 'shaken', 'vehicle', centre, distance));
        spared.add(p.id);
      }
      return out;
    },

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
