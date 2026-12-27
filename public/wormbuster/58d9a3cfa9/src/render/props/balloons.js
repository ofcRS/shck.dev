/*
 * balloons.js: what a tank company that came by post looks like: rubber tanks and
 * how they leave, the one that is made of iron, a foot pump, the boxes. See
 * ../props.js for what each entry means.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { createKit, noise3 } from '../meshkit.js';
import { PUMP_RATE } from '../soldierpose.js';
import { tankGeometry } from '../vehiclemodels.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (v) => { const k = clamp01(v); return k * k * (3 - 2 * k); };

/* ---- Rubber. ---- */

const MUD = new THREE.Color(0x5a4c3a);
/* Taut and a little shiny, darker in every seam. ribs: across what, how many a
 * metre. */
const skin = (hex, seam = null) => (x, y, z, nx, ny, nz, out) => {
  out.set(hex).multiplyScalar(0.8 + 0.12 * noise3(x * 4, y * 4, z * 4) + 0.1 * ny);
  if (seam) out.multiplyScalar(0.72 + 0.28 * Math.min(1, 3 * Math.abs(Math.sin(Math.PI * z * seam))));
  const shine = Math.max(0, 0.35 * nx + 0.9 * ny - 0.2 * nz);
  out.addScalar(0.22 * shine ** 9);
  out.lerp(MUD, 0.45 * Math.max(0, 1 - y / 0.35) * noise3(x * 5, y * 5, z * 5));
};
/* As near to the real one as the catalogue had it. */
const OLIVE = 0x585d42;
const DARK = 0x43482f;
const TYRE = 0x35342d;

/* A pillow that wants to be a box: square the more, the higher n; ribs a metre
 * along it bulge by `fat`. */
function pillow([w, h, d], { n = 5, ribs = 0, fat = 0.05, taper = 0 } = {}) {
  const g = new THREE.SphereGeometry(1, 22, 14);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const k = (Math.abs(x) ** n + Math.abs(y) ** n + Math.abs(z) ** n) ** (-1 / n);
    const long = z * k * (d / 2);
    const bulge = ribs ? 1 + fat * (Math.abs(Math.sin(Math.PI * long * ribs)) - 1) : 1;
    /* A nose slopes. */
    const low = 1 - taper * Math.max(0, -z * k);
    pos.setXYZ(i, x * k * (w / 2) * bulge, y * k * (h / 2) * bulge * low - (h / 2) * (1 - low) * 0.6, long);
  }
  g.computeVertexNormals();
  return g;
}

/* Its nose along -z and the ground at 0, like all of them; droop: how far the end
 * of the gun hangs, metres. */
function rubber(droop) {
  const k = createKit();
  for (const s of [-1, 1]) {
    k.add(pillow([0.72, 1.02, 6.5], { n: 3.4, ribs: 1.6, fat: 0.1 }), skin(TYRE, 1.6), { at: [s * 1.36, 0.53, 0] });
    /* Wheels, as a child would sew them on. */
    for (let i = 0; i < 6; i += 1) k.add(new THREE.SphereGeometry(0.36, 12, 8), skin(DARK), { at: [s * 1.68, 0.44, -2.35 + i * 0.94], scale: [0.22, 1, 1] });
    k.add(pillow([0.8, 0.26, 6.7], { n: 3, ribs: 0.75, fat: 0.12 }), skin(OLIVE, 0.75), { at: [s * 1.36, 1.1, 0] });
  }
  k.add(pillow([2.55, 0.95, 6.6], { n: 4.5, ribs: 0.75, fat: 0.07, taper: 0.45 }), skin(OLIVE, 0.75), { at: [0, 0.92, 0] });
  k.add(new THREE.SphereGeometry(1, 20, 12), skin(OLIVE), { at: [0, 1.62, 0.05], scale: [1.34, 0.56, 1.45] });
  for (let i = 0; i < 7; i += 1) {
    const a = -1.15 + i * 0.383;
    k.add(pillow([0.42, 0.34, 0.3], { n: 3 }), skin(DARK), { at: [1.18 * Math.sin(a), 1.62, 0.05 - 1.3 * Math.cos(a)], turn: [0, -a, 0] });
  }
  k.add(new THREE.SphereGeometry(0.27, 12, 8), skin(DARK), { at: [0.45, 2.08, 0.25], scale: [1, 0.55, 1] });
  k.add(new THREE.SphereGeometry(0.22, 12, 8), skin(DARK), { at: [-0.42, 2.08, 0.3], scale: [1, 0.45, 1] });
  /* The gun is a sausage, and so it hangs. */
  const bones = 9;
  const at = (i) => {
    const s = i / bones;
    return [0.02, 1.68 - droop * s * s, -1.15 - 4.1 * s * (1 - 0.12 * Math.min(1, droop))];
  };
  for (let i = 0; i < bones; i += 1) k.tube(at(i), at(i + 1), 0.17 - 0.004 * i + 0.012 * (i % 2), skin(i % 3 === 2 ? DARK : OLIVE), { sides: 10 });
  const end = at(bones);
  k.add(new THREE.SphereGeometry(0.2, 10, 8), skin(DARK), { at: end, scale: [1, 1, 0.75] });
  /* Where the air goes in, and where it comes out. */
  k.tube([-0.72, 0.62, 3.2], [-0.72, 0.62, 3.52], 0.09, skin(TYRE), { sides: 8, end: 0.055 });
  k.tube([-0.72, 0.62, 3.5], [-0.72, 0.62, 3.57], 0.085, 0xc9b98a, { sides: 8 });
  /* And the patches. */
  for (const [x, y, z, a] of [[1.02, 1.62, 0.72, 0.4], [-0.6, 1.36, 2.2, 0.2], [0.5, 1.37, 1.9, -0.5]]) k.box([0.34, 0.03, 0.26], 0xb06a4a, { at: [x, y, z], turn: [0, a, x > 1 ? -1 : 0] });
  return k.build();
}

