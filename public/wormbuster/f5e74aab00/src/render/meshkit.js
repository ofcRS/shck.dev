/*
 * meshkit.js: build one coloured mesh out of many simple solids. The
 * soldier, the vehicles and their wrecks are all made with it: every solid
 * is baked into one vertex-coloured geometry, so a whole arm or a whole
 * hull costs one draw call and one material.
 *
 *   const kit = createKit();
 *   kit.add(geometry, colour, { at, turn, scale, flat })
 *   kit.box([sx, sy, sz], colour, { at, turn })
 *   kit.tube(from, to, radius, colour, { sides, end })   a rod between points
 *   kit.loft(rings, colour, { sides, wrinkle, seed, at, turn })
 *         a closed skin over cross-sections, lowest first or highest first.
 *         ring: { y, x, z, w, d, sq }: height, centre, half width, half
 *         depth, squareness (2 is an ellipse, 4 nearly a rounded box)
 *   kit.build() -> THREE.BufferGeometry   position, normal, color
 *   kit.count                how many vertices there are so far
 *
 * A colour is a hex number, or a function (x, y, z, nx, ny, nz, out) that
 * writes a THREE.Color for a point in the finished mesh's own frame.
 *
 *   noise3(x, y, z)      smooth value noise, 0..1, repeatable
 *   NOISE_GLSL           the same for a shader: float ownNoise(vec3)
 *   createClothMaterial() -> { material, stain }   the shared lit material;
 *         stain.value.x is blood 0..1, .y soot 0..1
 *
 *   overGroundMaterial(step) -> an unlit see-through material for what lies on
 *         the ground (prints, ruts, the dark under a man): RGBA vertex
 *         colours, no depth writing, a polygon offset of `step`
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { dimUnlit } from './sky.js';

function hash3(x, y, z) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647 ^ 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function noise3(x, y, z) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const s = (t) => t * t * (3 - 2 * t);
  const u = s(x - ix);
  const v = s(y - iy);
  const w = s(z - iz);
  let sum = 0;
  for (let c = 0; c < 8; c += 1) {
    const a = c & 1;
    const b = (c >> 1) & 1;
    const d = c >> 2;
    sum += hash3(ix + a, iy + b, iz + d) * (a ? u : 1 - u) * (b ? v : 1 - v) * (d ? w : 1 - w);
  }
  return sum;
}

const p = new THREE.Vector3();
const n = new THREE.Vector3();
const colour = new THREE.Color();
const euler = new THREE.Euler();
const quat = new THREE.Quaternion();
const matrix = new THREE.Matrix4();
const normalMatrix = new THREE.Matrix3();
const UP = new THREE.Vector3(0, 1, 0);
const ONE = [1, 1, 1];

function place({ at = [0, 0, 0], turn = [0, 0, 0], scale = ONE }) {
  quat.setFromEuler(euler.set(turn[0], turn[1], turn[2], 'YXZ'));
  return matrix.compose(new THREE.Vector3(...at), quat, new THREE.Vector3(...scale));
}

export function createKit() {
  const positions = [];
  const normals = [];
  const colours = [];

  function bake(geometry, tint, m, flat) {
    let g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (flat) g.computeVertexNormals();
    const pos = g.attributes.position;
    const nor = g.attributes.normal;
    normalMatrix.getNormalMatrix(m);
    const fixed = typeof tint === 'number';
    if (fixed) colour.set(tint);
    for (let i = 0; i < pos.count; i += 1) {
      p.fromBufferAttribute(pos, i).applyMatrix4(m);
      n.fromBufferAttribute(nor, i).applyMatrix3(normalMatrix).normalize();
      if (!fixed) tint(p.x, p.y, p.z, n.x, n.y, n.z, colour);
      positions.push(p.x, p.y, p.z);
      normals.push(n.x, n.y, n.z);
      colours.push(colour.r, colour.g, colour.b);
    }
    if (g !== geometry) g.dispose();
    geometry.dispose();
  }

  const kit = {
    add(geometry, tint, opts = {}) {
      bake(geometry, tint, place(opts), opts.flat);
      return kit;
    },

    box(size, tint, opts = {}) {
      return kit.add(new THREE.BoxGeometry(size[0], size[1], size[2]), tint, opts);
    },

    tube(from, to, radius, tint, { sides = 8, end = radius, flat = false } = {}) {
      const a = new THREE.Vector3(...from);
      const b = new THREE.Vector3(...to);
      const length = a.distanceTo(b);
      const g = new THREE.CylinderGeometry(end, radius, length, sides, 1);
      quat.setFromUnitVectors(UP, b.clone().sub(a).normalize());
      bake(g, tint, matrix.compose(a.add(b).multiplyScalar(0.5), quat, new THREE.Vector3(1, 1, 1)), flat);
      return kit;
    },

    loft(rings, tint, { sides = 14, wrinkle = 0, seed = 0, flat = false, ...opts } = {}) {
      const verts = [];
      const index = [];
      const count = rings.length;
      const at = (r, k) => {
        const { y, x = 0, z = 0, w, d = w, sq = 2 } = rings[r];
        const a = (k / sides) * Math.PI * 2;
        const c = Math.cos(a);
        const s = Math.sin(a);
        /* Cloth folds: noise pulled out along the limb's round, so the
         * creases run across it as they do on a sleeve. */
        const e = 2 / sq;
        const fold = wrinkle * (noise3(c * 1.6 + seed, y * 26 + s * 1.2, s * 1.6 + seed * 1.7) - 0.45) * 2;
        const cx = Math.sign(c) * Math.pow(Math.abs(c), e) * (w + fold);
        const sz = Math.sign(s) * Math.pow(Math.abs(s), e) * (d + fold);
        verts.push(x + cx, y, z + sz);
      };
      for (let r = 0; r < count; r += 1) for (let k = 0; k < sides; k += 1) at(r, k);
      const upward = rings[count - 1].y > rings[0].y;
      const tri = (a, b, c) => (upward ? index.push(a, c, b) : index.push(a, b, c));
      for (let r = 0; r + 1 < count; r += 1) {
        for (let k = 0; k < sides; k += 1) {
          const k2 = (k + 1) % sides;
          const a = r * sides + k;
          const b = r * sides + k2;
          tri(a, b, a + sides);
          tri(b, b + sides, a + sides);
        }
      }
      for (const [r, sign] of [[0, 1], [count - 1, -1]]) {
        const { y, x = 0, z = 0 } = rings[r];
        const middle = verts.length / 3;
        verts.push(x, y, z);
        for (let k = 0; k < sides; k += 1) {
          const k2 = (k + 1) % sides;
          if (sign > 0) tri(middle, r * sides + k2, r * sides + k);
          else tri(middle, r * sides + k, r * sides + k2);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      g.setIndex(index);
      g.computeVertexNormals();
      return kit.add(g, tint, { ...opts, flat });
    },

    get empty() { return positions.length === 0; },
    get count() { return positions.length / 3; },

    build() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
      return g;
    },
  };
  return kit;
}

