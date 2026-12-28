/*
 * layout.js: the plan of the map before anything is built on it.
 *
 * The land is laid out on a loose grid, as steppe farmland is: field
 * boundaries run along grid lines, roads follow some of those lines, and
 * villages sit on the roads. Everything is planned in straight "grid space"
 * (u, v) and then bent by a smooth warp into map space (x, y), so no
 * boundary is ruler-straight and everything still fits together.
 *
 * Houses are axis-aligned boxes in the physics, so the warp is switched off
 * around each village: its streets come out straight and square to the axes.
 *
 *   createLayout(seed, size) -> {
 *     size,
 *     U, V,            grid line positions along u and v, map edge to map edge
 *     specs,           roads as straight grid-space runs:
 *                      { kind, width, a: {u, v}, b: {u, v}, grid }
 *     villages,        { u, v, axis, span, road, streets: [road index], rects }
 *     warp(u, v, out)  grid space -> map space, writes out.x, out.y
 *     rect(u0, v0, u1, v1)   a grid-space rectangle as a map-space polygon
 *     inVillage(u, v, margin)
 *     roadOnEdge(axis, fixed, lo, hi)   road index along that grid edge, or -1
 *   }
 *
 * u maps to x (north), v to y (west). axis 'u' means "runs along u".
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { createRng, deriveSeed } from '../util/rng.js';
import { valueNoise } from './noise.js';
import { smoothstep } from './geometry.js';

/* Through-roads stop this far short of the map edge. */
const ROAD_INSET = 20;
/* All roads together, grid-space metres. The physics holds 16384 road
 * points at one a metre; this leaves room for the warp's stretch. */
const ROAD_BUDGET = 12600;
const ROAD_WIDTH = { through: 6, road: 5, track: 4, street: 5 };
/* How far a village's yards reach from its street's centre line. */
const YARD_DEPTH = 46;

const WARP_BIG = 55;
const WARP_BIG_WAVE = 1300;
const WARP_SMALL = 14;
const WARP_SMALL_WAVE = 420;

/* Six or seven uneven strips across the map: fields 430 to 800 m wide. */
function gridLines(rng, size) {
  const n = rng.int(6, 7);
  const weights = [];
  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    weights.push(rng.range(0.78, 1.3));
    sum += weights[i];
  }
  const lines = [-size / 2];
  let acc = 0;
  for (let i = 0; i < n - 1; i += 1) {
    acc += weights[i];
    lines.push(Math.round(-size / 2 + (size * acc) / sum));
  }
  lines.push(size / 2);
  return lines;
}

const mid = (a, b, t) => a + (b - a) * t;

