/*
 * project.js: where a point of the world is in the window, for what is drawn
 * over the picture (src/ui/guide.js) and has to sit on something in it.
 *
 *   createProjector(camera, toWindow) -> project(point) -> {
 *     x, y,        CSS pixels, y down
 *     visible,     it is inside the picture
 *     behind,      it is behind the lens
 *   }
 *
 * point is { x, y, z } in the physics frame. toWindow(nx, ny, behind, out)
 * is the guide layer's: it knows the lens and the shape of the picture. The
 * same object is returned every time. Call it after the camera is posed.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { simPosToThree } from './frame.js';

/* Nearer to the lens than this, metres, is as good as behind it. */
const NEAREST = 0.05;

export function createProjector(camera, toWindow) {
  const v = new THREE.Vector3();
  const out = {};
  return (point) => {
    simPosToThree(point.x, point.y, point.z, v);
    v.applyMatrix4(camera.matrixWorldInverse);
    const behind = v.z > -NEAREST;
    v.applyMatrix4(camera.projectionMatrix);
    return toWindow(v.x, v.y, behind, out);
  };
}
