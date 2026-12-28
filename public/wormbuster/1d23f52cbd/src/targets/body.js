/*
 * body.js: how much room a man takes up in each pose, and how he moves over
 * the ground. Pure numbers; src/targets/mind.js decides what he does,
 * src/sim/flight.js makes the box solid.
 *
 *   setPose(person, pose)       changes pose, restarts poseTime, resizes him
 *   bodyBox(person, out)        { x0, y0, z0, x1, y1, z1 }, the upright,
 *                               axis-aligned box that holds him now
 *   isLying(person)             flat on the ground
 *   runSpeed(breath)            how fast he runs, m/s, winded (0) to fresh (1)
 *   stride(person, metres)      moves the gait on by that much ground
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/* height, metres; radius, half his width; long, half his length along his
 * heading when he is lying down. */
const SIZE = Object.freeze({
  walk: { height: 1.75, radius: 0.28 },
  run: { height: 1.65, radius: 0.32 },
  crouch: { height: 1.05, radius: 0.35 },
  prone: { height: 0.4, radius: 0.32, long: 0.9 },
  aim: { height: 1.7, radius: 0.32 },
  handsup: { height: 1.95, radius: 0.3 },
  crawl: { height: 0.45, radius: 0.34, long: 0.85 },
  dead: { height: 0.3, radius: 0.32, long: 0.9 },
  ride: { height: 1.0, radius: 0.35 },
  sit: { height: 0.95, radius: 0.35 },
  pump: { height: 1.7, radius: 0.32 },
  flail: { height: 1.9, radius: 0.45 },
  /* Those of a man with a part to play (act.js). */
  salute: { height: 1.75, radius: 0.3 },
  saluteleft: { height: 1.75, radius: 0.3 },
  raise: { height: 1.7, radius: 0.35 },
  stoop: { height: 1.2, radius: 0.4 },
  film: { height: 1.6, radius: 0.32 },
  direct: { height: 1.8, radius: 0.35 },
  despair: { height: 1.8, radius: 0.35 },
});

/* Ground covered in one full cycle of the legs, metres. */
const CYCLE = { walk: 1.15, run: 2.26, crawl: 0.7, crouch: 0.9 };

export function setPose(person, pose) {
  if (person.pose === pose) return;
  person.pose = pose;
  person.poseTime = 0;
  person.height = SIZE[pose].height;
  person.radius = SIZE[pose].radius;
}

export function isLying(person) {
  return person.pose === 'prone' || person.pose === 'crawl' || person.pose === 'dead';
}

export function bodyBox(person, out = {}) {
  const long = SIZE[person.pose].long ?? 0;
  const hx = person.radius + Math.abs(Math.cos(person.heading)) * Math.max(0, long - person.radius);
  const hy = person.radius + Math.abs(Math.sin(person.heading)) * Math.max(0, long - person.radius);
  out.x0 = person.x - hx; out.x1 = person.x + hx;
  out.y0 = person.y - hy; out.y1 = person.y + hy;
  out.z0 = person.z; out.z1 = person.z + person.height;
  return out;
}

/* Fresh and blown, in snow and full kit, metres a second. */
const RUN_FRESH = 4.9;
const RUN_BLOWN = 4.0;
export const WALK_SPEED = 1.25;
export const CRAWL_SPEED = 0.3;

/* breath 0..1: how much running he has left in him. */
export function runSpeed(breath) {
  return RUN_BLOWN + (RUN_FRESH - RUN_BLOWN) * breath;
}

export function stride(person, metres) {
  person.phase += (metres / (CYCLE[person.pose] ?? CYCLE.walk)) * 2 * Math.PI;
}
