/*
 * townthings.js: what stands about in the streets and yards of the town
 * (src/world/town.js things): burnt cars, lamp posts, the bus stop, a billboard
 * that has been papered over for years and says nothing, and a playground.
 * Drawing only; what of it is solid is among terrain.houses.
 *
 *   buildTownThings(things) -> [THREE.InstancedMesh]   one for each type
 *
 * Built with meshkit.js in its frame: nose along -z, which is where a thing's
 * heading points, left along -x, up +y, standing on 0.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { simHeadingToThree, simPosToThree } from './frame.js';
import { createKit, noise3 } from './meshkit.js';
import { SNOW } from './palette.js';

const IRON = 0x3e4040;
const WOOD = 0x6b5638;
const RUST = 0x553427;
const POST = 0x77756e;
const c = new THREE.Color();

/* Snow on whatever looks up, and hex under it. */
const snowed = (hex, from = 0.75) => (x, y, z, nx, ny, nz, out) => {
  out.set(ny > from ? SNOW : hex);
  if (ny <= from) out.multiplyScalar(0.8 + 0.4 * noise3(x * 3, y * 3, z * 3));
};
const burnt = (x, y, z, nx, ny, nz, out) => {
  const k = noise3(x * 2.2 + 4, y * 3, z * 2.2);
  out.set(k > 0.55 ? RUST : k > 0.4 ? 0x3a2f2a : 0x1c1a19).multiplyScalar(0.7 + 0.6 * noise3(x * 9, y * 9, z * 9));
  if (ny > 0.8 && noise3(x * 1.7, 3, z * 1.7) > 0.38) out.lerp(c.set(SNOW), 0.92);
};

/* Down on its rims, no glass, the bonnet up or gone. */
function car(estate) {
  const k = createKit();
  const body = [
    { y: 0.18, w: 0.8, d: 2.02, sq: 7 }, { y: 0.42, w: 0.86, d: 2.12, sq: 7 }, { y: 0.72, w: 0.84, d: 2.1, sq: 7 }, { y: 0.8, w: 0.78, d: 2.02, sq: 7 },
  ];
  k.loft(body, burnt, { sides: 28, flat: true });
  /* Sills of the windows, posts, and the roof on them; dark inside. */
  const [front, rear, roofFront, roofRear] = estate ? [-0.75, 1.9, -0.2, 1.75] : [-0.75, 1.35, -0.2, 0.85];
  k.box([1.3, 0.3, rear - front - 0.1], 0x0a0908, { at: [0, 0.86, (rear + front) / 2] });
  for (const s of [-1, 1]) {
    k.tube([s * 0.72, 0.78, front], [s * 0.6, 1.28, roofFront], 0.035, burnt, { sides: 4 });
    k.tube([s * 0.73, 0.78, 0.35], [s * 0.61, 1.28, 0.35], 0.035, burnt, { sides: 4 });
    k.tube([s * 0.72, 0.78, rear], [s * 0.6, 1.28, roofRear], 0.04, burnt, { sides: 4 });
    for (const z of [-1.3, 1.28]) {
      k.add(new THREE.CylinderGeometry(0.21, 0.21, 0.14, 12), 0x2b211c, { at: [s * 0.78, 0.2, z], turn: [0, 0, Math.PI / 2] });
      k.add(new THREE.CylinderGeometry(0.33, 0.33, 0.06, 14), 0x0b0a0a, { at: [s * 0.79, 0.34, z], turn: [0, 0, Math.PI / 2] });
    }
  }
  k.box([1.26, 0.05, roofRear - roofFront + 0.12], burnt, { at: [0, 1.3, (roofRear + roofFront) / 2], turn: [0.03, 0, 0.02] });
  /* What is left of the seats: springs. */
  for (const s of [-0.36, 0.36]) k.box([0.44, 0.5, 0.1], RUST, { at: [s, 1, 0.3], turn: [-0.25, 0, 0] });
  if (estate) k.box([1.36, 0.04, 1.05], burnt, { at: [0, 1.12, -1.18], turn: [0.62, 0, 0] });
  k.tube([-0.7, 0.42, -2.16], [0.72, 0.36, -2.18], 0.06, burnt, { sides: 5 });
  return k.build();
}

