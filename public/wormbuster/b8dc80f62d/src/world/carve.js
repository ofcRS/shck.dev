/*
 * carve.js: the ground the drone actually meets. Takes the bare hills and
 * levels them under roads, digs the trenches and blows the craters, and
 * returns heightAt.
 *
 * heightAt is part of the physics: about 1200 calls a second in fast flight.
 * So it is continuous everywhere, allocates nothing, and away from any
 * feature (most of the map) costs the hills plus one empty grid cell.
 * Features are sorted into a 16 m grid; a call reads one cell.
 *
 *   createGround({ size, hills, roads, trenches, craters }) -> {
 *     heightAt(x, y),
 *     detail: { cell, n, level }   level[cy * n + cx] is what a 16 m cell
 *                                  holds: 0 bare hills, 1 a road, 2 a
 *                                  crater, 3 a trench. The drawing puts its
 *                                  triangles where the ground has detail.
 *   }
 *
 * Shapes, all no steeper than 45 degrees, which is the steepest the physics
 * flies (GROUND_MAX_SLOPE):
 *   road    within half its width + 1 m the ground is the road's own height
 *           (level across), easing back to the hillside over 6 m more
 *   trench  flat floor 1 m wide, walls at 42 degrees (so that a wall on a
 *           hillside still stays under 45), a low spoil bank
 *   crater  a bowl, radius R, with a raised rim out to 1.6 R
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { createSegmentGrid } from './segmentgrid.js';

export const GROUND_CELL = 16;

/* Roads: level to this far past the road's edge, back to the hillside by
 * this far past it. */
const ROAD_LEVEL = 1;
const ROAD_EASE = 7;
/* Flattening follows the road in pieces about this long, metres. */
const ROAD_PIECE = 3;

const TRENCH_FLOOR_HALF = 0.5;
/* Rise over run of a trench wall. */
const TRENCH_WALL = 0.9;
const BANK_HEIGHT = 0.35;
const BANK_RISE = 0.7;
const BANK_FALL = 1.7;
/* How far from its centre line the deepest trench changes the ground. */
export const TRENCH_REACH = TRENCH_FLOOR_HALF + 1.7 / TRENCH_WALL + BANK_RISE + BANK_FALL;

/* A crater's rim ends at this multiple of its radius. */
export const CRATER_RIM = 1.6;
/* Rim height as a fraction of the radius. */
const CRATER_LIP = 0.07;

/* The cut at ground level for a trench this deep. */
export function trenchWidth(depth) {
  return 2 * (TRENCH_FLOOR_HALF + depth / TRENCH_WALL);
}

