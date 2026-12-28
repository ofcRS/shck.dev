/*
 * parade.js: who and what is there in 'parade': a tank older than anybody on
 * the stand goes round the square by itself, five officers salute it whenever
 * it passes (../act.js), and the chairs for the public are empty. See
 * ../scenes.js.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { VEHICLE_TYPES } from '../targets.js';

/* Walking pace. */
const SPEED = 2.4;
/* Shoulder to shoulder, metres. */
const APART = 1.32;
/* One is slow, one uses the wrong hand, one has not dared to put it down. */
const OFFICERS = [
  { slow: 0.15, late: 1.4 },
  { slow: 0.3, late: 2, hand: 'saluteleft' },
  { slow: 0, late: 2.6 },
  { slow: 1.6, late: 1.2 },
  { slow: 0.4, late: 3, always: true },
];

export default function parade({ rng, terrain }) {
  const place = terrain.town?.parade;
  if (!place) return null;
  const { road, x, y, way, stand, carpet } = place;
  const type = 'oldtank';
  const { length, width, height, clearance } = VEHICLE_TYPES[type];
  /* left: along the street; far: away from it, towards the stand. */
  const at = (left, far) => ({ x: x + left, y: y + way * far });
  const front = (stand.y0 + stand.y1) / 2;
  /* From the stand to the plinth, and back. */
  const out = way > 0 ? -Math.PI / 2 : Math.PI / 2;
  const chairs = [];
  for (const [row, far] of [[0, -11.6], [1, -13]]) for (let i = 0; i < 5; i += 1) {
    if (row === 1 && i === 3) continue;
    chairs.push({ type: 'folding', ...at((i - 2) * 1.05 + rng.range(-0.08, 0.08), far + rng.range(-0.1, 0.1)), heading: -out + rng.range(-0.12, 0.12), counts: false });
  }
  return {
    kind: 'parade',
    vehicles: [{ type, road, startDistance: rng.range(0, terrain.roads[road].length), speed: SPEED, length, width, height, clearance, primary: true, crew: [] }],
    people: OFFICERS.map((plays, i) => ({
      x: x + (i - 2) * APART, y: front - way * 0.35, heading: out, path: [], trail: [], vehicle: null, seat: null,
      armed: false, cloak: false, kit: 'dress', nerve: 0.4 + 0.05 * i, plays: { role: 'officer', slot: 0, ...plays },
    })),
    props: [
      { type: 'stand', x, y: front, z: terrain.town.z, heading: out, counts: false },
      { type: 'redcarpet', ...carpet, heading: out, counts: false },
      { type: 'microphone', x, y: way > 0 ? stand.y0 + 0.3 : stand.y1 - 0.3, heading: -out, counts: false },
      ...[-6.2, 6.2].map((left) => ({ type: 'horn', ...at(left, 11.6), heading: out, counts: false })),
      ...chairs,
    ],
    goal: { vehicles: 1, men: 3, any: true },
  };
}