function lamp() {
  const k = createKit();
  k.tube([0, 0, 0], [0, 7, 0], 0.11, POST, { sides: 8, end: 0.07 });
  k.tube([0, 7, 0], [0, 7.35, -0.5], 0.05, POST, { sides: 6 });
  k.tube([0, 7.35, -0.5], [0, 7.4, -1.7], 0.045, POST, { sides: 6 });
  k.box([0.26, 0.12, 0.7], snowed(0x56585a), { at: [0, 7.38, -1.95], turn: [0.06, 0, 0] });
  k.box([0.18, 0.02, 0.5], 0x9a9c94, { at: [0, 7.3, -1.95], turn: [0.06, 0, 0] });
  k.box([0.3, 0.7, 0.3], snowed(0x6b6962), { at: [0, 0.35, 0] });
  return k.build();
}

/* Concrete, open to the street, a bench in it and one boot print of snow. */
function stop() {
  const k = createKit();
  const wall = snowed(0x9c978a);
  k.box([4.8, 2.35, 0.14], wall, { at: [0, 1.17, 0.72] });
  for (const s of [-1, 1]) k.box([0.14, 2.35, 1.5], wall, { at: [s * 2.38, 1.17, 0.05] });
  k.box([5.2, 0.16, 2], wall, { at: [0, 2.44, -0.1], turn: [0.04, 0, 0] });
  /* Mosaic, by somebody who was proud of it. */
  const tiles = [0x4f7d8c, 0xc0913e, 0xa8543f, 0xd3cdb8];
  for (let i = 0; i < 11; i += 1) {
    for (let j = 0; j < 4; j += 1) {
      if ((i * 7 + j * 3) % 9 === 0) continue;
      const d = Math.hypot(i - 5, (j - 1.5) * 1.4);
      k.box([0.36, 0.36, 0.02], tiles[Math.floor(d * 1.1) % 4], { at: [(i - 5) * 0.39, 0.78 + j * 0.39, 0.64] });
    }
  }
  k.box([3.6, 0.07, 0.4], snowed(WOOD), { at: [0, 0.48, 0.42] });
  for (const s of [-1.4, 1.4]) k.box([0.1, 0.46, 0.34], 0x86827a, { at: [s, 0.23, 0.42] });
  return k.build();
}

/* The layers of it: every one has been torn, none has anything on it. */
function billboard() {
  const k = createKit();
  for (const s of [-2.6, 2.6]) k.tube([s, 0, 0], [s, 6.4, 0], 0.11, IRON, { sides: 7 });
  k.box([7, 3.9, 0.14], 0x5d5a55, { at: [0, 4.6, 0] });
  const layers = [0xb7b1a4, 0xa2adab, 0xbdb193, 0xa8968c, 0xcac6bd];
  for (const face of [-1, 1]) {
    for (let i = 0; i < 9; i += 1) {
      for (let j = 0; j < 5; j += 1) {
        const n = noise3(i * 0.45 + 3 * face, j * 0.55, 2);
        const layer = Math.floor(n * 6.5) % layers.length;
        k.box([0.77, 0.77, 0.02], layers[layer], { at: [(i - 4) * 0.77, 3.05 + j * 0.775, face * (0.08 + 0.012 * layer)] });
      }
    }
    /* A strip that came loose and hangs. */
    k.box([0.75, 2.1, 0.02], layers[1], { at: [face * 1.6, 3, face * 0.32], turn: [face * -0.22, 0, 0.12] });
    k.box([0.75, 0.9, 0.02], layers[1], { at: [face * 1.72, 1.7, face * 0.62], turn: [face * 0.3, 0, 0.18] });
  }
  k.box([7.2, 0.1, 0.36], SNOW, { at: [0, 6.6, 0] });
  return k.build();
}