export function overGroundMaterial(step) {
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -step, polygonOffsetUnits: -step,
  });
  /* On a triangle smaller than a pixel the colour is sampled off its edge,
   * and the video look's float target would blend an alpha of 3 or -2 as it
   * stands: a black hole in the picture. */
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor = clamp(diffuseColor, 0.0, 1.0);');
  };
  return dimUnlit(material);
}

/* The same idea in a shader: ownNoise(vec3) -> 0..1. */
export const NOISE_GLSL = /* glsl */ `
float ownHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float ownNoise(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(ownHash(i), ownHash(i + vec3(1,0,0)), f.x), mix(ownHash(i + vec3(0,1,0)), ownHash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(ownHash(i + vec3(0,0,1)), ownHash(i + vec3(1,0,1)), f.x), mix(ownHash(i + vec3(0,1,1)), ownHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;

/* Blood and soot are blotches in the mesh's own space, mixed over whatever
 * colour the vertex has, so a wound needs no second set of geometry. */
export function createClothMaterial(options = {}) {
  const stain = { value: new THREE.Vector2(0, 0) };
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, ...options });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uStain = stain;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOwn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOwn = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vOwn;
uniform vec2 uStain;
${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
if (uStain.x + uStain.y > 0.0) {
  float blot = ownNoise(vOwn * 9.0) * 0.65 + ownNoise(vOwn * 31.0) * 0.35;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.018, 0.016, 0.014), uStain.y * smoothstep(0.95 - uStain.y, 1.15 - uStain.y, blot + 0.25));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.006, 0.005), smoothstep(0.98 - 0.55 * uStain.x, 1.08 - 0.55 * uStain.x, blot + 0.2) * 0.92);
}`);
  };
  return { material, stain };
}
