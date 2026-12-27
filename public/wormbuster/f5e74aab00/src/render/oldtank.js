/*
 * oldtank.js: a light tank of the thirties, three and a half metres long,
 * riveted, and polished every morning by somebody whose job that is: green
 * enamel, whitewashed rims, lamps like saucers. No text and no markings.
 *
 *   buildOldTank(body, vehicle, wrecked, turret, wheels) -> { geometry, pitch }
 *       fills the kits body and turret (its origin on the ring) and the list
 *       wheels of vehiclemodels.js, and returns both tracks as one geometry
 *       with the attribute aNext: from each link to the place of the next, a
 *       pitch further on
 *
 * Vehicle frame: along (+ nose), across (+ left), up (from the road).
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { VEHICLE_LAYOUT } from '../targets/layout.js';
import { createKit } from './meshkit.js';

const GREEN = 0x676b34;
const SHADE = 0x54582c;
const RIVET = 0x7d8148;
const WHITE = 0xb9bab2;
const TRACK = 0x3a3a38;
const STEEL = 0x54534f;
const BLACK = 0x101110;
const GLASS = 0xd9d3bc;
const BRASS = 0x9b8246;

const LINKS = 40;
const TREAD = [0.6, 0.875];
/* What the track runs round: along, up, radius. */
const ROUND = [[1.36, 0.5, 0.25], [1.0, 0.22, 0.19], [-1.0, 0.22, 0.19], [-1.42, 0.46, 0.24]];

const place = ([a, c, u]) => [-c, u, -a];
const rod = (k, paint, from, to, radius, sides = 8, end) => k.tube(place(from), place(to), radius, paint, { sides, end });
function box(k, paint, along, across, up, turn) {
  k.box([across[1] - across[0], up[1] - up[0], along[1] - along[0]], paint, {
    at: [-(across[0] + across[1]) / 2, (up[0] + up[1]) / 2, -(along[0] + along[1]) / 2], turn,
  });
}

/* A slab with its corners given as [along, up], from one across to another. */
function plate(k, paint, points, [c0, c1]) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([a, u]) => new THREE.Vector2(a, u))), { depth: c1 - c0, bevelEnabled: false });
  k.add(g.translate(0, 0, -c1).rotateY(Math.PI / 2), paint);
}

function rivets(k, from, to, count, size = 0.014) {
  for (let i = 0; i < count; i += 1) {
    const t = count > 1 ? i / (count - 1) : 0.5;
    k.add(new THREE.SphereGeometry(size, 5, 3), RIVET, { at: place(from.map((v, n) => v + (to[n] - v) * t)) });
  }
}

/* The way of the track, once round, as [along, up]: pulled tight round the
 * wheels, in so many equal steps, the lowest ones going backwards. */
function trackWay(steps) {
  const points = [];
  for (const [a, u, r] of ROUND) for (let i = 0; i < 24; i += 1) points.push([a + r * Math.cos((i * Math.PI) / 12), u + r * Math.sin((i * Math.PI) / 12)]);
  points.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const cross = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  const chain = (list) => list.reduce((out, p) => {
    while (out.length > 1 && cross(out.at(-2), out.at(-1), p) <= 0) out.pop();
    out.push(p);
    return out;
  }, []).slice(0, -1);
  const hull = [...chain(points), ...chain([...points].reverse())].reverse();
  const at = [0];
  hull.forEach((p, i) => at.push(at[i] + Math.hypot(hull[(i + 1) % hull.length][0] - p[0], hull[(i + 1) % hull.length][1] - p[1])));
  const pitch = at.at(-1) / steps;
  return { pitch, way: Array.from({ length: steps }, (_, n) => {
    const i = at.findIndex((d) => d > n * pitch) - 1;
    const [p, q] = [hull[i], hull[(i + 1) % hull.length]];
    const t = (n * pitch - at[i]) / (at[i + 1] - at[i]);
    return { a: p[0] + (q[0] - p[0]) * t, u: p[1] + (q[1] - p[1]) * t, turn: Math.atan2(q[1] - p[1], q[0] - p[0]) };
  }) };
}

