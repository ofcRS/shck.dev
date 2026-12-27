/*
 * townground.js: what lies underfoot in the town (src/world/town.js): asphalt,
 * the slabs of the pavements and of the square, trodden earth in the yards,
 * and the old snow over all of it, with the tracks of the last ones to leave.
 * One flat sheet on ground that is level, like the ribbon of a road.
 *
 *   buildTownGround(terrain) -> THREE.Mesh
 *   clearOfTown(terrain, x, y) -> whether a road is drawn here (roadmesh.js)
 *
 * The canvas holds what is where, not how it looks: red how much snow, green
 * how light the ground is, blue the kind of it. The shader makes the snow of
 * it, with an edge as sharp as the rest of the land's (groundmaterial.js).
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { simPosToThree } from './frame.js';
import { paintDetail, WIND } from './groundtexture.js';
import { SNOW } from './palette.js';
import { createRng } from '../util/rng.js';
import { PAVEMENT } from '../world/town.js';

/* So far beyond the last wall, fading out. */
const MARGIN = 16;
const FADE = 11;
const PER_METRE = 6;
/* The blue channel. */
const KIND = { asphalt: 0, slabs: 128, earth: 255 };

export function clearOfTown(terrain, x, y) {
  if (!terrain.town) return true;
  const { area } = terrain.town;
  return x < area.x0 - 2 || x > area.x1 + 2 || y < area.y0 - 2 || y > area.y1 + 2;
}

