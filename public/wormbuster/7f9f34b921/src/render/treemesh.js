/*
 * treemesh.js: every tree on the map, bare for the winter.
 *
 *   buildTrees(trees, seed) -> { meshes: [THREE.InstancedMesh], follow(camera) }
 *
 * A tree collides as an upright capsule from the ground to its top
 * (src/sim/upload.js) and is drawn as wood that fills one (treeshape.js).
 * There are six of them, two of each kind, each turned, stretched and
 * tinted differently wherever it stands.
 *
 * Every tree exists twice. Within NEAR metres of the camera it is real
 * geometry, about a thousand triangles. Further off it is one upright card
 * that turns to face the camera, carrying a picture of the same wood drawn
 * on a canvas; its thin twigs fade into a brown haze, as they do on a poor
 * camera. follow(camera) sorts the trees into the two sets, and does so
 * only when the camera has moved REACT metres. Two draw calls a shape.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { simPosToThree } from './frame.js';
import { TREE_TONES, BARK, SNOW } from './palette.js';
import { createRng } from '../util/rng.js';
import { growTree } from './treeshape.js';

const NEAR = 70;
const REACT = 5;
const VARIANTS = 2;
/* Trees start this far under the ground, so none floats on a slope. */
const SUNK = 0.15;

/* The picture on a card: pixels high, and how much wider than the capsule. */
const CARD_PIXELS = 256;
const CARD_MARGIN = 1.08;
const CARD_VIEWS = 2;

const bark = new THREE.Color(BARK);
const snow = new THREE.Color(SNOW);

/*
 * The wood as triangles. Trunks and branches are three-sided, one side up,
 * and the upper side of anything that is not steep carries snow. Side
 * branches are flat strips and twigs single slivers. Horizontal units are
 * the capsule's radius, vertical ones its height, as the instances scale it.
 *
 * `aside` is each vertex's offset from the middle of its piece: the shader
 * fattens far wood with it, so that it does not break up into dots (0.7 is
 * projectionMatrix[1][1] of the flying camera; a longer lens needs less).
 */
