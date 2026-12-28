/*
 * soldierparts.js: the shapes a soldier is made of, one merged geometry a
 * bone, with his clothes painted into the vertex colours.
 *
 *   buildSoldierParts({ kit, headgear, face, cloaked }) -> { name: geometry }
 *         kit       'white' | 'olive' | 'mixed', or 'dress': a long grey coat, a
 *                   belt and more medals than one man can have earned, and
 *                   neither vest nor pack
 *         headgear  'helmet' | 'hat' | 'cap', which goes with 'dress' and is a size
 *                   too large
 *         face      0..1, a shade and a stubble; nobody in particular
 *         names: hips chest head armL armR foreL foreR openL openR thighL
 *         thighR shinL shinR footL footR rifle gaze lids cloak?
 *         and head once more in two: bare is the head itself, worn what he
 *         wears on it. The same vertices, each drawing its own share of them
 *   stump() -> geometry   what an arm or a leg ends in where it has come off,
 *         1 across, to be scaled; nothing lies along any one axis of it
 *   SIZE  the joints' distances, metres, shared with soldiermodel.js
 *
 * His helmet or hat, his plate carrier, his rucksack and his rifle come
 * from Blender (models.js; assets/models) when they have been loaded before
 * he is built, and are merged into the same bones, their cloth painted here
 * to match his clothes. Without them he wears the shapes coded below.
 *
 * Every bone starts at its joint and runs down -y; the figure faces -z with
 * his right hand on +x. A sleeve or a leg turns its elbow or its knee to
 * -z. He stands 1.8 m in his boots.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { createKit, noise3 } from './meshkit.js';
import { model, joinPieces } from './models.js';

export const SIZE = Object.freeze({
  hipJoint: 0.095,     // each side of the pelvis centre
  hipDrop: 0.03,       // and below it
  thigh: 0.44,
  shin: 0.42,
  waist: 0.1,          // chest joint above the pelvis centre
  shoulder: 0.195,     // each side of the chest's line
  shoulderUp: 0.35,    // above the chest joint
  arm: 0.285,
  fore: 0.255,
  neck: 0.43,          // head joint above the chest joint
});

const BLACK = 0x17181a;
const WEB = 0x34362a;
const STEEL = 0x1d1f21;

/* A cloth colour function: a base, two sizes of blotch, dirt low down. */
function cloth(base, blots, { size = 11, dirt = 0, dirtAt = 0, seed = 0, shade = 0.16 } = {}) {
  const b = new THREE.Color(base);
  const list = blots.map(([hex, level]) => [new THREE.Color(hex), level]);
  const mud = new THREE.Color(0x5b5140);
  return (x, y, z, nx, ny, nz, out) => {
    out.copy(b);
    list.forEach(([c, level], i) => {
      const n = noise3(x * size + seed + i * 7.3, y * size * 0.85 + i * 3.1, z * size + seed * 0.7);
      if (n > level) out.lerp(c, Math.min(1, (n - level) * 14));
    });
    if (dirt > 0) {
      const n = noise3(x * 17 + seed, y * 17, z * 17);
      out.lerp(mud, Math.min(0.75, Math.max(0, (dirtAt - y) * dirt) * (0.35 + n)));
    }
    /* Folds and undersides hold their own shade under a flat sky. */
    const crease = noise3(x * 23 + 5, y * 31, z * 23);
    out.multiplyScalar((1 - shade) + shade * 1.3 * crease + 0.1 * ny);
  };
}

function wardrobe(kit) {
  if (kit === 'dress') return dressed();
  const camo = (seed, extra) => cloth(0x565a3c, [[0x2f3524, 0.56], [0x7d6e4c, 0.6], [0x22241c, 0.66]], { seed, size: 15, shade: 0.24, ...extra });
  const white = (seed, extra) => cloth(0xdadcda, [[0xb4b7b2, 0.6]], { seed, dirt: 0.9, dirtAt: -0.1, shade: 0.3, ...extra });
  const jacket = kit === 'white' ? white : camo;
  const legs = kit === 'olive' ? camo : white;
  return {
    jacket, legs,
    cover: kit === 'white' ? white(3, { dirt: 0 }) : camo(9),
    /* The army gives out one colour of winter hat. */
    hat: cloth(0x4a4c3c, [[0x3b3d30, 0.55]], { seed: 12, size: 18, shade: 0.24 }),
    pack: kit === 'white' ? cloth(0xb7b9b2, [[0x8d9086, 0.55]], { seed: 4 }) : cloth(0x44452f, [[0x33352a, 0.55]], { seed: 4 }),
    vest: cloth(0x3d3f2d, [[0x2c2e22, 0.55]], { seed: 6 }),
    pouch: cloth(0x45462f, [[0x33352a, 0.58]], { seed: 16 }),
    tourniquet: cloth(0x74391f, [[0x4a2a1c, 0.55]], { seed: 5, size: 40 }),
  };
}

/* Pressed cloth: no blotches, no mud, and nobody has knelt in it. */
function dressed() {
  const coat = (seed, extra) => cloth(0x5c6357, [[0x515849, 0.62]], { seed, size: 9, shade: 0.14, ...extra });
  const legs = (seed) => cloth(0x23262c, [[0x1b1e23, 0.6]], { seed, shade: 0.16 });
  return { dress: true, jacket: coat, legs, cover: coat(9), hat: coat(12), pack: coat(4), vest: coat(6), pouch: coat(16), tourniquet: coat(5) };
}
const RED = 0x7d2420;
const GOLD = 0xb08f3f;
const SILVER = 0x9a9d9f;

/* ---- What comes from Blender ---- */

const fitted = (name) => model(name)?.nodes[name]?.geometry ?? null;

/* The bone's own shape with the pieces worn on it. Each cloth named in
 * `cloths` is painted anew; the rest keep their colour and get a little
 * shade and wear, so that they do not look moulded beside the painted ones. */
