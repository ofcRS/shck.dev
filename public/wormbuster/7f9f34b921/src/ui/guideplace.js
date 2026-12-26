/*
 * guideplace.js: where the arrow, the brackets and the circle belong on the
 * picture. Pure numbers, no DOM, so it runs under `bun test`
 * (tests/osd.test.js); src/ui/guide.js draws what this decides.
 *
 * Everything is in CSS pixels of the window, x right and y DOWN. A projected
 * point is { x, y, visible, behind }: behind the camera, x and y mean
 * nothing; visible is in front of it and inside the picture.
 *
 *   ndcToWindow(nx, ny, behind, rect, barrel, out) -> projected point
 *        nx, ny: -1..1 from a straight camera, y up (Three.js project())
 *   placeArrow(point, bearing, rect, cell, out) -> { x, y, angle, over }
 *        over: he is well in the picture and the arrow hangs above him, pointing
 *        down. Otherwise it lies at the edge he is beyond and points out.
 *        bearing, radians, + to the left, only says which side to turn to
 *        when he is behind. angle: radians clockwise from pointing right
 *   bracketBox(foot, head, spread, cell, out) -> { ok, x, y, width, height }
 *        the brackets' outline from his projected foot and head
 *   groundPoint(pos, heading, bearing, distance, ground) -> { x, y, z }
 *        where a bearing and a distance end, physics frame
 *   metresLabel(distance) -> '90M'
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { sceneToScreenRadius } from '../render/lens.js';

/* The edges the arrow keeps to, in character cells from the picture's edge:
 * inside the numbers in the corners and clear of the warnings above and the
 * warhead below. */
const SIDE = 1.2;
const TOP = 5.4;
const BOTTOM = 4.4;
/* At the sides it also stays under the mode and above the pack voltage, by
 * more than half its own height. */
const SIDE_TOP = 9.8;
const SIDE_BOTTOM = 5.7;
/* How far above him its point stops, cells. */
const LIFT = 0.3;
/* Brackets: air around him, and the least size worth drawing, cells. */
const AIR = 0.35;
const LEAST = 0.9;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function ndcToWindow(nx, ny, behind, rect, barrel, out = {}) {
  const aspect = rect.width / rect.height;
  const half = rect.height / 2;
  const px = nx * aspect;
  const r = Math.hypot(px, ny);
  const k = r > 1e-6 ? sceneToScreenRadius(r, barrel, aspect) / r : 0;
  out.x = rect.x + rect.width / 2 + px * k * half;
  out.y = rect.y + half - ny * k * half;
  out.behind = behind;
  out.visible = !behind && out.x >= rect.x && out.x <= rect.x + rect.width && out.y >= rect.y && out.y <= rect.y + rect.height;
  return out;
}

export function placeArrow(point, bearing, rect, cell, out = {}) {
  const left = rect.x + SIDE * cell.cellW;
  const right = rect.x + rect.width - SIDE * cell.cellW;
  const top = rect.y + TOP * cell.cellH;
  const bottom = rect.y + rect.height - BOTTOM * cell.cellH;
  /* At the very side half of it would hang out of the picture. */
  if (point.visible && !point.behind && point.x >= left && point.x <= right) {
    out.over = true;
    out.x = point.x;
    out.y = Math.max(rect.y + 2 * cell.cellH, point.y - LIFT * cell.cellH);
    out.angle = Math.PI / 2;
    return out;
  }
  out.over = false;
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  /* Behind him there is no picture to point into: turn to the nearer side. */
  let dx = point.behind ? (bearing > 0 ? -1 : 1) : point.x - cx;
  const dy = point.behind ? 0 : point.y - cy;
  if (dx === 0 && dy === 0) dx = 1;
  const kx = dx === 0 ? Infinity : (dx > 0 ? right - cx : left - cx) / dx;
  const ky = dy === 0 ? Infinity : (dy > 0 ? bottom - cy : top - cy) / dy;
  const sideways = kx <= ky;
  const k = Math.min(kx, ky);
  out.x = cx + dx * k;
  out.y = cy + dy * k;
  if (sideways) {
    /* Level with the ground, which lies low in the picture, and flat: an
     * arrow to the left has to say left. */
    out.y = clamp(out.y, rect.y + SIDE_TOP * cell.cellH, rect.y + rect.height - SIDE_BOTTOM * cell.cellH);
    out.angle = dx > 0 ? 0 : Math.PI;
  } else {
    out.angle = dy > 0 ? Math.PI / 2 : -Math.PI / 2;
  }
  return out;
}

export function bracketBox(foot, head, spread, cell, out = {}) {
  out.ok = !foot.behind && !head.behind && (foot.visible || head.visible);
  if (!out.ok) return out;
  const tall = Math.hypot(foot.x - head.x, foot.y - head.y);
  const least = LEAST * cell.cellH;
  const air = AIR * cell.cellH;
  out.height = Math.max(least, tall) + 2 * air;
  out.width = Math.max(least, tall * spread) + 2 * air;
  out.x = (foot.x + head.x) / 2 - out.width / 2;
  out.y = (foot.y + head.y) / 2 - out.height / 2;
  return out;
}

export function groundPoint(pos, heading, bearing, distance, ground) {
  const a = heading + bearing;
  const x = pos.x + Math.cos(a) * distance;
  const y = pos.y + Math.sin(a) * distance;
  return { x, y, z: ground ? ground(x, y) : 0 };
}

/* Fives above a hundred: the last figure would only flicker. */
export function metresLabel(distance) {
  const d = Math.max(0, distance);
  if (d >= 1000) return `${(d / 1000).toFixed(1)}KM`;
  return `${d >= 100 ? Math.round(d / 5) * 5 : Math.round(d)}M`;
}
