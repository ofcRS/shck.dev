/*
 * outing.js: the open truck of hunt.js, and what they have brought along. See
 * ../scenes.js.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { VEHICLE_LAYOUT } from '../layout.js';

const { seats, bedFloor, cabRear } = VEHICLE_LAYOUT.truck;
/* From the bench to the crown of the head of whoever sits on it, and how far he
 * leans in, metres. */
const HEAD_UP = 0.6;
const HEAD_IN = 0.07;
/* Whose hats they are, by seat: not everybody was asked, and two are ashamed. */
const HATS = [2, 3, 5, 6, 9, 10, 11, 14, 16];
const HAT_COLOURS = [0xc9402f, 0xe0b02c, 0x3f8f58, 0xd9d9d2, 0xc7588a];
const BALLOONS = [[0.5, 0xc4301f], [0.05, 0xe2a51d], [-0.45, 0x2f8a55]];

export default function outing({ build }) {
  const made = build('lorry');
  if (!made) return null;
  made.vehicles[0].bare = true;
  const aboard = (type, along, across, up, more = {}) => ({ type, vehicle: 0, counts: false, ...more, at: { along, across, up, turn: more.turn ?? 0 } });
  /* On the knees of the fifth on the left, who only knows the one song. */
  const player = seats[8];
  const tail = -3.8;
  return {
    ...made,
    props: [
      aboard('cake', cabRear - 0.985, 0, bedFloor + 0.3),
      aboard('sparewheel', cabRear - 0.42, 0.35, 1.2, { turn: Math.PI / 2 }),
      aboard('accordion', player.along, player.across - 0.42, player.up + 0.2, { turn: -Math.PI / 2 }),
      ...[1, -1].map((side) => aboard('bunting', -1.35, side * 1.27, 1.72)),
      ...HATS.map((seat, i) => {
        const { along, across, up } = seats[seat];
        return aboard('partyhat', along, across - Math.sign(across) * HEAD_IN, up + HEAD_UP, { tint: HAT_COLOURS[i % HAT_COLOURS.length] });
      }),
      ...BALLOONS.map(([across, tint], i) => aboard('balloon', tail + 0.05, across, 2 + 0.16 * (i % 2), { tint })),
    ],
  };
}