export function createLayout(seed, size) {
  const rng = createRng(seed, 'layout');
  const half = size / 2;
  const end = half - ROAD_INSET;
  const U = gridLines(rng, size);
  const V = gridLines(rng, size);
  const nu = U.length - 1;
  const nv = V.length - 1;

  const specs = [];
  let budget = ROAD_BUDGET;
  const addRoad = (kind, a, b) => {
    specs.push({ kind, width: ROAD_WIDTH[kind], a, b, grid: kind !== 'street' });
    budget -= Math.abs(b.u - a.u) + Math.abs(b.v - a.v);
    return specs.length - 1;
  };

  /* Road 0 and road 1 cross the whole map, one each way. Road 2 runs
   * parallel to road 0 two fields away, from the far map edge to road 1
   * (2 km or more). Road 3 is a track joining roads 0 and 2. */
  const ja = rng.int(2, nv - 2);
  const ib = rng.int(2, nu - 2);
  const jc = rng.pick([ja - 2, ja + 2].filter((j) => j >= 1 && j <= nv - 1));
  const fromLow = U[ib] >= 0;
  const kd = fromLow ? rng.int(1, ib - 1) : rng.int(ib + 1, nu - 1);
  addRoad('through', { u: -end, v: V[ja] }, { u: end, v: V[ja] });
  addRoad('through', { u: U[ib], v: -end }, { u: U[ib], v: end });
  addRoad('road', { u: fromLow ? -end : end, v: V[jc] }, { u: U[ib], v: V[jc] });
  addRoad('track', { u: U[kd], v: V[ja] }, { u: U[kd], v: V[jc] });

  /* Village sites: the middle of a field edge on one of the three roads,
   * well inside the map. `cross` is the grid line array the side streets
   * run towards, `line` the index of the road's own line in it. */
  const sites = [];
  const addSite = (road, axis, u, v, cross, line) => {
    if (Math.abs(u) <= half - 450 && Math.abs(v) <= half - 450) sites.push({ road, axis, u, v, cross, line });
  };
  for (let i = 1; i <= nu - 2; i += 1) addSite(0, 'u', mid(U[i], U[i + 1], rng.range(0.42, 0.58)), V[ja], V, ja);
  for (let j = 1; j <= nv - 2; j += 1) addSite(1, 'v', U[ib], mid(V[j], V[j + 1], rng.range(0.42, 0.58)), U, ib);
  for (let i = fromLow ? 1 : ib; i <= (fromLow ? ib - 1 : nu - 2); i += 1) {
    addSite(2, 'u', mid(U[i], U[i + 1], rng.range(0.42, 0.58)), V[jc], V, jc);
  }

  function makeVillage(site) {
    const village = { u: site.u, v: site.v, axis: site.axis, span: rng.range(230, 330), road: site.road, streets: [], rects: [] };
    const alongU = site.axis === 'u';
    const s = village.span / 2 + 12;
    village.rects.push(alongU
      ? { u0: site.u - s, u1: site.u + s, v0: site.v - YARD_DEPTH, v1: site.v + YARD_DEPTH }
      : { u0: site.u - YARD_DEPTH, u1: site.u + YARD_DEPTH, v0: site.v - s, v1: site.v + s });
    /* A side street leaves the main road square, towards the next grid
     * line, and stops well short of it. */
    const street = (at, side, wanted) => {
      const here = site.cross[site.line];
      const next = site.cross[site.line + side];
      const length = Math.min(wanted, Math.abs(next - here) - 80);
      if (length < 120 || length > budget || specs.length >= 14) return;
      const a = alongU ? { u: site.u + at, v: site.v } : { u: site.u, v: site.v + at };
      const b = alongU ? { u: a.u, v: a.v + side * length } : { u: a.u + side * length, v: a.v };
      village.streets.push(addRoad('street', a, b));
      village.rects.push({
        u0: Math.min(a.u, b.u) - (alongU ? YARD_DEPTH : 0), u1: Math.max(a.u, b.u) + (alongU ? YARD_DEPTH : 12),
        v0: Math.min(a.v, b.v) - (alongU ? 0 : YARD_DEPTH), v1: Math.max(a.v, b.v) + (alongU ? 12 : YARD_DEPTH),
      });
    };
    const side = rng.sign();
    const at = rng.range(-40, 40);
    const first = rng.range(190, 270);
    const second = rng.range(150, 230);
    const shift = rng.sign() * rng.range(70, 110);
    street(at, side, first);
    if (rng.chance(0.5)) street(at + shift, -side, second);
    return village;
  }

  const villages = [];
  const firstSite = rng.pick(sites.filter((s) => s.road === 0));
  const far = sites.filter((s) => {
    const du = s.u - firstSite.u;
    const dv = s.v - firstSite.v;
    return du * du + dv * dv >= 900 * 900;
  });
  const wantSecond = rng.chance(0.8);
  const secondSite = far.length > 0 ? rng.pick(far) : null;
  villages.push(makeVillage(firstSite));
  if (wantSecond && secondSite) villages.push(makeVillage(secondSite));

  const w1 = deriveSeed(seed, 'warp-x1');
  const w2 = deriveSeed(seed, 'warp-x2');
  const w3 = deriveSeed(seed, 'warp-y1');
  const w4 = deriveSeed(seed, 'warp-y2');

  /* Zero at the map edge (so the map stays a square) and around villages
   * (so their streets stay straight); smooth in between. */
  function warp(u, v, out) {
    let k = smoothstep(0, 160, half - Math.abs(u)) * smoothstep(0, 160, half - Math.abs(v));
    for (const village of villages) {
      const du = u - village.u;
      const dv = v - village.v;
      k *= smoothstep(300, 700, Math.sqrt(du * du + dv * dv));
    }
    out.x = u + k * (WARP_BIG * (2 * valueNoise(w1, u / WARP_BIG_WAVE, v / WARP_BIG_WAVE) - 1)
      + WARP_SMALL * (2 * valueNoise(w2, u / WARP_SMALL_WAVE, v / WARP_SMALL_WAVE) - 1));
    out.y = v + k * (WARP_BIG * (2 * valueNoise(w3, u / WARP_BIG_WAVE, v / WARP_BIG_WAVE) - 1)
      + WARP_SMALL * (2 * valueNoise(w4, u / WARP_SMALL_WAVE, v / WARP_SMALL_WAVE) - 1));
    return out;
  }

  /* The outline of a grid-space rectangle, a point every 40 m or closer so
   * the warp's curve shows, counter-clockwise seen from above. */
  function rect(u0, v0, u1, v1) {
    const polygon = [];
    const side = (ua, va, ub, vb) => {
      const pieces = Math.max(1, Math.ceil((Math.abs(ub - ua) + Math.abs(vb - va)) / 40));
      for (let i = 0; i < pieces; i += 1) {
        polygon.push(warp(mid(ua, ub, i / pieces), mid(va, vb, i / pieces), { x: 0, y: 0 }));
      }
    };
    side(u0, v0, u1, v0);
    side(u1, v0, u1, v1);
    side(u1, v1, u0, v1);
    side(u0, v1, u0, v0);
    return polygon;
  }

  function inVillage(u, v, margin = 0) {
    for (const village of villages) {
      for (const r of village.rects) {
        if (u > r.u0 - margin && u < r.u1 + margin && v > r.v0 - margin && v < r.v1 + margin) return true;
      }
    }
    return false;
  }

  function roadOnEdge(axis, fixed, lo, hi) {
    const centre = (lo + hi) / 2;
    for (let i = 0; i < specs.length; i += 1) {
      const s = specs[i];
      if (!s.grid) continue;
      const alongU = s.a.v === s.b.v;
      if (alongU !== (axis === 'u')) continue;
      if ((alongU ? s.a.v : s.a.u) !== fixed) continue;
      const from = alongU ? s.a.u : s.a.v;
      const to = alongU ? s.b.u : s.b.v;
      if (centre > Math.min(from, to) && centre < Math.max(from, to)) return i;
    }
    return -1;
  }

  return { size, U, V, specs, villages, warp, rect, inVillage, roadOnEdge };
}
