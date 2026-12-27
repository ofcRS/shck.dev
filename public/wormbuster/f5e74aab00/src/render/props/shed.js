/*
 * shed.js: what the parts of a garden shed look like, and what somebody has put
 * into it: a lamp, two chairs, tea, a gnome. A wall has its outside on its own
 * left, and the roof its eaves. See ../props.js for what each entry means.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { createKit, noise3 } from '../meshkit.js';

const MUD = new THREE.Color(0x4e4234);
const RUST = new THREE.Color(0x7a4526);
/* Splashed by its own tracks up to here, metres. */
const SPLASH = 0.8;
const worn = (hex, splash = 0) => (x, y, z, nx, ny, nz, out) => {
  out.set(hex).multiplyScalar(0.8 + 0.3 * noise3(x * 23, y * 7, z * 23) + 0.06 * ny);
  if (splash > 0) out.lerp(MUD, Math.max(0, 1 - y / splash) * (0.35 + 0.6 * noise3(x * 6, y * 9, z * 6)));
};

/* ---- Tin. Its colour is the sheet's own tint; the rust is its age. ---- */

const WAVE = 0.022;
const WAVES = 11;
function corrugated(long, up, { splash = 0, seed = 0 } = {}) {
  const g = new THREE.PlaneGeometry(long, up, WAVES * 6, 8);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    /* Nobody has driven it anywhere without a dent. */
    const [a, b] = [pos.getX(i), pos.getY(i)];
    pos.setZ(i, WAVE * Math.sin(((a / long + 0.5) * WAVES + 0.25) * 2 * Math.PI) + 0.05 * (noise3(a * 2 + seed, b * 2, seed) - 0.5));
  }
  g.computeVertexNormals();
  const tint = (x, y, z, nx, ny, nz, out) => {
    const old = noise3(x * 3 + seed, y * 1.4 + seed, z * 3);
    out.setScalar(0.62 + 0.25 * noise3(x * 40, y * 3, z * 40)).lerp(RUST, Math.max(0, Math.min(1, (old - 0.52) * 4)) * 0.8);
    if (splash > 0) out.lerp(MUD, Math.max(0, 1 - y / splash) * (0.35 + 0.6 * noise3(x * 6, y * 9, z * 6)));
  };
  return [g, tint];
}

function tinwall() {
  const k = createKit();
  const [low, lowTint] = corrugated(1.97, 1.5, { splash: SPLASH, seed: 3 });
  k.add(low, lowTint, { at: [0, 0.75, 0], turn: [0, -Math.PI / 2, 0] });
  const [high, highTint] = corrugated(1.94, 1, { seed: 8 });
  k.add(high, highTint, { at: [-0.03, 1.86, 0.01], turn: [0, -Math.PI / 2, 0.015] });
  for (let i = 0; i < 6; i += 1) k.box([0.03, 0.045, 0.045], 0x3a3836, { at: [-0.055, 1.42, -0.85 + i * 0.34] });
  return k.build();
}

function roofsheet() {
  const k = createKit();
  const [rise, run] = [0.98, 2.36];
  const slope = Math.atan2(rise, run);
  const long = Math.hypot(rise, run) + 0.16;
  const [g, tint] = corrugated(2.04, long, { seed: 5 });
  g.rotateX(-Math.PI / 2).rotateY(-Math.PI / 2).rotateZ(slope);
  k.add(g, tint, { at: [-0.03, rise / 2 - 0.02, 0] });
  return k.build();
}

function rooftyre() {
  const k = createKit();
  k.add(new THREE.TorusGeometry(0.22, 0.085, 8, 18).rotateX(Math.PI / 2), worn(0x2b2927), { at: [0, 0.09, 0] });
  return k.build();
}

/* ---- Planks. Whatever was at hand, and one from a door that was green. ---- */

