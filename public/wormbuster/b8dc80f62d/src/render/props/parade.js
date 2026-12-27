/*
 * parade.js: what the things of 'parade' look like: { type: ... } of
 * ../props.js.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { createKit, noise3 } from '../meshkit.js';

const RED = 0x8e1d1a;
const PLANK = 0x8d7a5c;
const STEEL = 0x3b3d3f;
const BLACK = 0x17181a;

/* Boards nobody has planed; every one its own. */
const board = (seed) => (x, y, z, nx, ny, nz, out) => out.setHex(PLANK).multiplyScalar(0.72 + 0.16 * Math.sin(seed * 12.9) + 0.34 * noise3(x * 3 + seed * 5, y * 30, z * 26));

/* broken: what is left standing when somebody has flown into it. The floor
 * stays where it was: they may still have to stand on it. */
function stand(broken = false) {
  const k = createKit();
  const [deep, wide, high] = [2.4, 7.4, 0.6];
  for (let i = 0; i < 9; i += 1) {
    const x = -wide / 2 + (i + 0.5) * (wide / 9);
    if (broken && (i === 4 || i === 5)) continue;
    const slip = broken ? 0.12 * Math.sin(i * 4.7) : 0;
    k.box([wide / 9 - 0.025, 0.045, deep], board(i + 1), { at: [x, high - 0.0225 - Math.abs(slip) * 0.3, slip], turn: [slip * 0.2, slip * 0.3, 0] });
  }
  for (const x of [-3.5, -1.2, 1.2, 3.5]) {
    for (const z of [-1.05, 1.05]) k.box([0.09, high - 0.04, 0.09], board(x + z), { at: [x, high / 2, z] });
    k.box([0.05, 0.1, deep - 0.2], board(x), { at: [x, high - 0.1, 0] });
  }
  /* Cloth round the front, tacked up in swags, and a rail to hold on to. */
  for (let i = 0; i < 12; i += 1) {
    if (broken && i > 4 && i < 9) continue;
    const g = new THREE.PlaneGeometry(wide / 12, 0.46, 8, 4);
    const pos = g.attributes.position;
    for (let j = 0; j < pos.count; j += 1) {
      const u = pos.getX(j) / (wide / 12);
      const v = 0.5 - pos.getY(j) / 0.46;
      pos.setXYZ(j, pos.getX(j), pos.getY(j) - v * 0.1 * Math.cos(u * Math.PI), -0.02 - 0.05 * v * (1 + Math.cos(u * 6 * Math.PI)));
    }
    g.computeVertexNormals();
    k.add(g, (x, y, z, nx, ny, nz, out) => out.setHex(RED).multiplyScalar(0.6 + 0.35 * Math.abs(nz) + 0.2 * noise3(x * 9, y * 9, 1)), { at: [-wide / 2 + (i + 0.5) * (wide / 12), high - 0.24, -deep / 2 - 0.01] });
  }
  for (let i = 0; i < 6; i += 1) {
    if (broken && (i === 2 || i === 3)) continue;
    const x = -wide / 2 + 0.06 + (i * (wide - 0.12)) / 5;
    k.box([0.06, 0.95, 0.06], board(i), { at: [x, high + 0.47, -deep / 2 + 0.06], turn: broken ? [0.25 * Math.sin(i * 3), 0, 0.3 * Math.cos(i * 5)] : [0, 0, 0] });
  }
  if (!broken) k.box([wide, 0.05, 0.09], board(3), { at: [0, high + 0.95, -deep / 2 + 0.06] });
  /* Two steps up at the back, one of them a crate. */
  k.box([0.9, 0.2, 0.36], board(8), { at: [2.6, 0.1, deep / 2 + 0.6] });
  k.box([0.9, 0.4, 0.32], board(7), { at: [2.6, 0.2, deep / 2 + 0.2] });
  return k.build();
}

/* The way it goes round is laid with it, from end to end; about where the
 * tank turns in there is a hole, and by now a rather large one. */
