/*
 * roof.js: the town is taken: three men film a flag on the roof of an empty
 * town, and it keeps falling over. The scene is src/targets/scenes/roof.js.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

const SEEN = ['On the roof. The big grey flag.', 'He is still saluting.', 'It fell over again.'];

/* The flag went before any of them did. */
const flagFirst = (result) => result.strikes[0]?.things.some((c) => c.type === 'flag');

export default {
  id: 'roof',
  photo: 'roof',
  words: {
    title: 'The town is taken',
    order: 'They have taken the town, and they are filming it. Nobody lives there. Spoil the take.',
    adds: 'The flag, and two of the three',
    won: 'THAT IS A WRAP',
    lost: 'TAKE NINE',
    who: 'Three men and a flag',
    kind: 'film##kind of hunt',
    closing: [
      ['One take. The director always wanted that.', flagFirst],
      ['The town was empty before. It is empty again.'],
      ['The film will be shown without the end.'],
    ],
    operator: {
      seen: SEEN, bush: SEEN,
      corner: ['Go round. They are on the roof.'],
      high: ['Lower. Level with the roof.'],
    },
  },
  /* They are listening to their director. */
  map: 'roof', seed: 61, kind: 'field',
  launch: { min: 200, max: 250 }, area: 60, birds: 4,
  men: { hearRadius: 45, reactSeconds: [0.5, 1.2], shotChance: [0, 0], runScale: 0.7, blastScale: 1.2 },
};