function tracks(wrecked) {
  const { pitch, way } = trackWay(LINKS);
  const sides = wrecked ? [-1] : [1, -1];
  const k = createKit();
  const each = [];
  const middle = (TREAD[0] + TREAD[1]) / 2;
  for (const s of sides) {
    for (const { a, u, turn } of way) {
      const before = k.count;
      k.box([TREAD[1] - TREAD[0], 0.03, pitch * 0.8], TRACK, { at: place([a, s * middle, u + 0.0]), turn: [turn, 0, 0] });
      k.box([TREAD[1] - TREAD[0] + 0.012, 0.055, 0.024], STEEL, { at: place([a, s * middle, u]), turn: [turn, 0, 0] });
      each.push(k.count - before);
    }
  }
  const geometry = k.build();
  const at = geometry.attributes.position.array;
  const next = new Float32Array(at.length);
  const link = each[0] * 3;
  sides.forEach((_, side) => {
    for (let i = 0; i < LINKS; i += 1) {
      const own = (side * LINKS + i) * link;
      const other = (side * LINKS + ((i + 1) % LINKS)) * link;
      for (let j = 0; j < link; j += 1) next[own + j] = at[other + j] - at[own + j];
    }
  });
  geometry.setAttribute('aNext', new THREE.BufferAttribute(next, 3));
  return { geometry, pitch };
}

const disc = (k, a, s, u, radius, paint, c0, c1) => rod(k, paint, [a, s * c0, u], [a, s * c1, u], radius, 18);

