/*
 * removal.js: a yard beside the road where everything a village had at home
 * stands in rows, sorted, as in a shop, and an open truck that has taken more of
 * it than it can carry and is about to drive past. See ../scenes.js.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { VEHICLE_LAYOUT } from '../layout.js';
import { roadLength, routePose } from '../route.js';

const { bedFloor } = VEHICLE_LAYOUT.truck;
/* The truck is so far from the middle of the yard when the first bird goes up,
 * metres: they arrive there at about the same time. */
const COMING = 74;
/* From the middle of the road to the first row, and the yard behind it. */
const KERB = 5.2;
const WIDE = 15;
const DEEP = 13.5;
/* The boxes of the physics are square to the axes, and so is the yard: a road
 * that is not is this far off at most, radians. */
const CROOKED = 0.3;
const AHEAD = 60;
const STEP = 12;
const QUARTER = Math.PI / 2;

/* ---- The yard: rows along the road, the first of them by the kerb; [type,
 * along, back from the kerb, turned by so many quarters]. Turned by none it faces
 * the road, as goods should. ---- */

const row = (type, back, from, gap, count, quarters = 0) => Array.from({ length: count }, (_, i) => [type, from + i * gap, back, quarters]);
const YARD = [
  ...row('washingmachine', 0, -6.6, 1.35, 6), ['gasbottle', 2.1, 0.1, 0], ...row('cooker', 0, 3.6, 1.3, 3),
  ['stall', 0.75, 2.8, 0],
  ...row('television', 2.7, -6.4, 1.35, 5), ...row('gnome', 2.7, 2.4, 0.95, 5),
  ...row('fridge', 5.6, -6.6, 1.35, 4), ['gasbottle', -0.6, 5.6, 0], ...row('toilet', 5.6, 1.2, 1.25, 5),
  ['carpet', -5.2, 8.3, 1], ['carpet', -2.4, 8.3, 1], ...row('floorlamp', 8.3, 1.4, 1.2, 4),
  ['sofa', -5.2, 11.3, 0], ['piano', -2.3, 11.4, 0], ['gasbottle', 0.2, 11.2, 0], ['bathtub', 2.4, 11.2, 1], ['bathtub', 4.9, 11.2, 1],
];

/* ---- The load: [type, along, across, up, turn]. White goods to the walls, as
 * high as they go, and on top is what was taken last. ---- */

const FLOOR = bedFloor;
const SECOND = FLOOR + 0.85;
const THIRD = SECOND + 0.85;
const OUT = QUARTER;
const LOAD = [
  /* The drum is in the first of these, until it is not. */
  ['drum', -0.62, -0.86, FLOOR + 0.2, 0],
  ['washingmachine', -0.62, -0.86, FLOOR, -OUT], ['washingmachine', -0.62, 0.86, FLOOR, OUT],
  ['washingmachine', 0.62, -0.86, FLOOR, -OUT], ['washingmachine', 0.62, 0.86, FLOOR, OUT],
  ['cooker', -1.5, 0.9, FLOOR, OUT], ['fridge', -1.95, -0.84, FLOOR, -OUT],
  ['washingmachine', 0.66, -0.93, SECOND, -OUT - 0.06], ['washingmachine', 0.02, -0.9, SECOND, -OUT + 0.1], ['washingmachine', -0.66, -0.94, SECOND, -OUT],
  ['washingmachine', 0.68, 0.92, SECOND, OUT + 0.05], ['washingmachine', 0.03, 0.95, SECOND, OUT - 0.08], ['washingmachine', -0.62, 0.9, SECOND, OUT + 0.12],
  ['washingmachine', -1.3, 0.92, SECOND, OUT],
  ['fridge', 0.55, 0, SECOND - 0.2, 0.05],
  ['washingmachine', -0.3, -0.72, THIRD, -OUT + 0.25],
  /* One sits well up there, with a view, and with a light to read by. */
  ['toilet', -0.35, 0.55, THIRD, OUT - 0.35], ['readinglamp', -0.95, 0.1, SECOND, 0],
  /* Nobody had room for it, and nobody would leave it. */
  ['bathtub', 2.3, 0, 2.83, 0.08],
  ['television', -1.35, 0.95, THIRD, OUT - 0.2],
  ['sofa', -3.2, 0, FLOOR + 0.42, Math.PI],
  ['carpetroll', -2.2, -0.45, SECOND + 0.02, 0.06], ['carpetroll', -2.35, -0.1, SECOND - 0.05, -0.05], ['carpetroll', -2.25, -0.3, SECOND + 0.28, 0.02],
  ['tricycle', -3.95, 0.62, 1.32, Math.PI],
  ['gnome', 3.3, 0, 1.83, 0],
  ['rope', 0.38, 0, SECOND - 0.25, 0], ['rope', 0.76, 0, SECOND - 0.25, 0],
];
/* Nobody signs for these. */
const UNCOUNTED = new Set(['drum', 'readinglamp', 'rope', 'stall']);

