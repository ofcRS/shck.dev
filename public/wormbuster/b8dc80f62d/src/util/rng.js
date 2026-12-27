/*
 * rng.js: the seeded random number generator every generated thing uses.
 * No Math.random() in src/world, src/targets or src/mission; use this.
 *
 * Integer arithmetic only (Math.imul, shifts), so a seed gives the same
 * stream in every engine.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/* FNV-1a over a string, to 32 bits. Mixes labels into seeds. */
export function hashString(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/* One avalanche round (murmur3 finaliser), so near seeds give far streams. */
function mix32(h) {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/* Any number or string as a 32-bit seed. */
export function toSeed(seed) {
  if (typeof seed === 'string') return hashString(seed);
  return mix32(Math.floor(Number(seed) || 0) >>> 0);
}

/*
 * The seed of an independent sub-stream: the same (seed, label) always gives
 * the same stream, and different labels do not correlate. Derived from the
 * seed, not from generator state, so adding a draw to one stream never
 * shifts another.
 */
export function deriveSeed(seed, label) {
  return mix32((toSeed(seed) ^ hashString(String(label))) >>> 0);
}

/*
 * createRng(seed, label?): a mulberry32 generator.
 *   next()          uint32
 *   float()         [0, 1)
 *   range(lo, hi)   [lo, hi)
 *   int(lo, hi)     integer in [lo, hi], both ends included
 *   chance(p)       true with probability p
 *   pick(array)     one element
 *   sign()          -1 or +1
 *   fork(label)     an independent generator for a sub-task
 */
export function createRng(seed, label) {
  const base = label === undefined ? toSeed(seed) : deriveSeed(seed, label);
  let a = base;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };
  const float = () => next() / 4294967296;
  return {
    seed: base,
    next,
    float,
    range: (lo, hi) => lo + (hi - lo) * float(),
    int: (lo, hi) => lo + Math.floor(float() * (hi - lo + 1)),
    chance: (p) => float() < p,
    pick: (array) => array[Math.floor(float() * array.length)],
    sign: () => (next() & 1 ? 1 : -1),
    fork: (name) => createRng(deriveSeed(base, name)),
  };
}
