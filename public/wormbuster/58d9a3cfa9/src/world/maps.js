/*
 * maps.js: ground of its own for a special: a town that nobody lives in, a
 * square. Pure data, like all of src/world.
 *
 *   MAPS[key] = {
 *     place(layout) -> { x, y, flat, ease, village } | null
 *       where it wants level ground, asked before there is any: level to flat
 *       metres from there, the hills again at ease. The side streets of that
 *       village of the layout go, and every crater and trench on the level part.
 *       Without place the ground is the seed's own
 *     build({ terrain, rng, place })
 *       changes terrain (terrain.js) in place, before anything has been planned
 *       on it: push houses ({ x, y, sx, sy, height, wall, roof, ridge, damaged,
 *       shed, tone }, square to the axes, solid up to height; town.js has a few
 *       fields more), take trees and houses away (splice; keep the arrays), add
 *       a road of its own at the end (points at the height of the ground, under
 *       a metre apart). z of the solids is filled in afterwards. rng is its own.
 *   }
 *
 * A level asks for it with map: key (src/mission/specials.js).
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import roof from './maps/roof.js';
import parade from './maps/parade.js';
import town from './maps/town.js';

export const MAPS = Object.freeze({ roof, parade, town });
