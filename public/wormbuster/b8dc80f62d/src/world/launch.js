/*
 * launch.js: flat, open places near the map edge where a drone can be set
 * down and flown off: no tree, house, trench or crater close by, not on a
 * road, nearly level.
 *
 *   findLaunchSites(terrain, roadGrid) -> [{ x, y, z, yaw, clearance, edge }]
 *
 * Best first, at most two per map edge. yaw faces into the map (radians,
 * counter-clockwise from +x). clearance is the distance to the nearest
 * obstacle, capped at 150 m. edge: 'south' (low x), 'north', 'east' (low y),
 * 'west'.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { nearestBox, segDist2 } from './geometry.js';

const CLEARANCE_CAP = 150;
const CLEARANCE_MIN = 40;
const ROAD_GAP = 10;
const SLOPE_MAX = 0.04;

const EDGES = [
  { edge: 'south', yaw: 0, at: (inset, s, half) => ({ x: -half + inset, y: s }) },
  { edge: 'north', yaw: Math.PI, at: (inset, s, half) => ({ x: half - inset, y: s }) },
  { edge: 'east', yaw: Math.PI / 2, at: (inset, s, half) => ({ x: s, y: -half + inset }) },
  { edge: 'west', yaw: -Math.PI / 2, at: (inset, s, half) => ({ x: s, y: half - inset }) },
];

function clearance(terrain, x, y) {
  let best = CLEARANCE_CAP * CLEARANCE_CAP;
  for (const t of terrain.trees) {
    const dx = t.x - x;
    const dy = t.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < best) best = d2;
  }
  for (const c of terrain.craters) {
    const dx = c.x - x;
    const dy = c.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < best) best = d2;
  }
  for (const trench of terrain.trenches) {
    for (let i = 1; i < trench.points.length; i += 1) {
      const a = trench.points[i - 1];
      const b = trench.points[i];
      const d2 = segDist2(x, y, a.x, a.y, b.x, b.y);
      if (d2 < best) best = d2;
    }
  }
  return Math.min(Math.sqrt(best), nearestBox(x, y, terrain.houses));
}

export function findLaunchSites(terrain, roadGrid) {
  const half = terrain.size / 2;
  const sites = [];
  for (const { edge, yaw, at } of EDGES) {
    const found = [];
    for (const inset of [200, 300]) {
      for (let s = -half + 400; s <= half - 400; s += 80) {
        const { x, y } = at(inset, s, half);
        if (roadGrid.distance(x, y) < ROAD_GAP) continue;
        const z = terrain.heightAt(x, y);
        const sx = Math.abs(terrain.heightAt(x + 5, y) - terrain.heightAt(x - 5, y)) / 10;
        const sy = Math.abs(terrain.heightAt(x, y + 5) - terrain.heightAt(x, y - 5)) / 10;
        if (sx > SLOPE_MAX || sy > SLOPE_MAX) continue;
        const clear = clearance(terrain, x, y);
        if (clear < CLEARANCE_MIN) continue;
        found.push({ x, y, z, yaw, clearance: clear, edge });
      }
    }
    found.sort((a, b) => b.clearance - a.clearance);
    sites.push(...found.slice(0, 2));
  }
  /* A stable sort, so equal clearances keep their edge order. */
  return sites.sort((a, b) => b.clearance - a.clearance);
}
