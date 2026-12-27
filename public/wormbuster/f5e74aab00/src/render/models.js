/*
 * models.js: read the models made in Blender (assets/models/<name>.glb,
 * from the scripts in branding/models/<name>.py) and hand them out as plain
 * coloured geometry.
 *
 *   loadModels(names?, { read }?) -> Promise
 *         fetches and reads the files, all of MODEL_NAMES by default. Call
 *         it before the first hunt that needs them is built and wait for it
 *         (FIRST_MODELS are those that every hunt needs). It never
 *         rejects: a file that is missing or broken only leaves its model
 *         null. A model already read is not fetched again; one that failed
 *         is tried again. read(name) -> Promise<ArrayBuffer> is for tests
 *   model(name) -> { nodes: { [nodeName]: { geometry, position, parent } } }
 *         or null. Synchronous, so that whoever builds a mesh can say
 *         "the model, or else my own shape".
 *         geometry  THREE.BufferGeometry, not indexed: position, normal,
 *                   color (the material's base colour, linear, as
 *                   material.vertexColors wants it). Its origin is the
 *                   node's own origin, its axes the model's: the node's
 *                   turn and scale are already in it.
 *                   geometry.userData.materials is [{ name, start, count }],
 *                   in vertices, for whoever wants to repaint one cloth
 *         position  THREE.Vector3, the node's origin in the model's frame,
 *                   whatever it hangs on: what a wheel or a turret turns about
 *         parent    the name of the node it hangs on, or null
 *         Shared by everybody: clone before changing it.
 *   joinPieces([{ geometry, at, turn, scale, tint }]) -> THREE.BufferGeometry
 *         one geometry out of several, position, normal and color, each
 *         placed as meshkit.js places a solid. tint is a hex number, or a
 *         function as in meshkit.js that is given the piece's own colour in
 *         `out` and the name of the material as a last argument; without it
 *         the colours stay as they are. The pieces are left alone
 *   parseGlb(arrayBuffer) -> [{ name, parent, position: [x, y, z],
 *         positions, normals, colours, materials }]   pure; throws on what
 *         it does not understand
 *
 * THE FRAME is Three.js's: y up, -z forward, metres. A model built in
 * Blender facing +Y with +Z up and exported with export_yup comes out so,
 * with its right hand side on +x.
 *
 * It reads what Blender writes for our models and no more: one binary
 * chunk, triangles, float positions and normals, whole-number indices, base
 * colours, node transforms. No textures, skins, animations or compression.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';

/* Every file in assets/models. tests/models.test.js holds the two together. */
export const MODEL_NAMES = Object.freeze([
  'washer', 'litter', 'helmet', 'hat', 'vest', 'rucksack', 'ak12',
  't72b3', 'btr82a', 'uaz452', 'moto',
]);

/* What stands in every hunt, and in the first sortie. The vehicles are the
 * heavy part, and nobody meets one before the eighth. */
export const FIRST_MODELS = Object.freeze(MODEL_NAMES.slice(0, MODEL_NAMES.indexOf('t72b3')));

/* One that takes longer than this counts as missing. */
const PATIENCE_MS = 45000;

const MAGIC = 0x46546c67;
const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;
const READERS = {
  5121: [1, (v, at) => v.getUint8(at)],
  5123: [2, (v, at) => v.getUint16(at, true)],
  5125: [4, (v, at) => v.getUint32(at, true)],
  5126: [4, (v, at) => v.getFloat32(at, true)],
};
const WIDTH = { SCALAR: 1, VEC3: 3 };

function chunks(buffer) {
  const view = new DataView(buffer);
  if (buffer.byteLength < 20 || view.getUint32(0, true) !== MAGIC || view.getUint32(4, true) !== 2) throw new Error('not a GLB 2 file');
  const end = Math.min(buffer.byteLength, view.getUint32(8, true));
  let json = null;
  let bin = null;
  for (let at = 12; at + 8 <= end;) {
    const length = view.getUint32(at, true);
    const kind = view.getUint32(at + 4, true);
    if (at + 8 + length > buffer.byteLength) throw new Error('the file is cut short');
    if (kind === JSON_CHUNK) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, at + 8, length)));
    else if (kind === BIN_CHUNK && !bin) bin = new DataView(buffer, at + 8, length);
    at += 8 + length;
  }
  if (!json || !bin) throw new Error('a chunk is missing');
  return { json, bin };
}

