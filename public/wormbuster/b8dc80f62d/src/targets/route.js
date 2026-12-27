/*
 * route.js: where a distance along a vehicle's route is on the map, worked
 * out from the road points alone. The physics module is the authority once
 * it runs; this is for everything that must know a start position before
 * then (placement checks, the launch point, the briefing's target area).
 *
 * A route is the module's: an open road is driven out and back, so a
 * distance past the road's length is on the way back, heading reversed. A
 * closed road is lap after lap.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

const tables = new WeakMap();

/* Cumulative plan-and-height length at each point; cached per road. */
function table(road) {
  let t = tables.get(road);
  if (t) return t;
  const pts = road.points;
  const n = pts.length + (road.closed ? 1 : 0);
  const s = new Float64Array(Math.max(1, n));
  for (let i = 1; i < n; i += 1) {
    const a = pts[i - 1];
    const b = pts[i % pts.length];
    s[i] = s[i - 1] + Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0));
  }
  t = { s, n, length: n > 1 ? s[n - 1] : 0 };
  tables.set(road, t);
  return t;
}

/* One-way length of a road, metres. */
export function roadLength(road) {
  return table(road).length;
}

/*
 * The pose at `distance` metres along the route:
 *   { x, y, z, hx, hy, back }
 * hx, hy is the unit heading of travel in plan; back is true on the return
 * leg of an open road.
 */
export function routePose(road, distance, out = {}) {
  const { s, n, length } = table(road);
  const pts = road.points;
  if (!(length > 0)) {
    const p = pts[0] ?? { x: 0, y: 0, z: 0 };
    out.x = p.x; out.y = p.y; out.z = p.z ?? 0; out.hx = 1; out.hy = 0; out.back = false;
    return out;
  }
  const route = road.closed ? length : 2 * length;
  let u = distance % route;
  if (u < 0) u += route;
  const back = !road.closed && u > length;
  const along = back ? route - u : u;
  /* The last point at or before `along`, by halving. */
  let lo = 0;
  let hi = n - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (s[mid] <= along) lo = mid;
    else hi = mid - 1;
  }
  const a = pts[lo];
  const b = pts[(lo + 1) % pts.length];
  const seg = s[lo + 1] - s[lo];
  const f = seg > 0 ? (along - s[lo]) / seg : 0;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const plan = Math.hypot(dx, dy) || 1;
  const sign = back ? -1 : 1;
  out.x = a.x + dx * f;
  out.y = a.y + dy * f;
  out.z = (a.z ?? 0) + ((b.z ?? 0) - (a.z ?? 0)) * f;
  out.hx = (sign * dx) / plan;
  out.hy = (sign * dy) / plan;
  out.back = back;
  return out;
}

/* Where a placed vehicle is at mission time 0. */
export function startPose(terrain, vehicle, out = {}) {
  return routePose(terrain.roads[vehicle.road], vehicle.startDistance, out);
}

/* Shortest plan distance from a point to a road's centre line, metres. */
export function distanceToRoad(road, x, y) {
  const pts = road.points;
  const n = pts.length + (road.closed ? 1 : 0);
  let best = Infinity;
  for (let i = 1; i < n; i += 1) {
    const a = pts[i - 1];
    const b = pts[i % pts.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    let f = len2 > 0 ? ((x - a.x) * dx + (y - a.y) * dy) / len2 : 0;
    f = f < 0 ? 0 : f > 1 ? 1 : f;
    const d = Math.hypot(x - a.x - dx * f, y - a.y - dy * f);
    if (d < best) best = d;
  }
  return best;
}
