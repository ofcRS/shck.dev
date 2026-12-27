/*
 * removal.js: what the things of a removal firm look like, come apart like and
 * sound like: white goods, a piano, gnomes, a tricycle, a drum. See ../props.js
 * for what each entry means.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { createKit, noise3 } from '../meshkit.js';
import { sheet, iron, glass, china, timber, cloth, strings, drumRoll, coinDown } from '../../audio/clatter.js';

const MUD = new THREE.Color(0x4a3c2c);
/* It all came here through a thaw: mud from below, thinner upwards. */
const worn = (hex, { mud = 0.34, high = 0.4 } = {}) => (x, y, z, nx, ny, nz, out) => {
  const blot = noise3(x * 7 + 3, y * 9, z * 7);
  const splash = Math.max(0, 1 - y / high) ** 1.4 * 0.9 + (blot > 0.68 ? (blot - 0.68) * 2 : 0);
  return out.set(hex).multiplyScalar(0.86 + 0.16 * noise3(x * 23, y * 23, z * 23) + 0.06 * ny).lerp(MUD, Math.min(0.85, splash * mud * (0.7 + blot)));
};
const WHITE = worn(0xe9e7df);
const ENAMEL = worn(0xf1efe8, { mud: 0.3 });
const CHROME = 0xb4b8ba;
const STEEL = (x, y, z, nx, ny, nz, out) => out.setScalar(0.42 + 0.26 * Math.max(0, ny) + 0.16 * noise3(x * 11, y * 11, z * 11));
const BLACK = 0x17181a;
const RUBBER = worn(0x26272a, { mud: 0.5, high: 0.3 });
const GLASS = (x, y, z, nx, ny, nz, out) => out.setRGB(0.03, 0.045, 0.055).multiplyScalar(1 + 3.5 * Math.max(0, ny + 0.25 * nx));

const ring = (k, radius, tube, tint, at, turn = [0, 0, 0], sides = 18) => k.add(new THREE.TorusGeometry(radius, tube, 6, sides), tint, { at, turn });
const disc = (k, radius, deep, tint, at, turn = [Math.PI / 2, 0, 0], sides = 18) => k.add(new THREE.CylinderGeometry(radius, radius, deep, sides), tint, { at, turn });

/* ---- White goods. Their faces are at -z. ---- */

function washingMachine() {
  const k = createKit();
  k.box([0.58, 0.8, 0.54], WHITE, { at: [0, 0.43, 0.01] });
  k.box([0.6, 0.03, 0.57], worn(0xdcd9cd), { at: [0, 0.835, 0] });
  for (const x of [-0.24, 0.24]) for (const z of [-0.2, 0.22]) k.tube([x, 0, z], [x, 0.04, z], 0.025, BLACK, { sides: 6 });
  k.box([0.56, 0.11, 0.02], worn(0xcfd2d0), { at: [0, 0.755, -0.265] });
  k.box([0.18, 0.075, 0.014], WHITE, { at: [-0.17, 0.755, -0.28] });
  disc(k, 0.034, 0.035, 0x54585a, [0.2, 0.755, -0.285]);
  for (const x of [0.02, 0.065, 0.11]) k.box([0.026, 0.026, 0.012], 0x3a3d40, { at: [x, 0.755, -0.28] });
  ring(k, 0.18, 0.026, CHROME, [0, 0.42, -0.268]);
  k.add(new THREE.SphereGeometry(0.168, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), GLASS, { at: [0, 0.42, -0.255], turn: [-Math.PI / 2, 0, 0], scale: [1, 0.35, 1] });
  k.box([0.03, 0.09, 0.03], CHROME, { at: [0.2, 0.42, -0.285] });
  /* The hose it was torn off by. */
  k.tube([-0.2, 0.7, 0.28], [-0.26, 0.4, 0.31], 0.014, 0x6b6e6f, { sides: 5 }).tube([-0.26, 0.4, 0.31], [-0.17, 0.12, 0.33], 0.014, 0x6b6e6f, { sides: 5 });
  return k.build();
}
/* Nobody has seen one from inside who was not a plumber. */
const washerDoor = () => { const k = createKit(); ring(k, 0.18, 0.026, CHROME, [0, 0.03, 0], [Math.PI / 2, 0, 0]); disc(k, 0.16, 0.02, GLASS, [0, 0.03, 0], [0, 0, 0]); return k.build(); };
const washerSide = () => createKit().box([0.56, 0.025, 0.4], WHITE, { at: [0, 0.02, 0] }).box([0.4, 0.05, 0.025], WHITE, { at: [0, 0.04, 0.2] }).build();
const ballast = () => createKit().box([0.42, 0.11, 0.17], worn(0x8b8a84), { at: [0, 0.055, 0] }).build();
function washerStump() {
  const k = createKit();
  k.box([0.56, 0.05, 0.54], WHITE, { at: [0, 0.03, 0] });
  k.box([0.03, 0.5, 0.5], WHITE, { at: [-0.29, 0.24, 0.03], turn: [0.1, 0, 0.35] });
  k.box([0.5, 0.34, 0.03], WHITE, { at: [0.02, 0.17, 0.3], turn: [0.5, 0, 0.05] });
  k.tube([0, 0.1, 0.05], [0.08, 0.36, 0], 0.05, BLACK, { sides: 7 });
  return k.build();
}

