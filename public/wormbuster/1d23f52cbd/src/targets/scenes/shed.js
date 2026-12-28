/*
 * shed.js: the tank of hunt.js with a garden shed round it. Two of them sit in the
 * back of it at a table, on the engine, because it is warm there. The gnome is
 * what the hunt asks for: he sits on the ridge, and he only leaves with the tank.
 * See ../scenes.js.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { VEHICLE_LAYOUT } from '../layout.js';

/* The four parts of a side, back to front; the walls stand this far out, and from
 * UP to the eaves. */
const ALONG = [-3.125, -1.175, 0.775, 2.725];
const WALL = 2.1;
const UP = 0.5;
const EAVES = 2.74;
/* How high the roof is so far out. */
const ROOF = (across) => 3.72 - 0.415 * Math.abs(across);
const SIDES = [
  { side: 1, walls: ['toolwall', 'shedwindow', 'tinwall', 'plankwall'] },
  { side: -1, walls: ['tinwall', 'plankwall', 'shedwindow', 'tinwall'] },
];
/* Whatever tin there was, and one door off a dairy. */
const TINS = [0xd8d2c6, 0xb98a68, 0xa9b4b0, 0xc79a78, 0xb7b39c, 0xd2cabb, 0xa8745a, 0xbfc4c0];

export default function shed({ build }) {
  const made = build('shed');
  if (!made) return null;
  const { seats } = VEHICLE_LAYOUT.shed;
  const part = (type, along, across, up, more = {}) => ({ type, vehicle: 0, counts: false, ...more, at: { along, across, up, turn: more.turn ?? 0 } });
  let tin = 0;
  const sides = SIDES.flatMap(({ side, walls }) => {
    const turn = side > 0 ? 0 : Math.PI;
    return ALONG.flatMap((along, i) => [
      part(walls[i], along, side * WALL, UP, { turn, ...(walls[i] === 'tinwall' && { tint: TINS[tin++ % TINS.length] }) }),
      part('roofsheet', along, side * 1.18, EAVES, { turn, tint: TINS[tin++ % TINS.length] }),
    ]);
  });
  return {
    ...made,
    goal: { things: 1 },
    props: [
      part('shedgnome', -3.35, 0, 3.74, { turn: Math.PI, counts: true }),
      ...sides,
      ...[1, -1].map((side) => part('gable', 3.68, side * 1.07, UP, { turn: side > 0 ? 0 : Math.PI })),
      ...[[-2.2, 1.3], [1.9, 0.7], [2.6, 1.6], [0.1, -1.4]].map(([along, across]) => part('rooftyre', along, across, ROOF(across))),
      part('stovepipe', 1.55, -0.85, 3.2),
      part('shedframe', -0.2, 0, 0.45),
      part('shedlamp', -3.35, 1.35, 1.38),
      ...seats.map(({ along, across, turn }) => part('kitchenchair', along, across, 1.38, { turn })),
      part('teatable', -2.95, -0.03, 1.38),
    ],
  };
}
