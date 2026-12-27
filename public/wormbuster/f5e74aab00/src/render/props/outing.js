/*
 * outing.js: what the cake, the accordion, the paper hats, the balloons, the
 * bunting and the spare wheel of a works outing look like. See ../props.js for
 * what each entry means.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { createKit, noise3 } from '../meshkit.js';

/* Nothing out here is quite clean, not even a cake. */
const worn = (hex) => (x, y, z, nx, ny, nz, out) => out.set(hex).multiplyScalar(0.88 + 0.2 * noise3(x * 31, y * 31, z * 31) + 0.05 * ny);

/* ---- The cake: two storeys, pink on white, and a candle for every year that
 * there was room for. ---- */

const TIERS = [{ r: 0.2, y0: 0.02, y1: 0.16 }, { r: 0.13, y0: 0.16, y1: 0.27 }];
const CANDLES = [
  ...Array.from({ length: 8 }, (_, i) => [0.165 * Math.cos((i * Math.PI) / 4), TIERS[0].y1, 0.165 * Math.sin((i * Math.PI) / 4)]),
  ...Array.from({ length: 5 }, (_, i) => [0.08 * Math.cos((i * 2 * Math.PI) / 5), TIERS[1].y1, 0.08 * Math.sin((i * 2 * Math.PI) / 5)]),
];
const CANDLE = 0.095;

function cake() {
  const k = createKit();
  const cream = worn(0xf1e6d6);
  const icing = worn(0xe0708f);
  k.add(new THREE.CylinderGeometry(0.23, 0.22, 0.02, 20), worn(0xb9bcc0), { at: [0, 0.01, 0] });
  for (const { r, y0, y1 } of TIERS) {
    k.add(new THREE.CylinderGeometry(r, r, y1 - y0, 20), cream, { at: [0, (y0 + y1) / 2, 0] });
    k.add(new THREE.CylinderGeometry(r + 0.004, r + 0.012, 0.03, 20), icing, { at: [0, y1 - 0.01, 0] });
    /* Icing that ran before it froze. */
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2 + y0 * 9;
      const long = 0.04 + 0.05 * noise3(i * 3.7, y0 * 50, 1);
      k.tube([Math.cos(a) * (r + 0.006), y1 - 0.015, Math.sin(a) * (r + 0.006)], [Math.cos(a) * (r + 0.006), y1 - 0.015 - long, Math.sin(a) * (r + 0.006)], 0.014, icing, { sides: 5, end: 0.009 });
    }
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      k.add(new THREE.IcosahedronGeometry(0.021, 0), cream, { at: [Math.cos(a) * r, y0 + 0.012, Math.sin(a) * r] });
    }
  }
  CANDLES.forEach(([x, y, z], i) => k.tube([x, y - 0.01, z], [x, y + CANDLE, z], 0.0085, [0xd8452f, 0xe8e2d2, 0x3a7fae][i % 3], { sides: 5 }));
  k.add(new THREE.IcosahedronGeometry(0.03, 1), 0xb51f22, { at: [0, TIERS[1].y1 + 0.022, 0] });
  return k.build();
}

function flames() {
  const k = createKit();
  for (const [x, y, z] of CANDLES) {
    k.add(new THREE.SphereGeometry(0.013, 5, 4), (px, py, pz, nx, ny, nz, out) => out.setRGB(5, 3.1, 0.9), { at: [x, y + CANDLE + 0.02, z], scale: [1, 2, 1] });
  }
  return k.build();
}

/* ---- The accordion: two red boxes and what is between them. ---- */

function accordion() {
  const k = createKit();
  const lacquer = worn(0x9c1f1c);
  /* Its own left is the side with the keys, and it is squeezed across. */
  for (const s of [-1, 1]) {
    k.box([0.1, 0.36, 0.19], lacquer, { at: [s * 0.17, 0.18, 0] });
    k.box([0.012, 0.34, 0.17], 0xcfc7a8, { at: [s * 0.115, 0.18, 0] });
    k.box([0.1, 0.012, 0.194], 0xcfc7a8, { at: [s * 0.17, 0.352, 0] });
  }
  for (let i = 0; i < 6; i += 1) {
    const x = -0.095 + i * 0.038;
    k.box([0.013, 0.33, 0.17], 0x15161a, { at: [x, 0.18, 0] });
    k.box([0.014, 0.29, 0.13], 0x74252a, { at: [x + 0.016, 0.18, 0] });
  }
  for (let i = 0; i < 11; i += 1) k.box([0.05, 0.022, 0.03], i % 3 === 1 ? 0x111214 : 0xe9e6da, { at: [-0.2, 0.05 + i * 0.026, -0.108] });
  for (let i = 0; i < 18; i += 1) k.box([0.012, 0.012, 0.012], 0xe9e6da, { at: [0.14 + 0.03 * (i % 3), 0.06 + 0.045 * Math.floor(i / 3), -0.1] });
  return k.build();
}

/* ---- The spare wheel: standing, its axle across. ---- */

function wheel() {
  const k = createKit();
  const r = 0.55;
  const rubber = worn(0x201f1e);
  k.tube([-0.12, r, 0], [0.12, r, 0], r * 0.965, rubber, { sides: 24 });
  for (let i = 0; i < 20; i += 1) {
    const t = (i / 20) * Math.PI * 2;
    k.box([0.25, 0.055, 0.075], rubber, { at: [0, r + Math.sin(t) * r * 0.965, Math.cos(t) * r * 0.965], turn: [-t, 0, 0] });
  }
  for (const s of [-1, 1]) {
    k.tube([0, r, 0], [s * 0.13, r, 0], r * 0.56, worn(0x4c5139), { sides: 16 });
    k.tube([s * 0.125, r, 0], [s * 0.15, r, 0], r * 0.36, worn(0x3b402d), { sides: 12, end: r * 0.24 });
    for (let i = 0; i < 6; i += 1) {
      const t = (i / 6) * Math.PI * 2;
      k.box([0.03, 0.05, 0.05], 0x83867c, { at: [s * 0.135, r + Math.sin(t) * r * 0.46, Math.cos(t) * r * 0.46] });
    }
  }
  return k.build();
}