function fridge() {
  const k = createKit();
  k.loft([
    { y: 0.05, w: 0.3, d: 0.28, sq: 9 }, { y: 1.55, w: 0.3, d: 0.28, sq: 9 },
    { y: 1.62, w: 0.275, d: 0.255, sq: 7 }, { y: 1.65, w: 0.2, d: 0.18, sq: 5 },
  ], ENAMEL, { sides: 24 });
  /* The door, the seam round it and the big chromium handle. */
  k.box([0.6, 1.4, 0.05], ENAMEL, { at: [0, 0.86, -0.3] });
  k.box([0.58, 0.012, 0.06], 0x74746e, { at: [0, 0.155, -0.29] }).box([0.58, 0.012, 0.06], 0x74746e, { at: [0, 1.565, -0.29] });
  k.box([0.035, 0.27, 0.05], CHROME, { at: [0.235, 1.06, -0.345] });
  k.box([0.15, 0.03, 0.02], CHROME, { at: [-0.16, 1.4, -0.33] });
  k.box([0.56, 0.09, 0.03], BLACK, { at: [0, 0.075, -0.27] });
  /* Magnets, and a child's drawing. */
  k.box([0.15, 0.2, 0.004], 0xf4f1df, { at: [-0.07, 0.98, -0.327], turn: [0, 0, 0.08] });
  k.box([0.07, 0.06, 0.006], 0xd4a02c, { at: [-0.09, 0.96, -0.329] }).box([0.06, 0.045, 0.006], 0x3f7f9f, { at: [-0.03, 1.02, -0.329] });
  for (const [x, y, c] of [[-0.07, 1.08, 0xc23a2a], [0.06, 1.2, 0x3c8a4e], [-0.2, 1.17, 0xe2b030]]) k.box([0.035, 0.035, 0.016], c, { at: [x, y, -0.332] });
  for (let i = 0; i < 9; i += 1) k.box([0.5, 0.012, 0.014], BLACK, { at: [0, 0.3 + i * 0.12, 0.29] });
  return k.build();
}
const fridgeDoor = () => createKit().box([0.58, 0.05, 1.35], ENAMEL, { at: [0, 0.03, 0] }).box([0.035, 0.04, 0.27], CHROME, { at: [0.22, 0.075, -0.2] }).build();
const fridgeShelf = () => { const k = createKit(); for (let i = 0; i < 6; i += 1) k.tube([-0.24, 0.02, -0.2 + i * 0.08], [0.24, 0.02, -0.2 + i * 0.08], 0.008, CHROME, { sides: 4 }); return k.tube([-0.24, 0.02, -0.2], [-0.24, 0.02, 0.2], 0.008, CHROME, { sides: 4 }).tube([0.24, 0.02, -0.2], [0.24, 0.02, 0.2], 0.008, CHROME, { sides: 4 }).build(); };
const egg = () => createKit().add(new THREE.SphereGeometry(0.032, 7, 6), 0xe3b98f, { at: [0, 0.03, 0], scale: [1, 1, 1.3] }).build();
const cabbage = () => createKit().add(new THREE.IcosahedronGeometry(0.1, 1), (x, y, z, nx, ny, nz, out) => out.setRGB(0.2 + 0.2 * noise3(x * 30, y * 30, z * 30), 0.42, 0.14), { at: [0, 0.09, 0], flat: true }).build();

function cooker() {
  const k = createKit();
  k.box([0.5, 0.82, 0.57], ENAMEL, { at: [0, 0.43, 0] });
  k.box([0.5, 0.02, 0.57], 0x2b2c2e, { at: [0, 0.848, 0] });
  for (const x of [-0.12, 0.12]) for (const z of [-0.13, 0.14]) {
    disc(k, 0.045, 0.03, BLACK, [x, 0.865, z], [0, 0, 0], 10);
    ring(k, 0.085, 0.009, 0x3a3b3d, [x, 0.885, z], [Math.PI / 2, 0, 0], 10);
  }
  k.box([0.44, 0.44, 0.025], worn(0xdad7cb), { at: [0, 0.38, -0.29] });
  k.box([0.3, 0.2, 0.012], 0x1a1b1c, { at: [0, 0.4, -0.305] });
  k.tube([-0.19, 0.57, -0.325], [0.19, 0.57, -0.325], 0.012, CHROME, { sides: 6 });
  for (let i = 0; i < 5; i += 1) disc(k, 0.024, 0.03, 0x232426, [-0.18 + i * 0.09, 0.735, -0.295], undefined, 8);
  /* The lid, up; it did not come with a wall. */
  k.box([0.5, 0.42, 0.018], ENAMEL, { at: [0, 1.06, 0.28], turn: [0.06, 0, 0] });
  /* Somebody had only just put the soup on. */
  k.tube([-0.12, 0.89, 0.14], [-0.12, 1.03, 0.14], 0.1, worn(0x9a2f28, { mud: 0 }), { sides: 12 });
  disc(k, 0.085, 0.01, 0x3b1512, [-0.12, 1.033, 0.14], [0, 0, 0], 12);
  return k.build();
}
const pot = () => createKit().tube([0, 0, 0], [0, 0.14, 0], 0.1, worn(0x9a2f28, { mud: 0 }), { sides: 10 }).tube([-0.14, 0.11, 0], [0.14, 0.11, 0], 0.012, BLACK, { sides: 4 }).build();
const grate = () => { const k = createKit(); ring(k, 0.085, 0.01, 0x3a3b3d, [0, 0.012, 0], [Math.PI / 2, 0, 0], 8); return k.build(); };

/* ---- A set with a tube in it, and a wooden cabinet: it weighed as much as the
 * man who carried it. ---- */

const VENEER = (x, y, z, nx, ny, nz, out) => out.set(0x5e3a21).multiplyScalar(0.8 + 0.5 * noise3(x * 3, y * 46, z * 3)).lerp(MUD, y < 0.06 ? 0.3 : 0);
function television() {
  const k = createKit();
  k.box([0.66, 0.46, 0.3], VENEER, { at: [0, 0.28, -0.05] });
  k.loft([{ y: 0, w: 0.28, d: 0.19, sq: 6 }, { y: 0.12, w: 0.14, d: 0.1, sq: 5 }], BLACK, { at: [0, 0.28, 0.1], turn: [Math.PI / 2, 0, 0], sides: 12 });
  k.box([0.6, 0.4, 0.02], 0x1c1b1a, { at: [0, 0.28, -0.205] });
  k.loft([{ y: 0, w: 0.21, d: 0.165, sq: 5 }, { y: 0.035, w: 0.17, d: 0.125, sq: 4 }], (x, y, z, nx, ny, nz, out) => out.setRGB(0.16, 0.2, 0.19).multiplyScalar(0.75 + 1.3 * Math.max(0, ny)), { at: [-0.07, 0.28, -0.21], turn: [-Math.PI / 2, 0, 0], sides: 20 });
  for (const y of [0.4, 0.32]) disc(k, 0.028, 0.03, CHROME, [0.235, y, -0.225], undefined, 9);
  for (let i = 0; i < 5; i += 1) k.box([0.09, 0.008, 0.01], 0x8d7a4b, { at: [0.235, 0.24 - i * 0.024, -0.218] });
  for (const x of [-0.24, 0.24]) k.tube([x, 0, -0.1], [x, 0.06, -0.1], 0.018, BLACK, { sides: 5 }).tube([x, 0, 0.06], [x, 0.06, 0.06], 0.018, BLACK, { sides: 5 });
  k.tube([0.02, 0.5, 0], [-0.3, 0.88, 0.05], 0.006, CHROME, { sides: 4 }).tube([0.04, 0.5, 0], [0.27, 0.92, 0.02], 0.006, CHROME, { sides: 4 });
  k.box([0.1, 0.03, 0.07], BLACK, { at: [0.03, 0.515, 0] });
  return k.build();
}
const tubeBack = () => createKit().add(new THREE.ConeGeometry(0.17, 0.26, 8, 1), 0x33383a, { at: [0, 0.13, 0] }).build();
const pane = () => createKit().box([0.09, 0.008, 0.06], 0x9fb4b3, { at: [0, 0.006, 0], turn: [0, 0.5, 0] }).build();
const board = () => createKit().box([0.44, 0.022, 0.13], VENEER, { at: [0, 0.012, 0] }).build();

