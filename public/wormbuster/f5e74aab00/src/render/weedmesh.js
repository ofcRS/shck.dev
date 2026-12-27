/*
 * weedmesh.js: dead grass, stubble, dry stalks and bare scrub standing through the snow
 * round the camera. They are what gives a sense of speed two metres up, and
 * what a man lying down half disappears behind. Not solid.
 *
 *   buildWeeds(terrain, coverCanvas, { share }) -> { meshes, follow(camera) }
 *
 * coverCanvas is what paintCover drew: G how thick they stand, B how tall.
 * share, 0..1: of what would grow there, for a phone that has trouble with all of
 * it (economy.js). They are most of the triangles of a picture.
 *
 * The map is cut into TILE metre squares and only the squares round the
 * camera are planted, always the same way for the same square. follow()
 * replants a square's worth of slots when the camera has left it behind.
 * Plants shrink into the ground before the edge of the planted area, so
 * none is seen to appear. Of the two whose plants have many blades and mostly do
 * not grow where they might, only those that do are drawn.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { simPosToThree, threePosToSim } from './frame.js';
import { WEEDS } from './palette.js';
import { createRng } from '../util/rng.js';
import { hash2 } from '../world/noise.js';

/* Per plant: how many a square may hold, how many squares from the camera
 * to the edge of the planted area, height range in metres at full height,
 * how wide a plant is for its height. Scrub grows only where the weeds are at
 * their tallest, which is under the shelter belts. */
const SCRUB_FROM = 0.88;
const PLANTS = {
  scrub: { packed: true, perTile: 25, reach: 7, tile: 12, height: [0.9, 2.1], wide: 0.75 },
  tuft: { perTile: 95, reach: 6, tile: 8, height: [0.16, 0.95], wide: 0.75 },
  stalk: { packed: true, perTile: 26, reach: 7, tile: 12, height: [0.35, 1.5], wide: 0.6 },
};

/* A blade: a sliver from the foot to a tip leaning away. `aside` widens it
 * with distance, as in treemesh.js. */
function tuftGeometry(rng) {
  const g = { position: [], aside: [], index: [], shade: [] };
  for (let i = 0; i < 9; i += 1) {
    const a = rng.range(0, 2 * Math.PI);
    const r = rng.range(0, 0.3);
    const lean = rng.range(0.1, 0.55);
    const foot = [Math.cos(a) * r, 0, Math.sin(a) * r];
    const tip = [foot[0] + Math.cos(a) * lean, rng.range(0.5, 1), foot[2] + Math.sin(a) * lean];
    blade(g, foot, tip, rng.range(0, Math.PI), 0.02, rng.range(0.7, 1.25));
  }
  return finish(g);
}

/* A dry weed: one stem, side shoots near the top, a heavy head. */
function stalkGeometry(rng) {
  const g = { position: [], aside: [], index: [], shade: [] };
  const top = [rng.range(-0.1, 0.1), 0.95, rng.range(-0.1, 0.1)];
  blade(g, [0, 0, 0], top, 0.3, 0.016, 0.8);
  blade(g, [0, 0, 0], top, 1.9, 0.016, 0.7);
  for (let i = 0; i < 9; i += 1) {
    const t = rng.range(0.35, 0.9);
    const a = rng.range(0, 2 * Math.PI);
    const r = rng.range(0.12, 0.34) * (1.3 - t);
    const from = [top[0] * t, 0.95 * t, top[2] * t];
    const tip = [from[0] + Math.cos(a) * r, from[1] + rng.range(0.06, 0.22), from[2] + Math.sin(a) * r];
    blade(g, from, tip, a + Math.PI / 2, 0.011, rng.range(0.6, 1));
    spindle(g, tip, 0.075, 0.007, a, 0.6);
  }
  return finish(g);
}

