/*
 * lens.js: the geometry of the picture: where it sits in the window and how
 * the wide lens bends it. Pure numbers, no Three.js, so the video shader
 * (src/render/videolook.js) and the horizon line (src/ui/horizon.js) share
 * one model and cannot drift apart.
 *
 * Picture coordinates used here: origin at the picture centre, x right, y
 * up, 1 unit = half the picture height. The right edge is at x = aspect.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/* Barrel distortion strength. 0 is a straight (rectilinear) picture. A cheap
 * 2.1 mm lens: the horizon bends as soon as it leaves the middle. */
export const BARREL = 0.2;

/* Shape of the picture when the player asks for the classic analog frame. */
export const LETTERBOX_ASPECT = 4 / 3;

/*
 * The rectangle of the window the picture fills, in the window's own units.
 * letterbox: the largest centred 4:3 rectangle; otherwise the whole window.
 */
export function pictureRect(width, height, letterbox) {
  if (!letterbox) return { x: 0, y: 0, width, height };
  const w = Math.min(width, height * LETTERBOX_ASPECT);
  const h = w / LETTERBOX_ASPECT;
  return { x: (width - w) / 2, y: (height - h) / 2, width: w, height: h };
}

/*
 * THE LENS MODEL. A point at radius s on the screen shows the scene point
 * that a straight lens would have put at radius
 *
 *   d = s * (1 + k s^2) / (1 + k c^2),     c^2 = 1 + aspect^2
 *
 * Dividing by the corner value keeps the corners fixed, so the rendered
 * frame is used edge to edge and the centre is magnified instead.
 */
export function cornerGain(k, aspect) {
  return 1 + k * (1 + aspect * aspect);
}

export function screenToSceneRadius(s, k, aspect) {
  return (s * (1 + k * s * s)) / cornerGain(k, aspect);
}

/* The inverse, by Newton's method: the function is monotonic for k >= 0. */
export function sceneToScreenRadius(d, k, aspect) {
  if (k <= 0) return d;
  const target = Math.abs(d) * cornerGain(k, aspect);
  let s = target;
  for (let i = 0; i < 8; i += 1) {
    s -= (s * (1 + k * s * s) - target) / (1 + 3 * k * s * s);
  }
  return d < 0 ? -s : s;
}