/* ---- The bathroom. ---- */

const CHINA = worn(0xf4f3ee, { mud: 0.22, high: 0.25 });
function toilet() {
  const k = createKit();
  k.loft([{ y: 0, z: 0.03, w: 0.13, d: 0.2, sq: 2.6 }, { y: 0.17, z: 0.02, w: 0.1, d: 0.16 }, { y: 0.3, z: -0.05, w: 0.15, d: 0.21 }, { y: 0.4, z: -0.08, w: 0.185, d: 0.24, sq: 2.3 }], CHINA, { sides: 18 });
  disc(k, 0.15, 0.006, 0x59636a, [0, 0.402, -0.09], [0, 0, 0]);
  k.add(new THREE.TorusGeometry(0.17, 0.027, 6, 20), worn(0x2c2724, { mud: 0 }), { at: [0, 0.415, -0.085], turn: [Math.PI / 2, 0, 0], scale: [1, 1.28, 1] });
  /* The lid is up. It always is. */
  k.add(new THREE.CylinderGeometry(0.18, 0.18, 0.018, 18), worn(0x2c2724, { mud: 0 }), { at: [0, 0.6, 0.145], turn: [Math.PI / 2 - 0.12, 0, 0], scale: [1, 1, 1.15] });
  k.box([0.38, 0.33, 0.16], CHINA, { at: [0, 0.62, 0.25] }).box([0.4, 0.025, 0.18], CHINA, { at: [0, 0.79, 0.25] });
  k.box([0.14, 0.2, 0.12], CHINA, { at: [0, 0.36, 0.2] });
  disc(k, 0.025, 0.02, CHROME, [0, 0.81, 0.25], [0, 0, 0], 10);
  return k.build();
}
const chinaBit = (w, seed) => () => createKit().add(new THREE.TetrahedronGeometry(w, 0), 0xf0efe9, { at: [0, w * 0.35, 0], turn: [seed, seed * 2, 0], scale: [1, 0.5, 1.2], flat: true }).build();
const seat = () => createKit().add(new THREE.TorusGeometry(0.17, 0.027, 6, 16), 0x2c2724, { at: [0, 0.028, 0], turn: [Math.PI / 2, 0, 0], scale: [1, 1.28, 1] }).build();
const foot = () => createKit().loft([{ y: 0, z: 0.03, w: 0.13, d: 0.2, sq: 2.6 }, { y: 0.12, z: 0.02, w: 0.1, d: 0.16 }, { y: 0.17, z: 0.06, w: 0.05, d: 0.08 }], CHINA, { sides: 10, flat: true }).build();

function bathtub() {
  const k = createKit();
  const outside = worn(0xa9b0a6, { mud: 0.5, high: 0.35 });
  k.loft([{ y: 0.13, w: 0.24, d: 0.62, sq: 3 }, { y: 0.24, w: 0.31, d: 0.71, sq: 3 }, { y: 0.56, w: 0.355, d: 0.79, sq: 3.2 }, { y: 0.6, w: 0.37, d: 0.8, sq: 3.2 }], outside, { sides: 22 });
  k.loft([{ y: 0.601, w: 0.37, d: 0.8, sq: 3.2 }, { y: 0.62, w: 0.35, d: 0.78, sq: 3.2 }], ENAMEL, { sides: 22 });
  /* There is no hollow in it, only the dark one would see there. */
  k.loft([{ y: 0.615, w: 0.31, d: 0.73, sq: 3 }, { y: 0.625, w: 0.305, d: 0.725, sq: 3 }], (x, y, z, nx, ny, nz, out) => {
    const edge = Math.max(Math.abs(x) / 0.31, Math.abs(z) / 0.73);
    return out.setRGB(0.78, 0.79, 0.75).multiplyScalar(0.4 + 0.45 * edge ** 3);
  }, { sides: 22 });
  for (const x of [-0.22, 0.22]) for (const z of [-0.52, 0.52]) k.tube([x * 0.9, 0.2, z], [x * 1.15, 0.05, z], 0.05, 0x3b3a36, { sides: 6, end: 0.03 }).add(new THREE.IcosahedronGeometry(0.05, 0), 0x3b3a36, { at: [x * 1.18, 0.045, z] });
  k.tube([-0.06, 0.62, 0.74], [-0.06, 0.78, 0.74], 0.02, CHROME, { sides: 6 }).tube([-0.06, 0.77, 0.75], [-0.06, 0.75, 0.6], 0.018, CHROME, { sides: 6 });
  k.tube([0.1, 0.62, 0.74], [0.1, 0.72, 0.74], 0.018, CHROME, { sides: 6 }).tube([0.05, 0.72, 0.74], [0.15, 0.72, 0.74], 0.012, CHROME, { sides: 4 });
  return k.build();
}

/* ---- The good room. ---- */