export function parseGlb(buffer) {
  const { json, bin } = chunks(buffer);
  if (json.extensionsRequired?.length) throw new Error(`needs ${json.extensionsRequired.join(', ')}`);

  function read(index, type, component = null) {
    const a = json.accessors?.[index];
    if (!a || a.type !== type || a.sparse || a.bufferView === undefined) throw new Error(`accessor ${index} is not plain ${type}`);
    const reader = READERS[a.componentType];
    if (!reader || (component !== null && a.componentType !== component)) throw new Error(`accessor ${index} has numbers of type ${a.componentType}`);
    const [bytes, get] = reader;
    const width = WIDTH[type];
    const view = json.bufferViews[a.bufferView];
    const start = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const stride = view.byteStride ?? bytes * width;
    const out = new Array(a.count * width);
    for (let i = 0; i < a.count; i += 1) for (let k = 0; k < width; k += 1) out[i * width + k] = get(bin, start + i * stride + k * bytes);
    return out;
  }

  const nodes = json.nodes ?? [];
  const parents = new Array(nodes.length).fill(-1);
  nodes.forEach((node, i) => (node.children ?? []).forEach((c) => { parents[c] = i; }));
  const matrices = new Array(nodes.length).fill(null);
  function worldOf(i) {
    if (matrices[i]) return matrices[i];
    const { matrix, translation = [0, 0, 0], rotation = [0, 0, 0, 1], scale = [1, 1, 1] } = nodes[i];
    const m = new THREE.Matrix4();
    if (matrix) m.fromArray(matrix);
    else m.compose(new THREE.Vector3(...translation), new THREE.Quaternion(...rotation), new THREE.Vector3(...scale));
    if (parents[i] >= 0) m.premultiply(worldOf(parents[i]));
    matrices[i] = m;
    return m;
  }

  const nameOf = (i) => nodes[i].name ?? `node${i}`;
  const out = [];
  const v = new THREE.Vector3();
  nodes.forEach((node, i) => {
    if (node.mesh === undefined) return;
    const world = worldOf(i);
    const position = new THREE.Vector3().setFromMatrixPosition(world);
    const turn = world.clone().setPosition(0, 0, 0);
    const normalTurn = new THREE.Matrix3().getNormalMatrix(turn);
    /* A mirrored node has its triangles inside out. */
    const order = turn.determinant() < 0 ? [0, 2, 1] : [0, 1, 2];
    const positions = [];
    const normals = [];
    const colours = [];
    const materials = [];
    for (const primitive of json.meshes[node.mesh].primitives) {
      if ((primitive.mode ?? 4) !== 4) throw new Error(`${nameOf(i)} is not made of triangles`);
      const p = read(primitive.attributes.POSITION, 'VEC3', 5126);
      const n = read(primitive.attributes.NORMAL, 'VEC3', 5126);
      const index = primitive.indices === undefined ? Array.from({ length: p.length / 3 }, (_, k) => k) : read(primitive.indices, 'SCALAR');
      const material = json.materials?.[primitive.material];
      const [r, g, b] = material?.pbrMetallicRoughness?.baseColorFactor ?? [1, 1, 1];
      materials.push({ name: material?.name ?? '', start: positions.length / 3, count: index.length });
      for (let t = 0; t + 2 < index.length; t += 3) {
        for (const o of order) {
          const k = index[t + o] * 3;
          v.set(p[k], p[k + 1], p[k + 2]).applyMatrix4(turn);
          positions.push(v.x, v.y, v.z);
          v.set(n[k], n[k + 1], n[k + 2]).applyMatrix3(normalTurn).normalize();
          normals.push(v.x, v.y, v.z);
          colours.push(r, g, b);
        }
      }
    }
    if (!positions.every(Number.isFinite) || !normals.every(Number.isFinite)) throw new Error(`${nameOf(i)} has a point that is not a number`);
    out.push({ name: nameOf(i), parent: parents[i] >= 0 ? nameOf(parents[i]) : null, position: position.toArray(), positions, normals, colours, materials });
  });
  return out;
}

function geometryOf(positions, normals, colours) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  return g;
}

const read = new Map();

async function fetchModel(name) {
  const response = await fetch(new URL(`../../assets/models/${name}.glb`, import.meta.url), { signal: AbortSignal.timeout(PATIENCE_MS) });
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return response.arrayBuffer();
}

export async function loadModels(names = MODEL_NAMES, { read: fetchBytes = fetchModel } = {}) {
  await Promise.all(names.filter((name) => !read.has(name)).map(async (name) => {
    try {
      const nodes = {};
      for (const { name: node, parent, position, positions, normals, colours, materials } of parseGlb(await fetchBytes(name))) {
        const geometry = geometryOf(positions, normals, colours);
        geometry.userData.materials = materials;
        nodes[node] = { geometry, position: new THREE.Vector3(...position), parent };
      }
      read.set(name, { nodes });
    } catch {
      /* The coded shape stands in for it; the player need not know. */
    }
  }));
}

export function model(name) {
  return read.get(name) ?? null;
}

export function joinPieces(pieces) {
  const positions = [];
  const normals = [];
  const colours = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const c = new THREE.Color();
  const m = new THREE.Matrix4();
  const nm = new THREE.Matrix3();
  for (const { geometry, at = [0, 0, 0], turn = [0, 0, 0], scale = [1, 1, 1], tint = null } of pieces) {
    const { position, normal, color } = geometry.attributes;
    const materials = geometry.userData.materials ?? [];
    m.compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(turn[0], turn[1], turn[2], 'YXZ')), new THREE.Vector3(...scale));
    nm.getNormalMatrix(m);
    const mirrored = m.determinant() < 0;
    const count = geometry.index ? geometry.index.count : position.count;
    let part = 0;
    for (let k = 0; k < count; k += 1) {
      const j = mirrored && k % 3 ? k + (k % 3 === 1 ? 1 : -1) : k;
      const i = geometry.index ? geometry.index.getX(j) : j;
      p.fromBufferAttribute(position, i).applyMatrix4(m);
      n.fromBufferAttribute(normal, i).applyMatrix3(nm).normalize();
      if (color) c.fromBufferAttribute(color, i);
      else c.setRGB(1, 1, 1);
      if (typeof tint === 'number') {
        c.set(tint);
      } else if (tint) {
        while (part + 1 < materials.length && k >= materials[part + 1].start) part += 1;
        tint(p.x, p.y, p.z, n.x, n.y, n.z, c, materials[part]?.name ?? '');
      }
      positions.push(p.x, p.y, p.z);
      normals.push(n.x, n.y, n.z);
      colours.push(c.r, c.g, c.b);
    }
  }
  return geometryOf(positions, normals, colours);
}