/* A leafless bush: stems from one foot, forked, forked again. */
function scrubGeometry(rng) {
  const g = { position: [], aside: [], index: [], shade: [] };
  const fork = (from, dir, length, half, depth) => {
    const tip = [0, 1, 2].map((k) => from[k] + dir[k] * length);
    const shade = rng.range(0.35, 0.6);
    blade(g, from, tip, rng.range(0, Math.PI), half, shade);
    if (depth === 0) return;
    for (let i = 0; i < 3; i += 1) {
      const t = rng.range(0.35, 0.95);
      const a = rng.range(0, 2 * Math.PI);
      const next = [dir[0] + Math.cos(a) * 0.7, dir[1] * rng.range(0.4, 1.1), dir[2] + Math.sin(a) * 0.7];
      const size = Math.hypot(...next);
      fork([0, 1, 2].map((k) => from[k] + (tip[k] - from[k]) * t), next.map((c) => c / size), length * rng.range(0.4, 0.7), half * 0.6, depth - 1);
    }
  };
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * 2 * Math.PI + rng.range(-0.3, 0.3);
    const out = rng.range(0.15, 0.75);
    const size = Math.hypot(1, out);
    fork([Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05], [(Math.cos(a) * out) / size, 1 / size, (Math.sin(a) * out) / size], rng.range(0.55, 0.85), 0.012, 2);
  }
  return finish(g);
}

function blade(g, foot, tip, facing, half, shade) {
  const at = g.position.length / 3;
  const x = Math.cos(facing) * half;
  const z = Math.sin(facing) * half;
  g.position.push(foot[0] - x, foot[1], foot[2] - z, foot[0] + x, foot[1], foot[2] + z, ...tip);
  g.aside.push(-x, 0, -z, x, 0, z, 0, 0, 0);
  g.shade.push(...Array(6).fill(shade * 0.7), ...Array(3).fill(shade * 1.15));
  g.index.push(at, at + 1, at + 2);
}

/* A seed head: two crossed slivers, pointed at both ends. It is not widened
 * with distance: a head that outlives its stem is an arrow in the sky. */
function spindle(g, foot, length, half, facing, shade) {
  for (const turn of [facing, facing + Math.PI / 2]) {
    const at = g.position.length / 3;
    const x = Math.cos(turn) * half;
    const z = Math.sin(turn) * half;
    const [fx, fy, fz] = foot;
    g.position.push(fx, fy, fz, fx - x, fy + 0.4 * length, fz - z, fx + x, fy + 0.4 * length, fz + z, fx, fy + length, fz);
    g.aside.push(...Array(12).fill(0));
    g.shade.push(...Array(12).fill(shade));
    g.index.push(at, at + 1, at + 2, at + 2, at + 1, at + 3);
  }
}

function finish(g) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(g.position, 3));
  geometry.setAttribute('aside', new THREE.Float32BufferAttribute(g.aside, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(g.shade, 3));
  /* Lit as the ground is, whichever way a blade turns. */
  const normal = new Float32Array(g.position.length);
  for (let i = 1; i < normal.length; i += 3) normal[i] = 1;
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setIndex(g.index);
  return geometry;
}