function swing() {
  const k = createKit();
  const paint = 0x8f5a3c;
  for (const s of [-1, 1]) {
    k.tube([0.75, 0, s * 1.55], [0, 2.25, s * 1.4], 0.04, paint, { sides: 6 });
    k.tube([-0.75, 0, s * 1.55], [0, 2.25, s * 1.4], 0.04, paint, { sides: 6 });
  }
  k.tube([0, 2.25, -1.5], [0, 2.25, 1.5], 0.045, paint, { sides: 6 });
  /* One seat hangs, the other by one chain. */
  for (const z of [-0.95, -0.5]) k.tube([0, 2.2, z], [0.12, 0.5, z], 0.012, IRON, { sides: 4 });
  k.box([0.24, 0.05, 0.5], snowed(WOOD), { at: [0.12, 0.48, -0.72] });
  k.tube([0, 2.2, 0.5], [-0.05, 0.62, 0.52], 0.012, IRON, { sides: 4 });
  k.box([0.24, 0.05, 0.5], WOOD, { at: [-0.05, 0.38, 0.55], turn: [1.2, 0, 0.1] });
  return k.build();
}

function slide() {
  const k = createKit();
  const paint = 0x4f7480;
  k.box([0.62, 0.05, 2.5], snowed(0x9aa0a2, 0.3), { at: [0, 1.02, -0.45], turn: [-0.68, 0, 0] });
  for (const s of [-1, 1]) {
    k.box([0.05, 0.22, 2.5], paint, { at: [s * 0.33, 1.12, -0.45], turn: [-0.68, 0, 0] });
    k.tube([s * 0.3, 0, 1.6], [s * 0.3, 1.85, 0.75], 0.035, paint, { sides: 5 });
    k.tube([s * 0.3, 1.85, 0.75], [s * 0.3, 2.3, 0.6], 0.03, paint, { sides: 5 });
  }
  for (let i = 1; i < 6; i += 1) k.tube([-0.3, i * 0.33, 1.6 - i * 0.152], [0.3, i * 0.33, 1.6 - i * 0.152], 0.022, paint, { sides: 5 });
  k.box([0.66, 0.05, 0.5], snowed(WOOD), { at: [0, 1.82, 0.6] });
  return k.build();
}

function roundabout() {
  const k = createKit();
  k.add(new THREE.CylinderGeometry(0.95, 0.95, 0.07, 18), snowed(0x7a5f3e), { at: [0, 0.32, 0], turn: [0.08, 0, 0.05] });
  k.tube([0, 0, 0], [0, 0.75, 0], 0.07, IRON);
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const [x, z] = [Math.cos(a), Math.sin(a)];
    k.tube([x * 0.88, 0.34, z * 0.88], [x * 0.88, 0.82, z * 0.88], 0.025, 0xa8843e, { sides: 5 });
    k.tube([x * 0.88, 0.82, z * 0.88], [0, 0.72, 0], 0.022, 0xa8843e, { sides: 5 });
  }
  return k.build();
}