function paint(terrain) {
  const { town } = terrain;
  const { area } = town;
  const [x0, x1, y0, y1] = [area.x0 - MARGIN, area.x1 + MARGIN, area.y0 - MARGIN, area.y1 + MARGIN];
  const canvas = document.createElement('canvas');
  canvas.width = Math.round((y1 - y0) * PER_METRE);
  canvas.height = Math.round((x1 - x0) * PER_METRE);
  const ctx = canvas.getContext('2d');
  const rng = createRng(terrain.seed, 'town-ground');
  /* As on the map: north up, west left. */
  ctx.setTransform(-PER_METRE, 0, 0, -PER_METRE, y1 * PER_METRE, x1 * PER_METRE);
  const rgb = (snow, light, kind) => `rgb(${Math.round(255 * snow)},${Math.round(255 * light)},${kind})`;
  const fill = (r, style) => { ctx.fillStyle = style; ctx.fillRect(r.y0, r.x0, r.y1 - r.y0, r.x1 - r.x0); };
  const grown = (r, by) => ({ x0: r.x0 - by, x1: r.x1 + by, y0: r.y0 - by, y1: r.y1 + by });

  fill({ x0, x1, y0, y1 }, rgb(0.66, 0.42, KIND.earth));
  for (const b of town.blocks) {
    if (b.kind === 'square') fill(b, rgb(0.42, 0.55, KIND.slabs));
    else fill(b, rgb(0.64, 0.4, KIND.earth));
  }
  /* A path round every house in the yards. */
  for (const b of town.buildings) fill(grown(b, 2.6), rgb(0.44, 0.5, KIND.slabs));
  for (const s of town.streets) fill(s, rgb(0.46, 0.55, KIND.slabs));
  for (const s of town.streets) {
    const across = s.along === 'x' ? { x0: s.x0 - MARGIN, x1: s.x1 + MARGIN, y0: s.y0 + PAVEMENT, y1: s.y1 - PAVEMENT }
      : { x0: s.x0 + PAVEMENT, x1: s.x1 - PAVEMENT, y0: s.y0 - MARGIN, y1: s.y1 + MARGIN };
    /* Ploughed aside once, long ago: it lies along the kerbs. */
    fill(grown(across, 0.22), rgb(0.3, 0.75, KIND.slabs));
    fill(across, rgb(0.6, 0.3, KIND.asphalt));
  }
  for (const s of town.streets) {
    const [lo, hi, a, b] = s.along === 'x' ? [s.x0, s.x1, s.y0 + PAVEMENT, s.y1 - PAVEMENT] : [s.y0, s.y1, s.x0 + PAVEMENT, s.x1 - PAVEMENT];
    const strip = (at, wide, style) => fill(s.along === 'x' ? { x0: lo - MARGIN, x1: hi + MARGIN, y0: at - wide / 2, y1: at + wide / 2 }
      : { x0: at - wide / 2, x1: at + wide / 2, y0: lo - MARGIN, y1: hi + MARGIN }, style);
    strip((a + b) / 2, (b - a) * 0.62, rgb(0.34, 0.3, KIND.asphalt));
    /* Two pairs of ruts, down to the road. */
    for (const lane of (b - a > 12 ? [0.32, 0.68] : [0.5])) {
      const at = a + (b - a) * lane;
      for (const wheel of [-0.8, 0.8]) strip(at + wheel, 0.55, rgb(0.08, 0.26, KIND.asphalt));
    }
  }
  /* The road through it goes on being that road. */
  /* Holes and patches, burnt rings, drifts in the corners. */
  const blot = (x, y, r, style, alpha) => {
    const g = ctx.createRadialGradient(y, x, 0, y, x, r);
    g.addColorStop(0, style.replace('rgb', 'rgba').replace(')', `,${alpha})`));
    g.addColorStop(0.6, style.replace('rgb', 'rgba').replace(')', `,${alpha * 0.7})`));
    g.addColorStop(1, style.replace('rgb', 'rgba').replace(')', ',0)'));
    ctx.fillStyle = g;
    ctx.fillRect(y - r, x - r, 2 * r, 2 * r);
  };
  for (const t of town.things) if (t.type === 'car') blot(t.x, t.y, 4.4, rgb(0.05, 0.06, KIND.asphalt), 0.85);
  for (const b of town.buildings) {
    if (b.type !== 'stump' && b.type !== 'heap') continue;
    blot(b.x, b.y, 22, rgb(0.22, 0.3, KIND.earth), 0.8);
  }
  for (let i = 0; i < 60; i += 1) blot(rng.range(area.x0, area.x1), rng.range(area.y0, area.y1), rng.range(1.5, 6), rgb(rng.chance(0.6) ? 0.85 : 0.1, 0.4, KIND.earth), 0.35);
  /* Its edge, to nothing. */
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'destination-out';
  const f = FADE * PER_METRE;
  const [w, h] = [canvas.width, canvas.height];
  for (const [ax, ay, bx, by, rx, ry, rw, rh] of [[0, 0, f, 0, 0, 0, f, h], [w, 0, w - f, 0, w - f, 0, f, h], [0, 0, 0, f, 0, 0, w, f], [0, h, 0, h - f, 0, h - f, w, f]]) {
    const g = ctx.createLinearGradient(ax, ay, bx, by);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = 8;
  return { texture, x0, x1, y0, y1 };
}

const FRAGMENT = `
{
  vec4 what = texture2D(map, vMapUv);
  float pixel = length(fwidth(vTownXZ));
  vec4 near = texture2D(uDetail, vTownXZ / 5.0);
  vec4 mid = texture2D(uDetail, vTownXZ / 19.0 + 0.57);
  float speck = texture2D(uDetail, vTownXZ / 2.3 + 0.41).r - 0.5;
  float blotch = texture2D(uDetail, vTownXZ / 47.0 + 0.31).g - 0.5;
  float drift = texture2D(uDetail, vec2(dot(vTownXZ, uWind) / 60.0, dot(vTownXZ, vec2(-uWind.y, uWind.x)) / 21.0)).g - 0.5;
  float slabs = 1.0 - smoothstep(0.1, 0.3, abs(what.b - 0.5));
  float earth = smoothstep(0.75, 0.95, what.b);
  vec3 bare = mix(vec3(0.30, 0.31, 0.32), vec3(0.62, 0.60, 0.56), slabs);
  bare = mix(bare, vec3(0.36, 0.29, 0.21), earth) * (0.35 + 1.1 * what.g);
  bare *= bare;
  /* The joints between the slabs, until one is under a few pixels. */
  vec2 cell = abs(fract(vTownXZ / 0.75) - 0.5);
  float joint = smoothstep(0.455, 0.49, max(cell.x, cell.y)) * (1.0 - smoothstep(0.02, 0.09, pixel));
  bare *= 1.0 - 0.45 * joint * slabs;
  bare *= 1.0 + 0.6 * (near.r - 0.5) + 0.5 * blotch;
  /* Cracks in the asphalt. */
  bare *= 1.0 - 0.5 * (1.0 - slabs) * (1.0 - earth) * (1.0 - smoothstep(0.0, 0.035, abs(mid.r - 0.5))) * (1.0 - smoothstep(0.05, 0.3, pixel));
  float lie = (what.r - 0.5) * 1.6 + 0.55 * drift + 0.6 * (mid.r - 0.5) + 0.4 * (near.r - 0.5) + 0.4 * speck + 0.25 * joint * slabs;
  float edge = 0.14 + 0.4 * smoothstep(0.03, 1.0, pixel);
  float snow = smoothstep(-edge, edge, lie);
  vec3 white = uSnow * (0.8 + 0.16 * (near.r - 0.5) + 0.12 * smoothstep(0.0, 0.7, lie));
  bare = mix(bare, uSnow * 0.8, clamp(0.22 + 0.6 * speck, 0.0, 0.4) * smoothstep(-0.9, 0.0, lie));
  diffuseColor = vec4(mix(bare, white, snow), smoothstep(0.25, 0.6, what.a + 0.5 * (mid.r - 0.5) + 0.3 * speck));
}
`;

export function buildTownGround(terrain) {
  const { texture, x0, x1, y0, y1 } = paint(terrain);
  const detail = paintDetail(terrain.seed + 1);
  const v = new THREE.Vector3();
  const position = [];
  for (const [x, y] of [[x1, y1], [x0, y1], [x0, y0], [x1, y0]]) {
    simPosToThree(x, y, terrain.town.z, v);
    position.push(v.x, v.y + 0.012, v.z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 1, 1], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const material = new THREE.MeshLambertMaterial({
    map: texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDetail = { value: detail };
    shader.uniforms.uSnow = { value: new THREE.Color(SNOW) };
    shader.uniforms.uWind = { value: new THREE.Vector2(WIND.x, WIND.z) };
    shader.vertexShader = `varying vec2 vTownXZ;\n${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTownXZ = position.xz;')}`;
    shader.fragmentShader = `uniform sampler2D uDetail;\nuniform vec3 uSnow;\nuniform vec2 uWind;\nvarying vec2 vTownXZ;\n${shader.fragmentShader.replace('#include <map_fragment>', FRAGMENT)}`;
  };
  material.customProgramCacheKey = () => 'town-ground';
  material.addEventListener('dispose', () => detail.dispose());
  const mesh = new THREE.Mesh(g, material);
  /* Under the ribbon of the road, which comes in from both ends. */
  mesh.renderOrder = -0.5;
  return mesh;
}
