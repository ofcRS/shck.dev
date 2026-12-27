/*
 * parade.js: parade: a square, a stand with five officers, and one very small
 * old tank that goes round and round. The tank will do, or most of the
 * officers. The help points at the tank, since the officers run about and it does
 * not. The scene is src/targets/scenes/parade.js.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

const SEEN = ['They salute it every time.', 'That is the whole army.', 'The small one. It goes round.'];

const tank = (result) => result.strikes.some((s) => s.wrecks?.some((w) => w.verdict !== 'damaged'));

export default {
  id: 'parade',
  photo: 'parade',
  words: {
    title: 'Parade',
    order: 'A parade of the whole army. It has one tank, and that is older than the general.',
    adds: 'The tank, or three of the officers',
    won: 'PARADE DISMISSED',
    lost: 'PARADE GOES ON',
    who: 'Five officers, one tank',
    kind: 'the whole army##kind of hunt',
    closing: [
      ['It had done nineteen kilometres since 1931. All of them today.', tank],
      ['The museum has asked for the pieces.', tank],
      ['The tank is still going round. Nobody has told it.', (result) => !tank(result)],
      ['The public was not hurt. There was none.'],
    ],
    operator: { seen: SEEN, bush: SEEN, lead: ['No hurry. It comes round again.'] },
  },
  map: 'parade', seed: 51, kind: 'armour',
  launch: { min: 145, max: 190, same: true }, area: 45, birds: 4, first: 'vehicle',
  /* The band is loud, even without a band. */
  men: { hearRadius: 42, reactSeconds: [0.5, 1.2], shotChance: [0, 0], runScale: 0.7, blastScale: 1.5 },
};