const PLUSH = (x, y, z, nx, ny, nz, out) => {
  const flower = Math.sin(x * 21 + 2 * Math.sin(z * 9)) * Math.sin((y + z) * 21) > 0.62;
  return out.set(flower ? 0xb98a4a : 0x6e2f2a).multiplyScalar(0.8 + 0.3 * noise3(x * 40, y * 40, z * 40)).lerp(MUD, y < 0.2 ? 0.35 : 0.05);
};
function sofa() {
  const k = createKit();
  k.box([1.86, 0.26, 0.8], PLUSH, { at: [0, 0.23, 0.01] });
  k.box([1.86, 0.52, 0.2], PLUSH, { at: [0, 0.58, 0.32], turn: [0.1, 0, 0] });
  for (const s of [-1, 1]) {
    k.box([0.2, 0.42, 0.8], PLUSH, { at: [s * 0.85, 0.34, 0] });
    k.tube([s * 0.85, 0.56, -0.41], [s * 0.85, 0.56, 0.38], 0.115, PLUSH, { sides: 10 });
    k.box([0.72, 0.16, 0.62], PLUSH, { at: [s * 0.37, 0.43, -0.09] });
    k.tube([s * 0.8, 0, -0.32], [s * 0.8, 0.11, -0.32], 0.03, 0x2d1d12, { sides: 6 }).tube([s * 0.8, 0, 0.32], [s * 0.8, 0.11, 0.32], 0.03, 0x2d1d12, { sides: 6 });
  }
  k.box([0.38, 0.36, 0.12], (x, y, z, nx, ny, nz, out) => out.set((Math.floor(x * 14) + Math.floor(y * 14)) % 2 ? 0xe2d9bf : 0x3f6b58), { at: [0.5, 0.65, 0.1], turn: [0.35, 0.3, 0.15] });
  return k.build();
}
const cushion = () => createKit().box([0.7, 0.15, 0.6], PLUSH, { at: [0, 0.08, 0] }).build();
const spring = () => { const k = createKit(); for (let i = 0; i < 9; i += 1) { const a = i * 1.2; const b = a + 1.2; k.tube([0.05 * Math.cos(a), 0.02 + i * 0.02, 0.05 * Math.sin(a)], [0.05 * Math.cos(b), 0.04 + i * 0.02, 0.05 * Math.sin(b)], 0.006, CHROME, { sides: 3 }); } return k.build(); };
const fluff = () => createKit().add(new THREE.IcosahedronGeometry(0.07, 0), 0xd8cfb8, { at: [0, 0.05, 0], scale: [1, 0.7, 1.2], flat: true }).build();

const LACQUER = (x, y, z, nx, ny, nz, out) => out.set(0x33180e).multiplyScalar(0.8 + 0.5 * noise3(x * 4, y * 30, z * 4) + 0.5 * Math.max(0, ny)).lerp(MUD, y < 0.14 ? 0.4 : 0);
function piano() {
  const k = createKit();
  k.box([1.44, 1.16, 0.34], LACQUER, { at: [0, 0.62, 0.13] }).box([1.48, 0.04, 0.4], LACQUER, { at: [0, 1.22, 0.12] });
  k.box([1.44, 0.14, 0.27], LACQUER, { at: [0, 0.68, -0.16] });
  k.box([1.24, 0.025, 0.15], 0xeee9d8, { at: [0, 0.755, -0.205] });
  for (let i = 0; i < 30; i += 1) {
    const x = -0.6 + i * 0.0414;
    k.box([0.004, 0.004, 0.15], 0x8d8876, { at: [x, 0.769, -0.205] });
    if (![2, 6].includes(i % 7) && i < 29) k.box([0.022, 0.022, 0.09], BLACK, { at: [x + 0.021, 0.775, -0.178] });
  }
  for (const s of [-1, 1]) {
    k.box([0.09, 0.66, 0.1], LACQUER, { at: [s * 0.67, 0.34, -0.25] }).box([0.1, 0.1, 0.5], LACQUER, { at: [s * 0.67, 0.05, -0.05] });
    /* Candlesticks, one of them bent. */
    k.tube([s * 0.45, 1.02, -0.05], [s * 0.45, 1.03, -0.18], 0.012, 0xb08a3c, { sides: 5 }).tube([s * 0.45, 1.02, -0.18], [s * 0.45 + (s > 0 ? 0.04 : 0), 1.13, -0.18], 0.014, 0xe8e0c8, { sides: 6 });
  }
  k.box([0.5, 0.26, 0.012], 0xefe9d8, { at: [0, 0.95, -0.06], turn: [-0.14, 0, 0] });
  for (const x of [-0.08, 0, 0.08]) k.box([0.035, 0.012, 0.12], 0xb08a3c, { at: [x, 0.09, -0.1] });
  return k.build();
}
const keys = () => { const k = createKit(); for (let i = 0; i < 6; i += 1) k.box([0.038, 0.022, 0.15], 0xeee9d8, { at: [i * 0.042 - 0.1, 0.012, 0] }); return k.box([0.02, 0.02, 0.09], BLACK, { at: [0, 0.034, 0.02] }).box([0.02, 0.02, 0.09], BLACK, { at: [0.062, 0.034, 0.02] }).build(); };
const key = () => createKit().box([0.036, 0.022, 0.15], 0xeee9d8, { at: [0, 0.012, 0] }).build();
const harp = () => { const k = createKit(); k.box([1.1, 0.05, 0.06], 0x9a7a3a, { at: [0, 0.03, -0.4] }).box([1.1, 0.05, 0.06], 0x9a7a3a, { at: [0, 0.03, 0.4] }).box([0.06, 0.05, 0.8], 0x9a7a3a, { at: [-0.5, 0.03, 0] }); for (let i = 0; i < 12; i += 1) k.tube([-0.4 + i * 0.08, 0.05, -0.4], [-0.36 + i * 0.075, 0.05, 0.4], 0.004, CHROME, { sides: 3 }); return k.build(); };
const lacquered = () => createKit().box([0.75, 0.03, 0.3], LACQUER, { at: [0, 0.016, 0] }).build();

