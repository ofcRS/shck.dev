/*
 * particles.js: smoke, flame, dirt and tracers as camera-facing quads, all
 * of them in one draw call.
 *
 *   createParticles(max) -> {
 *     mesh,                 add it to the scene once
 *     emit({ kind, x, y, z, vx, vy, vz, life, size, grow, colour, alpha,
 *            gravity, drag, spin, delay, axis }),
 *                           Three.js frame, metres, seconds. kind: 'smoke'
 *                           (soft), 'clod' (hard bit), 'fire' (adds light),
 *                           'flash' (fire that nothing hides, so the ground
 *                           does not cut it off) or 'streak' (a line `axis`
 *                           metres long). When the pool is full the call does
 *                           nothing
 *     update(dt, camera),   move, age, sort far to near
 *     glow(factor),         how much brighter than daylight fire is drawn
 *     count,                how many are alive
 *   }
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { lightLevel } from './sky.js';

const KIND = { smoke: 0, clod: 1, fire: 2, streak: 3, flash: 4 };

const VERTEX = /* glsl */ `
attribute vec3 aAt;
attribute vec4 aShape;   /* size, turn, kind, seed */
attribute vec4 aColour;
attribute vec3 aAxis;
varying vec2 vQuad;
varying vec4 vColour;
varying vec2 vKind;
#include <fog_pars_vertex>
void main() {
  vQuad = position.xy * 2.0;
  vColour = aColour;
  vKind = aShape.zw;
  vec4 mvPosition = viewMatrix * vec4(aAt, 1.0);
  if (aShape.z > 2.5 && aShape.z < 3.5) {
    vec4 far = viewMatrix * vec4(aAt + aAxis, 1.0);
    vec2 along = far.xy / max(0.1, -far.z) - mvPosition.xy / max(0.1, -mvPosition.z);
    vec2 side = normalize(vec2(-along.y, along.x) + 1e-5);
    mvPosition = mix(mvPosition, far, position.y + 0.5);
    mvPosition.xy += side * position.x * max(aShape.x, -mvPosition.z * 0.004);
  } else {
    float c = cos(aShape.y); float s = sin(aShape.y);
    mvPosition.xy += mat2(c, s, -s, c) * position.xy * aShape.x;
  }
  gl_Position = projectionMatrix * mvPosition;
  if (aShape.z > 3.5) gl_Position.z = -0.99 * gl_Position.w;
  #include <fog_vertex>
}
`;

const FRAGMENT = /* glsl */ `
uniform float uGlow;
uniform float uLight;
varying vec2 vQuad;
varying vec4 vColour;
varying vec2 vKind;
#include <common>
#include <fog_pars_fragment>
float cell(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float soft(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cell(i), cell(i + vec2(1, 0)), f.x), mix(cell(i + vec2(0, 1)), cell(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  float r = length(vQuad);
  vec2 q = vQuad * 1.7 + vKind.y * 37.0;
  float n = soft(q) * 0.6 + soft(q * 2.3) * 0.28 + soft(q * 5.1) * 0.12;
  float a;
  vec3 rgb = vColour.rgb;
  float light = 0.0;
  if (vKind.x < 0.5) {
    a = smoothstep(1.0, 0.25, r + (n - 0.5) * 0.9);
    a *= smoothstep(1.0, 0.8, r);
    rgb *= 0.75 + 0.5 * n;
  } else if (vKind.x < 1.5) {
    a = step(r + (n - 0.5) * 1.1, 0.72);
  } else if (vKind.x < 2.5 || vKind.x > 3.5) {
    a = smoothstep(0.95, 0.1, r + (n - 0.5) * 1.1);
    /* Or the noise would let the edge of the quad show, as a straight cut. */
    a *= smoothstep(1.0, 0.72, r);
    rgb = mix(rgb, vec3(1.6, 1.35, 0.85), smoothstep(0.55, 1.0, a) * 0.8);
    rgb *= uGlow;
    light = 0.8;
  } else {
    a = (1.0 - abs(vQuad.x)) * smoothstep(-1.0, 0.4, vQuad.y);
    rgb *= uGlow;
    light = 0.9;
  }
  /* Smoke and snow are as dark as the night; what burns is the brighter for it. */
  rgb *= light == 0.0 ? uLight : inversesqrt(uLight);
  a = clamp(a, 0.0, 1.0) * vColour.a;
  if (a < 0.004) discard;
  float cover = 1.0 - light;
  #ifdef USE_FOG
    float haze = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    rgb = mix(rgb, fogColor * cover, haze);
  #endif
  gl_FragColor = vec4(rgb, 1.0);
  #include <colorspace_fragment>
  /* Premultiplied, and only now: the screen's own curve would lift a thin
   * grey to white. With its alpha taken away, a colour only adds light. */
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * cover);
}
`;

