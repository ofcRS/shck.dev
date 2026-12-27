/*
 * roadmesh.js: the roads' surface seen close: one ribbon mesh over all
 * roads, laid on the ground, with wheel ruts worn down to wet earth, dirty
 * snow packed between them and ragged edges. The painted ground map already shows the roads from above at a
 * metre a texel; this is for flying along one at 3 m, which is where the
 * targets are.
 *
 * The ground under a road is level across (src/world/carve.js), so a ribbon
 * two vertices wide follows it. It is drawn after the ground, without
 * writing depth and with a polygon offset, so it never fights the ground
 * for the same pixels however far away it is.
 *
 *   buildRoadMesh(terrain) -> THREE.Mesh | null
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { simPosToThree } from './frame.js';
import { GROUND, SNOW_DIRTY, SNOW } from './palette.js';
import { clearOfTown } from './townground.js';
import { createRng } from '../util/rng.js';
import { hash2 } from '../world/noise.js';

/* The ribbon is this much wider than the road each side: the ragged edge. */
const SHOULDER = 0.9;
/* One vertex pair every so many road points (they are 0.95 m apart). */
const EVERY = 2;
/* The texture repeats every this many metres along the road. */
const TILE = 12;
const ACROSS = 128;
const ALONG = 512;

/* Value noise that repeats every `period` cells in y. */
function wrapNoise(seed, x, y, period) {
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  const tx = x - fx;
  const ty = y - fy;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const at = (i, j) => hash2(seed, i, ((j % period) + period) % period) / 4294967296;
  const top = at(fx, fy) + (at(fx + 1, fy) - at(fx, fy)) * sx;
  const bottom = at(fx, fy + 1) + (at(fx + 1, fy + 1) - at(fx, fy + 1)) * sx;
  return top + (bottom - top) * sy;
}

/* Packed snow with two muddy ruts and a whiter strip between them; alpha
 * falls away at a wandering edge. x runs across the road, y along it. */
function roadTexture(seed) {
  const rng = createRng(seed, 'road-surface');
  const s1 = rng.next();
  const s2 = rng.next();
  const dirt = new THREE.Color(GROUND.road);
  const rut = new THREE.Color(GROUND.roadRut);
  const packed = new THREE.Color(SNOW_DIRTY);
  const crown = new THREE.Color(SNOW).multiplyScalar(0.92);
  const grass = new THREE.Color(GROUND.roadVerge);
  const white = new THREE.Color();
  const c = new THREE.Color();
  const data = new Uint8Array(ACROSS * ALONG * 4);
  for (let y = 0; y < ALONG; y += 1) {
    /* Where the ruts and the edges are on this row. */
    const sway = (wrapNoise(s1, 0.5, y / 64, ALONG / 64) - 0.5) * 0.06;
    const edge = 0.1 + 0.07 * wrapNoise(s1, 9.5, y / 24, ALONG / 24);
    const edge2 = 0.1 + 0.07 * wrapNoise(s1, 17.5, y / 24, ALONG / 24);
    for (let x = 0; x < ACROSS; x += 1) {
      const u = (x + 0.5) / ACROSS;
      const grain = wrapNoise(s2, x / 3, y / 3, Math.round(ALONG / 3) + 1) * 0.5 + hash2(s2, x, y) / 4294967296 * 0.5;
      const blot = wrapNoise(s2 + 5, x / 14, y / 20, Math.round(ALONG / 20) + 1);
      const fromRut = Math.min(Math.abs(u - (0.33 + sway)), Math.abs(u - (0.67 + sway)));
      const inRut = 1 - Math.min(1, fromRut / 0.075);
      const inCrown = 1 - Math.min(1, Math.abs(u - (0.5 + sway)) / 0.07);
      /* 0 between the ruts .. 1 outside them. */
      const beside = Math.min(1, Math.max(0, (Math.abs(u - (0.5 + sway)) - 0.22) / 0.12));
      /* How much snow is left here: most between the ruts and at the
       * sides, broken by the same grain that roughens the dirt. */
      const lie = 0.42 + 1.1 * (blot - 0.5) + 0.8 * (grain - 0.5) + 0.3 * inCrown - 1.0 * inRut;
      const snow = Math.min(1, Math.max(0, lie / 0.4 + 0.2));
      c.copy(dirt).lerp(rut, Math.min(1, inRut * (0.8 + 0.4 * blot)));
      c.lerp(grass, inCrown * 0.6);
      c.multiplyScalar(0.8 + 0.4 * grain);
      c.lerp(white.copy(packed).lerp(crown, Math.max(inCrown, beside)), snow * 0.92);
      const alpha = Math.min(1, Math.max(0, (u - edge * (0.3 + 1.4 * grain)) / 0.09)) * Math.min(1, Math.max(0, (1 - u - edge2 * (0.3 + 1.4 * grain)) / 0.09));
      /* Outside the ruts the snow is the ground's own, a little trodden. */
      const veil = 1 - beside * snow * (0.55 + 0.45 * Math.min(1, blot * 1.4));
      const i = (y * ACROSS + x) * 4;
      /* The colours are sRGB hex read as linear numbers here; convert back. */
      c.convertLinearToSRGB();
      data[i] = Math.round(255 * c.r);
      data[i + 1] = Math.round(255 * c.g);
      data[i + 2] = Math.round(255 * c.b);
      data[i + 3] = Math.round(255 * alpha * veil);
    }
  }
  const texture = new THREE.DataTexture(data, ACROSS, ALONG, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 16;
  texture.needsUpdate = true;
  return texture;
}

export function buildRoadMesh(terrain) {
  if (terrain.roads.length === 0) return null;
  const positions = [];
  const uvs = [];
  const index = [];
  const v = new THREE.Vector3();
  for (const road of terrain.roads) {
    const pts = road.points;
    const reach = road.width / 2 + SHOULDER;
    const first = positions.length / 3;
    let pairs = 0;
    /* In a town it is a street, drawn there. */
    const shown = [];
    for (let i = 0; i < pts.length; i += EVERY) {
      /* The last pair sits on the road's last point. */
      const k = i + EVERY >= pts.length ? pts.length - 1 : i;
      const a = pts[Math.max(0, k - 1)];
      const b = pts[Math.min(pts.length - 1, k + 1)];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const nx = -(b.y - a.y) / len;
      const ny = (b.x - a.x) / len;
      for (const side of [1, -1]) {
        const x = pts[k].x + nx * reach * side;
        const y = pts[k].y + ny * reach * side;
        simPosToThree(x, y, terrain.heightAt(x, y), v);
        positions.push(v.x, v.y, v.z);
        uvs.push(side > 0 ? 0 : 1, (k * (road.length / (pts.length - 1))) / TILE);
      }
      shown.push(clearOfTown(terrain, pts[k].x, pts[k].y));
      pairs += 1;
    }
    for (let p = 0; p < pairs - 1; p += 1) {
      if (!shown[p] || !shown[p + 1]) continue;
      const a = first + 2 * p;
      index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  /* Lit as level ground, like the ground beneath it. */
  const normals = new Float32Array(positions.length);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  const material = new THREE.MeshLambertMaterial({
    map: roadTexture(terrain.seed),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: THREE.DoubleSide,
  });
  return new THREE.Mesh(geometry, material);
}
