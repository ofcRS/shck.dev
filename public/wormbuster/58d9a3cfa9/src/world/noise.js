/*
 * noise.js: seeded lattice noise for the map generator. Integer hashing and
 * plain arithmetic only (no Math.sin), so a seed gives the same bits in every
 * engine: the hills feed the physics ground plane.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/* A 32-bit hash of a lattice point. */
export function hash2(seed, ix, iy) {
  let h = seed ^ Math.imul(ix, 0x27d4eb2d) ^ Math.imul(iy, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}

/*
 * Value noise in [0, 1): lattice values one unit apart, joined with the
 * quintic fade, so the result and its first two derivatives are continuous.
 * Allocates nothing.
 */
export function valueNoise(seed, x, y) {
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  const ix = fx | 0;
  const iy = fy | 0;
  const tx = x - fx;
  const ty = y - fy;
  const sx = tx * tx * tx * (tx * (tx * 6 - 15) + 10);
  const sy = ty * ty * ty * (ty * (ty * 6 - 15) + 10);
  const a = hash2(seed, ix, iy);
  const b = hash2(seed, ix + 1, iy);
  const c = hash2(seed, ix, iy + 1);
  const d = hash2(seed, ix + 1, iy + 1);
  const top = a + (b - a) * sx;
  const bottom = c + (d - c) * sx;
  return (top + (bottom - top) * sy) / 4294967296;
}