/* The shade is the lamp's own colour (tint), and a little dented. */
function floorLamp() {
  const k = createKit();
  disc(k, 0.15, 0.035, 0x6d5a2e, [0, 0.018, 0], [0, 0, 0], 16);
  k.tube([0, 0.03, 0], [0, 1.24, 0], 0.014, 0x8d7437, { sides: 7 });
  for (const y of [0.25, 0.75, 1.15]) k.add(new THREE.SphereGeometry(0.026, 7, 5), 0x9c8240, { at: [0, y, 0] });
  k.add(new THREE.CylinderGeometry(0.11, 0.22, 0.34, 16, 1, true), (x, y, z, nx, ny, nz, out) => out.set(0xeed9ac).multiplyScalar(0.72 + 0.35 * (((Math.atan2(z, x) * 8) / Math.PI) % 1 > 0.5 ? 1 : 0.8) * 0.8), { at: [0, 1.42, 0] });
  for (let i = 0; i < 20; i += 1) { const a = (i / 20) * Math.PI * 2; k.tube([0.22 * Math.cos(a), 1.255, 0.22 * Math.sin(a)], [0.222 * Math.cos(a), 1.2, 0.222 * Math.sin(a)], 0.009, 0xb98d3e, { sides: 3 }); }
  k.add(new THREE.SphereGeometry(0.045, 8, 6), 0xf6f1dc, { at: [0, 1.36, 0] });
  return k.build();
}
const lamplight = () => createKit()
  .add(new THREE.CylinderGeometry(0.112, 0.222, 0.335, 16, 1, true), (x, y, z, nx, ny, nz, out) => out.setRGB(1.5, 0.86, 0.36).multiplyScalar(1.25 - 0.5 * Math.abs(y - 1.4) / 0.17), { at: [0, 1.42, 0] })
  .add(new THREE.SphereGeometry(0.06, 8, 6), (x, y, z, nx, ny, nz, out) => out.setRGB(6, 4.4, 2.4), { at: [0, 1.36, 0] }).build();
const shade = () => createKit().add(new THREE.CylinderGeometry(0.11, 0.22, 0.32, 12, 1, true), 0xe6cd98, { at: [0, 0.16, 0], turn: [Math.PI / 2 + 0.2, 0, 0] }).build();
const pole = () => createKit().tube([0, 0.02, -0.55], [0.04, 0.02, 0.1], 0.014, 0x8d7437, { sides: 5 }).tube([0.04, 0.02, 0.1], [-0.06, 0.02, 0.5], 0.014, 0x8d7437, { sides: 5 }).build();

/* ---- Outdoors. ---- */

function gnome() {
  const k = createKit();
  const beard = 0xeceae2;
  k.loft([{ y: 0, w: 0.13, d: 0.11, sq: 3 }, { y: 0.05, w: 0.13, d: 0.11, sq: 3 }], worn(0x5f7a3a), { sides: 12 });
  for (const s of [-1, 1]) k.add(new THREE.SphereGeometry(0.05, 8, 6), 0x3b2415, { at: [s * 0.05, 0.075, -0.04], scale: [0.9, 0.75, 1.5] });
  k.loft([{ y: 0.07, w: 0.085, d: 0.075 }, { y: 0.16, w: 0.115, d: 0.1 }, { y: 0.28, w: 0.1, d: 0.085 }, { y: 0.35, w: 0.07, d: 0.06 }], worn(0x2f5f9a, { mud: 0.2, high: 0.2 }), { sides: 12 });
  k.tube([0, 0.165, 0], [0, 0.195, 0], 0.117, 0x2b1a10, { sides: 12 }).box([0.04, 0.035, 0.01], 0xd6b13c, { at: [0, 0.18, -0.115] });
  k.add(new THREE.SphereGeometry(0.075, 12, 9), 0xe0a583, { at: [0, 0.4, 0] });
  k.add(new THREE.SphereGeometry(0.02, 7, 5), 0xd97a62, { at: [0, 0.4, -0.08] });
  for (const s of [-1, 1]) {
    k.add(new THREE.SphereGeometry(0.0095, 6, 5), 0x101010, { at: [s * 0.028, 0.425, -0.069] });
    k.add(new THREE.SphereGeometry(0.02, 6, 5), 0xe48a72, { at: [s * 0.048, 0.395, -0.056] });
    k.tube([s * 0.1, 0.32, 0], [s * 0.125, 0.22, -0.05], 0.03, 0x2f5f9a, { sides: 7 }).add(new THREE.SphereGeometry(0.028, 7, 5), 0xe0a583, { at: [s * 0.125, 0.21, -0.065] });
  }
  k.loft([{ y: 0.23, z: -0.085, w: 0.02, d: 0.015 }, { y: 0.32, z: -0.075, w: 0.06, d: 0.03 }, { y: 0.385, z: -0.035, w: 0.078, d: 0.05 }], beard, { sides: 10 });
  /* It smiles: that is what it was bought for. */
  k.tube([-0.018, 0.374, -0.088], [0.018, 0.374, -0.088], 0.006, 0x8a2f2a, { sides: 4 });
  k.loft([{ y: 0.435, w: 0.088, d: 0.088 }, { y: 0.52, w: 0.06, d: 0.06, z: 0.004 }, { y: 0.64, w: 0.028, d: 0.028, z: 0.014 }, { y: 0.72, w: 0.004, d: 0.004, z: 0.03 }], worn(0xc22a20, { mud: 0 }), { sides: 12 });
  /* A lantern in one hand. */
  k.box([0.05, 0.07, 0.05], 0xe8bb4a, { at: [-0.13, 0.15, -0.09] }).box([0.056, 0.012, 0.056], BLACK, { at: [-0.13, 0.19, -0.09] });
  return k.build();
}