/* The same skin with nothing in it, as it came out of the box. */
function rag(droop) {
  const g = rubber(droop);
  const pos = g.attributes.position;
  const col = g.attributes.color;
  for (let i = 0; i < pos.count; i += 1) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const fold = noise3(x * 1.9 + 5, y * 1.5, z * 1.9) - 0.5;
    const small = noise3(x * 5, y * 4, z * 5 + 9) - 0.5;
    /* The gun has rolled itself up like a party blower. */
    const gun = Math.max(0, -z - 3.1);
    const bend = Math.min(1, gun / 2) * 1.5;
    pos.setXYZ(i, (x * 0.86 + 0.5 * fold + bend * gun * 0.55) * RAG, (0.05 + 0.085 * y + 0.34 * Math.max(0, fold) + 0.2 * Math.max(0, small)) * RAG, (z * 0.86 + 0.35 * small + bend * gun * 0.5) * RAG);
    const deep = 0.72 + 0.9 * (fold + small * 0.6);
    col.setXYZ(i, col.getX(i) * deep, col.getY(i) * deep, col.getZ(i) * deep);
  }
  g.computeVertexNormals();
  return g;
}

/* It leaks, it is pumped up, it nods to the wind. */
const swelling = (t, prop, pose, holder, air) => {
  const low = 1 - air;
  const wind = Math.sin(t * 1.7 + prop.id * 2.1) + 0.5 * Math.sin(t * 4.1 + prop.id);
  return { scale: [1 + 0.02 * low, 1 + 0.16 * low, 1 - 0.62 * low + 0.012 * wind * (0.4 + low)], roll: 0.012 * wind, pitch: -0.035 * low };
};

/* ---- And how they leave. ---- */

/* It holds its breath for so long. */
const GATHER = 0.42;
/* Turned round itself so often on the way, head over heels so often; how far to
 * either side it goes, and how high, metres. */
const SPINS = 2.6;
const LOOPS = 2;
const SWING = 9;
const HIGH = 9;
const FLAT = [0.66, 0.7, 0.12];
/* What is left of it is so much smaller. */
const RAG = 0.72;

function sag(t, { air }) {
  const k = smooth(t / 1.9);
  const flap = Math.exp(-t * 1.4) * Math.sin(t * 34);
  const full = 1 - 0.62 * (1 - air);
  return { scale: [1 + 0.03 * k, 1 + 0.22 * k * (1 - 0.4 * k) + 0.05 * flap, full * (1 - k) + 0.12 * k - 0.05 * flap * (1 - k)], roll: 0.09 * Math.sin(k * Math.PI) + 0.03 * flap, pitch: 0.05 * flap, rests: t > 2.4 };
}