export function createParticles(max = 600) {
  const quad = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.setAttribute('position', quad.attributes.position);
  const buffers = { aAt: 3, aShape: 4, aColour: 4, aAxis: 3 };
  for (const name of Object.keys(buffers)) {
    const size = buffers[name];
    buffers[name] = new THREE.InstancedBufferAttribute(new Float32Array(max * size), size).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, buffers[name]);
  }
  geometry.instanceCount = 0;
  const material = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uGlow: { value: 1 }, uLight: lightLevel },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    fog: true,
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 20;

  const live = [];
  let serial = 0;

  return {
    mesh,
    get count() { return live.length; },
    glow(factor) { material.uniforms.uGlow.value = factor; },
    emit({ kind = 'smoke', x, y, z, vx = 0, vy = 0, vz = 0, life = 1, size = 1, grow = 0, colour = [1, 1, 1], alpha = 1, gravity = 0, drag = 0, spin = 0, delay = 0, axis = null }) {
      if (live.length >= max) return;
      serial = (serial + 1) % 997;
      live.push({ kind: KIND[kind], x, y, z, vx, vy, vz, age: -delay, life, size, grow, colour, alpha, gravity, drag, spin, axis, turn: serial * 2.4, seed: (serial * 0.6180339) % 1, depth: 0 });
    },
    update(dt, camera) {
      const c = camera ? camera.position : null;
      for (let i = live.length - 1; i >= 0; i -= 1) {
        const p = live[i];
        p.age += dt;
        if (p.age >= p.life) { live[i] = live[live.length - 1]; live.pop(); continue; }
        if (p.age > 0) {
          const slow = Math.exp(-p.drag * dt);
          p.vx *= slow; p.vz *= slow;
          p.vy = p.vy * slow - p.gravity * dt;
          p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
          p.turn += p.spin * dt;
        }
        p.depth = c ? (p.x - c.x) ** 2 + (p.y - c.y) ** 2 + (p.z - c.z) ** 2 : 0;
      }
      live.sort((a, b) => b.depth - a.depth);
      let n = 0;
      for (const p of live) {
        if (p.age < 0) continue;
        const t = p.age / p.life;
        /* Quickly in, slowly out. */
        const fade = Math.min(1, t * 12) * (p.kind === 1 ? 1 : 1 - t * t);
        /* What opens out does so fast at first, as a blast does. */
        const size = p.size + p.grow * (1 - Math.exp(-3 * t)) * 1.05;
        buffers.aAt.setXYZ(n, p.x, p.y, p.z);
        buffers.aShape.setXYZW(n, size, p.turn, p.kind, p.seed);
        buffers.aColour.setXYZW(n, p.colour[0], p.colour[1], p.colour[2], p.alpha * fade);
        if (p.axis) buffers.aAxis.setXYZ(n, p.axis[0], p.axis[1], p.axis[2]);
        n += 1;
      }
      geometry.instanceCount = n;
      mesh.visible = n > 0;
      for (const b of Object.values(buffers)) {
        b.clearUpdateRanges();
        b.addUpdateRange(0, n * b.itemSize);
        b.needsUpdate = true;
      }
    },
  };
}