function tricycle() {
  const k = createKit();
  const red = worn(0xc6281e, { mud: 0.25, high: 0.2 });
  const wheel = (x, r, z) => { ring(k, r - 0.018, 0.018, RUBBER, [x, r, z], [0, Math.PI / 2, 0], 16); k.tube([x - 0.025, r, z], [x + 0.025, r, z], 0.028, 0xe0c23a, { sides: 7 }); for (let i = 0; i < 4; i += 1) k.tube([x, r + (r - 0.03) * Math.sin(i * 0.785), z + (r - 0.03) * Math.cos(i * 0.785)], [x, r - (r - 0.03) * Math.sin(i * 0.785), z - (r - 0.03) * Math.cos(i * 0.785)], 0.005, CHROME, { sides: 3 }); };
  wheel(0, 0.17, -0.26);
  wheel(-0.22, 0.115, 0.25);
  wheel(0.22, 0.115, 0.25);
  k.tube([-0.22, 0.115, 0.25], [0.22, 0.115, 0.25], 0.012, CHROME, { sides: 5 });
  k.tube([0, 0.42, -0.19], [0, 0.2, 0.24], 0.02, red, { sides: 7 }).tube([0, 0.17, -0.26], [0, 0.56, -0.17], 0.018, red, { sides: 7 });
  k.tube([-0.17, 0.6, -0.14], [0.17, 0.6, -0.14], 0.013, CHROME, { sides: 6 });
  for (const s of [-1, 1]) {
    k.tube([s * 0.17, 0.6, -0.14], [s * 0.235, 0.59, -0.1], 0.019, 0xe9e4d4, { sides: 6 });
    k.box([0.06, 0.02, 0.05], BLACK, { at: [s * 0.075, 0.17 - s * 0.06, -0.26] });
    k.tube([s * 0.22, 0.59, -0.1], [s * 0.25, 0.47, -0.06], 0.007, s > 0 ? 0x3f7fb0 : 0xe2b030, { sides: 3 });
  }
  k.box([0.2, 0.04, 0.2], 0x25262a, { at: [0, 0.36, 0.13] });
  /* A bell. */
  k.add(new THREE.SphereGeometry(0.028, 8, 5), CHROME, { at: [0.09, 0.625, -0.14] });
  return k.build();
}

/* ---- Carpets: what hung on the wall behind every sofa. ---- */

const RED = new THREE.Color(0x861c1f);
const DEEP = new THREE.Color(0x1f2348);
const CREAM = new THREE.Color(0xdcc698);
function woven(u, v, out) {
  const [a, b] = [Math.abs(u), Math.abs(v)];
  const rim = Math.max(a, b);
  if (rim > 0.95) return out.copy(CREAM).multiplyScalar(0.8);
  if (rim > 0.78) return out.copy(Math.sin(u * 40) * Math.sin(v * 40) > 0.25 ? CREAM : DEEP);
  if (rim > 0.73) return out.copy(CREAM);
  const lozenge = a * 1.25 + b;
  if (lozenge < 0.16) return out.copy(CREAM);
  if (lozenge < 0.34) return out.copy(DEEP);
  if (lozenge < 0.4) return out.copy(CREAM);
  return out.copy(Math.sin(u * 17) * Math.sin(v * 17) > 0.72 ? CREAM : RED);
}
/* 2.1 m along and 1.3 across, fine enough for its pattern, and never quite flat. */
function carpet() {
  const g = new THREE.PlaneGeometry(1.3, 2.1, 34, 54).rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i += 1) pos.setY(i, 0.018 + 0.03 * noise3(pos.getX(i) * 2.4 + 5, 0, pos.getZ(i) * 2.4) + 0.012 * Math.sin(pos.getZ(i) * 6));
  g.computeVertexNormals();
  return createKit().add(g, (x, y, z, nx, ny, nz, out) => woven(x / 0.65, z / 1.05, out).multiplyScalar(0.72 + 0.3 * noise3(x * 12, 1, z * 12)).lerp(MUD, noise3(x * 2.2, 4, z * 2.2) > 0.66 ? 0.4 : 0)).build();
}
function carpetRoll() {
  const k = createKit();
  k.add(new THREE.CylinderGeometry(0.145, 0.145, 2.2, 22, 40), (x, y, z, nx, ny, nz, out) => woven(((Math.atan2(nx, ny) / Math.PI) * 1.4) % 1, z / 1.1, out).multiplyScalar(0.8 + 0.2 * ny), { at: [0, 0.15, 0], turn: [Math.PI / 2, 0, 0] });
  for (const s of [-1, 1]) {
    for (const [r, c] of [[0.13, 0x2a1512], [0.1, 0x9a7f58], [0.075, 0x2a1512], [0.05, 0x9a7f58], [0.025, 0x1c0f0d]]) disc(k, r, 0.01, c, [0, 0.15, s * (1.1 + 0.16 * (0.15 - r))], undefined, 14);
    ring(k, 0.15, 0.012, 0xb29a63, [0, 0.15, s * 0.62], [0, 0, 0], 14);
  }
  return k.build();
}

/* ---- Red, dented, and not to be stood near. ---- */

const GAS = worn(0xb3221c, { mud: 0.4 });
const gasShape = (k) => {
  k.loft([{ y: 0.05, w: 0.13 }, { y: 0.1, w: 0.155 }, { y: 0.7, w: 0.155 }, { y: 0.79, w: 0.12 }, { y: 0.84, w: 0.045 }], GAS, { sides: 16 });
  k.tube([0, 0, 0], [0, 0.08, 0], 0.135, 0x4b2320, { sides: 14 });
  k.tube([0, 0.83, 0], [0, 0.92, 0], 0.028, 0xa98a45, { sides: 8 });
  return k;
};
function gasBottle() {
  const k = gasShape(createKit());
  k.tube([-0.05, 0.93, 0], [0.05, 0.93, 0], 0.016, BLACK, { sides: 6 });
  k.add(new THREE.CylinderGeometry(0.085, 0.085, 0.13, 14, 1, true, 0.5, 4.6), GAS, { at: [0, 0.89, 0] });
  k.tube([0, 0.44, 0], [0, 0.56, 0], 0.158, 0xe6e2d5, { sides: 16 });
  return k.build();
}
const gasShell = () => createKit().loft([{ y: 0, w: 0.15, d: 0.16 }, { y: 0.05, w: 0.17, d: 0.3 }, { y: 0.1, w: 0.08, d: 0.2 }], worn(0x4a201b), { sides: 8, wrinkle: 0.05, flat: true }).build();

/* ---- The drum: steel, holes all over, its axle across, open at one end. ---- */