function wear(own, pieces) {
  if (pieces.length === 0) return own;
  const joined = joinPieces([{ geometry: own }, ...pieces.map(({ geometry, cloths = {} }) => ({
    geometry,
    tint: (x, y, z, nx, ny, nz, out, material) => {
      if (cloths[material]) cloths[material](x, y, z, nx, ny, nz, out);
      else out.multiplyScalar(0.84 + 0.26 * noise3(x * 37 + 3, y * 37, z * 37) + 0.08 * ny);
    },
  }))]);
  own.dispose();
  return joined;
}

/* ---- Trunk ---- */

/* The spade's handle, dark with use. A pale one before the lit flap of the
 * side pocket looked like a cross, and he wears no marks. */
const handle = (x, y, z, nx, ny, nz, out) => out.setHex(0x3a2f22).multiplyScalar(0.84 + 0.26 * noise3(x * 37 + 3, y * 37, z * 37));

function hips(w) {
  const k = createKit();
  if (w.dress) {
    /* The skirts of the coat, down to the knee, and a belt of real leather. */
    k.loft([
      { y: -0.44, w: 0.225, d: 0.2, z: 0.012, sq: 2.3 }, { y: -0.435, w: 0.234, d: 0.208, z: 0.012, sq: 2.3 }, { y: -0.2, w: 0.212, d: 0.182, z: 0.008, sq: 2.4 },
      { y: 0.0, w: 0.184, d: 0.146, z: 0.004, sq: 2.4 }, { y: 0.17, w: 0.158, d: 0.12, sq: 2.3 },
    ], w.jacket(1), { sides: 24, wrinkle: 0.012, seed: 2 });
    k.loft([{ y: 0.05, w: 0.184, d: 0.142, sq: 2.4 }, { y: 0.054, w: 0.188, d: 0.146, sq: 2.4 }, { y: 0.1, w: 0.182, d: 0.14, sq: 2.4 }, { y: 0.104, w: 0.176, d: 0.134, sq: 2.4 }], 0x3b2417, { sides: 24 });
    k.box([0.06, 0.056, 0.014], GOLD, { at: [0, 0.077, -0.148] });
    for (const y of [0.0, -0.13, -0.26]) for (const s of [-1, 1]) k.add(new THREE.SphereGeometry(0.012, 7, 5), GOLD, { at: [s * 0.055, y, -0.148 - 0.11 * Math.max(0, -y)] });
    return k.build();
  }
  /* The jacket hangs over the hips; the legs come out from under it. */
  k.loft([
    { y: -0.17, w: 0.182, d: 0.142, z: 0.006, sq: 2.6 },
    { y: -0.13, w: 0.188, d: 0.148, z: 0.006, sq: 2.6 },
    { y: -0.05, w: 0.186, d: 0.146, z: 0.008, sq: 2.5 },
    { y: 0.03, w: 0.176, d: 0.134, z: 0.004, sq: 2.4 },
    { y: 0.1, w: 0.166, d: 0.122, sq: 2.3 },
    { y: 0.17, w: 0.158, d: 0.116, sq: 2.3 },
  ], w.jacket(1), { sides: 22, wrinkle: 0.016, seed: 2 });
  k.loft([
    { y: 0.028, w: 0.187, d: 0.146, sq: 2.6 },
    { y: 0.034, w: 0.191, d: 0.15, sq: 2.6 },
    { y: 0.076, w: 0.187, d: 0.146, sq: 2.6 },
    { y: 0.082, w: 0.182, d: 0.14, sq: 2.6 },
  ], WEB, { sides: 22 });
  /* Pouches on the belt, a first-aid roll, and an entrenching tool behind
   * unless it hangs on the rucksack. */
  k.box([0.09, 0.13, 0.06], w.vest, { at: [0.16, -0.02, -0.08], turn: [0, -0.7, 0.05] });
  k.box([0.1, 0.11, 0.06], w.vest, { at: [-0.165, -0.01, -0.05], turn: [0, 0.9, 0] });
  k.box([0.11, 0.17, 0.05], w.vest, { at: [0.09, -0.05, 0.16] });
  if (!fitted('rucksack')) k.tube([-0.12, 0.05, 0.17], [-0.13, -0.24, 0.16], 0.014, 0x5b4a30, { sides: 6 });
  return k.build();
}

function chest(w, cloaked) {
  const k = createKit();
  k.loft([
    { y: -0.05, w: 0.152, d: 0.114, sq: 2.3 },
    { y: 0.04, w: 0.168, d: 0.124, sq: 2.4 },
    { y: 0.14, w: 0.182, d: 0.134, sq: 2.5 },
    { y: 0.24, w: 0.194, d: 0.136, z: 0.004, sq: 2.5 },
    { y: 0.32, w: 0.198, d: 0.126, z: 0.008, sq: 2.4 },
    { y: 0.375, w: 0.17, d: 0.106, z: 0.012, sq: 2.2 },
    { y: 0.415, w: 0.112, d: 0.09, z: 0.01 },
    { y: 0.45, w: 0.082, d: 0.08, z: 0.004 },
  ], w.jacket(5), { sides: 24, wrinkle: 0.013, seed: 4 });
  /* A thick collar and the hood lying behind the neck. */
  k.loft([
    { y: 0.395, w: 0.098, d: 0.094, z: 0.008 },
    { y: 0.43, w: 0.104, d: 0.1, z: 0.006 },
    { y: 0.475, w: 0.088, d: 0.088, z: -0.002 },
  ], w.jacket(8), { sides: 18, wrinkle: 0.01, seed: 9 });
  k.add(new THREE.SphereGeometry(1, 14, 10), w.jacket(12), { at: [0, 0.4, 0.105], scale: [0.115, 0.062, 0.062], turn: [0.35, 0, 0] });
  if (w.dress) return finery(k).build();
  const vest = fitted('vest');
  /* Nobody gets a poncho over a rucksack: that one he has left behind. */
  const rucksack = cloaked ? null : fitted('rucksack');
  if (!vest) carrier(k, w);
  if (!rucksack && !cloaked) pack(k, w);
  return wear(k.build(), [
    vest && { geometry: vest, cloths: { vest: w.vest, pouch: w.pouch, tourniquet: w.tourniquet } },
    rucksack && { geometry: rucksack, cloths: { pack: w.pack, wood: handle } },
  ].filter(Boolean));
}

