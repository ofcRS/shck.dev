/*
 * heights.js: the bare hills, before roads, trenches and craters are cut
 * into them (carve.js does that). Three octaves of value noise: about 15 m
 * of relief, slopes of a few percent.
 *
 * Outside the map the hills run out: the height at the nearest point of the
 * map edge, fading in a straight line to the mean over APRON metres, then
 * level for ever. So heightAt is defined and continuous everywhere, and the
 * drawn apron (src/render/groundmesh.js) can match it exactly with long
 * strips.
 *
 *   levelHills(hills, { x, y, flat, ease }) -> the same hills, but level round
 *       one point: to flat metres from it at the height it has there, and back
 *       to their own shape at ease
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { deriveSeed } from '../util/rng.js';
import { valueNoise } from './noise.js';

/* Width of the fade to level ground outside the map, metres. */
export const APRON = 400;
/* The level the land settles to beyond the apron: the middle of the range. */
export const MEAN_HEIGHT = 7.5;

/* createHills(seed, size) -> hills(x, y), metres. Allocates nothing. */
export function createHills(seed, size) {
  const s1 = deriveSeed(seed, 'hills-1');
  const s2 = deriveSeed(seed, 'hills-2');
  const s3 = deriveSeed(seed, 'hills-3');
  const half = size / 2;
  return function hills(x, y) {
    const cx = x < -half ? -half : x > half ? half : x;
    const cy = y < -half ? -half : y > half ? half : y;
    const h = 10 * valueNoise(s1, cx / 1000, cy / 1000)
      + 4 * valueNoise(s2, cx / 370, cy / 370)
      + valueNoise(s3, cx / 127, cy / 127);
    if (cx === x && cy === y) return h;
    const dx = x - cx;
    const dy = y - cy;
    const fade = 1 - Math.sqrt(dx * dx + dy * dy) / APRON;
    return fade <= 0 ? MEAN_HEIGHT : MEAN_HEIGHT + (h - MEAN_HEIGHT) * fade;
  };
}

export function levelHills(hills, { x, y, flat, ease }) {
  const z = hills(x, y);
  return function levelled(px, py) {
    const dx = px - x;
    const dy = py - y;
    const d2 = dx * dx + dy * dy;
    if (d2 <= flat * flat) return z;
    const h = hills(px, py);
    if (!(d2 < ease * ease)) return h;
    const t = (Math.sqrt(d2) - flat) / (ease - flat);
    return z + t * t * (3 - 2 * t) * (h - z);
  };
}