export function buildOldTank(k, v, wrecked, t, wheels) {
  const lay = VEHICLE_LAYOUT.oldtank;
  const deck = lay.deck;

  for (const s of [1, -1]) {
    const inner = s > 0 ? [0.56, 0.62] : [-0.62, -0.56];
    /* A frame for the wheels to hang on, the big ones at the ends. */
    plate(k, SHADE, [[1.2, 0.36], [-1.25, 0.32], [-1.3, 0.52], [1.25, 0.56]], inner);
    for (const [a, u, r] of [ROUND[0], ROUND[3]]) {
      disc(k, a, s, u, r - 0.03, SHADE, 0.62, 0.84);
      disc(k, a, s, u, r - 0.06, WHITE, 0.62, 0.852);
      disc(k, a, s, u, r - 0.1, GREEN, 0.62, 0.86);
      disc(k, a, s, u, 0.05, BRASS, 0.62, 0.885);
    }
    for (let i = 0; i < 4; i += 1) {
      const wheel = createKit();
      const radius = 0.205;
      const face = (r, paint, c0, c1) => wheel.tube([-s * c0, 0, 0], [-s * c1, 0, 0], r, paint, { sides: 16 });
      if (!wrecked) face(radius - 0.02, BLACK, 0.63, 0.83);
      face(radius - 0.05, WHITE, 0.63, 0.842);
      face(radius - 0.085, GREEN, 0.63, 0.85);
      for (let j = 0; j < 5; j += 1) {
        const a = (j * 2 * Math.PI) / 5;
        wheel.tube([-s * 0.84, 0.075 * Math.cos(a), 0.075 * Math.sin(a)], [-s * 0.862, 0.075 * Math.cos(a), 0.075 * Math.sin(a)], 0.013, STEEL, { sides: 5 });
      }
      wheels.push({ kit: wheel, along: 0.72 - i * 0.48, radius });
      if (i < 3) disc(k, 0.7 - i * 0.7, s, 0.72, 0.05, SHADE, 0.62, 0.82);
    }
    /* A mudguard, rolled down in front as on a good car. */
    const guard = s > 0 ? [0.56, 0.9] : [-0.9, -0.56];
    box(k, GREEN, [-1.62, 1.24], guard, [0.8, 0.825]);
    const curl = (r) => Array.from({ length: 7 }, (_, i) => [1.24 + r * Math.sin(i * 0.225), 0.5 + r * Math.cos(i * 0.225)]);
    plate(k, GREEN, [...curl(0.325), ...curl(0.3).reverse()], guard);
    rivets(k, [1.2, s * 0.6, 0.827], [-1.55, s * 0.6, 0.827], 14, 0.011);
    /* The lamps. */
    if (!wrecked) {
      rod(k, SHADE, [1.17, s * 0.7, 0.82], [1.17, s * 0.7, 0.92], 0.018, 6);
      rod(k, GREEN, [1.05, s * 0.7, 0.97], [1.2, s * 0.7, 0.97], 0.06, 14, 0.105);
      rod(k, BRASS, [1.2, s * 0.7, 0.97], [1.215, s * 0.7, 0.97], 0.108, 16);
      rod(k, GLASS, [1.212, s * 0.7, 0.97], [1.226, s * 0.7, 0.97], 0.09, 16, 0.07);
    }
    rod(k, STEEL, [1.6, s * 0.4, 0.42], [1.7, s * 0.4, 0.36], 0.024, 6);
    rod(k, STEEL, [1.69, s * 0.45, 0.35], [1.69, s * 0.35, 0.35], 0.02, 6);
  }

  /* The hull: a box between the tracks, and a sloping one on it. */
  plate(k, GREEN, [[-1.55, 0.36], [-1.45, 0.32], [1.35, 0.32], [1.6, 0.44], [1.6, 0.68], [1.02, 0.86], [-1.6, 0.86]], [-0.56, 0.56]);
  plate(k, GREEN, [[-1.6, 0.8], [1.12, 0.8], [0.74, deck], [-0.72, deck], [-1.62, 0.9]], [-0.55, 0.55]);
  rivets(k, [1.606, 0.5, 0.64], [1.606, -0.5, 0.64], 9);
  rivets(k, [1.606, 0.5, 0.47], [1.606, -0.5, 0.47], 9);
  rivets(k, [1.1, 0.5, 0.838], [0.78, 0.5, 0.96], 4);
  rivets(k, [1.1, -0.5, 0.838], [0.78, -0.5, 0.96], 4);
  for (const s of [1, -1]) rivets(k, [0.7, s * 0.553, deck - 0.035], [-0.7, s * 0.553, deck - 0.035], 10);
  /* The driver's flap, its hinges and its slit. */
  k.box([0.42, 0.02, 0.2], SHADE, { at: [0, 0.915, -0.95], turn: [-0.47, 0, 0] });
  k.box([0.24, 0.012, 0.018], BLACK, { at: [0, 0.94, -0.92], turn: [-0.47, 0, 0] });
  /* Louvres over the engine, and a silencer that shines. */
  for (let i = 0; i < 7; i += 1) k.box([0.74, 0.018, 0.05], i % 2 ? SHADE : BLACK, { at: [0, 0.99 - 0.0145 * (i + 1) * 1.15, 0.8 + i * 0.105], turn: [0.13, 0, 0] });
  if (!wrecked) {
    rod(k, STEEL, [-0.75, -0.72, 0.9], [-1.45, -0.72, 0.9], 0.055, 12);
    rod(k, BRASS, [-1.45, -0.72, 0.9], [-1.72, -0.72, 0.94], 0.022, 8);
    /* A spade and a towing rope, each in its place. */
    box(k, GREEN, [-1.4, -0.8], [0.64, 0.84], [0.825, 0.98]);
    rod(k, 0x7b5f3a, [0.55, 0.78, 0.845], [-0.55, 0.78, 0.845], 0.016, 6);
  }
  rivets(k, [-1.606, 0.5, 0.8], [-1.606, -0.5, 0.8], 9);

  /* The turret: a riveted drum with ten sides, and a hat on it. */
  const r = lay.turretRadius;
  const high = 0.36;
  t.add(new THREE.CylinderGeometry(r * 0.88, r, high, 10, 1), GREEN, { at: [0, high / 2, 0], flat: true });
  t.add(new THREE.CylinderGeometry(r * 1.03, r * 1.03, 0.025, 20), SHADE, { at: [0, 0.012, 0] });
  for (let i = 0; i < 20; i += 1) {
    const a = (i * Math.PI) / 10;
    for (const [u, out] of [[0.05, 0.955], [high - 0.03, 0.865]]) t.add(new THREE.SphereGeometry(0.013, 5, 3), RIVET, { at: [r * out * Math.sin(a), u, r * out * Math.cos(a)] });
  }
  if (!wrecked) {
    t.loft([
      { y: high - 0.01, w: 0.21, d: 0.21, z: 0.06 }, { y: high + 0.13, w: 0.2, d: 0.2, z: 0.06 }, { y: high + 0.14, w: 0.27, d: 0.27, z: 0.06 }, { y: high + 0.16, w: 0.272, d: 0.272, z: 0.06 },
      { y: high + 0.225, w: 0.2, d: 0.2, z: 0.06 }, { y: high + 0.27, w: 0.09, d: 0.09, z: 0.06 }, { y: high + 0.28, w: 0.02, d: 0.02, z: 0.06 },
    ], GREEN, { sides: 20 });
  }
  k.box([0.02, 0.02, 0.02], GREEN, { at: [0, deck - 0.02, 0] });
  /* The gun: as long as a forearm, and brass at the end of it. */
  t.box([0.3, 0.22, 0.05], SHADE, { at: [0, 0.17, -r * 0.93], turn: [0.13, 0, 0] });
  rod(t, STEEL, [r * 0.9, 0, 0.18], [r + 0.16, 0, 0.185], 0.058, 12);
  rod(t, GREEN, [r + 0.1, 0, 0.183], [r + 0.5, 0, 0.192], 0.038, 12);
  rod(t, BRASS, [r + 0.48, 0, 0.192], [r + 0.53, 0, 0.193], 0.046, 12);
  rod(t, BLACK, [r + 0.528, 0, 0.193], [r + 0.534, 0, 0.193], 0.026, 10);
  if (!wrecked) rod(t, STEEL, [r * 0.8, -0.24, 0.17], [r + 0.13, -0.27, 0.175], 0.017, 8);
  return tracks(wrecked);
}