/* The yard is not the same white everywhere. */
const TINTS = [0xffffff, 0xf3ecd9, 0xe3e6e6, 0xfaf4e6, 0xd9dcd6];
const TINTED = new Set(['washingmachine', 'fridge', 'cooker', 'toilet']);
const LAMPS = [0xffffff, 0xd98f7c, 0x9db592, 0xe3c375];

/* A stretch of road with room for it on one side: { road, at, side, x, y,
 * heading, worse }. most() is as bad as it may be: what is worse for a reason that
 * is quickly found is not looked at any further, since a click waits for this. */
function* places(terrain, nav, most) {
  const reach = terrain.size / 2 - 300;
  for (const [road, r] of terrain.roads.entries()) {
    const length = roadLength(r);
    for (let at = COMING + 30; at < length - AHEAD; at += STEP) {
      const pose = routePose(r, at);
      if (Math.abs(pose.x) > reach || Math.abs(pose.y) > reach) continue;
      const own = Math.atan2(pose.hy, pose.hx);
      const heading = Math.round(own / QUARTER) * QUARTER;
      const crooked = Math.abs(own - heading);
      if (crooked > CROOKED) continue;
      const near = Math.min(150, ...terrain.houses.map((h) => Math.hypot(h.x - pose.x, h.y - pose.y)));
      const about = 6 * crooked + 0.03 * near;
      if (about >= most()) continue;
      for (const side of [1, -1]) {
        const worse = room(terrain, nav, r, at, pose, heading, side, most() - about);
        if (worse !== null) yield { road, at, side, heading, x: pose.x, y: pose.y, worse: worse + about };
      }
    }
  }
}

const spot = ({ x, y, heading, side }, along, back) => ({
  x: x + along * Math.cos(heading) - side * (KERB + back) * Math.sin(heading),
  y: y + along * Math.sin(heading) + side * (KERB + back) * Math.cos(heading),
});

/* null, or how far it is from being level, with a road that can be looked along. */
function room(terrain, nav, road, at, pose, heading, side, most) {
  const here = { x: pose.x, y: pose.y, heading, side };
  let low = Infinity;
  let high = -Infinity;
  for (let along = -WIDE / 2; along <= WIDE / 2; along += 3) {
    for (let back = -0.5; back <= DEEP; back += 3.5) {
      const p = spot(here, along, back);
      const z = terrain.heightAt(p.x, p.y);
      low = Math.min(low, z);
      high = Math.max(high, z);
      if (3 * (high - low) >= most) return null;
      if (!nav.open(p.x, p.y, 1.5) || nav.hole(p.x, p.y) > 0) return null;
    }
  }
  /* The truck, and a drum in front of it, have to be seen all the way. */
  const trees = terrain.trees.filter((t) => Math.hypot(t.x - pose.x, t.y - pose.y) < 45).length;
  for (let d = -COMING; d <= AHEAD; d += 8) {
    const p = routePose(road, at + d);
    if (!nav.open(p.x, p.y, 2.5)) return null;
  }
  return 3 * (high - low) + 0.12 * trees;
}

const offRoads = (nav, place) => [-WIDE / 2, 0, WIDE / 2].every((along) => [0, DEEP].every((back) => {
  const p = spot(place, along, back);
  return nav.roadDistance(p.x, p.y) > KERB - 1.2;
}));

export default function removal({ rng, terrain, nav, build }) {
  let best = null;
  /* Another road is asked about last: there are thousands of points in them. */
  for (const place of places(terrain, nav, () => best?.worse ?? Infinity)) if ((!best || place.worse < best.worse) && offRoads(nav, place)) best = place;
  const made = best && build('lorry');
  if (!made) return null;

  const { road, at, heading, side } = best;
  const startDistance = at - COMING;
  const pose = routePose(terrain.roads[road], startDistance);
  const people = made.people.slice(0, 2).map((p, k) => {
    const seat = VEHICLE_LAYOUT.truck.seats[k];
    return { ...p, x: pose.x + seat.along * pose.hx - seat.across * pose.hy, y: pose.y + seat.along * pose.hy + seat.across * pose.hx, heading: Math.atan2(pose.hy, pose.hx) };
  });
  /* As high as it is loaded: a bird that meets the bath has met the truck. */
  const [truck] = made.vehicles;
  const vehicle = { ...truck, road, startDistance, crew: [0, 1], bare: true, height: 3.05 };

  const facing = heading + (side > 0 ? -QUARTER : QUARTER);
  const tintOf = (type) => (TINTED.has(type) ? rng.pick(TINTS) : type === 'floorlamp' ? rng.pick(LAMPS) : null);
  return {
    kind: 'loot',
    vehicles: [vehicle],
    people,
    props: [
      /* The drum goes off on the side away from the yard. */
      ...LOAD.map(([type, along, across, up, turn]) => ({
        type, vehicle: 0, at: { along, across: side * across, up, turn: side * turn }, tint: tintOf(type), counts: !UNCOUNTED.has(type),
      })),
      ...YARD.map(([type, along, back, quarters]) => ({
        type, ...spot(best, along, back), heading: facing + quarters * QUARTER, tint: tintOf(type), counts: !UNCOUNTED.has(type),
      })),
    ],
  };
}
