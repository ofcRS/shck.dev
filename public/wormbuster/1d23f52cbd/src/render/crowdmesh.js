/*
 * crowdmesh.js: many men for the price of a few. Every one of them keeps the
 * joints and the movements of soldiermodel.js; only those nearest the camera
 * are also drawn from it. The rest are drawn bone by bone with everybody
 * else's of the same shape, from a coarse copy of it: at that distance a
 * corner of it is a pixel or two wide.
 *
 *   createCrowd(soldiers) -> {
 *     group,           for the scene
 *     meshes,          [THREE.InstancedMesh], for thermal.js markHot
 *     update(eye, people),   after everybody has been posed and placed. eye:
 *                      a THREE.Vector3, or null: nobody is near. people[i]
 *                      has a health, 'ok' | 'wounded' | 'dead', and a heat
 *     setThermal(on),  from the next update on each man's instances carry how
 *                      warm he is in place of his colour, and thermal.js
 *                      reads it from there
 *   }
 * Who has lost something is drawn from the bones he has left.
 *
 *   coarse(geometry, cell) -> THREE.BufferGeometry    the copy: everything
 *                      within one cell of so many metres becomes one corner
 *
 * soldiers are createSoldier's, of a few shapes: those of one kit and
 * headgear must have been given the same `parts`, or nothing is saved.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { createClothMaterial } from './meshkit.js';

/* So many are drawn whole, if they are nearer than this, metres. */
const WHOLE = 6;
const WHOLE_WITHIN = 13;
/* The size of a corner, metres; a rifle is thinner than a man. */
const CELL = 0.048;
const CELL_THIN = 0.026;
/* Blood and soot, from too far off to see where. */
const TINT = { ok: new THREE.Color(1, 1, 1), wounded: new THREE.Color(0.86, 0.66, 0.64), dead: new THREE.Color(0.7, 0.44, 0.42) };

export function coarse(geometry, cell = CELL) {
  const { position, color } = geometry.attributes;
  const index = geometry.index;
  const corners = new Map();
  const sums = [];
  const cornerOf = (i) => {
    const key = `${Math.round(position.getX(i) / cell)},${Math.round(position.getY(i) / cell)},${Math.round(position.getZ(i) / cell)}`;
    let c = corners.get(key);
    if (c === undefined) {
      c = sums.length;
      corners.set(key, c);
      sums.push([0, 0, 0, 0, 0, 0, 0]);
    }
    const s = sums[c];
    s[0] += position.getX(i); s[1] += position.getY(i); s[2] += position.getZ(i);
    s[3] += color ? color.getX(i) : 1; s[4] += color ? color.getY(i) : 1; s[5] += color ? color.getZ(i) : 1;
    s[6] += 1;
    return c;
  };
  const triangles = [];
  const seen = new Set();
  /* Of a head that shares its vertices with a helmet, only its own. */
  const { start, count } = geometry.drawRange;
  const end = Math.min(start + count, index ? index.count : position.count);
  for (let k = start; k < end; k += 3) {
    const [a, b, c] = [0, 1, 2].map((j) => cornerOf(index ? index.getX(k + j) : k + j));
    if (a === b || b === c || a === c) continue;
    const least = Math.min(a, b, c);
    const key = a === least ? `${a},${b},${c}` : b === least ? `${b},${c},${a}` : `${c},${a},${b}`;
    if (seen.has(key)) continue;
    seen.add(key);
    triangles.push(a, b, c);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(sums.flatMap(([x, y, z, , , , n]) => [x / n, y / n, z / n]), 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(sums.flatMap(([, , , r, g, b, n]) => [r / n, g / n, b / n]), 3));
  out.setIndex(triangles);
  out.computeVertexNormals();
  return out;
}

export function createCrowd(soldiers) {
  const group = new THREE.Group();
  const { material } = createClothMaterial();
  /* Of each shape, as many as there could be at once. */
  const shapes = new Map();
  for (const { bones, spare } of soldiers) {
    for (const bone of [...Object.values(bones), ...spare]) {
      const shape = shapes.get(bone.geometry) ?? { most: 0, name: bone.name, heat: bone.userData.heat ?? 1, mesh: null, used: 0 };
      shape.most += 1;
      shapes.set(bone.geometry, shape);
    }
  }
  for (const [geometry, shape] of shapes) {
    /* Nobody sees eyes from there. */
    if (shape.name === 'gaze' || shape.name === 'lids') continue;
    const low = coarse(geometry, shape.name === 'rifle' ? CELL_THIN : CELL);
    if (!low.index.count) continue;
    shape.mesh = new THREE.InstancedMesh(low, material, shape.most);
    shape.mesh.setColorAt(0, TINT.ok);
    shape.mesh.count = 0;
    shape.mesh.frustumCulled = false;
    shape.mesh.name = shape.name;
    shape.mesh.userData.heat = shape.heat;
    /* The scene disposes geometries and materials; the instance buffers go
     * with them. */
    const { mesh } = shape;
    low.addEventListener('dispose', () => mesh.dispose());
    group.add(mesh);
  }
  const place = new THREE.Matrix4();
  const warm = new THREE.Color();
  let thermal = false;
  const far = soldiers.map(() => Infinity);
  const order = soldiers.map((_, i) => i);

  return {
    group,
    meshes: group.children.slice(),
    setThermal(on) { thermal = on; },
    update(eye, people) {
      soldiers.forEach((s, i) => { far[i] = eye ? eye.distanceTo(s.group.position) : Infinity; });
      order.sort((a, b) => far[a] - far[b]);
      for (const shape of shapes.values()) shape.used = 0;
      order.forEach((i, rank) => {
        const { group: figure, bones } = soldiers[i];
        figure.visible = rank < WHOLE && far[i] < WHOLE_WITHIN;
        if (figure.visible) return;
        figure.updateMatrix();
        const { health, heat } = people[i];
        const tint = thermal ? warm.setRGB(heat, heat, heat) : TINT[health] ?? TINT.ok;
        for (const bone of Object.values(bones)) {
          const shape = shapes.get(bone.geometry);
          if (!bone.visible || !shape?.mesh) continue;
          bone.updateMatrix();
          shape.mesh.setMatrixAt(shape.used, place.multiplyMatrices(figure.matrix, bone.matrix));
          shape.mesh.setColorAt(shape.used, tint);
          shape.used += 1;
        }
      });
      for (const { mesh, used } of shapes.values()) {
        if (!mesh) continue;
        mesh.count = used;
        mesh.visible = used > 0;
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
      }
    },
  };
}