/* Two rows of buttons, boards on the shoulders, red on the collar, and medals
 * on both sides, since one was full. */
function finery(k) {
  for (const s of [-1, 1]) {
    for (const y of [0.05, 0.15, 0.25, 0.33]) k.add(new THREE.SphereGeometry(0.012, 7, 5), GOLD, { at: [s * 0.05, y, -0.131 + 0.02 * Math.max(0, y - 0.24)] });
    k.box([0.13, 0.014, 0.075], GOLD, { at: [s * 0.142, 0.402, 0.006], turn: [0, 0, -s * 0.5] });
    k.box([0.13, 0.017, 0.012], RED, { at: [s * 0.142, 0.4025, 0.006], turn: [0, 0, -s * 0.5] });
    k.box([0.04, 0.05, 0.012], RED, { at: [s * 0.042, 0.425, -0.094], turn: [-0.2, -s * 0.3, 0] });
    for (let row = 0; row < 4; row += 1) {
      for (let i = 0; i < 4 - (row > 2 ? 1 : 0); i += 1) {
        const x = 0.075 + i * 0.026;
        const y = 0.315 - row * 0.058;
        const z = -0.139 + 0.9 * (x - 0.07) * (x - 0.07) * 6;
        k.box([0.02, 0.022, 0.008], [RED, 0x2b3a5c, 0xa58e52, 0x3c4a34][(i + row * 3 + (s > 0 ? 1 : 0)) % 4], { at: [s * x, y, z], turn: [0, -s * 0.35, 0] });
        k.tube([s * x, y - 0.025, z - 0.002], [s * x, y - 0.025, z - 0.01], 0.0125, (i + row) % 3 ? GOLD : SILVER, { sides: 9 });
      }
    }
  }
  return k;
}

function carrier(k, w) {
  /* Plate carrier: front, back and the straps that join them. */
  k.loft([
    { y: 0.0, w: 0.17, d: 0.138, sq: 3.2 },
    { y: 0.03, w: 0.186, d: 0.158, sq: 3.4 },
    { y: 0.2, w: 0.194, d: 0.166, sq: 3.4 },
    { y: 0.3, w: 0.15, d: 0.158, sq: 3.2 },
    { y: 0.33, w: 0.13, d: 0.142, sq: 3 },
  ], w.vest, { sides: 24, wrinkle: 0.004, seed: 3 });
  for (const s of [-1, 1]) {
    k.box([0.055, 0.025, 0.25], w.vest, { at: [s * 0.105, 0.395, 0.0], turn: [0, 0, -s * 0.42] });
    k.box([0.052, 0.12, 0.022], w.vest, { at: [s * 0.105, 0.345, -0.122], turn: [-0.35, 0, 0] });
  }
  /* Three magazine pouches with their flaps, a radio, its aerial. */
  for (const x of [-0.085, 0, 0.085]) {
    k.box([0.074, 0.13, 0.045], w.vest, { at: [x, 0.075, -0.176], turn: [0, -x * 1.4, 0] });
    k.box([0.078, 0.04, 0.052], WEB, { at: [x, 0.135, -0.178], turn: [0.08, -x * 1.4, 0] });
  }
  k.box([0.05, 0.12, 0.035], BLACK, { at: [-0.105, 0.25, -0.172], turn: [0, 0.1, 0.06] });
  k.tube([-0.15, 0.36, 0.2], [-0.19, 0.78, 0.26], 0.005, BLACK, { sides: 4 });
  k.box([0.036, 0.075, 0.03], 0x6f2320, { at: [0.095, 0.22, -0.172], turn: [0, -0.1, 0] });
}

function pack(k, w) {
  /* The straps, darker, over the carrier. */
  for (const s of [-1, 1]) {
    k.tube([s * 0.125, 0.405, -0.03], [s * 0.13, 0.28, -0.155], 0.02, 0x23251c, { sides: 5 });
    k.tube([s * 0.13, 0.28, -0.155], [s * 0.17, 0.1, -0.11], 0.017, 0x23251c, { sides: 5 });
  }
  /* A sagging bag, its lid, side pockets, a mat below. */
  k.loft([
    { y: -0.03, w: 0.14, d: 0.07, z: 0.235, sq: 3 },
    { y: 0.0, w: 0.17, d: 0.1, z: 0.24, sq: 3.2 },
    { y: 0.12, w: 0.178, d: 0.115, z: 0.25, sq: 3.2 },
    { y: 0.28, w: 0.168, d: 0.105, z: 0.24, sq: 3 },
    { y: 0.38, w: 0.145, d: 0.085, z: 0.225, sq: 2.8 },
    { y: 0.42, w: 0.1, d: 0.06, z: 0.215, sq: 2.6 },
  ], w.pack, { sides: 20, wrinkle: 0.014, seed: 7 });
  k.loft([
    { y: 0.345, w: 0.155, d: 0.098, z: 0.232, sq: 3 },
    { y: 0.4, w: 0.158, d: 0.1, z: 0.232, sq: 3 },
    { y: 0.45, w: 0.125, d: 0.075, z: 0.22, sq: 2.6 },
  ], w.pack, { sides: 18, wrinkle: 0.012, seed: 11 });
  for (const s of [-1, 1]) k.box([0.06, 0.18, 0.12], w.pack, { at: [s * 0.185, 0.1, 0.24], turn: [0, 0, s * 0.04] });
  k.box([0.17, 0.15, 0.05], w.pack, { at: [0, 0.12, 0.365] });
  k.tube([-0.2, -0.065, 0.225], [0.2, -0.065, 0.225], 0.062, 0x4c5046, { sides: 12 });
  for (const x of [-0.1, 0.1]) k.tube([x - 0.012, -0.065, 0.225], [x + 0.012, -0.065, 0.225], 0.066, 0x1f2119, { sides: 12 });
}