function drum() {
  const k = createKit();
  const r = 0.245;
  /* Holes in rows, as far as one sees them at this distance. */
  const holed = (x, y, z, nx, ny, nz, out) => out.setScalar(0.5 + 0.3 * Math.max(0, ny) + 0.12 * noise3(x * 9, y * 9, z * 9));
  k.add(new THREE.CylinderGeometry(r, r, 0.3, 30, 1, true), holed, { at: [0, r, 0], turn: [0, 0, Math.PI / 2] });
  k.add(new THREE.CylinderGeometry(r - 0.012, r - 0.012, 0.3, 30, 1, true), (x, y, z, nx, ny, nz, out) => out.setScalar(0.2), { at: [0, r, 0], turn: [0, 0, Math.PI / 2], scale: [-1, 1, 1] });
  for (let i = 0; i < 30; i += 1) {
    const a = (i / 30) * Math.PI * 2;
    if (i % 10 !== 0) for (const x of [-0.09, -0.03, 0.03, 0.09]) k.box([0.02, 0.004, 0.02], 0x0d0e0f, { at: [x + (i % 2) * 0.02, r + Math.cos(a) * (r + 0.001), Math.sin(a) * (r + 0.001)], turn: [a, 0, 0] });
    /* Three paddles inside, for throwing the wash about; and they show on the outside. */
    else k.box([0.28, 0.02, 0.05], 0x8b8f91, { at: [0, r + Math.cos(a) * (r + 0.002), Math.sin(a) * (r + 0.002)], turn: [a, 0, 0] }).box([0.28, 0.07, 0.03], 0x55585a, { at: [0, r + Math.cos(a) * (r - 0.045), Math.sin(a) * (r - 0.045)], turn: [a, 0, 0] });
  }
  for (const x of [-0.15, 0.15]) ring(k, r - 0.004, 0.013, 0xc9cdcf, [x, r, 0], [0, Math.PI / 2, 0], 30);
  /* Its back, a star of three arms and the stub of the axle. */
  disc(k, r - 0.01, 0.01, STEEL, [0.14, r, 0], [0, 0, Math.PI / 2], 30);
  for (let i = 0; i < 3; i += 1) k.box([0.025, 2 * r - 0.06, 0.05], 0x6a6d6e, { at: [0.155, r, 0], turn: [(i * Math.PI) / 3 + 0.3, 0, 0] });
  k.tube([0.15, r, 0], [0.24, r, 0], 0.022, 0x8e9092, { sides: 8 });
  /* A sock that was in there all the time. */
  k.box([0.05, 0.02, 0.13], 0xc7402f, { at: [-0.13, 0.05, 0.05], turn: [0.3, 0, 0.4] }).box([0.03, 0.1, 0.05], 0xc7402f, { at: [-0.165, 0.03, 0.1] });
  return k.build();
}

/* ---- What holds the load, if anything does, and where the rest would have been
 * paid for. ---- */

function rope() {
  const k = createKit();
  /* From one side board over the top to the other, resting on what sticks out. */
  const way = [[-1.27, 0], [-1.3, 0.72], [-1.26, 1.1], [-0.6, 1.15], [-0.34, 1.7], [0.34, 1.73], [0.6, 1.15], [1.27, 1.1], [1.3, 0.72], [1.27, 0]];
  way.forEach(([x, y], i) => { if (i > 0) k.tube([way[i - 1][0], way[i - 1][1], 0.03 * Math.sin(i * 5)], [x, y, 0.03 * Math.sin(i * 5 + 5)], 0.016, 0x8d7444, { sides: 5 }); });
  for (const s of [-1, 1]) k.add(new THREE.IcosahedronGeometry(0.045, 0), 0x7d663a, { at: [s * 1.28, 0.02, 0] }).tube([s * 1.28, 0.02, 0], [s * 1.31, -0.28, 0.03], 0.013, 0x8d7444, { sides: 4 });
  return k.build();
}
const ropeEnd = () => createKit().tube([0, 0.015, -0.3], [0.08, 0.015, 0], 0.014, 0x8d7444, { sides: 4 }).tube([0.08, 0.015, 0], [-0.05, 0.015, 0.28], 0.014, 0x8d7444, { sides: 4 }).build();

const STRIPE = (x, z) => (Math.floor(((Math.atan2(z, x) + Math.PI) / Math.PI) * 5) % 2 ? 0xb9382c : 0xe9e2cf);
function stall() {
  const k = createKit();
  k.box([1.3, 0.04, 0.6], worn(0x9a7a52, { mud: 0 }), { at: [0, 0.72, 0] });
  for (const s of [-1, 1]) k.tube([s * 0.55, 0, -0.24], [s * 0.4, 0.72, 0.22], 0.018, CHROME, { sides: 5 }).tube([s * 0.55, 0, 0.24], [s * 0.4, 0.72, -0.22], 0.018, CHROME, { sides: 5 });
  /* A cash box, open and empty; scales; a cup. */
  k.box([0.3, 0.08, 0.2], 0x3d5a3c, { at: [-0.36, 0.78, 0] }).box([0.27, 0.01, 0.17], 0x101410, { at: [-0.36, 0.822, 0] }).box([0.3, 0.2, 0.015], 0x3d5a3c, { at: [-0.36, 0.92, 0.12], turn: [0.25, 0, 0] });
  k.box([0.24, 0.12, 0.2], 0xb9c4c2, { at: [0.18, 0.8, 0] }).box([0.28, 0.015, 0.24], CHROME, { at: [0.18, 0.885, 0] });
  k.tube([0.45, 0.74, -0.08], [0.45, 0.83, -0.08], 0.036, 0xefece2, { sides: 9 });
  /* The parasol, for the sun. */
  k.tube([0, 0, 0.36], [0.06, 2.2, 0.36], 0.022, 0x8a8a84, { sides: 6 });
  k.add(new THREE.ConeGeometry(1.25, 0.42, 20, 3), (x, y, z, nx, ny, nz, out) => out.set(STRIPE(x - 0.06, z - 0.36)).multiplyScalar(0.8 + 0.25 * noise3(x * 6, y * 6, z * 6)), { at: [0.06, 2.12, 0.36], turn: [0.06, 0, -0.05] });
  return k.build();
}
const parasol = () => createKit().add(new THREE.ConeGeometry(1.1, 0.34, 14, 1, true), (x, y, z, nx, ny, nz, out) => out.set(STRIPE(x, z)), { at: [0, 0.17, 0] }).build();
const coin = () => createKit().add(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 8), 0xc9a94a, { at: [0, 0.006, 0] }).build();

/* ---- A carpet that is let go goes where carpets go: up, level, off, and gently
 * down again. ---- */

