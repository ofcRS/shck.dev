/*
 * washermesh.js: the washing machine of the first sortie. Somebody carried
 * it this far and thought better of it. It stands on a tarpaulin on trodden
 * earth, because a white box in a white field is no target at all.
 *
 *   createWasherMesh(target, { terrain }?) -> {
 *     group,     THREE.Group, in place, for the scene
 *     wreck(),   from now on: a bent black shell, and the drum beside it
 *   }
 *
 * target is hunt.target, { x, y, z, heading } in the physics frame, z the
 * ground; its door looks along the heading. With the terrain the tarpaulin
 * lies along the slope. Nothing here is solid: the box that is hit belongs
 * to src/sim/flight.js. One draw call whole, two as a wreck. The shapes are
 * assets/models/washer.glb; if that did not load, plainer ones coded below.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { simPosToThree, simDirToThree, simHeadingToThree } from './frame.js';
import { createClothMaterial, createKit, noise3 } from './meshkit.js';
import { model, joinPieces } from './models.js';

/* How crooked it stands: leaning back a little and to one side. */
const LEAN = [0.035, 0, -0.055];
/* The patch it stands on lies a hand above the ground, so that unevenness
 * does not swallow it. */
const LIFT = 0.045;
/* Where the drum comes to rest, and how it lies, in the machine's frame. */
const DRUM_AT = [0.98, 0.3, -0.62];
const DRUM_TURN = [0.5, 0.6, 0];

const UP = new THREE.Vector3(0, 1, 0);

const MUD = new THREE.Color(0x5e4e3b);
const GRIME = new THREE.Color(0x9a9383);
const EARTH = new THREE.Color(0x40352a);
const SLUSH = new THREE.Color(0x908a80);
/* A builder's tarpaulin, faded: the one colour that a winter field has not got,
 * and so the one that is seen from the launch, when the machine is a few
 * picture lines high. */
const TARP = new THREE.Color(0x4f7da6);
const TARP_BACK = new THREE.Color(0x4a6378);
const SOOT = new THREE.Color(0x1a1715);
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const blotch = (x, y, z) => 0.65 * noise3(x * 9 + 2, y * 9, z * 9) + 0.35 * noise3(x * 27, y * 27, z * 27);

/* Worn paint: every colour a little uneven, so that no face is flat. */
const worn = (x, y, z, nx, ny, nz, out) => out.multiplyScalar(0.86 + 0.22 * noise3(x * 13, y * 13, z * 13) + 0.05 * ny);

/* The white enamel has been across fields: mud thrown up from below, grime
 * in streaks above it. */
function travelled(x, y, z, nx, ny, nz, out, material) {
  worn(x, y, z, nx, ny, nz, out);
  if (!material.startsWith('enamel')) return;
  const n = blotch(x, y, z);
  out.lerp(GRIME, clamp01(0.55 - y * 0.7) * clamp01(n * 2.4 - 0.5));
  out.lerp(MUD, clamp01((0.24 + 0.3 * (n - 0.5) - y) * 9) * 0.9);
}

/* Trodden earth in the middle, dirty slush where the snow takes over. */
const GROUND = new Set(['earth', 'grit', 'slush']);
function trodden(x, y, z, nx, ny, nz, out, material) {
  if (GROUND.has(material)) out.copy(EARTH).lerp(SLUSH, clamp01((Math.hypot(x * 0.9, z) - 1.25) * 3 + 1.6 * (blotch(x * 0.5, 0, z * 0.5) - 0.5)));
  else if (material === 'tarp') out.copy(TARP).lerp(EARTH, clamp01(blotch(x * 0.4, 3, z * 0.4) * 3 - 1.7) * 0.6);
  else if (material === 'tarp_dark') out.copy(TARP_BACK);
  worn(x, y, z, nx, ny, nz, out);
}

/* Burnt from the inside out; what enamel is left is the colour of a tooth. */
function charred(x, y, z, nx, ny, nz, out, material) {
  worn(x, y, z, nx, ny, nz, out);
  const n = blotch(x + 4, y, z);
  if (material.startsWith('enamel') || material === 'drum_steel') out.lerp(SOOT, clamp01((n - 0.3) * 6) * 0.94);
}