/* ---- Head ---- */

const bump = (x, y, cx, cy, rx, ry) => Math.exp(-(((x - cx) / rx) ** 2) - (((y - cy) / ry) ** 2));

/* How far the face stands out from the skull at (x, y), metres; x across,
 * y up from the middle of the eyes. */
function relief(x, y) {
  const ax = Math.abs(x);
  let d = 0;
  d += 0.02 * bump(x, y, 0, -0.026, 0.011, 0.016) + 0.011 * bump(x, y, 0, -0.008, 0.007, 0.02);
  d += 0.006 * bump(ax, y, 0.013, -0.033, 0.007, 0.007);
  d -= 0.012 * bump(ax, y, 0.032, 0.001, 0.017, 0.011);
  d += 0.006 * bump(ax, y, 0.028, 0.02, 0.026, 0.008);
  d += 0.005 * bump(ax, y, 0.046, -0.024, 0.02, 0.016);
  d += 0.0055 * bump(x, y, 0, -0.056, 0.021, 0.0045) + 0.006 * bump(x, y, 0, -0.068, 0.018, 0.005);
  d -= 0.005 * bump(x, y, 0, -0.0615, 0.024, 0.0025);
  d += 0.007 * bump(x, y, 0, -0.092, 0.02, 0.013);
  d -= 0.003 * bump(x, y, 0, -0.079, 0.02, 0.005);
  return d;
}

function headSkin(tone, stubble) {
  const skin = new THREE.Color(0xc4977f).lerp(new THREE.Color(0xa87b60), tone);
  const cold = new THREE.Color(0xb0665a);
  const beard = new THREE.Color(0x4d4038);
  const lip = new THREE.Color(0x8c4a44);
  const dark = new THREE.Color(0x3b2722);
  const mix = (out, c, w) => out.lerp(c, Math.min(1, Math.max(0, w)));
  return (x, y0, z, nx, ny, nz, out) => {
    const y = y0 - EYES;
    const ax = Math.abs(x);
    const front = z < -0.03 ? 1 : 0;
    out.copy(skin);
    mix(out, cold, front * 0.75 * bump(x, y, 0, -0.028, 0.016, 0.016));
    mix(out, cold, front * 0.5 * bump(ax, y, 0.045, -0.03, 0.02, 0.018));
    if (ax > 0.07 && Math.abs(y + 0.01) < 0.04) mix(out, cold, 0.6);
    /* Shaved some weeks ago: seen only when his helmet has gone. */
    mix(out, beard, 0.75 * Math.min(1, Math.max(0, (y - (z < -0.02 ? 0.066 : 0.03)) * 60)));
    const jaw = Math.min(1, Math.max(0, (-0.04 - y + (ax > 0.045 ? 0.02 : 0)) * 28));
    mix(out, beard, jaw * stubble * (0.6 + 0.5 * noise3(x * 150, y * 150, z * 150)));
    mix(out, lip, front * 0.85 * bump(x, y, 0, -0.062, 0.022, 0.0075));
    mix(out, dark, front * 0.9 * bump(x, y, 0, -0.0615, 0.022, 0.0028));
    /* Tired sockets, and brows that read at three metres. */
    mix(out, dark, front * 0.6 * bump(ax, y, 0.032, -0.004, 0.019, 0.014));
    mix(out, dark, front * 0.92 * bump(ax, y, 0.031, 0.0195 - 0.08 * (ax - 0.03), 0.017, 0.0045));
    mix(out, dark, front * 0.5 * bump(ax, y, 0.007, -0.041, 0.005, 0.004));
    out.multiplyScalar(0.94 + 0.08 * ny);
  };
}

/* The eyes' height above the head joint. */
const EYES = 0.125;