const PLANKS = [0x8a6f4d, 0x7b6446, 0x97805c, 0x6d5a44, 0x85694a, 0x5c7a64, 0x8f7753];
function planks(k, { top, from = -0.985, to = 0.985, count = 8, hole = null, seed = 0 }) {
  const wide = (to - from) / count;
  for (let i = 0; i < count; i += 1) {
    const z = from + (i + 0.5) * wide;
    const off = noise3(i * 3.1 + seed, seed, 0.5);
    const tint = worn(PLANKS[Math.floor(noise3(i * 7.7, seed * 3.3, 2) * 13) % PLANKS.length], SPLASH);
    const piece = (y0, y1) => k.box([0.03 + 0.02 * off, y1 - y0, wide - 0.012], tint, { at: [-0.01 * off, (y0 + y1) / 2, z], turn: [0.012 * (off - 0.5), 0, 0] });
    const end = top(z) - 0.05 * off;
    if (hole && z > hole.z0 && z < hole.z1) {
      piece(0.04 * off, hole.y0);
      piece(hole.y1, end);
    } else piece(0.04 * off, end);
  }
}

function plankwall() {
  const k = createKit();
  planks(k, { top: () => 2.36, seed: 1 });
  for (const y of [0.45, 1.85]) k.box([0.04, 0.12, 1.95], worn(0x6d5a44, SPLASH), { at: [0.04, y, 0] });
  return k.build();
}

function toolwall() {
  const k = createKit();
  planks(k, { top: () => 2.36, seed: 6 });
  /* Tools, in their place. */
  k.tube([-0.06, 0.75, 0.42], [-0.06, 1.85, 0.42], 0.018, worn(0xa98a5c), { sides: 6 });
  k.box([0.02, 0.3, 0.22], worn(0x6f7472), { at: [-0.06, 0.62, 0.42] });
  k.tube([-0.06, 1.85, 0.34], [-0.06, 1.85, 0.5], 0.016, worn(0xa98a5c), { sides: 6 });
  /* A birdhouse. Nobody has moved in. */
  k.box([0.17, 0.24, 0.2], worn(0xb9803f), { at: [-0.1, 1.78, -0.4] });
  k.box([0.24, 0.02, 0.17], worn(0x9c2f28), { at: [-0.1, 1.94, -0.47], turn: [0.55, 0, 0] });
  k.box([0.24, 0.02, 0.17], worn(0x9c2f28), { at: [-0.1, 1.94, -0.33], turn: [-0.55, 0, 0] });
  k.tube([-0.18, 1.81, -0.4], [-0.19, 1.81, -0.4], 0.034, 0x0d0c0b, { sides: 10 });
  return k.build();
}

function shedwindow() {
  const k = createKit();
  const [z0, z1, y0, y1] = [-0.56, 0.56, 1.02, 1.92];
  planks(k, { top: () => 2.36, seed: 4, count: 9, hole: { z0, z1, y0, y1 } });
  k.box([0.02, y1 - y0, z1 - z0], (x, y, z, nx, ny, nz, out) => out.setRGB(0.62, 0.42, 0.17).multiplyScalar(0.8 + 0.4 * noise3(x, y * 4, z * 4)), { at: [0.03, (y0 + y1) / 2, 0] });
  const white = worn(0xe4dfd0);
  for (const y of [y0, y1]) k.box([0.08, 0.08, z1 - z0 + 0.14], white, { at: [-0.04, y, 0] });
  for (const z of [z0, 0, z1]) k.box([0.07, y1 - y0, z === 0 ? 0.045 : 0.08], white, { at: [-0.04, (y0 + y1) / 2, z] });
  k.box([0.07, 0.04, z1 - z0], white, { at: [-0.04, 1.6, 0] });
  /* Gathered at the sides, as they should be. */
  const check = (x, y, z, nx, ny, nz, out) => out.set((Math.floor(z * 18) + Math.floor(y * 18)) % 2 === 0 ? 0xc23a34 : 0xf0e6d6);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i += 1) {
      const across = 0.5 - i * 0.055;
      const drawn = i / 6;
      k.box([0.025, 0.5 + 0.34 * (1 - drawn), 0.062], check, { at: [-0.012 - 0.012 * (i % 2), y1 - 0.04 - (0.5 + 0.34 * (1 - drawn)) / 2, s * across] });
    }
  }
  k.box([0.03, 0.13, z1 - z0], check, { at: [-0.03, y1 - 0.1, 0] });
  /* Geraniums, in what grenades come in. */
  k.box([0.2, 0.18, 1.1], worn(0x5b6142), { at: [-0.15, y0 - 0.13, 0] });
  for (let i = 0; i < 13; i += 1) {
    const [z, up] = [-0.48 + i * 0.08, 0.05 + 0.13 * noise3(i * 5.1, 3, 1)];
    k.add(new THREE.IcosahedronGeometry(0.06, 0), worn(0x3f6b35), { at: [-0.15 - 0.05 * (i % 2), y0 - 0.02 + up * 0.4, z] });
    if (i % 2 === 0) k.add(new THREE.IcosahedronGeometry(0.055, 0), [0xd8342c, 0xe0567c, 0xefe9dc][(i / 2) % 3], { at: [-0.19, y0 + 0.04 + up, z] });
  }
  return k.build();
}

