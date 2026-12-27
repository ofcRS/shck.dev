/*
 * treelines.js: shelter belts, the signature of this landscape: narrow
 * lines of trees along field edges and beside roads, with gaps. Plus a few
 * small copses and the villages' garden trees.
 *
 *   planTreeLines(layout, edges, rng) -> [{ axis, fixed, lo, hi, rows, away, points, width }]
 *   plantTrees(layout, lines, gardens, site, rng) -> [{ x, y, z, height, radius, kind, tone }]
 *
 * A line is planned in grid space (it runs along `axis` at `fixed`, lo to
 * hi); `points` is its map-space centre line and `width` the strip of rough
 * ground under it, both for drawing. `away` is the side facing away from the
 * road it flanks (+1 or -1), 0 for a line between two fields.
 *
 * A tree collides as one upright capsule of `radius` from the ground to
 * `height`, so the radius is the crown's, and the crown is drawn low to
 * the ground (src/render/treemesh.js). kind picks the shape (0
 * tall and narrow, 1 broad, 2 bush), tone (0..1) its shade. z is filled in
 * by terrain.js.
 *
 * `site` is what the trees must keep off:
 *   { roadGrid, trenchGrid, houses, craters, blocked(x, y, r) }
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { nearestBox } from './geometry.js';

/* From a road's centre line to the bark: half the widest road, then room
 * for a tank to pass with a metre to spare each side. */
export const TREE_ROAD_CLEARANCE = 6;
/* Rows of a belt stand this far apart. */
const ROW_SPACING = 4.4;
/* Trees stay this far inside the map edge. */
const EDGE_MARGIN = 6;

function linePoints(layout, axis, fixed, lo, hi) {
  const points = [];
  const pieces = Math.max(1, Math.ceil((hi - lo) / 30));
  for (let i = 0; i <= pieces; i += 1) {
    const s = lo + ((hi - lo) * i) / pieces;
    points.push(axis === 'u' ? layout.warp(s, fixed, { x: 0, y: 0 }) : layout.warp(fixed, s, { x: 0, y: 0 }));
  }
  return points;
}

export function planTreeLines(layout, edges, rng) {
  const lines = [];
  const add = (edge, offset, rows, away) => {
    const fixed = edge.fixed + offset;
    const lo = edge.lo + 10;
    const hi = edge.hi - 10;
    lines.push({ axis: edge.axis, fixed, lo, hi, rows, away, points: linePoints(layout, edge.axis, fixed, lo, hi), width: rows === 2 ? 12 : 7.5 });
  };
  for (const edge of edges) {
    if (edge.road < 0) {
      const planted = rng.chance(0.52);
      const rows = rng.chance(0.4) ? 2 : 1;
      if (planted) add(edge, 0, rows, 0);
      continue;
    }
    /* A road may have a belt on either side, set back from the verge. */
    const halfWidth = layout.specs[edge.road].width / 2;
    for (const side of [-1, 1]) {
      const planted = rng.chance(0.45);
      const rows = rng.chance(0.3) ? 2 : 1;
      if (planted) add(edge, side * (halfWidth + 7.5 + (rows - 1) * ROW_SPACING / 2), rows, side);
    }
  }
  return lines;
}

/* Height range and radius over height, by kind: tall and narrow, broad,
 * bush. */
const TREE_KINDS = [
  { share: 0.35, height: [9, 16], slim: [0.13, 0.17] },
  { share: 0.45, height: [7, 12], slim: [0.22, 0.28] },
  { share: 0.2, height: [3.5, 6.5], slim: [0.3, 0.4] },
];

function makeTree(rng, x, y) {
  const pick = rng.float();
  const kind = pick < TREE_KINDS[0].share ? 0 : pick < TREE_KINDS[0].share + TREE_KINDS[1].share ? 1 : 2;
  const { height: [lo, hi], slim } = TREE_KINDS[kind];
  const height = rng.range(lo, hi);
  const radius = Math.min(3.2, height * rng.range(slim[0], slim[1]));
  return { x, y, z: 0, height, radius, kind, tone: rng.float() };
}

export function plantTrees(layout, lines, gardens, site, rng) {
  const trees = [];
  const half = layout.size / 2 - EDGE_MARGIN;
  const spot = { x: 0, y: 0 };

  function plant(tree) {
    const { x, y, radius } = tree;
    if (Math.abs(x) > half || Math.abs(y) > half) return;
    if (site.blocked(x, y, radius)) return;
    if (site.roadGrid.distance(x, y) < TREE_ROAD_CLEARANCE + radius) return;
    if (site.trenchGrid.distance(x, y) < radius + 3) return;
    if (nearestBox(x, y, site.houses) < radius + 2) return;
    for (const c of site.craters) {
      const dx = x - c.x;
      const dy = y - c.y;
      const keep = c.radius + radius;
      if (dx * dx + dy * dy < keep * keep) return;
    }
    trees.push(tree);
  }

  for (const line of lines) {
    for (let row = 0; row < line.rows; row += 1) {
      const offset = (row - (line.rows - 1) / 2) * ROW_SPACING;
      let s = line.lo + rng.range(0, 6);
      while (s < line.hi) {
        const across = line.fixed + offset + rng.range(-1.3, 1.3);
        const u = line.axis === 'u' ? s : across;
        const v = line.axis === 'u' ? across : s;
        layout.warp(u, v, spot);
        const tree = makeTree(rng, spot.x, spot.y);
        if (!layout.inVillage(u, v, 4)) plant(tree);
        s += line.rows === 2 ? rng.range(5, 10) : rng.range(4, 8);
        /* Belts are old and broken: now and then a gap. */
        if (rng.chance(0.07)) s += rng.range(14, 45);
      }
    }
  }

  /* A few copses standing alone in the fields. */
  const copses = rng.int(6, 10);
  for (let c = 0; c < copses; c += 1) {
    const cu = rng.range(-half + 80, half - 80);
    const cv = rng.range(-half + 80, half - 80);
    const spread = rng.range(10, 26);
    const count = rng.int(5, 14);
    for (let i = 0; i < count; i += 1) {
      const u = cu + rng.range(-spread, spread);
      const v = cv + rng.range(-spread, spread);
      layout.warp(u, v, spot);
      const tree = makeTree(rng, spot.x, spot.y);
      if (!layout.inVillage(u, v, 10)) plant(tree);
    }
  }

  for (const g of gardens) plant(makeTree(rng, g.x, g.y));
  return trees;
}