function woodGeometry({ ratio, pieces }, rng) {
  const position = [];
  const aside = [];
  const normal = [];
  const colour = [];
  const index = [];
  const dir = new THREE.Vector3();
  const side = new THREE.Vector3();
  const top = new THREE.Vector3();
  const n = new THREE.Vector3();
  const c = new THREE.Color();
  const vertex = (p, off, r, nn, cc) => {
    position.push((p[0] + off.x * r) / ratio, p[1] + off.y * r, (p[2] + off.z * r) / ratio);
    aside.push((off.x * r) / ratio, off.y * r, (off.z * r) / ratio);
    normal.push(nn.x, nn.y, nn.z);
    colour.push(cc.r, cc.g, cc.b);
    return position.length / 3 - 1;
  };
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (const { a, b, ra, rb, level } of pieces) {
    dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    side.set(dir.z, 0, -dir.x);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize();
    top.crossVectors(dir, side).normalize();
    if (top.y < 0) top.negate();
    const shade = rng.range(0.75, 1.2);
    if (level >= 2) {
      /* A strip lying across the view from above, or one standing up. */
      const off = rng.chance(0.5) ? side : top;
      c.copy(bark).multiplyScalar(shade * 1.1);
      if (level === 2 && dir.y < 0.6 && off === side) c.lerp(snow, 0.2);
      n.set(0, 0.9, 0.3).normalize();
      const minus = off.clone().negate();
      const i0 = vertex(a, off, ra, n, c);
      const i1 = vertex(a, minus, ra, n, c);
      const i2 = vertex(b, off, level === 3 ? 0 : rb, n, c);
      index.push(i0, i1, i2);
      if (level === 2) index.push(i1, vertex(b, minus, rb, n, c), i2);
      continue;
    }
    /* Corners at ten, two and six o'clock: the face between the first two
     * looks up. */
    corners[0].copy(side).multiplyScalar(-0.87).addScaledVector(top, 0.5);
    corners[1].copy(side).multiplyScalar(0.87).addScaledVector(top, 0.5);
    corners[2].copy(top).negate();
    for (let f = 0; f < 3; f += 1) {
      const p = corners[f];
      const q = corners[(f + 1) % 3];
      n.copy(p).add(q).normalize();
      c.copy(bark).multiplyScalar(shade * (f === 0 ? 1.1 : 0.85));
      if (f === 0) c.lerp(snow, 0.9 * Math.min(1, Math.max(0, (n.y - 0.35) / 0.3)));
      const i0 = vertex(a, p, ra, n, c);
      const i1 = vertex(a, q, ra, n, c);
      const i2 = vertex(b, p, rb, n, c);
      const i3 = vertex(b, q, rb, n, c);
      index.push(i0, i1, i2, i2, i1, i3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('aside', new THREE.Float32BufferAttribute(aside, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  geometry.setIndex(index);
  return geometry;
}

/* The same wood drawn flat from CARD_VIEWS sides, next to each other. */
function cardTexture({ ratio, pieces }) {
  const wide = Math.round(CARD_PIXELS * 2 * ratio * CARD_MARGIN);
  const canvas = document.createElement('canvas');
  canvas.width = wide * CARD_VIEWS;
  canvas.height = CARD_PIXELS;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.lineCap = 'round';
  const css = (c) => `#${c.getHexString()}`;
  const dark = css(bark.clone().multiplyScalar(0.85));
  const pale = css(bark.clone().multiplyScalar(1.15));
  const white = css(snow.clone().multiplyScalar(0.85));
  /* Twigs first, trunks over them. */
  const order = [...pieces].sort((p, q) => q.level - p.level);
  for (let view = 0; view < CARD_VIEWS; view += 1) {
    const turn = (view * Math.PI) / CARD_VIEWS;
    const x = (p) => wide * (view + 0.5) + (p[0] * Math.cos(turn) + p[2] * Math.sin(turn)) * CARD_PIXELS;
    const y = (p) => (1 - p[1]) * CARD_PIXELS;
    for (const { a, b, ra, rb, level } of order) {
      const width = (ra + rb) * CARD_PIXELS;
      ctx.beginPath();
      ctx.moveTo(x(a), y(a));
      ctx.lineTo(x(b), y(b));
      ctx.lineWidth = Math.max(0.8, width);
      ctx.globalAlpha = Math.min(1, Math.max(0.35, width / 0.8));
      ctx.strokeStyle = level === 3 ? pale : dark;
      ctx.stroke();
      const flat = Math.hypot(b[0] - a[0], b[2] - a[2]) > Math.abs(b[1] - a[1]) * 0.8;
      if (flat && level > 0 && level < 3) {
        ctx.globalAlpha = 0.6;
        ctx.strokeStyle = white;
        ctx.lineWidth = 0.7;
        ctx.translate(0, -0.7);
        ctx.stroke();
        ctx.translate(0, 0.7);
      }
    }
  }
  /* Empty texels take the bark's colour, or the edges filter to black. */
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const fill = [1, 3, 5].map((i) => parseInt(pale.slice(i, i + 2), 16));
  for (let i = 0; i < image.data.length; i += 4) {
    if (image.data[i + 3] === 0) image.data.set(fill, i);
  }
  const texture = new THREE.DataTexture(image.data, canvas.width, canvas.height, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/* One quad; its uv.x covers one view and the shader picks which. */
function cardGeometry() {
  const geometry = new THREE.PlaneGeometry(2 * CARD_MARGIN, 1).translate(0, 0.5, 0);
  /* Lit as the ground is, whichever way it faces. */
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0.9, 0.3, 0, 0.9, 0.3, 0, 0.9, 0.3, 0, 0.9, 0.3], 3));
  /* The texture's rows run down from the top. */
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) uv.setY(i, 1 - uv.getY(i));
  return geometry;
}

function woodMaterial() {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = `attribute vec3 aside;\n${shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed += aside * clamp(distance(cameraPosition, instanceMatrix[3].xyz) * 0.7 / projectionMatrix[1][1] / 22.0 - 0.6, 0.0, 1.8);`)}`;
  };
  material.customProgramCacheKey = () => 'winter-wood';
  return material;
}

function cardMaterial(map) {
  const material = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, alphaToCoverage: true });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <uv_vertex>', `#include <uv_vertex>
      {
        /* Two views and their mirror images. */
        float pick = floor(fract(instanceMatrix[3].x * 7.31 + instanceMatrix[3].z * 3.17) * ${(CARD_VIEWS * 2).toFixed(1)});
        float u = mod(pick, 2.0) < 0.5 ? uv.x : 1.0 - uv.x;
        vMapUv = vec2((floor(pick * 0.5) + u) / ${CARD_VIEWS.toFixed(1)}, uv.y);
      }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        vec2 away = normalize(cameraPosition.xz - instanceMatrix[3].xz + 1e-4);
        transformed.xz = vec2(away.y, -away.x) * position.x;
      }`);
    /* A little noise on the alpha hides the steps of four samples. */
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      diffuseColor.a = clamp(diffuseColor.a * 1.25 + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.22 * step(0.02, diffuseColor.a), 0.0, 1.0);
      if (diffuseColor.a < 0.03) discard;`);
  };
  material.customProgramCacheKey = () => 'winter-card';
  return material;
}