/* Half of the front, with a notch where the gun comes out. */
function gable() {
  const k = createKit();
  const half = createKit();
  planks(half, { from: -1.06, to: 1.06, count: 9, top: (z) => 2.26 + (z + 1.06) * 0.41, hole: { z0: 0.72, z1: 1.2, y0: 0.95, y1: 1.62 }, seed: 9 });
  const g = half.build();
  const own = g.attributes.color.array.slice();
  let i = 0;
  /* Laid out along z like a wall, and turned to face the road. */
  k.add(g, (x, y, z, nx, ny, nz, out) => { out.fromArray(own, i * 3); i += 1; }, { turn: [0, -Math.PI / 2, 0], scale: [1, 1, -1] });
  return k.build();
}

function stovepipe() {
  const k = createKit();
  const tin = worn(0x4a4744);
  k.tube([0, 0, 0], [0.02, 1.12, 0], 0.075, tin, { sides: 10 });
  k.tube([0, 0.4, 0], [0, 0.46, 0], 0.09, worn(0x83867c), { sides: 10 });
  for (let i = 0; i < 3; i += 1) k.tube([0.07 * Math.cos(i * 2.1), 1.1, 0.07 * Math.sin(i * 2.1)], [0.1 * Math.cos(i * 2.1), 1.22, 0.1 * Math.sin(i * 2.1)], 0.008, tin, { sides: 4 });
  k.add(new THREE.ConeGeometry(0.17, 0.13, 10), tin, { at: [0.02, 1.28, 0], turn: [0.1, 0, 0.06] });
  return k.build();
}

/* Posts, plates, rafters and a ridge: what is left standing. */
function shedframe() {
  const k = createKit();
  const beam = (from, to, r = 0.045) => k.tube(from, to, r, worn(0x9a8059), { sides: 4 });
  const ends = [-3.85, -1.93, 0, 1.93, 3.85];
  for (const z of ends) {
    for (const s of [-1, 1]) {
      beam([s * 2, 0.1, z], [s * 2, 2.3, z]);
      beam([s * 2.02, 2.28, z], [0, 3.22, z], 0.036);
    }
    if (z !== ends.at(-1)) beam([-2, 2.3, z], [2, 2.3, z], 0.034);
  }
  for (const s of [-1, 1]) {
    beam([s * 2, 2.3, -3.9], [s * 2, 2.3, 3.9]);
    beam([s * 2, 0.15, -3.9], [s * 2, 0.15, 3.9]);
  }
  beam([0, 3.24, -3.95], [0, 3.24, 3.95], 0.05);
  return k.build();
}

/* ---- Inside. ---- */

function lamp() {
  const k = createKit();
  k.tube([0, 0, 0], [0, 0.04, 0], 0.15, worn(0x5b3c22), { sides: 12 });
  k.tube([0, 0.04, 0], [0, 1.1, 0], 0.018, worn(0xa98240), { sides: 6 });
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    k.box([0.012, 0.06, 0.012], 0xb58a3c, { at: [0.235 * Math.cos(a), 1.05, 0.235 * Math.sin(a)] });
  }
  return k.build();
}
function shining() {
  return createKit().add(new THREE.CylinderGeometry(0.13, 0.245, 0.34, 14, 1, true), (x, y, z, nx, ny, nz, out) => out.setRGB(1.9, 1.02 - 1.1 * Math.abs(y - 1.2), 0.24), { at: [0, 1.24, 0] }).build();
}

