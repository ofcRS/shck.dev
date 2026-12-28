/*
 * sight.js: what is in the picture and what is behind something. The guide
 * asks both, and the lock may not fly at a man through a house. Pure, in the
 * physics frame.
 *
 *   sightLine(terrain, from, to, { crowns }) -> bool
 *       nothing solid between two points { x, y, z }. The ground, houses and
 *       trees count. A tree is what the drone would strike, as wide as its
 *       crown; with crowns false only its trunk hides anything, because
 *       these are bare winter trees and one sees through them. A house that
 *       is thin (src/world/town.js) is a post, and hides nothing.
 *   lookAt(telemetry, point) -> { x, y, ahead }
 *       where the point is in the picture: x to the right and y up from the
 *       middle, 1 = half the picture's height, as a straight lens has it
 *       (src/render/lens.js bends it). ahead is metres in front of the lens;
 *       not above 0, it is behind and x, y mean nothing
 *   inFrame(telemetry, point) -> bool
 *       inside a 4:3 picture, whatever the window's shape
 *
 * telemetry: pos, roll, pitch, heading, cameraTilt (docs/interfaces.md).
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { CAMERA_FOV_DEG } from '../config/flight.js';
import { navFor } from './nav.js';

/* The thickest trunk worth hiding behind, half of it, metres. */
const TRUNK = 0.35;
/* The ground is asked this often along the line, and a grass blade's worth
 * of it is forgiven. */
const GROUND_STEP = 4;
const GROUND_SLACK = 0.25;
/* Trees are looked up in circles along the line, this far apart; no crown
 * is wider than WIDEST. */
const TREE_STEP = 14;
const WIDEST = 3.4;

const HALF_HEIGHT = Math.tan((CAMERA_FOV_DEG * Math.PI) / 360);
const ASPECT = 4 / 3;
/* What is this near the edge is not in the picture yet. */
const EDGE = 0.96;

/* The part 0..1 of the line inside a box, as whether there is any. */
function throughBox(from, to, h) {
  let t0 = 0;
  let t1 = 1;
  for (const [a, b, lo, hi] of [
    [from.x, to.x, h.x - h.sx / 2, h.x + h.sx / 2],
    [from.y, to.y, h.y - h.sy / 2, h.y + h.sy / 2],
    [from.z, to.z, h.z + (h.base ?? -2), h.z + h.height],
  ]) {
    const d = b - a;
    if (Math.abs(d) < 1e-9) {
      if (a < lo || a > hi) return false;
      continue;
    }
    const near = (lo - a) / d;
    const far = (hi - a) / d;
    t0 = Math.max(t0, Math.min(near, far));
    t1 = Math.min(t1, Math.max(near, far));
    if (t0 >= t1) return false;
  }
  return true;
}

export function sightLine(terrain, from, to, { crowns = true } = {}) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const plan = Math.hypot(dx, dy);
  for (let s = GROUND_STEP; s < plan; s += GROUND_STEP) {
    const t = s / plan;
    if (terrain.heightAt(from.x + t * dx, from.y + t * dy) > from.z + t * dz + GROUND_SLACK) return false;
  }
  const [x0, x1, y0, y1] = [Math.min(from.x, to.x), Math.max(from.x, to.x), Math.min(from.y, to.y), Math.max(from.y, to.y)];
  for (const h of terrain.houses) {
    if (h.thin || h.x + h.sx / 2 < x0 || h.x - h.sx / 2 > x1 || h.y + h.sy / 2 < y0 || h.y - h.sy / 2 > y1) continue;
    if (throughBox(from, to, h)) return false;
  }

  let blocked = false;
  const inTheWay = (tree) => {
    if (blocked) return false;
    const t = plan > 1e-6 ? ((tree.x - from.x) * dx + (tree.y - from.y) * dy) / (plan * plan) : 0;
    if (t > 0 && t < 1) {
      const miss = Math.hypot(from.x + t * dx - tree.x, from.y + t * dy - tree.y);
      const over = from.z + t * dz > tree.z + tree.height;
      blocked = miss < (crowns ? tree.radius : TRUNK) && !over;
    }
    return false;
  };
  const nav = navFor(terrain);
  const pieces = Math.max(1, Math.ceil(plan / TREE_STEP));
  const reach = plan / pieces / 2 + WIDEST;
  for (let i = 0; i < pieces && !blocked; i += 1) {
    const t = (i + 0.5) / pieces;
    nav.nearestTree(from.x + t * dx, from.y + t * dy, reach, inTheWay);
  }
  return !blocked;
}

export function lookAt({ pos, roll = 0, pitch = 0, heading = 0, cameraTilt = 0 }, point) {
  const ch = Math.cos(heading);
  const sh = Math.sin(heading);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const dx = point.x - pos.x;
  const dy = point.y - pos.y;
  const dz = point.z - pos.z;
  /* Along the nose, to the left with the wings level, and up from both. */
  const nose = cp * ch * dx + cp * sh * dy + sp * dz;
  const level = -sh * dx + ch * dy;
  const lift = -sp * ch * dx - sp * sh * dy + cp * dz;
  /* Right wing down turns left upwards. */
  const left = Math.cos(roll) * level + Math.sin(roll) * lift;
  const up = Math.cos(roll) * lift - Math.sin(roll) * level;
  const ahead = Math.cos(cameraTilt) * nose + Math.sin(cameraTilt) * up;
  const above = Math.cos(cameraTilt) * up - Math.sin(cameraTilt) * nose;
  const k = 1 / (Math.max(1e-6, ahead) * HALF_HEIGHT);
  return { x: -left * k, y: above * k, ahead };
}

export function inFrame(telemetry, point) {
  const { x, y, ahead } = lookAt(telemetry, point);
  return ahead > 0 && Math.abs(x) < EDGE * ASPECT && Math.abs(y) < EDGE;
}
