/*
 * trenches.js: a few zigzag trench systems. Most are dug along a tree line,
 * a few metres out from the trunks, as they are in life; the rest cross open
 * fields. Each system is a firing line and often one communication trench
 * leading away from it.
 *
 *   planTrenches(layout, lines, site, rng) -> [{ points: [{x, y}], width, depth }]
 *
 * width is the cut at ground level, depth the floor below the ground. The
 * cross-section itself is carve.js's (walls just under 45 degrees, the
 * steepest the physics flies); width follows from it.
 *
 * `site`: { roadGrid, houses, blocked(x, y, r) }.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { nearestBox, segDist2 } from './geometry.js';
import { trenchWidth } from './carve.js';

/* Clear ground a trench keeps from a road's centre line, a house wall,
 * another trench system, and the map edge. */
const ROAD_GAP = 16;
const HOUSE_GAP = 14;
const TRENCH_GAP = 18;
const EDGE_GAP = 60;

/* A zigzag down a line `length` metres long: [{ s, across }]. */
function zigzag(rng, length, stepLo, stepHi, swingLo, swingHi) {
  const path = [{ s: 0, across: 0 }];
  let s = 0;
  let sign = rng.sign();
  for (;;) {
    s += rng.range(stepLo, stepHi);
    if (s > length - stepLo) break;
    path.push({ s, across: sign * rng.range(swingLo, swingHi) });
    sign = -sign;
  }
  path.push({ s: length, across: 0 });
  return path;
}

export function planTrenches(layout, lines, site, rng) {
  const trenches = [];
  const half = layout.size / 2 - EDGE_GAP;
  const wanted = rng.int(3, 5);
  let systems = 0;

  function clearOfTrenches(x, y) {
    for (const t of trenches) {
      for (let i = 1; i < t.points.length; i += 1) {
        const a = t.points[i - 1];
        const b = t.points[i];
        if (segDist2(x, y, a.x, a.y, b.x, b.y) < TRENCH_GAP * TRENCH_GAP) return false;
      }
    }
    return true;
  }

  /* Grid-space path -> map-space points, or null if it runs into anything.
   * Checked at four places along each leg. */
  function build(uv) {
    const points = uv.map((p) => layout.warp(p.u, p.v, { x: 0, y: 0 }));
    for (let i = 0; i < points.length; i += 1) {
      if (layout.inVillage(uv[i].u, uv[i].v, 20)) return null;
      const from = points[Math.max(0, i - 1)];
      for (let k = 1; k <= 4; k += 1) {
        const x = from.x + ((points[i].x - from.x) * k) / 4;
        const y = from.y + ((points[i].y - from.y) * k) / 4;
        if (Math.abs(x) > half || Math.abs(y) > half) return null;
        if (site.blocked(x, y, 8)) return null;
        if (site.roadGrid.distance(x, y) < ROAD_GAP) return null;
        if (nearestBox(x, y, site.houses) < HOUSE_GAP) return null;
        if (!clearOfTrenches(x, y)) return null;
      }
    }
    return points;
  }

  for (let attempt = 0; attempt < 80 && systems < wanted; attempt += 1) {
    /* Every draw is made whether or not it is used, so one rejected attempt
     * does not reshuffle the rest. */
    const beside = rng.chance(0.6) && lines.length > 0;
    const line = lines.length > 0 ? rng.pick(lines) : null;
    const i = rng.int(0, layout.U.length - 2);
    const j = rng.int(0, layout.V.length - 2);
    const acrossFront = rng.chance(0.7);
    const wantedLength = rng.range(160, 340);
    const place = rng.float();
    const crossPlace = rng.float();
    const out = rng.range(8, 11);
    const sideDraw = rng.sign();
    const depth = rng.range(1.3, 1.7);

    /* Where the firing line runs: the grid axis it follows, the coordinate
     * it keeps, where it starts, its length, and the side its
     * communication trench leaves on. */
    let axis;
    let fixed;
    let start;
    let length;
    let side;
    if (beside) {
      /* Out in the field beside a belt; beside a road's belt, on the side
       * away from the road. */
      side = line.away || sideDraw;
      axis = line.axis;
      fixed = line.fixed + side * ((line.rows - 1) * 2.2 + out);
      length = Math.min(wantedLength, line.hi - line.lo - 40);
      start = line.lo + 20 + place * (line.hi - line.lo - 40 - length);
    } else {
      side = sideDraw;
      axis = acrossFront ? 'v' : 'u';
      const run = axis === 'u' ? [layout.U[i], layout.U[i + 1]] : [layout.V[j], layout.V[j + 1]];
      const cross = axis === 'u' ? [layout.V[j], layout.V[j + 1]] : [layout.U[i], layout.U[i + 1]];
      length = Math.min(wantedLength, run[1] - run[0] - 140);
      start = run[0] + 70 + place * (run[1] - run[0] - 140 - length);
      fixed = cross[0] + 90 + crossPlace * (cross[1] - cross[0] - 180);
    }
    const toUv = (s, across) => (axis === 'u' ? { u: start + s, v: fixed + across } : { u: fixed + across, v: start + s });
    const firing = zigzag(rng, length, 7, 11, 3, 5);
    const corner = firing[rng.int(Math.floor(firing.length / 3), Math.floor((2 * firing.length) / 3))];
    const back = zigzag(rng, rng.range(35, 80), 7, 10, 1.5, 3);
    const hasBack = rng.chance(0.7);

    const main = build(firing.map((p) => toUv(p.s, p.across)));
    if (!main) continue;
    /* The branch is checked before its own firing line is listed: it starts
     * on that line, which the gap rule would otherwise forbid. */
    const branch = hasBack ? build(back.map((p) => toUv(corner.s + p.across, corner.across + side * p.s))) : null;
    trenches.push({ points: main, width: trenchWidth(depth), depth });
    if (branch) trenches.push({ points: branch, width: trenchWidth(depth), depth });
    systems += 1;
  }
  return trenches;
}
