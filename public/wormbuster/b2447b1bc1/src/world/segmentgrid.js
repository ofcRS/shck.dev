/*
 * segmentgrid.js: line segments sorted into a square grid over the map, so
 * "what is near this point" reads one cell. The generator uses it to keep
 * things off roads and trenches, and heightAt (carve.js) reads its typed
 * arrays directly in its inner loop.
 *
 *   const grid = createSegmentGrid(size, cell);
 *   grid.add(ax, ay, bx, by, reach) -> segment index
 *   grid.build();
 *   grid.distance(x, y)   distance to the nearest segment whose reach covers
 *                         the point's cell; Infinity if there is none. Exact
 *                         for any answer at or under the segments' reach.
 *
 * A segment is listed in every cell its bounding box, grown by its reach,
 * touches. A point (a == b) is a valid segment.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { segDist2 } from './geometry.js';

export function createSegmentGrid(size, cell) {
  const half = size / 2;
  const n = Math.ceil(size / cell);
  const inv = 1 / cell;
  const raw = [];
  const index = (v) => Math.min(n - 1, Math.max(0, Math.floor((v + half) * inv)));

  const grid = {
    n, cell, half, count: 0,
    ax: null, ay: null, bx: null, by: null,
    /* Cell c lists items[start[c] .. start[c + 1]). */
    start: null, items: null,

    add(ax, ay, bx, by, reach) {
      raw.push(ax, ay, bx, by, reach);
      grid.count += 1;
      return grid.count - 1;
    },

    build() {
      const count = grid.count;
      grid.ax = new Float64Array(count);
      grid.ay = new Float64Array(count);
      grid.bx = new Float64Array(count);
      grid.by = new Float64Array(count);
      const span = new Int32Array(count * 4);
      const start = new Int32Array(n * n + 1);
      for (let s = 0; s < count; s += 1) {
        const [ax, ay, bx, by, reach] = raw.slice(s * 5, s * 5 + 5);
        grid.ax[s] = ax; grid.ay[s] = ay; grid.bx[s] = bx; grid.by[s] = by;
        const x0 = index(Math.min(ax, bx) - reach);
        const x1 = index(Math.max(ax, bx) + reach);
        const y0 = index(Math.min(ay, by) - reach);
        const y1 = index(Math.max(ay, by) + reach);
        span.set([x0, x1, y0, y1], s * 4);
        for (let cy = y0; cy <= y1; cy += 1) for (let cx = x0; cx <= x1; cx += 1) start[cy * n + cx + 1] += 1;
      }
      for (let c = 0; c < n * n; c += 1) start[c + 1] += start[c];
      const items = new Int32Array(start[n * n]);
      const fill = start.slice(0, n * n);
      for (let s = 0; s < count; s += 1) {
        for (let cy = span[s * 4 + 2]; cy <= span[s * 4 + 3]; cy += 1) {
          for (let cx = span[s * 4]; cx <= span[s * 4 + 1]; cx += 1) {
            items[fill[cy * n + cx]] = s;
            fill[cy * n + cx] += 1;
          }
        }
      }
      grid.start = start;
      grid.items = items;
      return grid;
    },

    distance(x, y) {
      const c = index(y) * n + index(x);
      let best = Infinity;
      for (let k = grid.start[c]; k < grid.start[c + 1]; k += 1) {
        const s = grid.items[k];
        const d2 = segDist2(x, y, grid.ax[s], grid.ay[s], grid.bx[s], grid.by[s]);
        if (d2 < best) best = d2;
      }
      return Math.sqrt(best);
    },
  };
  return grid;
}

/* A grid over a set of polylines ([{ points: [{x, y}] }]), one reach for all. */
export function polylineGrid(size, cell, lines, reach) {
  const grid = createSegmentGrid(size, cell);
  for (const line of lines) {
    for (let i = 1; i < line.points.length; i += 1) {
      const a = line.points[i - 1];
      const b = line.points[i];
      grid.add(a.x, a.y, b.x, b.y, reach);
    }
  }
  return grid.build();
}