function head(w, headgear, face) {
  const k = createKit();
  /* Skull and face: a sphere's lattice, crowded toward the front. */
  const g = new THREE.SphereGeometry(1, 56, 48);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i);
    const v = pos.getY(i);
    let z = pos.getZ(i);
    const r = Math.hypot(x, z);
    let a = Math.atan2(x, -z);
    a -= 0.62 * Math.sin(a);
    x = Math.sin(a) * r;
    z = -Math.cos(a) * r;
    const y = v * 0.118;
    /* The jaw narrows, and comes forward under the skull. */
    const low = Math.max(0, -v);
    const wide = 0.075 * (1 - 0.3 * low * low);
    const deep = z < 0 ? 0.092 * (1 - 0.1 * low) : 0.1 * (1 - 0.42 * low);
    let px = x * wide;
    let pz = z * deep - 0.012 * low;
    const frontness = Math.max(0, -z);
    if (frontness > 0.2) pz -= relief(px, y - 0.005) * Math.min(1, (frontness - 0.2) * 3);
    pos.setXYZ(i, px, y + EYES - 0.005, pz);
  }
  g.computeVertexNormals();
  const skin = headSkin(face, 0.45 + 0.5 * ((face * 7.3) % 1));
  k.add(g, skin);
  for (const s of [-1, 1]) {
    k.add(new THREE.SphereGeometry(1, 10, 8), 0xae6a58, { at: [s * 0.078, EYES - 0.012, 0.008], scale: [0.011, 0.03, 0.018], turn: [0, s * 0.35, 0] });
    /* Whites; the irises are a mesh of their own that can look round. */
    k.add(new THREE.SphereGeometry(0.0128, 14, 10), 0xcfc6ba, { at: [s * 0.032, EYES - 0.001, -0.0735], scale: [1.15, 0.72, 1] });
    /* Heavy upper lids: nobody out here has slept. */
    k.add(new THREE.SphereGeometry(0.0141, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.41), 0x7c5344, { at: [s * 0.032, EYES - 0.0015, -0.0735], scale: [1.2, 0.8, 1.02], turn: [-0.16, 0, 0] });
    k.add(new THREE.SphereGeometry(0.0139, 14, 8, 0, Math.PI * 2, Math.PI * 0.68, Math.PI * 0.32), 0x8a5c4c, { at: [s * 0.032, EYES - 0.0015, -0.0735], scale: [1.18, 0.78, 1.0] });
  }
  /* The higher the rank, the more of it. */
  if (headgear === 'cap' && face > 0.35) {
    for (const s of [-1, 1]) {
      const thick = 0.009 + 0.007 * ((face * 5.1) % 1);
      k.tube([0, EYES - 0.045, -0.106], [s * 0.034, EYES - 0.052, -0.099], thick, 0x3a332d, { sides: 7, end: thick * 0.95 });
      k.tube([s * 0.034, EYES - 0.052, -0.099], [s * 0.062, EYES - 0.043, -0.078], thick * 0.95, 0x3a332d, { sides: 7, end: 0.003 });
    }
  }
  /* Neck, and a knitted tube pulled down to the chin. */
  k.loft([
    { y: -0.05, w: 0.066, d: 0.07, z: 0.01 },
    { y: 0.0, w: 0.064, d: 0.07, z: 0.005 },
    { y: 0.028, w: 0.066, d: 0.078, z: -0.008 },
    { y: 0.045, w: 0.058, d: 0.07, z: -0.008 },
  ], cloth(0x2c2f2a, [[0x1f211d, 0.5]], { seed: 2 }), { sides: 16, wrinkle: 0.012, seed: 5 });

  const bare = k.count;
  const inTwo = (whole) => {
    const share = (first, count) => {
      const g = new THREE.BufferGeometry();
      for (const [name, attribute] of Object.entries(whole.attributes)) g.setAttribute(name, attribute);
      g.setDrawRange(first, count);
      return g;
    };
    return { head: whole, bare: share(0, bare), worn: share(bare, whole.attributes.position.count - bare) };
  };
  if (headgear === 'cap') {
    cap(k, w);
    return inTwo(k.build());
  }
  const worn = fitted(headgear);
  if (worn) return inTwo(wear(k.build(), [{ geometry: worn, cloths: { cover: headgear === 'hat' ? w.hat : w.cover } }]));

  if (headgear === 'helmet') {
    const cover = w.cover;
    const dome = new THREE.SphereGeometry(1, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.56);
    const dp = dome.attributes.position;
    for (let i = 0; i < dp.count; i += 1) {
      const x = dp.getX(i);
      const y = dp.getY(i);
      const z = dp.getZ(i);
      /* Cut high over the face, low over the ears and the nape. */
      const down = y < 0.25 ? (0.25 - y) : 0;
      const side = Math.max(0, z + 0.35);
      const lump = (noise3(x * 5 + 3, y * 5, z * 5) - 0.5) * 0.03;
      dp.setXYZ(i, x * (0.112 + lump * 0.12), 0.005 + y * 0.118 - down * side * 0.12, z * (0.131 + lump * 0.1) + 0.004);
    }
    dome.computeVertexNormals();
    k.add(dome, cover, { at: [0, EYES + 0.043, 0] });
    /* The rim, a strip of shadow under it, straps, goggles pushed up. */
    const rim = new THREE.TorusGeometry(1, 0.05, 6, 28);
    rim.rotateX(Math.PI / 2);
    const rp = rim.attributes.position;
    for (let i = 0; i < rp.count; i += 1) {
      const z = rp.getZ(i);
      rp.setXYZ(i, rp.getX(i) * 0.111, rp.getY(i) * 0.12 - Math.max(0, z + 0.35) * 0.055, z * 0.13 + 0.004);
    }
    k.add(rim, 0x24261f, { at: [0, EYES + 0.031, 0] });
    for (const s of [-1, 1]) {
      k.tube([s * 0.088, EYES + 0.0, -0.005], [s * 0.05, EYES - 0.09, -0.055], 0.005, 0x1b1c17, { sides: 5 });
      k.tube([s * 0.05, EYES - 0.09, -0.055], [0, EYES - 0.108, -0.082], 0.005, 0x1b1c17, { sides: 5 });
    }
    k.box([0.034, 0.03, 0.02], STEEL, { at: [0, EYES + 0.082, -0.121], turn: [0.35, 0, 0] });
  } else {
    /* Knitted hat: ribs, a turned-up edge, pulled down to the brows. */
    const wool = cloth(face > 0.5 ? 0x23262a : 0x3a3b30, [[0x15171a, 0.6]], { seed: 8, size: 30 });
    k.loft([
      { y: EYES + 0.026, w: 0.085, d: 0.106, z: 0.004 },
      { y: EYES + 0.03, w: 0.091, d: 0.112, z: 0.004 },
      { y: EYES + 0.064, w: 0.091, d: 0.111, z: 0.006 },
      { y: EYES + 0.069, w: 0.085, d: 0.104, z: 0.008 },
      { y: EYES + 0.1, w: 0.079, d: 0.095, z: 0.012 },
      { y: EYES + 0.128, w: 0.058, d: 0.07, z: 0.018 },
      { y: EYES + 0.143, w: 0.028, d: 0.036, z: 0.022 },
    ], wool, { sides: 30, wrinkle: 0.006, seed: 1 });
    /* It comes down over the ears. */
    for (const s of [-1, 1]) k.add(new THREE.SphereGeometry(1, 10, 8), wool, { at: [s * 0.077, EYES + 0.017, 0.012], scale: [0.016, 0.032, 0.045] });
  }
  return inTwo(k.build());
}

