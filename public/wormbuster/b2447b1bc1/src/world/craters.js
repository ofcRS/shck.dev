/*
 * craters.js: shell craters. Scattered, but mostly where the shelling was
 * aimed: around the trenches and along the roads, with a few loose clusters
 * out in the fields. Mostly small, a few large.
 *
 *   placeCraters(layout, roads, trenches, site, rng) -> [{ x, y, radius, depth }]
 *
 * radius is the bowl; the thrown-up rim reaches CRATER_RIM times further
 * (carve.js owns the profile). Craters keep their rims off the roads, so a
 * road stays drivable, and off trench walls and houses, so no slope ends up
 * steeper than the physics flies.
 *
 * `site`: { roadGrid, trenchGrid, houses, blocked(x, y, r) }.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { nearestBox } from './geometry.js';
import { CRATER_RIM, TRENCH_REACH } from './carve.js';

/* Half the widest road. */
const ROAD_HALF = 3;
const EDGE_GAP = 20;

export function placeCraters(layout, roads, trenches, site, rng) {
  const craters = [];
  const half = layout.size / 2 - EDGE_GAP;
  const wanted = rng.int(240, 340);
  const clusters = [];
  for (let i = 0; i < 8; i += 1) clusters.push({ x: rng.range(-half, half), y: rng.range(-half, half) });

  for (let attempt = 0; attempt < wanted * 8 && craters.length < wanted; attempt += 1) {
    /* A point in the unit disc without trigonometry. */
    let ox;
    let oy;
    do {
      ox = rng.range(-1, 1);
      oy = rng.range(-1, 1);
    } while (ox * ox + oy * oy > 1);
    const mode = rng.float();
    const pick = rng.float();
    const along = rng.float();
    const spread = rng.float();
    const size = rng.float();
    const radius = 1.8 + 5 * size * size * size;
    const depth = radius * rng.range(0.26, 0.33);

    let x;
    let y;
    if (mode < 0.5 && trenches.length > 0) {
      const t = trenches[Math.floor(pick * trenches.length)];
      const p = t.points[Math.floor(along * t.points.length)];
      x = p.x + ox * (8 + 45 * spread);
      y = p.y + oy * (8 + 45 * spread);
    } else if (mode < 0.75) {
      const r = roads[Math.floor(pick * roads.length)];
      const p = r.points[Math.floor(along * r.points.length)];
      x = p.x + ox * (8 + 30 * spread);
      y = p.y + oy * (8 + 30 * spread);
    } else if (mode < 0.92) {
      const c = clusters[Math.floor(pick * clusters.length)];
      x = c.x + ox * 70 * spread;
      y = c.y + oy * 70 * spread;
    } else {
      x = (2 * pick - 1) * half;
      y = (2 * along - 1) * half;
    }

    const rim = radius * CRATER_RIM;
    if (Math.abs(x) > half || Math.abs(y) > half) continue;
    if (site.blocked(x, y, rim)) continue;
    if (site.roadGrid.distance(x, y) < ROAD_HALF + rim + 0.5) continue;
    if (site.trenchGrid.distance(x, y) < TRENCH_REACH + rim) continue;
    if (nearestBox(x, y, site.houses) < rim + 1.5) continue;
    let crowded = false;
    for (const c of craters) {
      const dx = x - c.x;
      const dy = y - c.y;
      const keep = 0.8 * (radius + c.radius);
      if (dx * dx + dy * dy < keep * keep) {
        crowded = true;
        break;
      }
    }
    if (crowded) continue;
    craters.push({ x, y, radius, depth });
  }
  return craters;
}
