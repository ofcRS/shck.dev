/*
 * thermal.js: what is warm. The other half of the white-hot picture; the
 * picture itself is videoLook.setThermal (videolook.js), and both have to
 * be switched together.
 *
 *   createThermal(scene) -> {
 *     setOn(on), on,
 *     markHot(object3d, heatFn),   from now on this object and everything
 *                                  under it glows. heatFn(mesh) -> 0..1, or
 *                                  a plain number; called every frame for
 *                                  every mesh while the picture is on
 *     clear(),                     forget every mark
 *   }
 *
 * HOW. While thermal is on, every mesh under a marked object is drawn with
 * a heat material instead of its own: one flat glow, brighter where the
 * surface faces the camera, written in values far above daylight
 * (HOT_FLOOR..HOT_FULL in videoshader.js), which is how the video pass knows
 * hot from cold. Depth works as usual, so a man behind a trunk is hidden by
 * it. The swap is done anew before each frame, so meshes added later, or
 * given another material, are picked up. A mark ends by itself when its
 * object has left the scene.
 *
 * A mesh may carry `userData.heat`, a factor on heatFn's answer: 1 for a
 * bare face, 0.6 for a coat, 0 for a cold rifle. An InstancedMesh with colours
 * has in the red of each instance another such factor, its own. Points, sprites and
 * see-through meshes (smoke, breath, the dark under a man) are left alone;
 * anything unlit with a colour above HOT_FLOOR, such as
 * color.setScalar(15) on a flame, is hot by itself.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { HOT_FLOOR, HOT_FULL } from './videoshader.js';

const VERTEX = /* glsl */ `
#include <common>
varying vec3 vNormalView;
varying vec3 vToEye;
varying vec3 vLocal;
varying float vOwn;
void main() {
  vOwn = 1.0;
  #ifdef USE_INSTANCING_COLOR
    vOwn = instanceColor.r;
  #endif
  vec3 objectNormal = normal;
  vec4 at = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    at = instanceMatrix * at;
    objectNormal = mat3(instanceMatrix) * objectNormal;
  #endif
  vNormalView = normalMatrix * objectNormal;
  vec4 view = modelViewMatrix * at;
  vToEye = -view.xyz;
  vLocal = position;
  gl_Position = projectionMatrix * view;
}
`;

const FRAGMENT = /* glsl */ `
uniform float uHeat;
varying vec3 vNormalView;
varying vec3 vToEye;
varying vec3 vLocal;
varying float vOwn;
void main() {
  /* Folds and edges are cooler than what faces the camera. */
  float facing = abs(dot(normalize(vNormalView), normalize(vToEye)));
  float patches = 0.92 + 0.08 * sin(vLocal.x * 23.0 + vLocal.y * 17.0) * sin(vLocal.y * 13.0 - vLocal.z * 19.0);
  float heat = uHeat * vOwn * (0.35 + 0.65 * facing) * patches;
  gl_FragColor = vec4(vec3(${HOT_FLOOR.toFixed(1)} + ${(HOT_FULL - HOT_FLOOR).toFixed(1)} * heat), 1.0);
}
`;

export function createThermal(scene) {
  let on = false;
  let marks = [];
  /* Heat materials, reused from frame to frame. */
  const pool = [];
  const swapped = new Set();

  function heatMaterial(i) {
    pool[i] ??= new THREE.ShaderMaterial({ uniforms: { uHeat: { value: 0 } }, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide });
    return pool[i];
  }

  function restore(mesh) {
    /* Someone may have given it a new material since: that one stays. */
    if (mesh.material.uniforms?.uHeat) mesh.material = mesh.userData.coldMaterial;
    delete mesh.userData.coldMaterial;
    swapped.delete(mesh);
  }

  function inScene(object) {
    let top = object;
    while (top.parent) top = top.parent;
    return top === scene;
  }

  function dress() {
    marks = marks.filter((mark) => mark.seen !== true || inScene(mark.object));
    let used = 0;
    for (const { object, heat } of marks) {
      object.traverse((mesh) => {
        if (!mesh.isMesh || !mesh.material || mesh.material.transparent) return;
        const h = (typeof heat === 'function' ? heat(mesh) : heat) * (mesh.userData.heat ?? 1);
        const material = heatMaterial(used++);
        if (!mesh.material.uniforms?.uHeat) mesh.userData.coldMaterial = mesh.material;
        mesh.material = material;
        material.uniforms.uHeat.value = Math.min(1, Math.max(0, h || 0));
        swapped.add(mesh);
      });
    }
    for (const mark of marks) mark.seen ||= inScene(mark.object);
  }

  function strip() {
    for (const mesh of [...swapped]) restore(mesh);
  }

  /* The scene calls this before it looks at a single object. */
  scene.onBeforeRender = () => {
    if (on) dress();
  };
  /* And back at once, so nobody else ever meets a borrowed material. */
  scene.onAfterRender = () => {
    if (swapped.size > 0) strip();
  };

  return {
    get on() {
      return on;
    },
    setOn(next) {
      on = Boolean(next);
      if (!on) strip();
      scene.userData.setThermalSky?.(on);
    },
    markHot(object, heat = 1) {
      marks = marks.filter((mark) => mark.object !== object);
      marks.push({ object, heat, seen: false });
    },
    clear() {
      strip();
      marks = [];
    },
  };
}
