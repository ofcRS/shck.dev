/*
 * frame.js: the one and only conversion between the physics frame and the
 * Three.js frame. Nothing outside this file may convert coordinates.
 *
 * Physics: right-handed, Z up, x forward (north on the map), y left.
 * Three.js: right-handed, Y up, -z into the screen.
 *
 *   x_three = -y_sim     y_three = z_sim     z_three = -x_sim
 *
 * A proper rotation, so quaternions take the same permutation. One physics
 * metre is one Three.js metre.
 *
 * Derived from WebFPVSimulator's src/render/frame.js.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/* Physics position to a Vector3-like `out` (anything with .set(x, y, z)). */
export function simPosToThree(x, y, z, out) {
  out.set(-y, z, -x);
  return out;
}

/* Physics direction or velocity; the same permutation as a position. */
export function simDirToThree(x, y, z, out) {
  out.set(-y, z, -x);
  return out;
}

/* Extents along physics x, y, z as Three.js width (x), height (y), depth
 * (z), e.g. for a BoxGeometry of an axis-aligned physics box. */
export function simSizeToThree(sx, sy, sz, out) {
  out.set(sy, sz, sx);
  return out;
}

/* Body-to-world quaternion (w x y z) to a Quaternion-like `out`
 * (.set(x, y, z, w)). A model built nose along -z, top along +y, takes it
 * unchanged. */
export function simQuatToThree(w, x, y, z, out) {
  out.set(-y, z, -x, w);
  return out;
}

/* A heading in plan (unit hx, hy in physics, e.g. a vehicle's) as a rotation
 * about Three.js +y for a model built nose along -z. */
export function simHeadingToThree(hx, hy, out) {
  const w = Math.sqrt(Math.max(0, (1 + hx) / 2));
  const z = Math.sqrt(Math.max(0, (1 - hx) / 2));
  return simQuatToThree(w, 0, 0, hy < 0 ? -z : z, out);
}

/* Three.js position back to physics, into a plain {x, y, z}. */
export function threePosToSim(x, y, z, out) {
  out.x = -z;
  out.y = -x;
  out.z = y;
  return out;
}
