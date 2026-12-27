/*
 * roof.js: what the things of 'roof' look like: { type: ... } of ../props.js.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { createKit, noise3 } from '../meshkit.js';

const ZINC = 0x7f8686;
const PIPE = 0x6d7376;
const BLACK = 0x1b1c1e;
const CANVAS = 0x39452f;

/* The cloth: metres of it, from the pole to the left, and the wind in it. */
const CLOTH = { long: 2.6, high: 1.72, foot: 2.68 };

/* A sheet of no country. It has been down a few times today. */
function sheet(u, v, out) {
  const dirt = noise3(u * 2.3 + 4, v * 2.7, 1.7);
  const smudge = noise3(u * 7 + 11, v * 6, 8.1);
  out.setHex(0xd6d8d4);
  out.lerp(new THREE.Color(0x6f6a5f), Math.min(0.8, Math.max(0, dirt - 0.52) * 2.4 + Math.max(0, smudge - 0.6) * 1.2 + 0.24 * Math.max(0, u / CLOTH.long - 0.7)));
}

function cloth() {
  const g = new THREE.PlaneGeometry(CLOTH.long, CLOTH.high, 22, 10);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const u = CLOTH.long / 2 - pos.getX(i);
    const v = pos.getY(i);
    /* It hangs from its upper corner and runs in waves away from the pole. */
    const loose = Math.min(1, u / 0.7);
    pos.setXYZ(i, -0.04 - u * (0.95 - 0.02 * v), CLOTH.foot + CLOTH.high / 2 + v - 0.075 * u * (0.6 + 0.4 * loose), loose * (0.15 * Math.sin(u * 3.1 - v * 0.9) + 0.05 * Math.sin(u * 6.3 + v * 2)));
  }
  g.computeVertexNormals();
  return g;
}

function flag() {
  const k = createKit();
  /* A pail, what was poured into it, and a pipe not quite in the middle. */
  k.loft([
    { y: 0, w: 0.135, d: 0.135 }, { y: 0.02, w: 0.14, d: 0.14 }, { y: 0.29, w: 0.18, d: 0.18 }, { y: 0.305, w: 0.192, d: 0.192 }, { y: 0.318, w: 0.19, d: 0.19 },
  ], (x, y, z, nx, ny, nz, out) => out.setHex(ZINC).multiplyScalar(0.62 + 0.5 * noise3(x * 26, y * 19, z * 26)), { sides: 20 });
  k.add(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 18), (x, y, z, nx, ny, nz, out) => out.setHex(0x8c8a84).multiplyScalar(0.7 + 0.45 * noise3(x * 40, 2, z * 40)), { at: [0, 0.285, 0] });
  k.tube([0, 0.2, 0], [0, 4.44, 0], 0.026, PIPE, { sides: 9 });
  k.add(new THREE.SphereGeometry(0.06, 12, 9), 0x9a8b55, { at: [0, 4.49, 0] });
  /* Tied on with wire. */
  for (const y of [2.72, 3.5, 4.34]) k.tube([0, y - 0.02, 0], [0, y + 0.02, 0], 0.034, 0x9d9f9c, { sides: 8 });
  k.add(cloth(), (x, y, z, nx, ny, nz, out) => {
    sheet(-x, y, out);
    out.multiplyScalar(0.9 + 0.22 * nx + 0.05 * Math.abs(nz));
  });
  return k.build();
}

/* What is left of it: the pail, and a stump. */
function pail() {
  const k = createKit();
  k.loft([
    { y: 0, w: 0.15, d: 0.13 }, { y: 0.12, w: 0.17, d: 0.15 }, { y: 0.27, w: 0.2, d: 0.14 },
  ], ZINC, { sides: 14, wrinkle: 0.02, seed: 3 });
  k.tube([0, 0.2, 0], [0.12, 0.62, 0.05], 0.026, PIPE, { sides: 8 });
  return k.build();
}

function rag() {
  const g = new THREE.PlaneGeometry(0.75, 0.6, 5, 4);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i += 1) pos.setZ(i, 0.07 * Math.sin(pos.getX(i) * 9 + 5 * pos.getY(i)));
  g.rotateX(-Math.PI / 2);
  g.computeVertexNormals();
  return createKit().add(g, (x, y, z, nx, ny, nz, out) => sheet(x + 1, z, out)).build();
}