const GLIDE = 5.2;
function magic(t, { from, away, heightAt, chance: [a, b, c] }) {
  const k = Math.min(1, t / (GLIDE + 1.6 * a));
  const gone = 1 - (1 - k) ** 1.7;
  const far = 13 + 12 * b;
  const way = away + (c - 0.5) * 0.9 + 0.5 * Math.sin(2 * k + 6 * a) * k;
  const x = from.x + Math.cos(way) * far * gone;
  const y = from.y + Math.sin(way) * far * gone;
  const ground = heightAt(x, y);
  const up = (3.2 + 2.4 * c) * Math.sin(Math.PI * Math.min(1, k * 1.02) ** 0.62) * (1 - 0.12 * Math.sin(t * 2.2) ** 2);
  const air = Math.min(1, up);
  return {
    x, y, z: Math.max(ground, from.z * (1 - k) + ground * k + up), heading: way + 0.6 * (1 - k),
    pitch: air * (0.1 + 0.16 * Math.sin(t * 2.6 + 6 * a)), roll: air * 0.24 * Math.sin(t * 1.9 + 6 * b), rests: k >= 1,
  };
}

/* ---- What it sounds like. ---- */

const TIN = { struck: sheet(150, { loud: 0.5 }), down: [...sheet(150, { ring: 1.3 }), { at: 0.03, type: 'highpass', hz: 3000, attack: 0.002, decay: 0.03, peak: 0.1 }] };
const BOOM = [
  { type: 'lowpass', hz: 1500, to: 140, attack: 0.004, decay: 0.15, peak: 0.6 },
  { hz: 96, to: 38, attack: 0.004, decay: 0.16, peak: 0.45, glide: 0.35 },
  { at: 0.03, type: 'triangle', hz: 512, attack: 0.001, decay: 0.3, peak: 0.07 },
];
const BELL = [2093, 2637].map((hz, i) => ({ at: 0.04 + 0.13 * i, hz, attack: 0.001, decay: 0.11, peak: 0.075 }));

export default {
  washingmachine: {
    build: washingMachine, sound: TIN, bounce: 0.55, remains: washerStump,
    pieces: [{ build: washerDoor, count: 1 }, { build: washerSide, count: 2, drag: 0.4 }, { build: ballast, count: 1 }],
  },
  fridge: {
    build: fridge, bounce: 0.35, sound: { struck: sheet(105, { loud: 0.5 }), down: sheet(105, { ring: 1.5 }) },
    pieces: [{ build: fridgeDoor, count: 1 }, { build: fridgeShelf, count: 2, drag: 0.3 }, { build: egg, count: 3 }, { build: cabbage, count: 1 }],
  },
  cooker: {
    build: cooker, bounce: 0.4, sound: { struck: sheet(190, { loud: 0.5 }), down: [...sheet(190), ...sheet(620, { loud: 0.45 }).slice(2, 5).map((n) => ({ ...n, at: 0.11 }))] },
    pieces: [{ build: washerSide, count: 2 }, { build: pot, count: 1 }, { build: grate, count: 2 }],
  },
  television: {
    build: television, sound: { struck: glass({ loud: 0.7 }), down: [...glass({ loud: 1.1 }), { type: 'lowpass', hz: 700, to: 160, attack: 0.001, decay: 0.05, peak: 0.4 }] },
    pieces: [{ build: tubeBack, count: 1 }, { build: pane, count: 3 }, { build: board, count: 3 }],
  },
  toilet: {
    build: toilet, remains: foot, sound: { struck: china({ loud: 0.7 }), down: china({ loud: 1.1 }) },
    pieces: [{ build: chinaBit(0.13, 1), count: 3 }, { build: chinaBit(0.07, 2), count: 3 }, { build: seat, count: 1, drag: 0.3 }],
  },
  bathtub: { build: bathtub, bounce: 0.4, sound: { struck: iron(118, { loud: 0.7 }), down: iron(118) } },
  sofa: { build: sofa, bounce: 0.3, sound: { down: cloth() }, pieces: [{ build: cushion, count: 2, drag: 0.5 }, { build: spring, count: 3 }, { build: fluff, count: 5, drag: 2.2 }] },
  piano: { build: piano, sound: { struck: strings({ loud: 0.8 }), down: strings() }, pieces: [{ build: harp, count: 1 }, { build: lacquered, count: 4 }, { build: keys, count: 3 }, { build: key, count: 7 }] },
  floorlamp: { build: floorLamp, sound: { struck: glass({ loud: 0.4, hz: 3900 }), down: glass({ loud: 0.6, hz: 3900 }) }, pieces: [{ build: shade, count: 1, drag: 1 }, { build: pole, count: 1 }, { build: pane, count: 2 }] },
  readinglamp: { build: floorLamp, glow: lamplight, sound: { down: glass({ loud: 0.6, hz: 3900 }) }, pieces: [{ build: shade, count: 1, drag: 1 }, { build: pole, count: 1 }] },
  rope: { build: rope, shade: false, pieces: [{ build: ropeEnd, count: 4, drag: 1.4 }] },
  stall: { build: stall, sound: { struck: timber(170, { loud: 0.6 }), down: timber(170) }, pieces: [{ build: parasol, count: 1, drag: 1.8 }, { build: lacquered, count: 2 }, { build: coin, count: 5 }] },
  gnome: { build: gnome, bounce: 0.45, sound: { down: china({ loud: 0.4 }).slice(0, 2) } },
  tricycle: { build: tricycle, bounce: 0.3, rides: true, sound: { struck: BELL, down: [...sheet(640, { loud: 0.4 }), ...BELL] } },
  carpet: { build: carpet, shade: false, motion: magic, sound: { struck: cloth({ loud: 0.6 }) } },
  carpetroll: { build: carpetRoll, bounce: 0.15, sound: { down: cloth({ loud: 0.8 }) } },
  gasbottle: { build: gasBottle, sound: { struck: BOOM }, pieces: [{ build: gasShell, count: 2 }], colour: 0xb3221c },
  drum: {
    build: drum, bounce: 0.5,
    sound: { struck: sheet(330, { loud: 0.4 }), down: sheet(196, { loud: 0.7, ring: 2 }), roll: (seconds) => [...drumRoll(1.55)(seconds), ...coinDown(1.65).map((n) => ({ ...n, at: n.at + seconds }))] },
  },
};