function weedMaterial(edge) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = `attribute vec3 aside;\n${shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        float away = distance(cameraPosition, instanceMatrix[3].xyz);
        transformed += aside * clamp(away * 0.7 / projectionMatrix[1][1] / 9.0 - 1.0, 0.0, 3.5);
        transformed.y *= 1.0 - smoothstep(${(edge * 0.6).toFixed(1)}, ${edge.toFixed(1)}, away);
      }`)}`;
  };
  material.customProgramCacheKey = () => `winter-weed-${edge}`;
  return material;
}

/* Reads the cover canvas at a physics x, y: [density, height], 0..1. */
function coverReader(canvas, size) {
  const n = canvas.width;
  const rgba = canvas.getContext('2d').getImageData(0, 0, n, n).data;
  const thick = new Uint8Array(n * n);
  const tall = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i += 1) {
    thick[i] = rgba[i * 4 + 1];
    tall[i] = rgba[i * 4 + 2];
  }
  const v = new THREE.Vector3();
  return (x, y, out) => {
    simPosToThree(x, y, 0, v);
    const px = Math.min(n - 1, Math.max(0, Math.floor((v.x / size + 0.5) * n)));
    const pz = Math.min(n - 1, Math.max(0, Math.floor((v.z / size + 0.5) * n)));
    out.thick = thick[pz * n + px] / 255;
    out.tall = tall[pz * n + px] / 255;
  };
}

function createLayer(terrain, cover, name, geometry, share) {
  const { reach, tile, height, wide, packed = false } = PLANTS[name];
  const perTile = Math.max(1, Math.round(PLANTS[name].perTile * share));
  const side = 2 * reach + 1;
  const tiles = side * side;
  const mesh = new THREE.InstancedMesh(geometry, weedMaterial(reach * tile), tiles * perTile);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(tiles * perTile * 3), 3);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  geometry.addEventListener('dispose', () => mesh.dispose());
  const held = new Array(tiles).fill('');
  /* Every place there is; of a packed layer the mesh gets those that are taken. */
  const matrices = packed ? new Float32Array(tiles * perTile * 16) : mesh.instanceMatrix.array;
  const colours = packed ? new Float32Array(tiles * perTile * 3) : mesh.instanceColor.array;
  const ground = { thick: 0, tall: 0 };
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const matrix = new THREE.Matrix4();
  const colour = new THREE.Color();
  const seed = createRng(terrain.seed, `weeds-${name}`).next();

  function plant(slot, tx, ty) {
    let draw = 0;
    const cell = hash2(seed, tx, ty);
    const next = () => hash2(cell, draw++, 77) / 4294967296;
    for (let i = 0; i < perTile; i += 1) {
      const at = slot * perTile + i;
      const x = (tx + next()) * tile;
      const y = (ty + next()) * tile;
      const keep = next();
      const grow = next();
      const spin = next();
      const tone = next();
      cover(x, y, ground);
      if (keep > ground.thick || (name === 'scrub' && ground.tall < SCRUB_FROM)) {
        scale.set(0, 0, 0);
      } else {
        const h = (height[0] + (height[1] - height[0]) * ground.tall) * (0.55 + 0.75 * grow);
        const w = name === 'scrub' ? wide * h : wide * (0.25 + 0.75 * h);
        scale.set(w, h, w);
      }
      simPosToThree(x, y, terrain.heightAt(x, y) - 0.02, position);
      matrix.compose(position, turn.setFromAxisAngle(up, spin * 6.2832), scale).toArray(matrices, at * 16);
      colour.setHex(WEEDS[Math.floor(tone * WEEDS.length)]).toArray(colours, at * 3);
    }
    if (packed) return;
    mesh.instanceMatrix.addUpdateRange(slot * perTile * 16, perTile * 16);
    mesh.instanceColor.addUpdateRange(slot * perTile * 3, perTile * 3);
  }

  function pack() {
    let n = 0;
    for (let i = 0; i < tiles * perTile; i += 1) {
      /* A plant that does not grow has no height. */
      if (matrices[i * 16 + 5] === 0) continue;
      mesh.instanceMatrix.array.set(matrices.subarray(i * 16, i * 16 + 16), n * 16);
      mesh.instanceColor.array.set(colours.subarray(i * 3, i * 3 + 3), n * 3);
      n += 1;
    }
    mesh.count = n;
    mesh.instanceMatrix.addUpdateRange(0, n * 16);
    mesh.instanceColor.addUpdateRange(0, n * 3);
  }

  return {
    mesh,
    follow(at) {
      const cx = Math.floor(at.x / tile);
      const cy = Math.floor(at.y / tile);
      let planted = false;
      const wrap = (i) => ((i % side) + side) % side;
      for (let ty = cy - reach; ty <= cy + reach; ty += 1) {
        for (let tx = cx - reach; tx <= cx + reach; tx += 1) {
          const slot = wrap(ty) * side + wrap(tx);
          const key = `${tx},${ty}`;
          if (held[slot] === key) continue;
          if (!planted) {
            mesh.instanceMatrix.clearUpdateRanges();
            mesh.instanceColor.clearUpdateRanges();
          }
          held[slot] = key;
          plant(slot, tx, ty);
          planted = true;
        }
      }
      if (planted) {
        if (packed) pack();
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
      }
    },
  };
}

export function buildWeeds(terrain, coverCanvas, { share = 1 } = {}) {
  const cover = coverReader(coverCanvas, terrain.size);
  const rng = createRng(terrain.seed, 'weed-shapes');
  const layers = [
    createLayer(terrain, cover, 'tuft', tuftGeometry(rng), share),
    createLayer(terrain, cover, 'stalk', stalkGeometry(rng), share),
    createLayer(terrain, cover, 'scrub', scrubGeometry(rng), share),
  ];
  const at = { x: 0, y: 0, z: 0 };
  let cell = '';
  return {
    meshes: layers.map((layer) => layer.mesh),
    follow(camera) {
      const e = camera.matrixWorld.elements;
      threePosToSim(e[12], e[13], e[14], at);
      /* Every square's side is a multiple of 4 m: nothing changes inside 4 m. */
      const now = `${Math.floor(at.x / 4)},${Math.floor(at.y / 4)}`;
      if (now === cell) return;
      cell = now;
      for (const layer of layers) layer.follow(at);
    },
  };
}