/* A peaked cap whose crown stands out all round like a tray. */
function cap(k, w) {
  const y = EYES + 0.035;
  k.loft([{ y, w: 0.092, d: 0.11, z: 0.004 }, { y: y + 0.004, w: 0.096, d: 0.114, z: 0.004 }, { y: y + 0.048, w: 0.097, d: 0.115, z: 0.004 }], RED, { sides: 26 });
  k.loft([
    { y: y + 0.046, w: 0.096, d: 0.113, z: 0.004 }, { y: y + 0.062, w: 0.12, d: 0.138, z: 0.002 }, { y: y + 0.098, w: 0.186, d: 0.198, z: -0.004 },
    { y: y + 0.11, w: 0.19, d: 0.202, z: -0.006 }, { y: y + 0.124, w: 0.176, d: 0.19, z: -0.004 }, { y: y + 0.134, w: 0.1, d: 0.11, z: 0 }, { y: y + 0.136, w: 0.02, d: 0.02 },
  ], w.hat, { sides: 30, wrinkle: 0.004, seed: 1 });
  /* The front of it stands up, with something shiny there. */
  k.add(new THREE.SphereGeometry(1, 12, 8), GOLD, { at: [0, y + 0.032, -0.113], scale: [0.03, 0.024, 0.01] });
  k.tube([-0.086, y + 0.012, -0.054], [0, y + 0.006, -0.117], 0.006, GOLD, { sides: 6 });
  k.tube([0.086, y + 0.012, -0.054], [0, y + 0.006, -0.117], 0.006, GOLD, { sides: 6 });
  const peak = new THREE.CylinderGeometry(0.1, 0.106, 0.006, 22, 1, false, Math.PI - 0.95, 1.9);
  k.add(peak, 0x101113, { at: [0, y + 0.012, -0.048], turn: [-0.3, 0, 0] });
}

function gaze() {
  const k = createKit();
  for (const s of [-1, 1]) {
    const c = [s * 0.032, EYES - 0.001, -0.0737];
    k.add(new THREE.SphereGeometry(0.0131, 12, 6, 0, Math.PI * 2, 0, 0.56), 0x3a4a50, { at: c, turn: [-Math.PI / 2, 0, 0] });
    k.add(new THREE.SphereGeometry(0.01335, 10, 5, 0, Math.PI * 2, 0, 0.27), 0x07080a, { at: c, turn: [-Math.PI / 2, 0, 0] });
  }
  return k.build();
}

function lids(tone) {
  const k = createKit();
  const skin = new THREE.Color(0xa87a66).lerp(new THREE.Color(0x8d6350), tone).getHex();
  for (const s of [-1, 1]) k.add(new THREE.SphereGeometry(0.0141, 12, 10), skin, { at: [s * 0.032, EYES - 0.001, -0.0738], scale: [1.15, 0.76, 1] });
  return k.build();
}

/* ---- Limbs ---- */

function upperArm(w, s) {
  const k = createKit();
  k.loft([
    { y: 0.075, w: 0.03, d: 0.034 },
    { y: 0.06, w: 0.058, d: 0.064 },
    { y: 0.02, w: 0.075, d: 0.08, x: -s * 0.004 },
    { y: -0.05, w: 0.074, d: 0.077 },
    { y: -0.13, w: 0.069, d: 0.071 },
    { y: -0.22, w: 0.064, d: 0.067 },
    { y: -0.29, w: 0.063, d: 0.066 },
    { y: -0.33, w: 0.05, d: 0.052 },
    { y: -0.345, w: 0.024, d: 0.026 },
  ], w.jacket(20 + s), { sides: 16, wrinkle: 0.015, seed: 13 + s });
  return k.build();
}

function hand(k, s, open) {
  const glove = 0x1b1c1c;
  const palm = 0x3a3028;
  const y = -SIZE.fore;
  k.loft([
    { y: y + 0.045, w: 0.043, d: 0.043 },
    { y: y + 0.01, w: 0.04, d: 0.037 },
    { y: y - 0.005, w: 0.041, d: 0.033 },
  ], glove, { sides: 12 });
  if (!open) {
    k.loft([
      { y: y, w: 0.036, d: 0.03 },
      { y: y - 0.03, w: 0.046, d: 0.037 },
      { y: y - 0.07, w: 0.047, d: 0.042 },
      { y: y - 0.098, w: 0.036, d: 0.034 },
    ], glove, { sides: 12, wrinkle: 0.005, seed: 3 });
    k.tube([-s * 0.034, y - 0.025, 0.012], [-s * 0.02, y - 0.08, 0.044], 0.015, glove, { sides: 7 });
    return;
  }
  /* A flat palm with the fingers spread: read as a hand, not a mitten. */
  k.add(new THREE.SphereGeometry(1, 14, 10), (x, yy, z, nx, ny, nz, out) => out.set(nz > 0.45 ? palm : glove), { at: [0, y - 0.045, 0], scale: [0.045, 0.052, 0.019] });
  for (let i = 0; i < 4; i += 1) {
    const t = (i - 1.5) / 1.5;
    const reach = [0.076, 0.09, 0.086, 0.066][i];
    k.tube([t * 0.031, y - 0.075, 0], [t * 0.05, y - 0.085 - reach, 0.008], 0.0115, glove, { sides: 6, end: 0.009 });
  }
  k.tube([-s * 0.034, y - 0.03, 0.004], [-s * 0.086, y - 0.082, 0.016], 0.0135, glove, { sides: 6, end: 0.0105 });
}

function foreArm(w, s, open) {
  const k = createKit();
  k.loft([
    { y: 0.045, w: 0.03, d: 0.032 },
    { y: 0.03, w: 0.054, d: 0.056 },
    { y: -0.02, w: 0.062, d: 0.064 },
    { y: -0.1, w: 0.059, d: 0.06 },
    { y: -0.18, w: 0.051, d: 0.052 },
    { y: -0.225, w: 0.048, d: 0.048 },
    { y: -0.232, w: 0.034, d: 0.034 },
  ], w.jacket(26 + s), { sides: 16, wrinkle: 0.014, seed: 17 + s });
  hand(k, s, open);
  return k.build();
}