function runaway(t, about) {
  const { change: { flight }, from, chance, heightAt } = about;
  if (!flight) return sag(t, about);
  const { to, seconds, heading } = flight;
  if (t < GATHER) {
    /* Down on its haunches, fatter and fatter, and trembling. */
    const k = t / GATHER;
    const shiver = 0.05 * k * Math.sin(t * 95);
    return { scale: [1 - 0.13 * k + shiver, 1 + 0.2 * k - shiver, 1 - 0.2 * k * (1 - 0.6 * k) + shiver], pitch: 0.16 * k * k };
  }
  const s = clamp01((t - GATHER) / (seconds - GATHER));
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const long = Math.hypot(dx, dy) || 1;
  const hand = chance[0] < 0.5 ? -1 : 1;
  const free = Math.sin(Math.PI * s);
  /* In jerks: it goes when the neck is open. */
  const e = s + 0.045 * Math.sin(2 * Math.PI * 5 * s);
  const side = hand * free ** 0.6 * SWING * (0.75 * Math.sin(2 * Math.PI * (2.1 + 0.6 * chance[1]) * s) + 0.35 * Math.sin(2 * Math.PI * 5.3 * s));
  const x = from.x + dx * e - (dy / long) * side;
  const y = from.y + dy * e + (dx / long) * side;
  /* Up at once, and at the end there is nothing left to fly with. */
  const up = HIGH * (0.7 + 0.5 * chance[2]) * (s < 0.8 ? smooth(s / 0.22) * (0.78 + 0.22 * Math.sin(2 * Math.PI * 3 * s)) : (1 - smooth((s - 0.8) / 0.2)) * (0.78 + 0.22 * Math.sin(2 * Math.PI * 2.4)));
  const base = from.z + (to.z - from.z) * s;
  const air = 1 - smooth(s * 1.02);
  /* It shakes itself out on the way, longer and thinner, shorter and fatter. */
  const flap = (0.7 * Math.sin(t * 31) + 0.5 * Math.sin(t * 57)) * Math.min(1, 4 * (1 - s));
  const wild = Math.min(1, (1 - s) * 5);
  const lies = smooth((s - 0.82) / 0.18);
  return {
    x, y, z: Math.max(heightAt(x, y), base + up),
    heading: heading + hand * 2 * Math.PI * SPINS * (1 - s) ** 1.4,
    pitch: wild * (2 * Math.PI * LOOPS * smooth((s - 0.12) / 0.5) + 0.5 * Math.sin(t * 13)),
    roll: wild * (0.9 * Math.sin(t * 9 + 6 * chance[3]) + 0.12 * flap),
    scale: [0.6 + 0.4 * air + 0.13 * flap + (FLAT[0] - 0.6) * lies, 0.5 + 0.55 * air - 0.12 * flap + (FLAT[1] - 0.5) * lies, FLAT[2] + (1.02 - FLAT[2]) * (0.3 + 0.7 * air) * (1 - lies) + 0.08 * flap * (1 - lies)],
    rests: s >= 1,
  };
}

/* ---- Iron. ---- */

const link = () => createKit().box([0.55, 0.07, 0.15], 0x2c2a27).build();
const plate = () => createKit().box([0.7, 0.05, 0.9], (x, y, z, nx, ny, nz, out) => out.set(0x2a2723).multiplyScalar(0.7 + 0.6 * noise3(x * 7, y, z * 7))).build();

/* ---- The pump, and what it all came in. ---- */

/* Two boards, a bellows between them, and the hose to the tank before it. */
function pump() {
  const k = createKit();
  k.box([0.26, 0.03, 0.46], 0xa5642f, { at: [0, 0.015, 0] });
  k.box([0.26, 0.03, 0.44], 0xc98544, { at: [0, 0.26, 0.01], turn: [-0.14, 0, 0] });
  for (let i = 0; i < 5; i += 1) k.box([0.23 - 0.02 * (i % 2), 0.042, 0.38], i % 2 ? 0x1c1b1a : 0xd8362b, { at: [0, 0.055 + i * 0.042, 0.01], turn: [-0.03 * i, 0, 0] });
  const way = [[0, 0.06, -0.22], [0.14, 0.04, -0.36], [0.2, 0.05, -0.2], [0.26, 0.2, -0.12], [0.2, 0.55, -0.1]];
  for (let i = 0; i + 1 < way.length; i += 1) k.tube(way[i], way[i + 1], 0.021, 0xd9a52c, { sides: 5 });
  return k.build();
}

