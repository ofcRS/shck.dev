/*
 * camera.js: put the FPV camera on the drone. Interpolates between the two
 * latest physics states so the picture is smooth at any frame rate, then
 * tilts the camera up from the airframe. Also sets the field of view, which
 * the spotter's camera (spottercam.js) changes. poseFpvCameraAt does the same
 * for a moment of the replay: bird is replay.frame.bird.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { simPosToThree, simQuatToThree } from './frame.js';
import { ST, STATE_DOUBLES } from '../sim/sim.js';
import { CAMERA_FOV_DEG } from '../config/flight.js';

/* The lens sits this far above the centre of gravity, metres, so a parked
 * drone looks over the ground and not into it. */
const LENS_UP = 0.05;

const body = new THREE.Quaternion();
const tilt = new THREE.Quaternion();
const up = new THREE.Vector3();
const X_AXIS = new THREE.Vector3(1, 0, 0);

/*
 * prev, curr: raw state blocks (flight.prev, flight.curr). alpha 0..1 is
 * how far the frame is from prev to curr. tiltRad: camera uptilt.
 */
export function poseFpvCamera(camera, prev, curr, alpha, tiltRad) {
  const a = alpha;
  const b = 1 - alpha;
  simPosToThree(
    prev[ST.X] * b + curr[ST.X] * a,
    prev[ST.Y] * b + curr[ST.Y] * a,
    prev[ST.Z] * b + curr[ST.Z] * a,
    camera.position,
  );
  /* Normalised lerp: over one millisecond it is indistinguishable from
   * slerp. q and -q are the same attitude, so take the short way. */
  let dot = 0;
  for (let i = ST.QW; i <= ST.QZ; i += 1) dot += prev[i] * curr[i];
  const s = dot < 0 ? -a : a;
  simQuatToThree(
    prev[ST.QW] * b + curr[ST.QW] * s,
    prev[ST.QX] * b + curr[ST.QX] * s,
    prev[ST.QY] * b + curr[ST.QY] * s,
    prev[ST.QZ] * b + curr[ST.QZ] * s,
    body,
  );
  body.normalize();
  camera.position.add(up.set(0, LENS_UP, 0).applyQuaternion(body));
  /* The camera looks along -z; turning about its own +x raises the view. */
  camera.quaternion.copy(body).multiply(tilt.setFromAxisAngle(X_AXIS, tiltRad));
  if (camera.fov !== CAMERA_FOV_DEG) {
    camera.fov = CAMERA_FOV_DEG;
    camera.updateProjectionMatrix();
  }
}

const moment = new Float64Array(STATE_DOUBLES);

export function poseFpvCameraAt(camera, bird, tiltRad) {
  moment[ST.X] = bird.x; moment[ST.Y] = bird.y; moment[ST.Z] = bird.z;
  moment[ST.QW] = bird.qw; moment[ST.QX] = bird.qx; moment[ST.QY] = bird.qy; moment[ST.QZ] = bird.qz;
  poseFpvCamera(camera, moment, moment, 1, tiltRad);
}
