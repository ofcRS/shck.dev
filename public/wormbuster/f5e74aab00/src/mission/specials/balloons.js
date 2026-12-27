/*
 * balloons.js: air army: eight tanks made of rubber and one that is not. A bird
 * that strikes rubber does not go off, and the tank does: src/targets/props.js,
 * `soft`. The thermal camera knows which is which, and so do two men with cold
 * hands.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

const duds = (result) => result.strikes.filter((s) => s.dud).length;

const SEEN = ['Nine tanks. One is not rubber.', 'One of them is warm.'];

export default {
  id: 'balloons',
  photo: 'balloon',
  words: {
    title: 'Air army',
    order: 'A tank company has arrived by post. One of the tanks is not made of rubber.',
    adds: 'Finding the warm one',
    who: 'Nine tanks, eight of them rubber',
    kind: 'tank company##kind of hunt',
    won: 'THAT WAS THE TANK',
    lost: 'ALL OF IT RUBBER',
    closing: [
      ['Straight to the warm one. The others went out of solidarity.', (r) => duds(r) === 0 && r.birdsUsed === 1],
      ['The balloon you flew at was worth more than the bird.', (r) => duds(r) > 0],
      ['On paper it is still a company.'],
    ],
    operator: { seen: SEEN, bush: SEEN },
  },
  seed: 117, kind: 'inflatable', who: {}, light: 'white', help: 'some',
  launch: { min: 100, max: 135, behind: 0.8 }, area: 45, birds: 4,
  riddle: 40,
  men: { hearRadius: 90, shotChance: [0.004, 0.012], runScale: 0.7, blastScale: 1.6 },
};