function parcel() {
  const k = createKit();
  const card = (x, y, z, nx, ny, nz, out) => out.set(0xa8865a).multiplyScalar(0.82 + 0.25 * noise3(x * 9, y * 9, z * 9));
  k.box([0.02, 0.8, 1.26], card, { at: [-0.48, 0.4, 0] });
  k.box([0.02, 0.8, 1.26], card, { at: [0.48, 0.4, 0] });
  k.box([0.96, 0.8, 0.02], card, { at: [0, 0.4, -0.63] });
  k.box([0.96, 0.8, 0.02], card, { at: [0, 0.4, 0.63] });
  k.box([0.96, 0.03, 1.26], 0x54432d, { at: [0, 0.1, 0] });
  k.box([0.34, 0.02, 1.24], card, { at: [-0.62, 0.76, 0], turn: [0, 0, 0.6] });
  k.box([0.34, 0.02, 1.24], card, { at: [0.6, 0.68, 0], turn: [0, 0, -1] });
  /* Straw, and tape. */
  for (let i = 0; i < 12; i += 1) k.box([0.03, 0.02, 0.5], 0xcdb36a, { at: [0.7 * (noise3(i * 3.3, 1, 1) - 0.5), 0.66 + 0.12 * noise3(i, 5, 5), 0.8 * (noise3(1, i * 2.7, 1) - 0.5)], turn: [0.3 * Math.sin(i), i * 1.3, 0.2] });
  k.box([1, 0.1, 0.07], 0xd9c9a0, { at: [0, 0.4, 0.61] });
  return k.build();
}

/* ---- What it sounds like: all the air it had, and then its bottom on the
 * grass. ---- */

const FLOP = [{ type: 'lowpass', hz: 260, decay: 0.05, peak: 0.4 }, { at: 0.09, type: 'bandpass', hz: 700, decay: 0.05, peak: 0.12 }];
const LEAVES = {
  struck: [
    { at: 0.02, type: 'sine', hz: 140, to: 420, attack: 0.05, decay: 0.12, peak: 0.12, glide: 0.4 },
    { at: GATHER - 0.04, type: 'squeal', hz: 410, to: 92, seconds: 3.7, flap: 34, peak: 0.24 },
  ],
  sags: [{ type: 'squeal', hz: 175, to: 55, seconds: 2.1, flap: 19, peak: 0.17 }],
  down: [{ at: 0.12, type: 'squeal', hz: 120, to: 62, seconds: 0.28, flap: 22, peak: 0.16 }, ...FLOP],
};
const GONG = {
  down: [
    { type: 'sawtooth', hz: 96, to: 70, attack: 0.002, decay: 0.5, peak: 0.16, glide: 0.8 },
    { type: 'triangle', hz: 287, to: 270, attack: 0.002, decay: 0.7, peak: 0.12, glide: 0.8 },
    { type: 'lowpass', hz: 300, decay: 0.08, peak: 0.6 },
  ],
};

const RUBBER = { leans: false, idle: swelling, motion: runaway, sound: LEAVES, pieces: [] };

export default {
  rubbertank: { ...RUBBER, build: () => rubber(0.12), remains: () => rag(0.12), leaks: { full: 1, seconds: 260 } },
  limptank: { ...RUBBER, build: () => rubber(1.55), remains: () => rag(1.55), leaks: { full: 0.62, seconds: 260 } },
  realtank: {
    build: () => tankGeometry(), remains: () => tankGeometry({ wrecked: true }), burns: 1.7, heat: 0.8, smokes: [-2.1, 1.75, 1],
    pieces: [{ build: link, count: 9 }, { build: plate, count: 4 }],
    /* The engine runs. */
    idle: (t) => ({ roll: 0.0016 * Math.sin(t * 61), pitch: 0.0012 * Math.sin(t * 53) }),
  },
  tankturret: { build: () => tankGeometry({ turret: true }), shade: false, heat: 0.55, bounce: 0.18, sound: GONG },
  footpump: { build: pump, idle: (t, prop, man) => (man?.pose === 'pump' ? { scale: [1, 1, 1 - 0.5 * (0.5 - 0.5 * Math.cos(t * PUMP_RATE))] } : null) },
  parcel: { build: parcel, colour: 0xa8865a },
};