function plainShapes() {
  const disc = (r, d) => new THREE.CylinderGeometry(r, r, d, 28).rotateX(Math.PI / 2);
  const earth = createKit();
  earth.add(new THREE.CylinderGeometry(1.5, 1.7, 0.12, 18), 0x4b4033, { at: [0, -0.045, 0] });
  earth.box([2.3, 0.02, 1.9], 0x4f7da6, { at: [0, 0.025, 0], turn: [0, 0.2, 0] });
  const body = createKit();
  body.box([0.62, 0.84, 0.58], 0xc9cac6, { at: [0, 0.46, 0] });
  body.box([0.64, 0.03, 0.6], 0xd5d6d2, { at: [0, 0.89, 0] });
  body.box([0.6, 0.04, 0.54], 0x2b2c2d, { at: [0, 0.03, 0] });
  body.box([0.58, 0.11, 0.02], 0xaeb0ae, { at: [0, 0.8, -0.295] });
  body.add(disc(0.245, 0.04), 0x8b9093, { at: [0, 0.42, -0.3] });
  body.add(disc(0.2, 0.05), 0x101316, { at: [0, 0.42, -0.31] });
  body.box([0.05, 0.85, 0.61], 0x8a5b34, { at: [0.28, 0.47, 0] });
  const wreck = createKit();
  wreck.box([0.62, 0.7, 0.02], 0x1f1c1a, { at: [0, 0.36, 0.28], turn: [0.16, 0, 0] });
  for (const s of [-1, 1]) wreck.box([0.02, 0.62, 0.56], 0x2a2522, { at: [s * 0.36, 0.3, 0], turn: [0, s * 0.12, -s * 0.24] });
  wreck.box([0.64, 0.02, 0.58], 0x3d3a37, { at: [0.12, 0.62, 0.2], turn: [0.7, 0.2, 0.2] });
  wreck.box([0.4, 0.2, 0.3], 0x4a4744, { at: [0, 0.1, 0.05] });
  const drum = createKit();
  drum.add(new THREE.CylinderGeometry(0.24, 0.24, 0.32, 20).rotateZ(Math.PI / 2), 0x55585a);
  return { tarp: earth.build(), body: body.build(), wreck: wreck.build(), drum: drum.build() };
}

function shapes() {
  const nodes = model('washer')?.nodes;
  if (!nodes || !['body', 'tarp', 'wreck', 'drum'].every((name) => nodes[name])) return plainShapes();
  const { body, tarp, wreck, drum } = nodes;
  return { body: body.geometry, tarp: tarp.geometry, wreck: wreck.geometry, drum: drum.geometry };
}

export function createWasherMesh(target, { terrain = null } = {}) {
  const { x, y, z, heading = 0 } = target;
  const shape = shapes();
  const { material } = createClothMaterial();
  const group = new THREE.Group();
  const turn = new THREE.Quaternion();
  simPosToThree(x, y, z, group.position);
  simHeadingToThree(Math.cos(heading), Math.sin(heading), turn);
  if (terrain) {
    const e = 1.2;
    const normal = new THREE.Vector3();
    simDirToThree(-(terrain.heightAt(x + e, y) - terrain.heightAt(x - e, y)) / (2 * e), -(terrain.heightAt(x, y + e) - terrain.heightAt(x, y - e)) / (2 * e), 1, normal);
    group.quaternion.setFromUnitVectors(UP, normal.normalize());
  }
  group.quaternion.multiply(turn);

  const mesh = new THREE.Mesh(joinPieces([
    { geometry: shape.tarp, tint: trodden, at: [0, LIFT, 0] },
    { geometry: shape.body, tint: travelled, turn: LEAN, at: [0, LIFT, 0] },
  ]), material);
  group.add(mesh);
  let whole = true;

  return {
    group,
    wreck() {
      if (!whole) return;
      whole = false;
      mesh.geometry.dispose();
      const scorched = (px, py, pz, nx, ny, nz, out, material) => {
        trodden(px, py, pz, nx, ny, nz, out, material);
        /* The blast blackens the tarpaulin, less the further out. */
        const near = Math.max(0, 1 - Math.hypot(px, pz) / 1.7);
        out.multiplyScalar(1 - 0.85 * Math.min(1, near * (0.7 + 0.9 * noise3(px * 4, py, pz * 4))));
      };
      mesh.geometry = joinPieces([
        { geometry: shape.tarp, tint: scorched, at: [0, LIFT, 0] },
        { geometry: shape.wreck, tint: charred, turn: [0, 0.16, 0], at: [0, LIFT, 0] },
      ]);
      const drum = new THREE.Mesh(joinPieces([{ geometry: shape.drum, tint: charred }]), material);
      drum.position.set(...DRUM_AT);
      drum.rotation.set(DRUM_TURN[0], DRUM_TURN[1], DRUM_TURN[2], 'YXZ');
      group.add(drum);
    },
  };
}
