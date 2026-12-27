/*
 * geometry.js: the small plan-view helpers the map generator shares.
 * Math.sqrt only (exact in IEEE 754); no trigonometry, so generated maps are
 * the same bits in every engine.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export function smoothstep(a, b, x) {
  const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a);
  return t * t * (3 - 2 * t);
}

/* Squared distance from point p to segment a-b. */
export function segDist2(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = px - ax - t * dx;
  const ey = py - ay - t * dy;
  return ex * ex + ey * ey;
}

/* Distance from a point to a house footprint ({x, y, sx, sy}); 0 inside. */
export function boxDist(px, py, box) {
  const dx = Math.max(Math.abs(px - box.x) - box.sx / 2, 0);
  const dy = Math.max(Math.abs(py - box.y) - box.sy / 2, 0);
  return Math.sqrt(dx * dx + dy * dy);
}

/* Distance from a point to the nearest of a list of footprints. */
export function nearestBox(px, py, boxes) {
  let best = Infinity;
  for (const box of boxes) best = Math.min(best, boxDist(px, py, box));
  return best;
}

/* Plan length of a polyline of {x, y}. */
export function polylineLength(points) {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    total += Math.sqrt(dx * dx + dy * dy);
  }
  return total;
}

/*
 * The same polyline as evenly spaced {x, y, z: 0} points no further apart
 * than maxStep, both ends kept exactly.
 */
export function resample(points, maxStep) {
  const total = polylineLength(points);
  const pieces = Math.max(1, Math.ceil(total / maxStep));
  const step = total / pieces;
  const out = [{ x: points[0].x, y: points[0].y, z: 0 }];
  let walked = 0;
  let next = step;
  for (let i = 1; i < points.length && out.length < pieces; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    while (next <= walked + len && out.length < pieces) {
      const t = (next - walked) / len;
      out.push({ x: a.x + dx * t, y: a.y + dy * t, z: 0 });
      next += step;
    }
    walked += len;
  }
  const last = points[points.length - 1];
  out.push({ x: last.x, y: last.y, z: 0 });
  return out;
}