function thigh(w, s) {
  const k = createKit();
  const paint = w.legs(30 + s, { dirtAt: -0.3, dirt: 2 });
  k.loft([
    { y: 0.08, w: 0.05, d: 0.056 },
    { y: 0.05, w: 0.088, d: 0.098 },
    { y: -0.03, w: 0.101, d: 0.112 },
    { y: -0.14, w: 0.096, d: 0.105 },
    { y: -0.26, w: 0.084, d: 0.09 },
    { y: -0.38, w: 0.075, d: 0.079 },
    { y: -0.45, w: 0.073, d: 0.076 },
    { y: -0.49, w: 0.058, d: 0.06 },
    { y: -0.505, w: 0.028, d: 0.03 },
  ], paint, { sides: 18, wrinkle: 0.018, seed: 21 + s });
  /* A cargo pocket, and a knee pad strapped on one leg only. */
  k.loft([
    { y: -0.3, w: 0.012, d: 0.048, sq: 3 },
    { y: -0.29, w: 0.024, d: 0.06, sq: 3 },
    { y: -0.23, w: 0.027, d: 0.064, sq: 3 },
    { y: -0.165, w: 0.02, d: 0.062, sq: 3 },
    { y: -0.16, w: 0.026, d: 0.067, sq: 3 },
    { y: -0.125, w: 0.022, d: 0.066, sq: 3 },
    { y: -0.12, w: 0.008, d: 0.055, sq: 3 },
  ], paint, { sides: 14, wrinkle: 0.005, seed: 41 + s, at: [s * 0.083, 0, 0.012], turn: [0, 0, s * 0.07] });
  if (s > 0 && !w.dress) k.add(new THREE.SphereGeometry(1, 12, 8), 0x2a2c24, { at: [0, -0.43, -0.04], scale: [0.066, 0.085, 0.052] });
  return k.build();
}

function shin(w, s) {
  const k = createKit();
  k.loft([
    { y: 0.055, w: 0.034, d: 0.036 },
    { y: 0.035, w: 0.064, d: 0.067 },
    { y: -0.03, w: 0.074, d: 0.078, z: 0.004 },
    { y: -0.13, w: 0.075, d: 0.08, z: 0.014 },
    { y: -0.22, w: 0.071, d: 0.074, z: 0.012 },
    { y: -0.265, w: 0.066, d: 0.068, z: 0.008 },
    { y: -0.275, w: 0.05, d: 0.052, z: 0.008 },
  ], w.legs(36 + s, { dirtAt: 0.05, dirt: 2.6 }), { sides: 16, wrinkle: 0.018, seed: 27 + s });
  k.loft([
    { y: -0.235, w: 0.055, d: 0.058, z: 0.008 },
    { y: -0.25, w: 0.058, d: 0.062, z: 0.008 },
    { y: -0.34, w: 0.048, d: 0.055, z: 0.004 },
    { y: -0.42, w: 0.044, d: 0.054, z: 0.002 },
    { y: -0.45, w: 0.034, d: 0.04 },
  ], 0x2b2620, { sides: 14, wrinkle: 0.006, seed: 31 });
  return k.build();
}

/* The foot's joint is the ankle; the sole is 9 cm below it. */
function foot(s) {
  const k = createKit();
  const leather = 0x2b2620;
  const snow = new THREE.Color(0xaeb1ae);
  const boot = new THREE.Color(leather);
  const paint = (x, y, z, nx, ny, nz, out) => {
    /* Matt leather with snow caught along the welt. */
    out.copy(boot).multiplyScalar(0.8 + 0.4 * noise3(x * 60 + s, y * 60, z * 60));
    if (y < -0.045) out.lerp(snow, 0.55 * noise3(x * 45, y * 45 + s, z * 45));
  };
  /* Lofted heel to toe along z, then laid down. */
  const g = [
    { y: -0.075, w: 0.03, d: 0.04, z: -0.044 },
    { y: -0.065, w: 0.041, d: 0.056, z: -0.026 },
    { y: 0.0, w: 0.044, d: 0.066, z: -0.012 },
    { y: 0.07, w: 0.046, d: 0.05, z: -0.032 },
    { y: 0.13, w: 0.05, d: 0.04, z: -0.044 },
    { y: 0.18, w: 0.049, d: 0.035, z: -0.049 },
    { y: 0.205, w: 0.041, d: 0.028, z: -0.054 },
    { y: 0.216, w: 0.024, d: 0.016, z: -0.06 },
  ];
  k.loft(g, paint, { sides: 16, turn: [-Math.PI / 2, 0, 0] });
  /* The sole follows the foot: round at the toe, waisted, a heel. */
  k.loft([
    { y: -0.079, w: 0.03, d: 0.013, z: -0.078, sq: 3 },
    { y: -0.066, w: 0.043, d: 0.017, z: -0.075, sq: 4 },
    { y: -0.012, w: 0.043, d: 0.017, z: -0.075, sq: 4 },
    { y: 0.002, w: 0.037, d: 0.011, z: -0.07, sq: 4 },
    { y: 0.05, w: 0.041, d: 0.012, z: -0.077, sq: 4 },
    { y: 0.12, w: 0.051, d: 0.012, z: -0.079, sq: 4 },
    { y: 0.18, w: 0.05, d: 0.012, z: -0.078, sq: 4 },
    { y: 0.21, w: 0.039, d: 0.011, z: -0.076, sq: 3 },
    { y: 0.223, w: 0.022, d: 0.008, z: -0.074, sq: 3 },
  ], 0x1b1813, { sides: 14, turn: [-Math.PI / 2, 0, 0] });
  k.add(new THREE.SphereGeometry(1, 10, 8), leather, { scale: [0.045, 0.045, 0.054] });
  return k.build();
}

