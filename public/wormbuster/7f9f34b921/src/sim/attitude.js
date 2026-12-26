/*
 * attitude.js: angles for display from the body-to-world quaternion, and
 * where the camera looks. Display only: nothing here feeds the physics.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/*
 * Into out: roll (rad, + right wing down), pitch (rad, + nose up),
 * heading (rad, 0 = +x, counter-clockwise seen from above).
 * Body is x forward, y left, z up.
 */
export function eulerFromQuat(w, x, y, z, out) {
  /* Body forward and body left, in world axes. */
  const fx = 1 - 2 * (y * y + z * z);
  const fy = 2 * (x * y + w * z);
  const fz = 2 * (x * z - w * y);
  const lz = 2 * (y * z + w * x);
  const uz = 1 - 2 * (x * x + y * y);
  out.pitch = Math.asin(Math.max(-1, Math.min(1, fz)));
  out.roll = Math.atan2(lz, uz);
  out.heading = Math.atan2(fy, fx);
  return out;
}

/* A level quaternion [w, x, y, z] facing `yaw` radians from +x. */
export function quatFromYaw(yaw) {
  return [Math.cos(yaw / 2), 0, 0, Math.sin(yaw / 2)];
}

/*
 * Where the camera looks when the machine keeps itself level: tilt is the
 * player's setting, radians, for a drone at speed with its nose down. One that
 * hangs still would show three parts sky with that, so it looks lower, and
 * comes up as the speed (m/s) does. A camera set below that is left alone.
 */
const HOVER_LOWER = (12 * Math.PI) / 180;
const LOOK_SPEED = 10;

export function levelTilt(tilt, speed) {
  const k = Math.min(1, Math.max(0, speed / LOOK_SPEED));
  return Math.max(Math.min(tilt, 0), tilt - HOVER_LOWER * (1 - k * k * (3 - 2 * k)));
}