function chair() {
  const k = createKit();
  const wood = worn(0x9c6b3a);
  k.box([0.4, 0.035, 0.4], wood, { at: [0, 0.44, 0] });
  for (const [x, z] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) k.tube([x * 1.1, 0, z * 1.1], [x, 0.43, z], 0.017, wood, { sides: 5 });
  for (const x of [-0.17, 0, 0.17]) k.tube([x, 0.44, 0.18], [x, 0.9, 0.23], 0.014, wood, { sides: 5 });
  k.box([0.4, 0.09, 0.025], wood, { at: [0, 0.87, 0.228], turn: [0.1, 0, 0] });
  return k.build();
}

function table() {
  const k = createKit();
  k.box([0.42, 0.5, 0.46], worn(0x5b6142), { at: [0, 0.25, 0] });
  k.box([0.5, 0.012, 0.56], (x, y, z, nx, ny, nz, out) => out.set((Math.floor(x * 14) + Math.floor(z * 14)) % 2 === 0 ? 0xf0e6d6 : 0x4d7ba8), { at: [0, 0.507, 0] });
  const pot = worn(0xe7e0cf);
  k.add(new THREE.SphereGeometry(0.085, 10, 8), pot, { at: [0, 0.59, 0], scale: [1, 0.9, 1] });
  k.tube([0.06, 0.58, 0], [0.15, 0.65, 0], 0.018, pot, { sides: 5, end: 0.01 });
  k.add(new THREE.IcosahedronGeometry(0.02, 0), 0xb8322b, { at: [0, 0.68, 0] });
  for (const z of [-0.2, 0.2]) k.tube([-0.08, 0.51, z], [-0.08, 0.61, z], 0.032, 0xa0522a, { sides: 8 });
  return k.build();
}

/* Pointed hat, white beard, rosy nose, both hands on his belly. */
function gnome() {
  const k = createKit();
  const glazed = (hex) => (x, y, z, nx, ny, nz, out) => out.set(hex).multiplyScalar(0.86 + 0.18 * noise3(x * 30, y * 30, z * 30) + (ny > 0.55 && nz < 0 ? 0.35 : 0));
  const coat = glazed(0x2f5f9e);
  for (const s of [-1, 1]) {
    k.add(new THREE.SphereGeometry(0.075, 8, 6), glazed(0x3b2a1e), { at: [s * 0.075, 0.045, -0.05], scale: [0.9, 0.65, 1.45] });
    k.tube([s * 0.15, 0.36, 0], [s * 0.06, 0.23, -0.15], 0.045, coat, { sides: 7 });
    k.add(new THREE.SphereGeometry(0.042, 7, 5), glazed(0xe0a884), { at: [s * 0.045, 0.23, -0.165] });
  }
  k.loft([{ y: 0.05, w: 0.15 }, { y: 0.16, w: 0.18 }, { y: 0.3, w: 0.165 }, { y: 0.42, w: 0.09 }], coat, { sides: 12 });
  k.tube([0, 0.175, 0], [0, 0.205, 0], 0.184, glazed(0x2a201a), { sides: 12 });
  k.box([0.05, 0.045, 0.02], 0xd8b13c, { at: [0, 0.19, -0.183] });
  k.add(new THREE.SphereGeometry(0.105, 12, 9), glazed(0xe6b08c), { at: [0, 0.47, 0] });
  k.loft([{ y: 0.24, z: -0.13, w: 0.02, d: 0.02 }, { y: 0.34, z: -0.115, w: 0.08, d: 0.05 }, { y: 0.44, z: -0.075, w: 0.11, d: 0.06 }], glazed(0xf4f1ea), { sides: 10 });
  k.add(new THREE.SphereGeometry(0.03, 7, 6), glazed(0xd9634f), { at: [0, 0.47, -0.112] });
  for (const s of [-1, 1]) k.add(new THREE.SphereGeometry(0.013, 6, 5), 0x15120f, { at: [s * 0.04, 0.5, -0.095] });
  k.loft([{ y: 0.51, w: 0.125 }, { y: 0.55, w: 0.112 }, { y: 0.68, z: 0.02, w: 0.055 }, { y: 0.79, z: 0.06, w: 0.008 }], glazed(0xcf2b22), { sides: 12 });
  return k.build();
}

