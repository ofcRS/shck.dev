/*
 * roof.js: the ground of 'roof': the town (../town.js), and one flat roof of
 * it that is a floor (../deck.js): the long one nearest to the square, with
 * nothing higher beside it, so that it is seen from far off and flown at from
 * any side.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { townPlace, buildTown } from '../town.js';

/* Metres between the stairs and the other end. */
const LONG = 28;

function build({ terrain, rng, place }) {
  const town = buildTown({ terrain, rng, place }) ?? terrain.town;
  const { square } = town;
  const off = ({ x0, x1, y0, y1 }) => Math.hypot((x0 + x1 - square.x0 - square.x1) / 2, (y0 + y1 - square.y0 - square.y1) / 2);
  const long = ({ clear }) => Math.max(clear.x1 - clear.x0, clear.y1 - clear.y0);
  const [stage] = town.roofs.filter((roof) => roof.free && long(roof) >= LONG).sort((a, b) => off(a) - off(b));
  town.stage = stage ?? null;
  if (stage) terrain.decks = [{ x0: stage.x0, x1: stage.x1, y0: stage.y0, y1: stage.y1, z: stage.z, low: false }];
  return town;
}

export default { place: townPlace, build };
