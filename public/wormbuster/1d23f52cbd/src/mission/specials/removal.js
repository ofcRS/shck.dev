/*
 * removal.js: removal firm: a truck with more on it than it can carry, on its
 * way past a yard where the rest stands in rows, for sale to nobody. What it is,
 * is in src/targets/props/removal.js, and where, in src/targets/scenes/removal.js.
 *
 * Thirty-two of the sixty-five: the truck, which has twenty-four, and one bird
 * in the yard. The yard alone does for whoever cannot catch the truck, with
 * three birds that all come down in it. The help talks about the truck for as
 * long as it is loaded: it is what the sortie is about, and it drives off.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

const LINES = ['There is a bath on it.', 'Every washing machine in the district.'];

export default {
  id: 'removal',
  photo: 'loot',
  words: {
    title: 'Removal firm',
    order: 'Everything one village owned, on one truck. Please see that it is not delivered.',
    adds: 'Things that break',
    who: 'One truck, one yard, no receipts',
    kind: 'loot##kind of hunt',
    won: 'NOTHING WILL BE DELIVERED',
    closing: [
      'Returned to sender, in small pieces.',
      'The gnomes have made a full statement.',
      'The guarantee does not cover this.',
    ],
    operator: { seen: LINES, bush: LINES, lead: ['Ahead of it. It is a removal van.'] },
  },
  seed: 37, kind: 'lorry', who: { speed: 3.6, kit: 'olive' },
  launch: { min: 230, max: 280 }, area: 90, birds: 4, goal: { things: 32 }, first: 'vehicle',
  men: { hearRadius: 90, shotChance: [0.004, 0.012], runScale: 0.7, blastScale: 1.6 },
};
