/*
 * housemesh.js: the villages, in five draw calls or fewer: walls, snowy
 * roofs and gables of the houses that stand, and the ruins of the ones that
 * do not, in two shapes.
 *
 * A house collides as an axis-aligned box up to house.height. A standing
 * one is drawn as walls to house.wall with a pitched roof of house.roof on
 * top, ridge along its longer side; the box top lies half way up the roof.
 * A ruin has no roof: broken walls that reach the box top at the corners,
 * filled with fallen brick, charred beams and snow, because the box is
 * solid all through and must not look like a room to fly into.
 *
 *   buildHouseMeshes(houses, seed) -> [THREE.InstancedMesh]
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { simPosToThree, simSizeToThree } from './frame.js';
import { HOUSE_WALLS, HOUSE_ROOFS, HOUSE_BURNT, SHED_WALLS, CHARRED, SNOW, SNOW_DIRTY } from './palette.js';
import { createRng } from '../util/rng.js';

/* Walls go this far into the ground, so a house on a slope shows no gap. */
const FOOTING = 1.5;
/* The roof overhangs the walls by this much each side. */
const EAVES = 0.45;
const RUINS = 2;

/* Whitewash with three dark windows, streaked and dirty at the foot,
 * repeated on every wall face. */
function wallTexture() {
  const n = 128;
  const canvas = document.createElement('canvas');
  canvas.width = n;
  canvas.height = n;
  const ctx = canvas.getContext('2d');
  const rng = createRng(1, 'plaster');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, n, n);
  /* Plaster fallen off in patches, rain streaks. */
  for (let i = 0; i < 26; i += 1) {
    ctx.fillStyle = rng.chance(0.5) ? 'rgba(120,92,76,0.5)' : 'rgba(90,84,76,0.25)';
    const w = rng.range(3, 16);
    ctx.fillRect(rng.range(0, n), rng.range(0, n), w, rng.range(2, 9));
  }
  for (let i = 0; i < 30; i += 1) {
    ctx.fillStyle = 'rgba(60,56,50,0.12)';
    ctx.fillRect(rng.range(0, n), rng.range(0, 60), 1.5, rng.range(10, 50));
  }
  /* The box is drawn from below the ground: the lower third is footing. */
  const foot = ctx.createLinearGradient(0, 62, 0, 86);
  foot.addColorStop(0, 'rgba(84,72,60,0)');
  foot.addColorStop(1, 'rgba(84,72,60,0.75)');
  ctx.fillStyle = foot;
  ctx.fillRect(0, 62, n, n - 62);
  for (const x of [18, 58, 98]) {
    ctx.fillStyle = '#8d8a83';
    ctx.fillRect(x - 2, 24, 18, 30);
    ctx.fillStyle = '#14120f';
    ctx.fillRect(x, 26, 14, 26);
    /* Snow on the sill, a bar of the frame. */
    ctx.fillStyle = '#e8ebee';
    ctx.fillRect(x - 2, 52, 18, 2.5);
    ctx.fillStyle = '#6e6a62';
    ctx.fillRect(x + 6, 26, 1.5, 26);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/* Snow on the roof, slid off in places down to the slate: white with holes,
 * where the holes let the roof's own colour (the instance colour) show. */
function roofTexture() {
  const n = 128;
  const canvas = document.createElement('canvas');
  canvas.width = n;
  canvas.height = n;
  const ctx = canvas.getContext('2d');
  const rng = createRng(2, 'roof-snow');
  /* R: how much snow. v runs from the eaves (bottom) to the ridge. */
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, n, n);
  for (let i = 0; i < 16; i += 1) {
    const x = rng.range(-10, n);
    const w = rng.range(5, 24);
    const h = rng.range(10, 62);
    ctx.fillStyle = `rgba(0,0,0,${rng.range(0.6, 1)})`;
    ctx.beginPath();
    ctx.moveTo(x, n);
    ctx.lineTo(x + rng.range(0, 6), n - h);
    ctx.lineTo(x + w, n - h * rng.range(0.6, 1));
    ctx.lineTo(x + w + 3, n);
    ctx.fill();
  }
  /* The rows of slates telegraph through. */
  ctx.fillStyle = 'rgba(0,0,0,0.13)';
  for (let y = 6; y < n; y += 9) ctx.fillRect(0, y, n, 1.6);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/* Collects flat-shaded, vertex-coloured faces. */
function createFaces() {
  const position = [];
  const colour = [];
  const uv = [];
  const c = new THREE.Color();
  const tri = (p, q, r, hex, shade = 1, uvs = null) => {
    position.push(...p, ...q, ...r);
    c.set(hex).multiplyScalar(shade);
    for (let i = 0; i < 3; i += 1) colour.push(c.r, c.g, c.b);
    uv.push(...(uvs ?? [0, 0, 0, 0, 0, 0]));
  };
  return {
    tri,
    quad(p, q, r, s, hex, shade) {
      tri(p, q, r, hex, shade);
      tri(p, r, s, hex, shade);
    },
    geometry() {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geometry.computeVertexNormals();
      return geometry;
    },
  };
}

/* The two slopes of a unit gable roof: 1 wide (x), 1 high, 1 long (z),
 * ridge along z, eaves at y = 0. */
function slopeGeometry() {
  const f = createFaces();
  for (const s of [-1, 1]) {
    const a = [0.5 * s, 0, 0.5 * s];
    const b = [0.5 * s, 0, -0.5 * s];
    const t = [0, 1, -0.5 * s];
    const u = [0, 1, 0.5 * s];
    f.tri(a, b, t, 0xffffff, 1, [0, 0, 1, 0, 1, 1]);
    f.tri(a, t, u, 0xffffff, 1, [0, 0, 1, 1, 0, 1]);
  }
  return f.geometry();
}

/* The two gable ends and the underside, in the walls' colour, with an attic
 * window and a chimney standing on one slope. */
function gableGeometry() {
  const f = createFaces();
  const inset = 0.45;
  for (const s of [-1, 1]) {
    const z = 0.47 * s;
    f.tri([-inset * s, 0, z], [inset * s, 0, z], [0, 0.94, z], 0xd0ccc2);
    const w = 0.04 * s;
    const out = z + 0.004 * s;
    f.quad([-w, 0.25, out], [w, 0.25, out], [w, 0.5, out], [-w, 0.5, out], 0x1a1714);
  }
  f.quad([-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5], 0x4a443c);
  const [x0, x1, z0, z1, top] = [0.12, 0.2, 0.1, 0.16, 1.2];
  const ring = [[x0, z0], [x0, z1], [x1, z1], [x1, z0]];
  ring.forEach(([x, z], i) => {
    const [xx, zz] = ring[(i + 1) % 4];
    f.quad([x, 0.4, z], [xx, 0.4, zz], [xx, top, zz], [x, top, z], 0x7a4a3a);
  });
  f.quad([x0, top, z0], [x0, top, z1], [x1, top, z1], [x1, top, z0], SNOW);
  return f.geometry();
}

/*
 * A burnt-out house in a unit box: x and z -0.5..0.5, y 0 at the foot of the
 * footing and 1 at the box top. Walls with a broken top edge and holes where
 * the windows were, and inside them a heap up to near the top.
 */
function ruinGeometry(rng) {
  const f = createFaces();
  const N = 12;
  const brick = [0xa8907c, 0x9c7a66, 0xb7aa98, 0x86705f];
  const thick = 0.035;
  for (let side = 0; side < 4; side += 1) {
    const turn = (side * Math.PI) / 2;
    const at = (s, y, inner) => {
      const d = 0.5 - (inner ? thick : 0);
      const e = inner ? s * (1 - 2 * thick) : s;
      return [Math.round(Math.cos(turn)) * d - Math.round(Math.sin(turn)) * e, y, Math.round(Math.sin(turn)) * d + Math.round(Math.cos(turn)) * e];
    };
    /* Corners stand to the full height; the middle has come down. */
    const tops = [];
    const hex = rng.pick(brick);
    for (let i = 0; i <= N; i += 1) {
      const middle = 1 - Math.abs((i / N) * 2 - 1) ** 2;
      tops.push(1 - middle * rng.range(0.02, 0.34));
    }
    for (let i = 0; i < N; i += 1) {
      const s0 = i / N - 0.5;
      const s1 = (i + 1) / N - 0.5;
      const [t0, t1] = [tops[i], tops[i + 1]];
      const shade = rng.range(0.93, 1.05);
      const hole = i === 2 || i === 6 || i === 9;
      const spans = hole ? [[0, 0.52, 0], [0.52, 0.74, 1], [0.74, null, 0]] : [[0, null, 0]];
      for (const [lo, hi, dark] of spans) {
        const h0 = hi ?? t0;
        const h1 = hi ?? t1;
        if (h0 <= lo && h1 <= lo) continue;
        f.quad(at(s1, lo), at(s0, lo), at(s0, Math.max(lo, h0)), at(s1, Math.max(lo, h1)), dark ? CHARRED : hex, dark ? 0.6 : shade);
      }
      f.quad(at(s0, 0.4, true), at(s1, 0.4, true), at(s1, t1, true), at(s0, t0, true), CHARRED, 1.4 * shade);
      /* Snow along the broken top. */
      f.quad(at(s1, t1), at(s0, t0), at(s0, t0, true), at(s1, t1, true), rng.chance(0.75) ? SNOW : hex, shade);
    }
  }
  /* The heap: a rough lattice, snow on its flats and rubble on its sides. */
  const M = 7;
  const heap = [];
  for (let i = 0; i <= M; i += 1) {
    heap.push([]);
    for (let j = 0; j <= M; j += 1) {
      const rim = i === 0 || j === 0 || i === M || j === M;
      heap[i].push([(i / M - 0.5) * 0.94, rim ? rng.range(0.52, 0.72) : rng.range(0.6, 0.93), (j / M - 0.5) * 0.94]);
    }
  }
  for (let i = 0; i < M; i += 1) {
    for (let j = 0; j < M; j += 1) {
      const pick = () => (rng.chance(0.62) ? SNOW : rng.pick([SNOW_DIRTY, CHARRED, brick[1], brick[3]]));
      f.tri(heap[i][j], heap[i][j + 1], heap[i + 1][j + 1], pick(), rng.range(0.85, 1));
      f.tri(heap[i][j], heap[i + 1][j + 1], heap[i + 1][j], pick(), rng.range(0.85, 1));
    }
  }
  /* Fallen rafters: three-sided, some with an end in the air. */
  for (let b = 0; b < 11; b += 1) {
    const a = rng.range(0, Math.PI);
    const c = [rng.range(-0.25, 0.25), rng.range(0.8, 0.95), rng.range(-0.25, 0.25)];
    const half = rng.range(0.14, 0.24);
    const rise = rng.range(-0.1, 0.12);
    const p = [c[0] - Math.cos(a) * half, c[1] - rise, c[2] - Math.sin(a) * half];
    const q = [c[0] + Math.cos(a) * half, c[1] + rise, c[2] + Math.sin(a) * half];
    const w = [Math.sin(a) * 0.009, 0, -Math.cos(a) * 0.009];
    const lift = 0.03;
    const add = (v, k, y) => [v[0] + w[0] * k, v[1] + y, v[2] + w[2] * k];
    f.quad(add(p, 1, 0), add(q, 1, 0), add(q, 0, lift), add(p, 0, lift), CHARRED);
    f.quad(add(q, -1, 0), add(p, -1, 0), add(p, 0, lift), add(q, 0, lift), rng.chance(0.4) ? SNOW : CHARRED);
  }
  return f.geometry();
}

const pick = (list, tone) => list[Math.min(list.length - 1, Math.floor(tone * list.length))];

export function buildHouseMeshes(houses, seed = 0) {
  if (houses.length === 0) return [];
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const size = new THREE.Vector3();
  const upright = new THREE.Quaternion();
  const quarter = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  const colour = new THREE.Color();
  const meshes = [];

  function instanced(geometry, material, list, place) {
    if (list.length === 0) return;
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach((h, i) => {
      const turned = place(h);
      mesh.setMatrixAt(i, matrix.compose(position, turned ? quarter : upright, size));
      mesh.setColorAt(i, colour);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    geometry.addEventListener('dispose', () => mesh.dispose());
    meshes.push(mesh);
  }

  const standing = houses.filter((h) => !h.damaged);
  const wallColour = (h) => pick(h.shed ? SHED_WALLS : HOUSE_WALLS, h.tone ?? 0.5);
  instanced(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ map: wallTexture() }), standing, (h) => {
    simPosToThree(h.x, h.y, h.z - FOOTING, position);
    simSizeToThree(h.sx, h.sy, (h.wall ?? h.height) + FOOTING, size);
    colour.setHex(wallColour(h));
    return false;
  });

  /* The unit roof's ridge runs along Three.js z, which is map x. */
  const roofed = standing.filter((h) => (h.roof ?? 0) > 0);
  const placeRoof = (h) => {
    simPosToThree(h.x, h.y, h.z + h.wall, position);
    const alongX = h.ridge !== 'y';
    simSizeToThree(h.sx + 2 * EAVES, h.sy + 2 * EAVES, h.roof, size);
    if (!alongX) size.set(size.z, size.y, size.x);
    return !alongX;
  };
  const roofMaterial = new THREE.MeshLambertMaterial({ map: roofTexture() });
  roofMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uSnow = { value: new THREE.Color(SNOW) };
    /* The map is a snow mask here, not a colour. */
    shader.fragmentShader = `uniform vec3 uSnow;\n${shader.fragmentShader
      .replace('#include <map_fragment>', 'float lie = texture2D(map, vMapUv).r;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uSnow * 0.97, lie);')}`;
  };
  roofMaterial.customProgramCacheKey = () => 'winter-roof';
  instanced(slopeGeometry(), roofMaterial, roofed, (h) => {
    /* A second draw from the tone, so wall and roof colours are not tied. */
    colour.setHex(pick(HOUSE_ROOFS, (h.tone * 7.3) % 1));
    return placeRoof(h);
  });
  instanced(gableGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }), roofed, (h) => {
    colour.setHex(wallColour(h));
    return placeRoof(h);
  });

  for (let r = 0; r < RUINS; r += 1) {
    const mine = houses.filter((h, i) => h.damaged && i % RUINS === r);
    instanced(ruinGeometry(createRng(seed, `ruin-${r}`)), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), mine, (h) => {
      simPosToThree(h.x, h.y, h.z - FOOTING, position);
      simSizeToThree(h.sx, h.sy, h.height + FOOTING, size);
      colour.setHex(HOUSE_BURNT).lerp(new THREE.Color(0xffffff), 0.55 + 0.3 * (h.tone ?? 0.5));
      return false;
    });
  }
  return meshes;
}