export function createGround({ size, hills, roads, trenches, craters }) {
  const half = size / 2;
  const n = Math.round(size / GROUND_CELL);
  const inv = 1 / GROUND_CELL;

  /* Road pieces, with the bare-hill height at each end: the road keeps the
   * hill's long profile and loses its cross slope. */
  const roadGrid = createSegmentGrid(size, GROUND_CELL);
  const roadData = [];
  const every = Math.max(1, Math.round(ROAD_PIECE));
  for (const road of roads) {
    const pts = road.points;
    for (let i = 0; i < pts.length - 1; i += every) {
      const a = pts[i];
      const b = pts[Math.min(pts.length - 1, i + every)];
      const inner = road.width / 2 + ROAD_LEVEL;
      roadGrid.add(a.x, a.y, b.x, b.y, road.width / 2 + ROAD_EASE);
      roadData.push(hills(a.x, a.y), hills(b.x, b.y), inner, road.width / 2 + ROAD_EASE);
    }
  }
  roadGrid.build();
  const rStart = roadGrid.start;
  const rItems = roadGrid.items;
  const rax = roadGrid.ax;
  const ray = roadGrid.ay;
  const rbx = roadGrid.bx;
  const rby = roadGrid.by;
  const rData = Float64Array.from(roadData);

  const trenchGrid = createSegmentGrid(size, GROUND_CELL);
  const trenchDepth = [];
  for (const trench of trenches) {
    for (let i = 1; i < trench.points.length; i += 1) {
      const a = trench.points[i - 1];
      const b = trench.points[i];
      trenchGrid.add(a.x, a.y, b.x, b.y, TRENCH_REACH);
      trenchDepth.push(trench.depth);
    }
  }
  trenchGrid.build();
  const tStart = trenchGrid.start;
  const tItems = trenchGrid.items;
  const tax = trenchGrid.ax;
  const tay = trenchGrid.ay;
  const tbx = trenchGrid.bx;
  const tby = trenchGrid.by;
  const tDepth = Float64Array.from(trenchDepth);

  const craterGrid = createSegmentGrid(size, GROUND_CELL);
  for (const c of craters) craterGrid.add(c.x, c.y, c.x, c.y, c.radius * CRATER_RIM);
  craterGrid.build();
  const cStart = craterGrid.start;
  const cItems = craterGrid.items;
  const cx = craterGrid.ax;
  const cy = craterGrid.ay;
  const cRadius = Float64Array.from(craters, (c) => c.radius);
  const cDepth = Float64Array.from(craters, (c) => c.depth);

  const level = new Uint8Array(n * n);
  for (let c = 0; c < n * n; c += 1) {
    level[c] = tStart[c + 1] > tStart[c] ? 3 : cStart[c + 1] > cStart[c] ? 2 : rStart[c + 1] > rStart[c] ? 1 : 0;
  }

  function heightAt(x, y) {
    let h = hills(x, y);
    /* Written so NaN also takes the early way out. */
    if (!(x > -half && x < half && y > -half && y < half)) return h;
    const cell = (((y + half) * inv) | 0) * n + (((x + half) * inv) | 0);

    /* Roads. Every piece in reach votes for its own height at its nearest
     * point, weighted by nearness; the strongest vote sets how far the
     * ground moves towards the average. Both are continuous in x, y, so the
     * result is too, at bends and junctions as well. */
    let k = rStart[cell];
    let end = rStart[cell + 1];
    if (k < end) {
      let sumW = 0;
      let sumZ = 0;
      let maxW = 0;
      for (; k < end; k += 1) {
        const s = rItems[k];
        const ax = rax[s];
        const ay = ray[s];
        const dx = rbx[s] - ax;
        const dy = rby[s] - ay;
        let t = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy);
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = x - ax - t * dx;
        const ey = y - ay - t * dy;
        const d2 = ex * ex + ey * ey;
        const outer = rData[4 * s + 3];
        if (d2 >= outer * outer) continue;
        const d = Math.sqrt(d2);
        const inner = rData[4 * s + 2];
        let w = 1;
        if (d > inner) {
          const q = (outer - d) / (outer - inner);
          w = q * q * (3 - 2 * q);
        }
        const za = rData[4 * s];
        sumW += w;
        sumZ += w * (za + t * (rData[4 * s + 1] - za));
        if (w > maxW) maxW = w;
      }
      if (sumW > 0) h += maxW * (sumZ / sumW - h);
    }

    /* Trenches: the profile is a function of the distance to the nearest
     * trench leg, so it is continuous round the zigzag corners. */
    k = tStart[cell];
    end = tStart[cell + 1];
    if (k < end) {
      let best = Infinity;
      let depth = 0;
      for (; k < end; k += 1) {
        const s = tItems[k];
        const ax = tax[s];
        const ay = tay[s];
        const dx = tbx[s] - ax;
        const dy = tby[s] - ay;
        let t = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy);
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = x - ax - t * dx;
        const ey = y - ay - t * dy;
        const d2 = ex * ex + ey * ey;
        if (d2 < best) {
          best = d2;
          depth = tDepth[s];
        }
      }
      /* d: metres out from the foot of the wall; top: where the wall ends. */
      const d = Math.sqrt(best) - TRENCH_FLOOR_HALF;
      const top = depth / TRENCH_WALL;
      if (d <= 0) h -= depth;
      else if (d < top) h -= depth - d * TRENCH_WALL;
      else if (d < top + BANK_RISE) h += (BANK_HEIGHT * (d - top)) / BANK_RISE;
      else if (d < top + BANK_RISE + BANK_FALL) h += (BANK_HEIGHT * (top + BANK_RISE + BANK_FALL - d)) / BANK_FALL;
    }

    /* Craters add up where they overlap. */
    k = cStart[cell];
    end = cStart[cell + 1];
    for (; k < end; k += 1) {
      const s = cItems[k];
      const dx = x - cx[s];
      const dy = y - cy[s];
      const radius = cRadius[s];
      const q2 = (dx * dx + dy * dy) / (radius * radius);
      if (q2 >= CRATER_RIM * CRATER_RIM) continue;
      if (q2 < 1) {
        const bowl = 1 - q2;
        h -= cDepth[s] * bowl * bowl;
      }
      const q = Math.sqrt(q2);
      if (q > 0.6) {
        const lip = 4 * (q - 0.6) * (CRATER_RIM - q);
        h += CRATER_LIP * radius * lip * lip;
      }
    }
    return h;
  }

  return { heightAt, detail: { cell: GROUND_CELL, n, level } };
}
