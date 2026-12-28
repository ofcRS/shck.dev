/*
 * marks.js: stains on the snow: scorches, spatter, pools. A mark is a patch
 * of small squares laid on the ground's own shape, drawn like the road
 * ribbon: after the ground, without writing depth. One draw call for all.
 *
 *   createMarks(terrain | null, max) -> {
 *     mesh,
 *     add(kind, pos, { radius, dir }),   kind: 'scorch' | 'spatter' |
 *                       'pool'; pos in the physics frame; dir { x, y } the
 *                       way a spatter was thrown. The oldest mark goes when
 *                       there is no room
 *     update(dt),       pools spread
 *   }
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { simPosToThree } from './frame.js';
import { lightLevel } from './sky.js';
import { deckAt } from '../world/deck.js';

const KIND = { scorch: 0, spatter: 1, pool: 2 };
/* Squares along a side of the patch. */
const N = 10;
const SIDE = N + 1;
/* Clear of the drawn ground, which follows the real one to a few cm. */
const LIFT = 0.035;

const VERTEX = /* glsl */ `
attribute vec2 aPlace;
attribute vec3 aMark;    /* kind, seed, when it was made */
varying vec2 vPlace;
varying vec3 vMark;
#include <fog_pars_vertex>
void main() {
  vPlace = aPlace;
  vMark = aMark;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAGMENT = /* glsl */ `
uniform float uNow;
uniform float uLight;
varying vec2 vPlace;
varying vec3 vMark;
#include <common>
#include <fog_pars_fragment>
float cell(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float soft(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cell(i), cell(i + vec2(1, 0)), f.x), mix(cell(i + vec2(0, 1)), cell(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  float seed = vMark.y * 61.0;
  float r = length(vPlace);
  float turn = atan(vPlace.y, vPlace.x);
  float n = soft(vPlace * 4.0 + seed) * 0.6 + soft(vPlace * 11.0 + seed) * 0.4;
  float grain = soft(vPlace * 30.0 + seed);
  vec3 rgb;
  float a;
  if (vMark.x < 0.5) {
    /* Bare black ground, earth thrown out in rays, a veil of soot. */
    float ray = soft(vec2(cos(turn), sin(turn)) * 6.0 + seed) * 0.6 + soft(vec2(cos(turn), sin(turn)) * 17.0 + seed) * 0.4;
    float pit = smoothstep(0.34, 0.2, r + (n - 0.5) * 0.18);
    float thrown = smoothstep(0.35 + 0.75 * ray, 0.1 + 0.4 * ray, r + (grain - 0.5) * 0.35);
    float veil = smoothstep(1.0, 0.2, r + (n - 0.5) * 0.5) * 0.7;
    rgb = mix(vec3(0.065, 0.05, 0.037), vec3(0.016, 0.015, 0.014), max(pit, veil * 0.6));
    a = max(max(pit * 0.98, thrown * 0.9), veil);
  } else if (vMark.x < 1.5) {
    /* Drops, thick at the near end and scattered along the throw. */
    float along = vPlace.x * 0.5 + 0.5;
    float wide = mix(0.16, 0.62, along);
    float inside = smoothstep(wide, wide * 0.35, abs(vPlace.y)) * smoothstep(0.02, 0.12, along) * smoothstep(1.0, 0.55, along);
    float drops = soft(vPlace * vec2(9.0, 15.0) + seed) * 0.62 + grain * 0.38;
    a = smoothstep(0.0, 0.1, inside * (1.15 - 0.75 * along) - drops) * 0.9;
    rgb = mix(vec3(0.2, 0.016, 0.013), vec3(0.1, 0.005, 0.004), smoothstep(0.0, 0.5, inside - drops));
  } else {
    float spread = 0.4 + 0.6 * (1.0 - exp(-(uNow - vMark.z) / 9.0));
    float edge = r / spread + (n - 0.5) * 0.6 + (grain - 0.5) * 0.35;
    a = smoothstep(1.0, 0.72, edge) * 0.93;
    /* Snow drinks it: pink at the rim, nearly black in the middle. */
    rgb = mix(vec3(0.07, 0.003, 0.003), vec3(0.21, 0.018, 0.015), smoothstep(0.35, 0.95, edge));
  }
  a = clamp(a, 0.0, 1.0);
  if (a < 0.01) discard;
  gl_FragColor = vec4(rgb * uLight, a);
  #include <fog_fragment>
  #include <colorspace_fragment>
}
`;

export function createMarks(terrain, max = 24) {
  const verts = SIDE * SIDE;
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(max * verts * 3), 3);
  const place = new THREE.BufferAttribute(new Float32Array(max * verts * 2), 2);
  const mark = new THREE.BufferAttribute(new Float32Array(max * verts * 3), 3);
  geometry.setAttribute('position', position);
  geometry.setAttribute('aPlace', place);
  geometry.setAttribute('aMark', mark);
  const index = [];
  for (let m = 0; m < max; m += 1) {
    for (let i = 0; i < N; i += 1) {
      for (let j = 0; j < N; j += 1) {
        const a = m * verts + i * SIDE + j;
        index.push(a, a + 1, a + SIDE, a + SIDE, a + 1, a + SIDE + 1);
      }
    }
  }
  geometry.setIndex(index);
  geometry.setDrawRange(0, 0);
  const material = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uNow: { value: 0 }, uLight: lightLevel },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    fog: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.visible = false;
  const v = new THREE.Vector3();
  let used = 0;
  let next = 0;

  return {
    mesh,
    add(kind, pos, { radius = 1, dir = { x: 1, y: 0 } } = {}) {
      const len = Math.hypot(dir.x, dir.y) || 1;
      const dx = dir.x / len;
      const dy = dir.y / len;
      const base = next * verts;
      const seed = (next * 0.754877 + material.uniforms.uNow.value * 0.31) % 1;
      /* On a roof it is flat, and does not hang over the edge. */
      const deck = terrain && deckAt(terrain, pos.x, pos.y);
      for (let i = 0; i < SIDE; i += 1) {
        for (let j = 0; j < SIDE; j += 1) {
          const u = (i / N) * 2 - 1;
          const w = (j / N) * 2 - 1;
          const x = pos.x + (u * dx - w * dy) * radius;
          const y = pos.y + (u * dy + w * dx) * radius;
          simPosToThree(x, y, (deck ? deck.z : terrain ? terrain.heightAt(x, y) : pos.z) + LIFT, v);
          const k = base + i * SIDE + j;
          position.setXYZ(k, v.x, v.y, v.z);
          place.setXY(k, u, w);
          mark.setXYZ(k, KIND[kind], seed, material.uniforms.uNow.value);
        }
      }
      for (const b of [position, place, mark]) b.needsUpdate = true;
      next = (next + 1) % max;
      used = Math.min(max, used + 1);
      geometry.setDrawRange(0, used * N * N * 6);
      mesh.visible = true;
    },
    update(dt) { material.uniforms.uNow.value += dt; },
  };
}
