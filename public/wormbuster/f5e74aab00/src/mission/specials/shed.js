/*
 * shed.js: garden shed: a tank that drives about in one. Whatever comes from
 * outside takes the shed apart and nothing else (`shields` in
 * src/targets/props/shed.js); it has no back, and a bird that flies in there, or
 * into a hole that another has made, has the tank. So it starts behind it.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/* In there, and not on the field behind it, near enough. */
const byBack = (result) => result.strikes.some((s) => s.kind === 'vehicle' && s.where === 'open back');

const DOOR = ['The back is open. In you go.', 'Follow it in. The light is on.'];
const SEEN = ['It has curtains.', 'That shed has tracks.'];

export default {
  id: 'shed',
  photo: 'shed',
  words: {
    title: 'Garden shed',
    order: 'Somebody has built a shed round a tank. The back was left open, for the air.',
    adds: 'Getting in at the back',
    who: 'One shed, on tracks',
    kind: 'garden gnomes##kind of hunt',
    won: 'NO PLANNING PERMISSION',
    lost: 'IT STILL STANDS',
    closing: [
      ['The gnome has asked for asylum.'],
      ['You used the door. Nobody does.', byBack],
      ['One shed, taken down in instalments.', (r) => !byBack(r) && r.birdsUsed > 1],
    ],
    operator: { seen: SEEN, bush: SEEN, lead: DOOR, wentby: DOOR },
  },
  seed: 113, kind: 'shed', who: { speed: 4.5 }, light: 'white', help: 'full',
  launch: { min: 95, max: 130, behind: 0.985 }, area: 60, birds: 4,
  men: { hearRadius: 110, shotChance: [0.004, 0.012], runScale: 0.7, blastScale: 1.6 },
};
