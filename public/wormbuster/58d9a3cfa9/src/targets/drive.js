/*
 * drive.js: what the man at the wheel does. He drives, and he never stops
 * for a drone: he puts his foot down. Only a hit, or his own death, takes
 * the way off a vehicle, and then it runs out by itself. Pure: it knows
 * speeds and seconds, not where the road goes.
 *
 *   createDrive(vehicle, { gears }) -> {
 *     state,       'drive'    at his own pace, nobody about
 *                  'flee'     he has heard it: a third faster, up to what the
 *                             type can do
 *                  'rolling'  a wreck or a dead driver, running out
 *                  'stopped'  for good
 *     speed,       m/s along the road it should be driven at now: always one
 *                  of `speeds`, or 0 once stopped
 *     speeds,      every speed it can ever have, slowest first. They are few
 *                  because the physics module keeps a table for each of them
 *                  (vendor/webfpv/sim.wasm) and has room for so many
 *     verdict,     of the worst hit on it, or null; people.js writes it
 *     stopped,     state === 'stopped'
 *     step(seconds, hears)      one tick; hears: there is a bird up that he
 *                               can hear. True when he has just heard it
 *     alarm()                   something went off beside him: as if heard
 *     roll(speed)               nobody drives it any more, or nothing does;
 *                               speed: what it is doing really, if that is
 *                               less (it may have been in a bend)
 *   }
 *   vehicle: as in placeHunt's vehicles. gears: how many steps there are up
 *   to its best speed, see gearsFor.
 *   gearsFor(terrain, vehicles)   as many as the module's tables will hold
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { VEHICLE_TYPES } from './targets.js';

/* He has this much more in hand when he is frightened. */
export const FLEE_FACTOR = 4 / 3;
/* It has to be nearer than that to be heard over his own engine, metres. */
export const DRIVER_HEARS = 90;
/* Quiet for so long, he calms down again. Seconds. */
export const CALM_SECONDS = 12;
/* m/s^2: foot down, and foot off. */
const SURGE = 2.4;
const EASE = 1.2;
/* m/s^2: what snow does to anything that rolls. */
const LEAST_BRAKE = 1.5;
/* How far a wreck runs on from full speed, metres. The tank weighs 46 tonnes
 * and its tracks are its brakes. */
export const ROLL_METRES = Object.freeze({ moto: 10, van: 11, truck: 13, apc: 9, tank: 5, oldtank: 2, shed: 5 });

/* The module's room for speed tables, in points; a table has one for every
 * point of its road. Some of it is left for the crawl of a standing vehicle. */
const TABLE_POINTS = 65536;
const GEARS = [4, 12];

export function gearsFor(terrain, vehicles) {
  const points = vehicles.reduce((sum, v) => sum + (terrain.roads[v.road]?.points.length ?? 0), 0);
  /* One more for his own pace and one for standing. */
  const room = points > 0 ? Math.floor(TABLE_POINTS / points) - 2 : GEARS[1];
  return Math.min(GEARS[1], Math.max(GEARS[0], room));
}

export function createDrive(vehicle, { gears = GEARS[1] } = {}) {
  const cruise = vehicle.speed;
  const best = Math.max(cruise, Math.min(cruise * FLEE_FACTOR, VEHICLE_TYPES[vehicle.type]?.speed ?? Infinity));
  const speeds = [...new Set([...Array.from({ length: gears }, (_, i) => (best * (i + 1)) / gears), cruise])].sort((a, b) => a - b);
  /* What it does between two gears: the speed itself goes in steps. */
  let now = cruise;
  let brake = 0;
  let quiet = 0;

  const nearest = (want) => speeds.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a));

  const drive = {
    state: 'drive',
    speed: cruise,
    speeds,
    verdict: null,
    get stopped() { return drive.state === 'stopped'; },

    step(seconds, hears) {
      if (drive.state === 'stopped') return false;
      if (drive.state === 'rolling') {
        now -= brake * seconds;
        if (now < speeds[0] / 2) {
          drive.state = 'stopped';
          drive.speed = 0;
        } else {
          drive.speed = nearest(now);
        }
        return false;
      }
      quiet = hears ? 0 : quiet + seconds;
      const heard = hears && drive.state === 'drive';
      if (heard) drive.state = 'flee';
      else if (drive.state === 'flee' && quiet > CALM_SECONDS) drive.state = 'drive';
      const want = drive.state === 'flee' ? best : cruise;
      now = now < want ? Math.min(want, now + SURGE * seconds) : Math.max(want, now - EASE * seconds);
      drive.speed = nearest(now);
      return heard;
    },

    alarm() {
      quiet = 0;
      if (drive.state === 'drive') drive.state = 'flee';
    },

    roll(speed = now) {
      if (drive.state === 'rolling' || drive.state === 'stopped') return;
      drive.state = 'rolling';
      now = Math.max(speeds[0], Math.min(now, speed));
      const far = ROLL_METRES[vehicle.type] ?? ROLL_METRES.van;
      /* From full speed it goes the whole way, from less so much less. */
      brake = Math.max(LEAST_BRAKE, (best * best) / (2 * far));
      drive.speed = nearest(now);
    },
  };
  return drive;
}