function carpet() {
  const [wide, long] = [12, 2.7];
  const [nx, nz] = [150, 36];
  const hole = [1.35, 0.28];
  const positions = [];
  const height = (x, z) => 0.05 + 0.012 * noise3(x * 1.6 + 9, 1, z * 2.2) + 0.03 * Math.exp(-(((Math.hypot(x - hole[0], (z - hole[1]) * 1.25) - 0.62) / 0.1) ** 2));
  const gone = (x, z) => Math.hypot(x - hole[0], (z - hole[1]) * 1.25) < 0.5 + 0.22 * noise3(x * 4, 3, z * 4);
  for (let i = 0; i < nx; i += 1) {
    for (let j = 0; j < nz; j += 1) {
      const [x0, x1] = [i, i + 1].map((n) => (n / nx - 0.5) * wide);
      const [z0, z1] = [j, j + 1].map((n) => (n / nz - 0.5) * long);
      if (gone((x0 + x1) / 2, (z0 + z1) / 2)) continue;
      /* The ends have come unsewn. */
      if ((i === 0 || i === nx - 1) && (j * 7) % 3 === 0) continue;
      const p = (x, z) => [x, height(x, z), z];
      positions.push(...p(x0, z0), ...p(x0, z1), ...p(x1, z1), ...p(x0, z0), ...p(x1, z1), ...p(x1, z0));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  g.computeVertexNormals();
  const edge = new THREE.Color(0x9a7d3a);
  const mud = new THREE.Color(0x4a3d33);
  const burnt = new THREE.Color(0x1a1210);
  return createKit().add(g, (x, y, z, a, b, c, out) => {
    out.setHex(RED).multiplyScalar(0.72 + 0.4 * noise3(x * 11, 2, z * 11));
    if (Math.abs(Math.abs(z) - (long / 2 - 0.16)) < 0.05) out.copy(edge);
    /* The two tracks, every few minutes since the morning. */
    const worn = Math.exp(-(((Math.abs(z) - 0.74) / 0.17) ** 2));
    out.lerp(mud, 0.62 * worn * (0.5 + 0.8 * noise3(x * 6, 5, z * 6)));
    out.lerp(burnt, Math.min(0.85, 1.3 * Math.exp(-(((Math.hypot(x - hole[0], (z - hole[1]) * 1.25) - 0.55) / 0.13) ** 2))));
  }).build();
}

function strip() {
  const g = new THREE.PlaneGeometry(0.9, 1.4, 4, 6);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i += 1) pos.setZ(i, 0.09 * Math.sin(pos.getY(i) * 5 + pos.getX(i) * 2));
  g.rotateX(-Math.PI / 2).computeVertexNormals();
  return createKit().add(g, RED).build();
}

function microphone() {
  const k = createKit();
  k.tube([0, 0, 0], [0, 0.03, 0], 0.15, STEEL, { sides: 16, end: 0.13 });
  k.tube([0, 0.02, 0], [0, 1.3, 0], 0.011, 0x8b8d8e, { sides: 7 });
  k.tube([0, 1.28, 0], [0, 1.38, -0.1], 0.009, 0x8b8d8e, { sides: 6 });
  k.add(new THREE.SphereGeometry(1, 12, 8), 0xa9abaa, { at: [0, 1.42, -0.13], scale: [0.045, 0.062, 0.045], turn: [-0.5, 0, 0] });
  return k.build();
}

/* Two horns on one post, and the wire goes nowhere. */
function horn() {
  const k = createKit();
  k.box([0.6, 0.1, 0.6], 0x77756f, { at: [0, 0.05, 0] });
  k.tube([0, 0, 0], [0, 3.4, 0], 0.045, STEEL, { sides: 8 });
  for (const [turn, y] of [[-0.55, 3.2], [0.55, 2.95]]) {
    const bell = new THREE.CylinderGeometry(0.31, 0.07, 0.42, 18, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.3);
    k.add(bell, 0x7d8084, { at: [0, y, 0], turn: [-0.1, turn, 0] });
    const rim = new THREE.TorusGeometry(0.31, 0.014, 6, 18).translate(0, 0, -0.51);
    k.add(rim, 0x9a9c9c, { at: [0, y, 0], turn: [-0.1, turn, 0] });
    k.add(new THREE.CylinderGeometry(0.08, 0.08, 0.16, 10).rotateX(Math.PI / 2), BLACK, { at: [0, y, 0], turn: [-0.1, turn, 0] });
  }
  k.tube([0.05, 2.9, 0.03], [0.09, 0.6, 0.05], 0.008, BLACK, { sides: 4 });
  k.tube([0.09, 0.6, 0.05], [0.5, 0.02, 0.35], 0.008, BLACK, { sides: 4 });
  return k.build();
}

export default {
  stand: {
    build: () => stand(), remains: () => stand(true),
    pieces: [{ build: () => createKit().box([0.17, 0.03, 1.15], board(2)).build(), count: 9, drag: 0.2 }, { build: strip, count: 2, drag: 3 }],
  },
  redcarpet: { build: carpet, shade: false, pieces: [{ build: strip, count: 6, drag: 2.5 }] },
  microphone: { build: microphone, colour: STEEL, shade: false },
  horn: { build: horn, colour: 0x7d8084 },
};