/* ---- Paper. Tints are the thing's own, so all of it is white here. ---- */

function hat() {
  const k = createKit();
  k.add(new THREE.CylinderGeometry(0.004, 0.092, 0.24, 9, 1, true), (x, y, z, nx, ny, nz, out) => out.setScalar(y % 0.08 < 0.035 ? 0.62 : 0.95), { at: [0, 0.12, 0] });
  k.add(new THREE.IcosahedronGeometry(0.026, 0), 0xf2efe6, { at: [0, 0.245, 0] });
  return k.build();
}

function balloon() {
  const k = createKit();
  k.tube([0, 0, 0], [0, 0.86, 0], 0.004, 0x55554f, { sides: 3 });
  k.add(new THREE.SphereGeometry(0.19, 14, 10), (x, y, z, nx, ny, nz, out) => out.setScalar(0.72 + 0.3 * Math.max(0, ny) + (nx < -0.45 && ny > 0.45 ? 0.5 : 0)), { at: [0, 1.06, 0], scale: [1, 1.2, 1] });
  k.add(new THREE.ConeGeometry(0.025, 0.045, 6), 0xb0b0b0, { at: [0, 0.83, 0] });
  return k.build();
}

const FLAGS = [0xc23a2b, 0xe3b12f, 0x2f8a55, 0xe8e4d8, 0xc7588a];
const pennant = (tint) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.12, 0, 0, 0.12, 0, -0.25, 0], 3));
  g.computeVertexNormals();
  return [g, tint];
};
function bunting() {
  const k = createKit();
  const half = 2.45;
  const sag = (z) => 0.4 - 0.1 * (1 - ((((z + half) / (2 * half)) * 3) % 1 * 2 - 1) ** 2);
  for (let i = 0; i < 18; i += 1) {
    const [a, b] = [-half + (i * half) / 9, -half + ((i + 1) * half) / 9];
    k.tube([0, sag(a), a], [0, sag(b), b], 0.006, 0x4a4a45, { sides: 3 });
    const [g, tint] = pennant(FLAGS[i % FLAGS.length]);
    k.add(g, tint, { at: [0, sag((a + b) / 2), (a + b) / 2], turn: [0, 0, 0.12 * Math.sin(i * 2.3)] });
  }
  return k.build();
}

const scrap = (tint) => () => createKit().add(...pennant(tint), { at: [0, 0.01, 0.06], turn: [0, 0, Math.PI / 2] }).build();
/* It breathes in and out in time, more or less. */
const BEAT = 5.2;
/* The whole chord at once, and all the air it had left. */
const chord = (at, notes, decay, peak) => notes.flatMap((hz) => [
  { at, type: 'sawtooth', hz, to: hz * 0.72, attack: 0.05, decay, peak, glide: decay * 5 },
  { at, type: 'triangle', hz: hz * 1.008, to: hz * 0.72, attack: 0.05, decay, peak, glide: decay * 5 },
]);
const WHEEZE = {
  struck: chord(0.16, [220, 277, 330, 440], 0.24, 0.05),
  down: [...chord(0, [185, 233, 247], 0.16, 0.06), { type: 'lowpass', hz: 500, decay: 0.03, peak: 0.2 }],
};

export default {
  cake: { build: cake, glow: flames, shade: false, bounce: 0.12, sound: { down: [{ type: 'lowpass', hz: 420, to: 160, attack: 0.004, decay: 0.05, peak: 0.4 }, { at: 0.02, hz: 1318, attack: 0.002, decay: 0.2, peak: 0.05 }] } },
  accordion: { build: accordion, sound: WHEEZE, idle: (t) => ({ scale: [1, 1.12 + 0.3 * Math.sin(t * BEAT), 1], roll: 0.1 * Math.sin(t * BEAT * 0.5) }) },
  sparewheel: { build: wheel, bounce: 0.5, sound: { down: [{ hz: 118, to: 62, attack: 0.004, decay: 0.08, peak: 0.35 }] } },
  partyhat: { build: hat, shade: false },
  balloon: {
    build: balloon, shade: false,
    /* The wind of the drive lays them back; let go they are off. */
    idle: (t, prop, pose = null) => ({ pitch: Math.min(0.7, 0.13 * (pose?.speed ?? 0)) + 0.1 * Math.sin(t * 3.1 + prop.id), roll: 0.16 * Math.sin(t * 2.3 + prop.id * 1.7) }),
    motion(t, { from, away, chance: [a, b, c] }) {
      const blown = 1.6 * (1 - Math.exp(-3 * t));
      const up = (1.5 + 0.7 * a) * (t - (1 - Math.exp(-1.2 * t)) / 1.2) + 0.5 * t;
      return {
        x: from.x + Math.cos(away + b - 0.5) * blown + 0.5 * t * 0.7, y: from.y + Math.sin(away + b - 0.5) * blown + 0.3 * Math.sin(t * 1.3 + 6 * c),
        z: from.z + up, roll: 0.25 * Math.sin(t * 2 + 6 * b), pitch: 0.2 * Math.sin(t * 1.6 + 6 * c),
      };
    },
  },
  bunting: { build: bunting, shade: false, pieces: FLAGS.map((tint) => ({ build: scrap(tint), count: 3, drag: 2.6 })) },
};