/* A shade from the palette, sliding between neighbours. */
const neighbour = new THREE.Color();
function toneColour(tone, out) {
  const at = Math.min(0.9999, Math.max(0, tone)) * (TREE_TONES.length - 1);
  const i = Math.floor(at);
  return out.setHex(TREE_TONES[i]).lerp(neighbour.setHex(TREE_TONES[i + 1]), at - i);
}

function instanced(geometry, material, count) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  /* Its trees change as the camera moves; bounds would have to follow. */
  mesh.frustumCulled = false;
  mesh.count = 0;
  /* The scene disposes geometries and materials; the instance buffers go
   * with the geometry. */
  geometry.addEventListener('dispose', () => mesh.dispose());
  return mesh;
}

export function buildTrees(trees, seed) {
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const colour = new THREE.Color();
  const sets = [];
  const meshes = [];
  const wood = woodMaterial();
  for (let kind = 0; kind < 3; kind += 1) {
    for (let variant = 0; variant < VARIANTS; variant += 1) {
      const mine = trees.filter((t, i) => (t.kind ?? 0) % 3 === kind && i % VARIANTS === variant);
      if (mine.length === 0) continue;
      const rng = createRng(seed, `tree-${kind}-${variant}`);
      const shape = growTree(kind, rng);
      const near = instanced(woodGeometry(shape, rng), wood, mine.length);
      const far = instanced(cardGeometry(), cardMaterial(cardTexture(shape)), mine.length);
      const matrices = new Float32Array(mine.length * 16);
      const colours = new Float32Array(mine.length * 3);
      mine.forEach((t, i) => {
        const tone = t.tone ?? 0.5;
        simPosToThree(t.x, t.y, t.z - SUNK, position);
        scale.set(t.radius, t.height + SUNK, t.radius);
        turn.setFromAxisAngle(up, tone * 40);
        matrix.compose(position, turn, scale).toArray(matrices, i * 16);
        toneColour(tone, colour).toArray(colours, i * 3);
      });
      sets.push({ near, far, matrices, colours, count: mine.length });
      meshes.push(near, far);
    }
  }

  const flat = new THREE.Matrix4();
  function put(mesh, set, i) {
    mesh.instanceMatrix.array.set(set.matrices.subarray(i * 16, i * 16 + 16), mesh.count * 16);
    mesh.instanceColor.array.set(set.colours.subarray(i * 3, i * 3 + 3), mesh.count * 3);
    if (mesh === set.far) {
      /* A card is turned by its shader: keep size and place, drop the turn. */
      const at = mesh.count * 16;
      const m = mesh.instanceMatrix.array;
      const wide = Math.hypot(m[at], m[at + 2]);
      flat.makeScale(wide, m[at + 5], wide).setPosition(m[at + 12], m[at + 13], m[at + 14]).toArray(m, at);
    }
    mesh.count += 1;
  }

  let sorted = false;
  const last = new THREE.Vector3();
  const eye = new THREE.Vector3();
  return {
    meshes,
    follow(camera) {
      eye.setFromMatrixPosition(camera.matrixWorld);
      if (sorted && eye.distanceToSquared(last) < REACT * REACT) return;
      sorted = true;
      last.copy(eye);
      for (const set of sets) {
        set.near.count = 0;
        set.far.count = 0;
        for (let i = 0; i < set.count; i += 1) {
          const dx = set.matrices[i * 16 + 12] - eye.x;
          const dy = set.matrices[i * 16 + 13] - eye.y;
          const dz = set.matrices[i * 16 + 14] - eye.z;
          put(dx * dx + dy * dy + dz * dz < NEAR * NEAR ? set.near : set.far, set, i);
        }
        for (const mesh of [set.near, set.far]) {
          for (const attribute of [mesh.instanceMatrix, mesh.instanceColor]) {
            attribute.clearUpdateRanges();
            attribute.addUpdateRange(0, mesh.count * attribute.itemSize);
            attribute.needsUpdate = true;
          }
        }
      }
    },
  };
}
