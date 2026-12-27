/*
 * horizon.js: where the artificial horizon line belongs on the picture, so
 * that it lies on the real horizon the camera sees. Pure math, tested in
 * tests/horizon.test.js.
 *
 * SIGNS (docs/interfaces.md, telemetry): roll + is right wing down, pitch +
 * is nose up, the camera is tilted up from the airframe by cameraTilt.
 *
 * World up, seen from the airframe (x forward, y left, z up), is
 *   ( sin p,  cos p sin r,  cos p cos r )
 * and the camera looks along (cos t, 0, sin t) of the airframe with its own
 * up at (-sin t, 0, cos t) and its right at (0, -1, 0). So world up in
 * camera axes (right, up, forward) is
 *   ux = -cos p sin r
 *   uy = -sin t sin p + cos t cos p cos r
 *   uz =  cos t sin p + sin t cos p cos r
 * The horizon is every direction at right angles to world up. Through a
 * straight lens of focal length f that is the line  x ux + y uy + f uz = 0.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { sceneToScreenRadius } from '../render/lens.js';

/*
 * horizonLine(roll, pitch, cameraTilt, fovRad, aspect, barrel, out) -> out
 *
 * fovRad is the vertical field of view; aspect the picture's width over
 * height; barrel the lens strength (0 for a straight lens).
 *
 * out, in picture units (origin at the centre, x right, y UP, 1 = half the
 * picture height):
 *   visible  false when the horizon is off the picture or the camera looks
 *            straight up or down
 *   x, y     the point of the line nearest the centre
 *   angle    radians, counter-clockwise from level as seen on the screen:
 *            positive when the right end is higher (right wing down)
 */
export function horizonLine(roll, pitch, cameraTilt, fovRad, aspect, barrel, out = {}) {
  const sp = Math.sin(pitch);
  const cp = Math.cos(pitch);
  const st = Math.sin(cameraTilt);
  const ct = Math.cos(cameraTilt);
  const ux = -cp * Math.sin(roll);
  const uy = -st * sp + ct * cp * Math.cos(roll);
  const uz = ct * sp + st * cp * Math.cos(roll);
  const m = Math.hypot(ux, uy);
  if (m < 1e-4) {
    out.visible = false;
    out.x = 0;
    out.y = 0;
    out.angle = 0;
    return out;
  }
  const f = 1 / Math.tan(fovRad / 2);
  /* Signed distance from the centre along the line's normal (ux, uy) / m.
   * The nearest point lies on a radius, and the lens only moves points
   * along their radius, so the line keeps its direction there. */
  const d = sceneToScreenRadius((-f * uz) / m, barrel, aspect);
  out.x = (ux / m) * d;
  out.y = (uy / m) * d;
  out.angle = Math.atan2(-ux, uy);
  out.visible = Math.abs(out.y) <= 1 && Math.abs(out.x) <= aspect;
  return out;
}
