/*
 * outing.js: works outing: an open truck with eighteen men on it, and one of
 * them has his birthday. What they have brought along is in
 * src/targets/props/outing.js. One hit in the bed is about sixteen of them, and
 * fifteen will do.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/* It came down in one piece, as it always does. */
const cake = (result) => result.strikes.some((s) => s.things.some((c) => c.type === 'cake'));

const SEEN = ['They have balloons.', 'Paper hats. Eighteen men.', 'That is an accordion. Hurry.'];

export default {
  id: 'outing',
  photo: 'truck',
  words: {
    title: 'Works outing',
    order: 'Eighteen men on an open truck. One of them is forty today. There is cake.',
    adds: 'A truck full of them. Fifteen will do',
    won: 'PARTY OVER',
    closing: [
      ['The cake was not hurt.', cake],
      ['Happy birthday. The candles are still burning.', cake],
      ['Nobody knows whose birthday it was. Somebody has to eat this.', cake],
    ],
    operator: {
      seen: SEEN, bush: SEEN,
      lead: ['Aim ahead of it. Mind the cake.', 'Ahead of it. It is no racing car.'],
    },
  },
  seed: 24, kind: 'lorry', who: { speed: 4.4, kit: 'olive' }, light: 'white',
  launch: { min: 240, max: 290 }, area: 90, birds: 4,
  men: { hearRadius: 110, shotChance: [0.004, 0.012], runScale: 0.7, blastScale: 1.6 },
};