/* ---- Rifle: the grip is the origin, the muzzle on -z ---- */

function rifle() {
  const modelled = fitted('ak12');
  if (modelled) return joinPieces([{ geometry: modelled }]);
  const k = createKit();
  const wood = 0x2a2622;
  k.box([0.034, 0.062, 0.27], STEEL, { at: [0, 0.05, -0.06] });
  k.box([0.03, 0.024, 0.2], STEEL, { at: [0, 0.09, -0.05] });
  k.box([0.03, 0.1, 0.038], wood, { at: [0, -0.02, 0.012], turn: [0.32, 0, 0] });
  k.box([0.028, 0.034, 0.23], wood, { at: [0, 0.044, 0.18] });
  k.box([0.032, 0.12, 0.03], wood, { at: [0, 0.018, 0.3] });
  k.box([0.026, 0.026, 0.2], wood, { at: [0, -0.012, 0.2], turn: [0.16, 0, 0] });
  k.box([0.044, 0.05, 0.19], wood, { at: [0, 0.052, -0.3] });
  k.tube([0, 0.055, -0.38], [0, 0.055, -0.62], 0.009, STEEL, { sides: 8 });
  k.tube([0, 0.055, -0.6], [0, 0.055, -0.68], 0.014, STEEL, { sides: 8 });
  k.tube([0, 0.085, -0.38], [0, 0.085, -0.47], 0.009, STEEL, { sides: 6 });
  k.box([0.008, 0.055, 0.014], STEEL, { at: [0, 0.09, -0.56] });
  /* The curved magazine, in three straight bits. */
  k.box([0.024, 0.08, 0.062], 0x232019, { at: [0, -0.01, -0.125], turn: [0.1, 0, 0] });
  k.box([0.024, 0.075, 0.06], 0x232019, { at: [0, -0.075, -0.14], turn: [0.32, 0, 0] });
  k.box([0.024, 0.06, 0.056], 0x232019, { at: [0, -0.13, -0.166], turn: [0.55, 0, 0] });
  /* A sight, and the sling hanging slack. */
  k.box([0.036, 0.05, 0.09], BLACK, { at: [0, 0.135, -0.07] });
  const sling = [[0.02, 0.03, 0.28], [0.05, -0.12, 0.12], [0.055, -0.17, -0.08], [0.03, -0.05, -0.28], [0.02, 0.04, -0.36]];
  for (let i = 1; i < sling.length; i += 1) k.tube(sling[i - 1], sling[i], 0.009, 0x3c3d2c, { sides: 4 });
  return k.build();
}

/* A thermal poncho: a loose bell from the crown of the head to the knees,
 * hung on the chest bone. Open in front. */
function cloak(kit) {
  const k = createKit();
  const rows = [
    [0.75, 0.004, 0.004, 0.01], [0.715, 0.125, 0.15, 0.01], [0.59, 0.16, 0.175, 0.02], [0.47, 0.175, 0.18, 0.05],
    [0.38, 0.3, 0.24, 0.07], [0.2, 0.34, 0.31, 0.08], [-0.1, 0.36, 0.34, 0.08], [-0.45, 0.39, 0.36, 0.07], [-0.62, 0.41, 0.37, 0.07],
  ];
  const cols = 40;
  const verts = [];
  const index = [];
  rows.forEach(([y, w, d, z], r) => {
    /* The gap in front: the face, then the chest, then the legs. */
    const gap = r < 4 ? 0.62 : 0.28 + r * 0.05;
    for (let c = 0; c <= cols; c += 1) {
      const a = gap + (c / cols) * (Math.PI * 2 - 2 * gap);
      const fold = 1 + (r > 3 ? 0.07 * Math.sin(a * 11 + r * 0.6) + 0.08 * (noise3(a * 2.4, y * 3, 2) - 0.5) : 0);
      verts.push(Math.sin(a) * w * fold, y + (r === rows.length - 1 ? 0.07 * noise3(a * 3, 1, 1) : 0), -Math.cos(a) * d * fold + z);
    }
  });
  for (let r = 0; r + 1 < rows.length; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const a = r * (cols + 1) + c;
      const b = a + cols + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const paint = kit === 'white'
    ? cloth(0xc9ccc8, [[0x9fa49c, 0.6]], { size: 7, seed: 3, dirt: 0.5, dirtAt: 0 })
    : cloth(0x5c5d49, [[0x474a38, 0.55], [0x77715a, 0.66]], { size: 7, seed: 3 });
  k.add(g, paint);
  return k.build();
}

export function stump() {
  const k = createKit();
  const flesh = new THREE.Color(0x3d0906);
  k.add(new THREE.SphereGeometry(0.5, 7, 5), (x, y, z, nx, ny, nz, out) => out.copy(flesh).multiplyScalar(0.7 + 0.6 * noise3(x * 9, y * 9, z * 9)), { flat: true });
  return k.build();
}

export function buildSoldierParts({ kit = 'olive', headgear = 'helmet', face = 0.5, cloaked = false } = {}) {
  const w = wardrobe(kit);
  const parts = {
    hips: hips(w), chest: chest(w, cloaked), ...head(w, headgear, face),
    armL: upperArm(w, -1), armR: upperArm(w, 1),
    foreL: foreArm(w, -1, false), foreR: foreArm(w, 1, false),
    openL: foreArm(w, -1, true), openR: foreArm(w, 1, true),
    thighL: thigh(w, -1), thighR: thigh(w, 1),
    shinL: shin(w, -1), shinR: shin(w, 1),
    footL: foot(-1), footR: foot(1),
    rifle: rifle(), gaze: gaze(), lids: lids(face),
  };
  if (cloaked) parts.cloak = cloak(kit);
  return parts;
}
