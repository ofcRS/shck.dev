/*
 * terrain.js: the generated map as pure data. No Three.js, no DOM, no
 * Math.random(); everything comes from the seed through src/util/rng.js.
 * This file only puts the stages in order; each stage is its own module.
 *
 * INTERFACE (docs/interfaces.md, "Terrain")
 *
 *   generateTerrain(seed, { map }) -> {
 *     seed,
 *     map,             null, or a key of MAPS (maps.js): what a special has built
 *                      on it, and the level ground it asked for
 *     size,            map edge in metres; the map is the square
 *                      [-size/2, +size/2] in x and y, centred on the origin
 *     heightAt(x, y),  ground height in metres at a physics-frame point.
 *                      Defined for any x, y (beyond the map edge the hills
 *                      fade to level ground over 400 m), continuous, no
 *                      allocation. Roads are levelled into it and trenches
 *                      and craters are carved into it.
 *     roads:    [{ points: [{x, y, z}], width, closed, kind, length }]
 *                      centre lines at ground level, at most 16, a point
 *                      every 0.95 m. Road index in this array is the road
 *                      index everywhere else. Roads 0 and 1 cross the whole
 *                      map (kind 'through'); road 2 ('road') is 2 km or
 *                      more; then a 'track' and the village 'street's.
 *     trees:    [{ x, y, z, height, radius, kind, tone }]
 *                      z is the ground at the trunk. Solid: one upright
 *                      capsule of that radius and height each.
 *     houses:   [{ x, y, z, sx, sy, height, wall, roof, ridge, damaged, shed, tone }]
 *                      centre, ground height, full extents along world x
 *                      and y. AXIS ALIGNED: the physics has no rotated box.
 *                      Solid up to `height`. The rest is for drawing.
 *     trenches: [{ points: [{x, y}], width, depth }]   for drawing
 *     craters:  [{ x, y, radius, depth }]              for drawing
 *     fields:   [{ polygon: [{x, y}], kind, dir, tone }]
 *                      kind: 'ploughed' | 'stubble' | 'fallow' | 'unharvested'
 *
 *     and, beyond the stage 1 interface:
 *     treeLines:   [{ points: [{x, y}], width }]   shelter belts, for drawing
 *     villages:    [{ x, y, radius, road, yards: [[{x, y}]] }]
 *     launchSites: [{ x, y, z, yaw, clearance, edge }]   open, level spots
 *                      near the map edge, best first (src/world/launch.js)
 *     detail:      { cell, n, level }   where the ground has fine shape
 *                      (src/world/carve.js), for the ground mesh
 *   }
 *
 *     town:        with a map that has one, what src/world/town.js built: its
 *                      streets, courtyards and roofs
 *
 * Physics frame throughout: Z up, metres, x north, y west.
 * trees.length + houses.length stays far under the physics limit of 49152.
 * A circle of ORIGIN_CLEAR metres round the map centre is kept free of
 * trees, houses, trenches and craters, so (0, 0) is always a safe place to
 * stand.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { createRng } from '../util/rng.js';
import { createLayout } from './layout.js';
import { createHills, levelHills } from './heights.js';
import { buildRoads } from './roads.js';
import { planFields } from './fields.js';
import { buildVillages } from './villages.js';
import { planTreeLines, plantTrees } from './treelines.js';
import { planTrenches } from './trenches.js';
import { placeCraters } from './craters.js';
import { createGround } from './carve.js';
import { polylineGrid } from './segmentgrid.js';
import { findLaunchSites } from './launch.js';
import { MAPS } from './maps.js';

export const MAP_SIZE = 4000;
export const ORIGIN_CLEAR = 25;

export function generateTerrain(seed, { map = null } = {}) {
  const size = MAP_SIZE;
  const rng = createRng(seed, 'terrain');
  const blocked = (x, y, r) => x * x + y * y < (ORIGIN_CLEAR + r) * (ORIGIN_CLEAR + r);

  const layout = createLayout(seed, size);
  const place = map === null ? null : MAPS[map].place?.(layout) ?? null;
  const onPlace = (x, y, r) => place !== null && Math.hypot(x - place.x, y - place.y) < place.flat + r;
  const gone = place === null ? [] : layout.villages[place.village].streets;
  const roads = buildRoads(layout).filter((road, i) => !gone.includes(i));
  /* Each stage keeps off what the stages before it built. */
  const roadGrid = polylineGrid(size, 40, roads, 40);
  const { fields, edges } = planFields(layout, rng.fork('fields'));
  const { houses, gardens } = buildVillages(layout, roadGrid, rng.fork('villages'), blocked);
  const lines = planTreeLines(layout, edges, rng.fork('treelines'));
  const trenches = planTrenches(layout, lines, { roadGrid, houses, blocked }, rng.fork('trenches'))
    .filter((trench) => !trench.points.some((p) => onPlace(p.x, p.y, 10)));
  const trenchGrid = polylineGrid(size, 40, trenches, 40);
  const craters = placeCraters(layout, roads, trenches, { roadGrid, trenchGrid, houses, blocked }, rng.fork('craters'))
    .filter((c) => !onPlace(c.x, c.y, 2 * c.radius));
  const hills = place === null ? createHills(seed, size) : levelHills(createHills(seed, size), place);
  const ground = createGround({ size, hills, roads, trenches, craters });
  const trees = plantTrees(layout, lines, gardens, { roadGrid, trenchGrid, houses, craters, blocked }, rng.fork('trees'));

  const { heightAt } = ground;
  for (const road of roads) for (const p of road.points) p.z = heightAt(p.x, p.y);
  for (const tree of trees) tree.z = heightAt(tree.x, tree.y);
  for (const house of houses) house.z = heightAt(house.x, house.y);

  const spot = { x: 0, y: 0 };
  const villages = layout.villages.map((v) => {
    layout.warp(v.u, v.v, spot);
    return {
      x: spot.x, y: spot.y, radius: v.span / 2 + 60, road: v.road,
      yards: v.rects.map((r) => layout.rect(r.u0, r.v0, r.u1, r.v1)),
    };
  });

  const terrain = {
    seed, map, size, heightAt, roads, trees, houses, trenches, craters, fields,
    treeLines: lines.map((line) => ({ points: line.points, width: line.width })),
    villages,
    launchSites: [],
    detail: ground.detail,
  };
  if (map !== null) {
    MAPS[map].build({ terrain, rng: createRng(seed, `map ${map}`), place });
    for (const solid of [...houses, ...trees]) solid.z = heightAt(solid.x, solid.y);
  }
  terrain.launchSites = findLaunchSites(terrain, roadGrid);
  return terrain;
}