/* A sandpit under a mushroom, as in every yard of the sort. */
function sandpit() {
  const k = createKit();
  for (const s of [-1, 1]) {
    k.box([0.14, 0.26, 2.8], snowed(WOOD), { at: [s * 1.4, 0.13, 0] });
    k.box([2.8, 0.26, 0.14], snowed(WOOD), { at: [0, 0.13, s * 1.4] });
  }
  k.box([2.6, 0.12, 2.6], 0xd9dbdc, { at: [0, 0.06, 0] });
  k.tube([0, 0, 0], [0, 2, 0], 0.09, 0xb9b3a4);
  const cap = new THREE.SphereGeometry(1.3, 18, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  k.add(cap, (x, y, z, nx, ny, nz, out) => out.set(noise3(x * 1.4 + 9, 1, z * 1.4) > 0.52 ? SNOW : noise3(x * 4, 2, z * 4) > 0.66 ? 0xd8d2c4 : 0x9d4a38), { at: [0, 1.85, 0], scale: [1, 0.5, 1] });
  return k.build();
}

/* The frame for beating carpets, and the carpet: frozen stiff. */
function carpets() {
  const k = createKit();
  for (const s of [-1, 1]) k.tube([0, 0, s * 1.6], [0, 1.85, s * 1.6], 0.045, IRON, { sides: 6 });
  k.tube([0, 1.85, -1.6], [0, 1.85, 1.6], 0.045, IRON, { sides: 6 });
  k.tube([0, 1.1, -1.6], [0, 1.1, 1.6], 0.035, IRON, { sides: 6 });
  const weave = (x, y, z, nx, ny, nz, out) => {
    const [u, v] = [Math.abs((z + 0.2) * 5 % 1), Math.abs(y * 5 % 1)];
    out.set(Math.abs(z + 0.2) > 0.72 || y < 0.5 ? 0x4b2f28 : u + v > 1 ? 0x7a332c : 0x9a7a4e);
  };
  k.box([0.03, 1.5, 1.8], weave, { at: [0.07, 1.12, -0.2], turn: [0, 0, 0.02] });
  k.box([0.03, 0.7, 1.8], weave, { at: [-0.07, 1.52, -0.2] });
  k.box([0.17, 0.05, 1.8], SNOW, { at: [0, 1.9, -0.2] });
  return k.build();
}

function bench() {
  const k = createKit();
  for (const z of [-0.75, 0.75]) {
    k.box([0.44, 0.42, 0.12], 0x8a857b, { at: [0, 0.21, z] });
    k.tube([0.2, 0.4, z], [0.32, 0.9, z], 0.03, IRON, { sides: 5 });
  }
  for (const x of [-0.14, 0, 0.14]) k.box([0.11, 0.05, 1.9], snowed(0x5f6b52), { at: [x, 0.46, 0] });
  for (const y of [0.66, 0.82]) k.box([0.04, 0.11, 1.9], 0x5f6b52, { at: [0.28 + (y - 0.66) * 0.2, y, 0] });
  return k.build();
}

function bins() {
  const k = createKit();
  for (const [z, tint, lean] of [[-0.75, 0x49584c, 0], [0.75, 0x4b4f55, 0.05]]) {
    k.loft([{ y: 0.12, w: 0.5, d: 0.55, sq: 8 }, { y: 1.15, w: 0.62, d: 0.68, sq: 8 }, { y: 1.18, w: 0.55, d: 0.6, sq: 8 }], snowed(tint), { sides: 20, flat: true, at: [0, 0, z], turn: [0, lean, 0] });
    k.add(new THREE.SphereGeometry(0.42, 8, 5), 0x2c2b2d, { at: [0.1, 1.16, z], scale: [1, 0.6, 1.1], flat: true });
  }
  k.box([1.3, 0.05, 1.3], snowed(0x49584c), { at: [-0.95, 0.5, -0.8], turn: [0, 0, 1.1] });
  k.add(new THREE.SphereGeometry(0.34, 8, 5), 0x1f1f22, { at: [-0.7, 0.2, 0.8], scale: [1, 0.7, 1], flat: true });
  return k.build();
}

function kiosk() {
  const k = createKit();
  k.box([2.8, 2.5, 2.8], (x, y, z, nx, ny, nz, out) => out.set(y < 1 ? 0x59707a : 0x8b9a98).multiplyScalar(0.8 + 0.3 * noise3(x * 2, y * 2, z * 2)), { at: [0, 1.25, 0] });
  k.box([3.2, 0.2, 3.2], snowed(0x6d6a62), { at: [0, 2.6, 0], turn: [0.03, 0, 0] });
  k.box([1.9, 1.05, 0.04], 0x0c0c0d, { at: [0, 1.65, -1.41] });
  k.box([2, 0.06, 0.4], snowed(0x77726a), { at: [0, 1.08, -1.55] });
  k.box([1.0, 0.95, 0.03], 0x7e6a4b, { at: [-0.5, 1.65, -1.45], turn: [0, 0, 0.09] });
  return k.build();
}

/* The tree of some New Year: nobody took it down. */
function fir() {
  const k = createKit();
  k.tube([0, 0, 0], [0.25, 5.6, 0.1], 0.1, 0x4a3b2c, { sides: 7, end: 0.02 });
  for (let i = 0; i < 9; i += 1) {
    const y = 0.8 + i * 0.52;
    const r = 1.75 * (1 - i / 10);
    for (let j = 0; j < 9; j += 1) {
      const a = (j / 9) * Math.PI * 2 + i * 0.4;
      if (noise3(i, j, 1) < 0.22) continue;
      k.tube([0.045 * y, y + 0.1, 0.02 * y], [Math.cos(a) * r, y - 0.3, Math.sin(a) * r], 0.05, noise3(i, j, 5) > 0.5 ? 0x5a4630 : 0x4b4a30, { sides: 3, end: 0.012 });
    }
  }
  /* Four of the balls, and the tinsel. */
  for (const [a, y, tint] of [[0.4, 1.4, 0xb5302a], [2.2, 2.1, 0xc79a34], [3.9, 1.1, 0x3f6d96], [5.1, 3.0, 0xb5302a]]) {
    const r = 1.75 * (1 - y / 6);
    k.add(new THREE.SphereGeometry(0.13, 9, 7), tint, { at: [Math.cos(a) * r, y, Math.sin(a) * r] });
  }
  for (let i = 0; i < 26; i += 1) {
    const at = (n) => [Math.cos(n * 0.75) * 1.45 * (1 - n / 34), 1 + n * 0.13, Math.sin(n * 0.75) * 1.45 * (1 - n / 34)];
    k.tube(at(i), at(i + 1), 0.022, i % 2 ? 0xb9bdbf : 0x8f9698, { sides: 3 });
  }
  k.box([0.9, 0.3, 0.9], snowed(WOOD), { at: [0, 0.15, 0] });
  return k.build();
}

/* The plinth in the middle of the square. Whoever stood on it was wanted for
 * his metal; he had been cast in one piece with his boots, and the saw went
 * through at the ankles. */
function plinth() {
  const k = createKit();
  const stone = snowed(0xa39d94);
  k.box([3.4, 0.4, 3.4], stone, { at: [0, 0.2, 0] });
  k.box([2.6, 0.35, 2.6], stone, { at: [0, 0.57, 0] });
  k.box([1.7, 2.1, 1.7], stone, { at: [0, 1.8, 0] });
  k.box([2, 0.22, 2], stone, { at: [0, 2.94, 0] });
  /* Where a plate was. */
  k.box([1, 0.6, 0.02], 0xb3aca2, { at: [0, 1.9, -0.86] });
  const bronze = (x, y, z, nx, ny, nz, out) => out.set(noise3(x * 5, y * 5, z * 5) > 0.55 ? 0x4c7a68 : 0x4e3f2a).multiplyScalar(0.75 + 0.5 * noise3(x * 11, y * 11, z * 11));
  for (const [x, z] of [[-0.3, -0.12], [0.3, 0.12]]) {
    k.loft([{ y: 3.05, w: 0.17, d: 0.42, z: -0.12, sq: 3 }, { y: 3.2, w: 0.18, d: 0.42, z: -0.12, sq: 3 }, { y: 3.32, w: 0.16, d: 0.26, z: 0.02 }, { y: 3.75, w: 0.18, d: 0.21, z: 0.08 }, { y: 3.95, w: 0.2, d: 0.22, z: 0.08 }],
      bronze, { sides: 14, at: [x, 0, z] });
    k.add(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 12), 0xb08d4a, { at: [x, 3.955, z + 0.08] });
  }
  return k.build();
}

const BUILD = {
  car: [() => car(false), () => car(true)], lamp: [lamp], stop: [stop], billboard: [billboard], swing: [swing], slide: [slide],
  roundabout: [roundabout], sandpit: [sandpit], carpets: [carpets], bench: [bench], bins: [bins], kiosk: [kiosk], fir: [fir], plinth: [plinth],
};

export function buildTownThings(things) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const matrix = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const meshes = [];
  for (const [type, builders] of Object.entries(BUILD)) {
    builders.forEach((build, i) => {
      const mine = things.filter((t) => t.type === type && Math.floor(t.tone * 97) % builders.length === i);
      if (mine.length === 0) return;
      const geometry = build();
      const mesh = new THREE.InstancedMesh(geometry, material, mine.length);
      mine.forEach((t, j) => {
        simHeadingToThree(Math.cos(t.heading), Math.sin(t.heading), turn);
        mesh.setMatrixAt(j, matrix.compose(simPosToThree(t.x, t.y, t.z, at), turn, one));
      });
      mesh.computeBoundingSphere();
      geometry.addEventListener('dispose', () => mesh.dispose());
      meshes.push(mesh);
    });
  }
  return meshes;
}