/* ---- What it sounds like. ---- */

const RATTLE = {
  struck: [
    { type: 'square', hz: 310, to: 190, attack: 0.002, decay: 0.12, peak: 0.035, glide: 0.3 },
    { type: 'triangle', hz: 743, to: 690, attack: 0.002, decay: 0.2, peak: 0.05, glide: 0.4 },
  ],
  down: [
    { type: 'triangle', hz: 520, to: 470, attack: 0.002, decay: 0.16, peak: 0.07, glide: 0.3 },
    { at: 0.14, type: 'triangle', hz: 610, to: 560, attack: 0.002, decay: 0.09, peak: 0.05, glide: 0.3 },
    { type: 'bandpass', hz: 2600, decay: 0.05, peak: 0.12 },
  ],
};
const CLATTER = { down: [0, 0.07, 0.17].map((at, i) => ({ at, type: 'bandpass', hz: 700 - 130 * i, decay: 0.03, peak: 0.22 - 0.05 * i })) };
/* Glazed, hollow, and in one piece. */
const TONK = {
  struck: [{ type: 'sine', hz: 640, to: 1500, attack: 0.02, decay: 0.7, peak: 0.05, glide: 1.6 }],
  down: [
    { type: 'sine', hz: 1180, to: 1150, attack: 0.001, decay: 0.12, peak: 0.2, glide: 0.2 },
    { type: 'triangle', hz: 2310, to: 2280, attack: 0.001, decay: 0.05, peak: 0.08, glide: 0.2 },
    { at: 0.3, type: 'sine', hz: 1240, to: 1210, attack: 0.001, decay: 0.09, peak: 0.1, glide: 0.2 },
  ],
};

const board = (hex) => () => createKit().box([0.17, 0.03, 1.1], worn(hex)).build();
const BOARDS = [{ build: board(0x8a6f4d), count: 4 }, { build: board(0x7b6446), count: 2 }];
const rag = () => createKit().box([0.4, 0.012, 0.3], (x, y, z, nx, ny, nz, out) => out.set((Math.floor(x * 18) + Math.floor(z * 18)) % 2 === 0 ? 0xc23a34 : 0xf0e6d6)).build();
/* Everything on tracks shakes. */
const shake = (rate, much) => (t, prop, pose) => ({ roll: much * Math.min(1, (pose?.speed ?? 0) / 3) * Math.sin(t * rate + prop.id * 1.9) });

export default {
  tinwall: { build: tinwall, shade: false, sound: RATTLE, idle: shake(31, 0.006) },
  roofsheet: { build: roofsheet, shade: false, sound: RATTLE, idle: shake(29, 0.005) },
  plankwall: { build: plankwall, shade: false, sound: CLATTER, pieces: BOARDS },
  toolwall: { build: toolwall, shade: false, sound: CLATTER, pieces: BOARDS },
  rooftyre: { build: rooftyre, shade: false },
  shedwindow: { build: shedwindow, shade: false, sound: CLATTER, pieces: [...BOARDS, { build: rag, count: 2, drag: 3 }] },
  gable: { build: gable, shade: false, sound: CLATTER, pieces: BOARDS },
  stovepipe: { build: stovepipe, shade: false, heat: 0.6, smokes: [0, 0, 1.36], sound: RATTLE },
  shedframe: { build: shedframe, shade: false, pieces: [{ build: () => createKit().box([0.08, 0.08, 1.7], worn(0x9a8059)).build(), count: 9 }] },
  shedlamp: { build: lamp, glow: shining, heat: 0.5, shade: false, colour: 0xe0a04a },
  kitchenchair: { build: chair, shade: false },
  teatable: { build: table, shade: false, colour: 0xe7e0cf },
  /* He nods, and holds on. */
  shedgnome: { build: gnome, bounce: 0.3, sound: TONK, idle: (t, prop, pose) => ({ roll: 0.05 * Math.min(1, (pose?.speed ?? 0) / 3) * Math.sin(t * 9) }) },
};
