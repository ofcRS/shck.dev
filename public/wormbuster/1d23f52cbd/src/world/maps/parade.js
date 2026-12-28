/*
 * parade.js: the ground of 'parade': the town (../town.js), and in its square a
 * small closed road round the bare plinth, for something that only goes round,
 * and a stand to one side of it that is a low floor (../deck.js).
 *
 *   terrain.town.parade = { road, x, y, way, stand }
 *       road     its index in terrain.roads
 *       x, y     the middle of it
 *       way      +1 or -1: which way along y is away from the main street, to
 *                the stand and the town hall
 *       stand    the floor of it, one of terrain.decks
 *       carpet   { x, y }, the middle of what lies under the ring in front of it:
 *                CARPET metres of it, in terrain.covered
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { townPlace, buildTown } from '../town.js';
import { ROAD_POINT_SPACING } from '../roads.js';

/* From the main street's side of the square to the middle of the plinth. */
const MIDDLE = 18;
/* Half the ring along the street and across it, and its corners, metres. */
const RING = { along: 9.5, across: 8.5, corner: 6.5 };
const WIDTH = 2.2;
export const CARPET = Object.freeze({ long: 12, wide: 2.7 });
export const STAND = Object.freeze({ from: 11.9, deep: 2.4, wide: 7.4, high: 0.6 });

/* The ring as points, closed: four straights and four corners. */
function ring(cx, cy) {
  const { along, across, corner } = RING;
  const straights = [2 * (across - corner), 2 * (along - corner)];
  const bend = (Math.PI / 2) * corner;
  const length = 2 * (straights[0] + straights[1]) + 4 * bend;
  const count = Math.ceil(length / ROAD_POINT_SPACING);
  const at = (s) => {
    let left = s;
    let x = along;
    let y = -(across - corner);
    let heading = Math.PI / 2;
    for (let i = 0; ; i += 1) {
      const run = straights[i % 2];
      if (left <= run) return { x: x + left * Math.cos(heading), y: y + left * Math.sin(heading) };
      left -= run;
      x += run * Math.cos(heading);
      y += run * Math.sin(heading);
      const [ox, oy] = [x - corner * Math.sin(heading), y + corner * Math.cos(heading)];
      const turned = Math.min(1, left / bend) * (Math.PI / 2);
      x = ox + corner * Math.sin(heading + turned);
      y = oy - corner * Math.cos(heading + turned);
      if (left <= bend) return { x, y };
      left -= bend;
      heading += Math.PI / 2;
    }
  };
  return { length, points: Array.from({ length: count }, (_, i) => at((i * length) / count)).map((p) => ({ x: cx + p.x, y: cy + p.y })) };
}

function build({ terrain, rng, place }) {
  const town = buildTown({ terrain, rng, place }) ?? terrain.town;
  const { square } = town;
  const way = square.y0 > town.y ? 1 : -1;
  const x = (square.x0 + square.x1) / 2;
  const y = way > 0 ? square.y0 + MIDDLE : square.y1 - MIDDLE;
  const { points, length } = ring(x, y);
  terrain.roads.push({ points: points.map((p) => ({ ...p, z: terrain.heightAt(p.x, p.y) })), width: WIDTH, closed: true, kind: 'ring', length });
  const [y0, y1] = [y + way * STAND.from, y + way * (STAND.from + STAND.deep)].sort((a, b) => a - b);
  const stand = { x0: x - STAND.wide / 2, x1: x + STAND.wide / 2, y0, y1, z: town.z + STAND.high, low: true };
  terrain.decks = [stand];
  const carpet = { x, y: y + way * RING.across };
  terrain.covered = [{ x0: x - CARPET.long / 2, x1: x + CARPET.long / 2, y0: carpet.y - CARPET.wide / 2, y1: carpet.y + CARPET.wide / 2 }];
  town.parade = { road: terrain.roads.length - 1, x, y, way, stand, carpet };
  return town;
}

export default { place: townPlace, build };