function camera() {
  const k = createKit();
  const head = 1.27;
  for (const a of [0.5, 2.6, 4.7]) {
    const [x, z] = [0.34 * Math.sin(a), 0.34 * Math.cos(a)];
    k.tube([x, 0.01, z], [x * 0.5, head * 0.52, z * 0.5], 0.011, 0x2a2b2e, { sides: 6 });
    k.tube([x * 0.52, head * 0.48, z * 0.52], [0, head - 0.07, 0], 0.017, BLACK, { sides: 6 });
  }
  k.tube([0, head - 0.12, 0], [0, head, 0], 0.028, BLACK, { sides: 8 });
  k.tube([0, head - 0.02, 0.02], [-0.13, head - 0.18, 0.3], 0.009, BLACK, { sides: 5 });
  k.box([0.15, 0.105, 0.08], BLACK, { at: [0, head + 0.065, 0] });
  k.box([0.07, 0.045, 0.06], BLACK, { at: [0, head + 0.135, 0] });
  k.tube([0, head + 0.06, -0.03], [0, head + 0.06, -0.16], 0.042, 0x232427, { sides: 14 });
  k.tube([0, head + 0.06, -0.15], [0, head + 0.06, -0.175], 0.049, 0x101113, { sides: 14 });
  k.add(new THREE.CircleGeometry(0.036, 14), 0x51607a, { at: [0, head + 0.06, -0.177], turn: [0, Math.PI, 0] });
  /* The microphone wears something against the wind. */
  k.add(new THREE.SphereGeometry(1, 10, 8), 0x6b6860, { at: [0, head + 0.19, -0.06], scale: [0.034, 0.034, 0.09] });
  return k.build();
}

/* Recording. */
const tally = () => createKit().add(new THREE.SphereGeometry(0.014, 8, 6), (x, y, z, nx, ny, nz, out) => out.setRGB(3.2, 0.12, 0.06), { at: [0.05, 1.39, -0.045] }).build();

function megaphone() {
  const k = createKit();
  const shell = new THREE.CylinderGeometry(0.105, 0.035, 0.24, 16, 1, true).rotateX(-Math.PI / 2);
  k.add(shell, 0xa8aaa4, { at: [0, 0.11, -0.09] });
  k.tube([0, 0.11, 0.02], [0, 0.11, 0.12], 0.037, 0x8a2f25, { sides: 12 });
  k.tube([0, 0.1, 0.05], [0, 0.0, 0.07], 0.013, BLACK, { sides: 6 });
  return k.build();
}

function folding() {
  const k = createKit();
  const bar = (a, b) => k.tube(a, b, 0.012, 0x9a9c9a, { sides: 6 });
  for (const x of [-0.24, 0.24]) {
    bar([x, 0, -0.2], [x, 0.44, 0.2]);
    bar([x, 0, 0.2], [x, 0.44, -0.2]);
    bar([x, 0.4, 0.17], [x, 0.84, 0.25]);
  }
  k.box([0.5, 0.012, 0.42], CANVAS, { at: [0, 0.425, 0], turn: [-0.05, 0, 0] });
  k.box([0.5, 0.2, 0.012], CANVAS, { at: [0, 0.72, 0.235], turn: [-0.18, 0, 0] });
  return k.build();
}

/* How far over it goes: until the ball lies on the roof. */
const FLAT = 1.53;

export default {
  flag: {
    build: flag, shade: false, heat: 0,
    idle(t, prop, pose, holder) {
      const lean = holder?.lean ?? 0;
      /* On his feet he does not hold it still, and the wind does the rest. */
      const free = 1 - lean;
      return {
        z: 0.12 * lean,
        heading: free * (0.13 * Math.sin(t * 0.9) + 0.05 * Math.sin(t * 2.7)),
        pitch: -FLAT * lean + free * 0.025 * Math.sin(t * 1.7),
        roll: free * 0.02 * Math.sin(t * 2.1 + 1),
      };
    },
    pieces: [
      { build: rag, count: 5, drag: 3 },
      { build: () => createKit().tube([0, 0, -0.45], [0, 0, 0.45], 0.026, PIPE, { sides: 7 }).build(), count: 3, drag: 0 },
    ],
    remains: pail,
  },
  camera: { build: camera, glow: tally, heat: 0.35, colour: BLACK },
  megaphone: {
    build: megaphone, shade: false, bounce: 0.5,
    /* At his mouth as long as he has something to say; else he puts it down. */
    idle(t, prop, pose, holder) {
      if (holder?.pose !== 'direct') return {};
      const [c, s] = [Math.cos(holder.heading), Math.sin(holder.heading)];
      return { x: holder.x + 0.27 * c - prop.x, y: holder.y + 0.27 * s - prop.y, z: 1.5, heading: holder.heading - prop.heading, pitch: 0.12 };
    },
  },
  folding: { build: folding, colour: CANVAS },
};
