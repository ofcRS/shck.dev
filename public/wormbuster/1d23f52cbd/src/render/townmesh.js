/*
 * townmesh.js: the houses of the town (src/world/town.js), and everything that
 * stands about in it (townthings.js) on its ground (townground.js).
 *
 *   townSteps(terrain)   a generator: yields between blocks, returns [Object3D].
 *                        For terrainmesh.js; terrain.town must be there
 *
 * Five storeys of concrete panels, put up in one summer and left in one night.
 * Every window is a hole in its panel with something in it: a dark pane, what
 * the blast left of one, boards, a curtain that hangs out, soot. The joints
 * between the panels and the dirt that runs down from them are drawn by the
 * material from aWall, metres along the wall and up it (mason.js).
 *
 * One geometry for each block, so what is behind the pilot costs nothing.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { simPosToThree } from './frame.js';
import { createMason, faceOf } from './mason.js';
import { buildTownThings } from './townthings.js';
import { buildTownGround } from './townground.js';
import { paintDetail } from './groundtexture.js';
import { noise3 } from './meshkit.js';
import { CHARRED, SNOW, SNOW_DIRTY } from './palette.js';
import { createRng } from '../util/rng.js';
import { ARCH, FLOOR, PLINTH } from '../world/town.js';

const PANELS = [0xa9a69c, 0x9b9a93, 0xb5ab97, 0x959d9b, 0xa79a8b];
const PAINTS = [0x6d8791, 0xa58656, 0x7b8f73, 0x95665a, 0x8c8478];
const WALLPAPERS = [0x98a598, 0xb8a27c, 0xa88c86, 0x8d9aa6, 0xbab396, 0x9c8f9a];
const RENDER = 0x8a8478;
const PLINTH_TONE = 0x5d5a55;
const GLASS = 0x232a30;
const DARK = 0x0d0c0c;
const FRAME = 0xb9b6ac;
const BOARD = 0x8b7452;
const BAY = 3.2;
/* aWall from here on is not made of panels but plastered, or is a roof. */
const PLASTER = 2000;
const ROOF = 5000;
const WINDOW = { wide: 1.5, high: 1.45, sill: 0.82, deep: 0.24 };

const pick = (list, tone) => list[Math.min(list.length - 1, Math.floor(tone * list.length))];

/* The panels' own material: joints, dirt under every joint, plaster gone. */
function wallMaterial(seed) {
  const detail = paintDetail(seed + 2);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDetail = { value: detail };
    shader.uniforms.uSnow = { value: new THREE.Color(SNOW) };
    shader.vertexShader = `attribute vec2 aWall;\nvarying vec2 vWall;\n${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = aWall;')}`;
    shader.fragmentShader = `uniform sampler2D uDetail;\nuniform vec3 uSnow;\nvarying vec2 vWall;\n${shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
{
  if (vWall.x > ${(ROOF - 500).toFixed(1)}) {
    float grain = texture2D(uDetail, vWall / 4.0).r - 0.5;
    float drift = texture2D(uDetail, vWall / vec2(38.0, 21.0)).g - 0.5;
    float edge = 0.1 + 0.4 * smoothstep(0.03, 1.0, length(fwidth(vWall)));
    diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 + 0.5 * grain), uSnow * (0.93 + 0.14 * grain), smoothstep(-edge, edge, 0.24 + 1.5 * drift + 0.7 * grain));
  } else if (vWall.x > -500.0) {
    vec2 at = vec2(vWall.x / ${BAY.toFixed(2)}, (vWall.y - ${PLINTH.toFixed(2)}) / ${FLOOR.toFixed(2)});
    vec2 off = abs(fract(at + 0.5) - 0.5) * vec2(${BAY.toFixed(2)}, ${FLOOR.toFixed(2)});
    vec2 pixel = fwidth(vWall);
    float near = 1.0 - smoothstep(0.04, 0.25, max(pixel.x, pixel.y));
    float panels = step(vWall.x, ${(PLASTER - 500).toFixed(1)});
    float joint = panels * (1.0 - smoothstep(0.02, 0.05 + 0.5 * max(pixel.x, pixel.y), min(off.x, off.y)));
    float grain = texture2D(uDetail, vWall / 3.0).r - 0.5;
    float blot = texture2D(uDetail, vWall / vec2(23.0, 31.0)).g - 0.5;
    float runs = texture2D(uDetail, vWall / vec2(6.0, 90.0)).g - 0.5;
    float below = fract(at.y);
    diffuseColor.rgb *= 1.0 + 0.3 * blot + 0.18 * grain;
    diffuseColor.rgb *= 1.0 - 0.45 * joint * (0.35 + 0.65 * near);
    diffuseColor.rgb *= 1.0 - max(0.0, runs) * 0.9 * smoothstep(0.1, 1.0, below);
    /* Plaster comes off in sheets. */
    diffuseColor.rgb *= 1.0 - (1.0 - panels) * 0.4 * smoothstep(0.1, 0.16, blot + 0.4 * grain);
    /* Splashed up from the street. */
    diffuseColor.rgb *= 1.0 - 0.35 * smoothstep(1.6, 0.2, vWall.y + 1.5 * grain);
  }
}`)}`;
  };
  material.customProgramCacheKey = () => 'town-wall';
  material.addEventListener('dispose', () => detail.dispose());
  return material;
}

/* A wall with nothing in it, from s0 to s1 and u0 to u1. */
function plain(m, f, s0, s1, u0, u1, hex, shade = 1) {
  if (s1 - s0 < 1e-3 || u1 - u0 < 1e-3) return;
  m.quad(f.point(s0, u0), f.point(s1, u0), f.point(s1, u1), f.point(s0, u1), hex, { shade, wall: [[s0, u0], [s1, u0], [s1, u1], [s0, u1]] });
}

/* One bay of one storey with a window in it: state says what became of it. */
function windowBay(m, f, s0, s1, u0, u1, hex, state, rng, { wide = WINDOW.wide, high = WINDOW.high, sill = WINDOW.sill, frames = true } = {}) {
  const mid = (s0 + s1) / 2;
  const blown = state === 'hole';
  const [a, b] = blown ? [mid - 1.25, mid + 1.2] : [mid - wide / 2, mid + wide / 2];
  const [lo, hi] = blown ? [u0 + 0.35, u0 + 2.55] : [u0 + sill, u0 + sill + high];
  const burnt = state === 'burnt' || blown;
  const soot = burnt ? 0.28 : 1;
  const w = (list) => ({ wall: list });
  const at = (s, u, out = 0) => f.point(s, u, out);
  m.quad(at(s0, u0), at(s1, u0), at(b, lo), at(a, lo), hex, { shade: burnt ? 0.75 : 1, ...w([[s0, u0], [s1, u0], [b, lo], [a, lo]]) });
  m.quad(at(s0, u0), at(a, lo), at(a, hi), at(s0, u1), hex, { shade: [1, burnt ? 0.7 : 1, soot, burnt ? 0.8 : 1], ...w([[s0, u0], [a, lo], [a, hi], [s0, u1]]) });
  m.quad(at(b, lo), at(s1, u0), at(s1, u1), at(b, hi), hex, { shade: [burnt ? 0.7 : 1, 1, burnt ? 0.8 : 1, soot], ...w([[b, lo], [s1, u0], [s1, u1], [b, hi]]) });
  m.quad(at(a, hi), at(b, hi), at(s1, u1), at(s0, u1), hex, { shade: [soot, soot, burnt ? 0.5 : 1, burnt ? 0.5 : 1], ...w([[a, hi], [b, hi], [s1, u1], [s0, u1]]) });
  const deep = -(blown ? 0.9 : WINDOW.deep);
  const jamb = burnt ? CHARRED : hex;
  m.quad(at(a, lo), at(b, lo), at(b, lo, deep), at(a, lo, deep), rng.chance(0.6) && !blown ? SNOW : jamb, { shade: 0.85 });
  m.quad(at(a, hi, deep), at(b, hi, deep), at(b, hi), at(a, hi), jamb, { shade: 0.4 });
  m.quad(at(a, lo, deep), at(a, hi, deep), at(a, hi), at(a, lo), jamb, { shade: 0.6 });
  m.quad(at(b, lo), at(b, hi), at(b, hi, deep), at(b, lo, deep), jamb, { shade: 0.6 });
  const back = state === 'whole' ? GLASS : DARK;
  const shine = 0.8 + 0.9 * rng.float();
  m.quad(at(a, lo, deep), at(b, lo, deep), at(b, hi, deep), at(a, hi, deep), back, { shade: state === 'whole' ? [shine, shine, 1.9 * shine, 1.7 * shine] : 1 });
  if (state === 'whole' || state === 'broken' || state === 'curtain') {
    const g = deep + 0.05;
    const bar = (p, q, r, t) => m.quad(at(p, r, g), at(q, r, g), at(q, t, g), at(p, t, g), FRAME, { shade: 0.75 });
    if (frames) {
      bar(mid - 0.05, mid + 0.05, lo, hi);
      bar(a, a + 0.09, lo, hi);
      bar(b - 0.09, b, lo, hi);
      bar(a, b, hi - 0.09, hi);
    }
    if (state !== 'whole') {
      /* What is left of the pane hangs from the corners. */
      for (let i = 0; i < 3; i += 1) {
        const [cx, cu] = [rng.chance(0.5) ? a : b, rng.chance(0.6) ? hi : lo];
        const [dx, du] = [cx === a ? 1 : -1, cu === hi ? -1 : 1];
        const [q, r] = [rng.range(0.2, 0.65), rng.range(0.25, 0.8)];
        m.tri(at(cx, cu, g - 0.01), at(cx + dx * q, cu, g - 0.01), at(cx, cu + du * r, g - 0.01), 0x58656c, 1.1);
      }
    }
  }
  if (state === 'boarded') {
    const n = 4;
    for (let i = 0; i < n; i += 1) {
      const u = lo + (i / n) * (hi - lo);
      const tip = rng.range(-0.06, 0.06);
      const [p, q] = [a - 0.1, b + 0.1];
      const top = u + (hi - lo) / n - 0.04;
      m.quad(at(p, u + tip, 0.03), at(q, u - tip, 0.03), at(q, top - tip, 0.03), at(p, top + tip, 0.03), BOARD, { shade: rng.range(0.6, 1) });
    }
  }
  if (state === 'curtain') {
    /* It went out with the glass, and stayed out. */
    const tint = rng.pick([0xb9a7a0, 0xa9b0a4, 0xc0b48e]);
    const [p, q] = [a + 0.1, a + 0.75];
    const swing = rng.range(0.15, 0.4);
    m.quad(at(p, lo + 0.1, 0.1), at(q, lo, 0.12), at(q, hi, deep + 0.08), at(p, hi, deep + 0.08), tint, { shade: 0.8 });
    m.quad(at(p + swing, lo - 0.75, 0.05), at(q + swing, lo - 0.9, 0.18), at(q, lo, 0.12), at(p, lo + 0.1, 0.1), tint, { shade: [0.6, 0.6, 0.95, 0.95] });
  }
  if (blown) {
    /* The edge of the floor above, and what it hung on. */
    for (let i = 0; i < 4; i += 1) {
      const s = a + rng.range(0, b - a);
      m.box({ x: at(s, 0, 0.1)[0], y: at(s, 0, 0.1)[1], z: at(s, hi - 0.6)[2], sx: 0.05, sy: 0.05, sz: 0.7, tilt: rng.range(-0.8, 0.8), turn: rng.range(0, 6) }, 0x4b3a30);
    }
  }
}

/* Which windows burnt: round one or two rooms, and up from them. */
function firesOf(b, bays, rng) {
  if (!b.burnt) return () => false;
  const seats = [];
  for (let i = rng.int(1, 2); i > 0; i -= 1) seats.push([rng.int(1, bays - 2), rng.int(1, b.storeys - 2), rng.range(1.2, 2.6)]);
  return (i, k) => seats.some(([si, sk, r]) => Math.hypot(i - si, (k - sk) * (k > sk ? 0.6 : 1.6)) < r);
}

const stateOf = (rng) => {
  const roll = rng.float();
  return roll < 0.4 ? 'whole' : roll < 0.79 ? 'broken' : roll < 0.9 ? 'boarded' : roll < 0.94 ? 'curtain' : 'whole';
};

function flatsFace(m, b, side, hex, rng) {
  const f = faceOf(b, side);
  const bays = Math.max(2, Math.round(f.length / BAY));
  const bay = f.length / bays;
  const burnt = firesOf(b, bays, rng);
  const top = PLINTH + b.storeys * FLOOR;
  const front = side[0] === (b.long === 'x' ? 'y' : 'x');
  const doorSide = front && (side[1] === '+' ? 1 : -1) === b.doors;
  /* Where the way through is, along this face. */
  const hole = b.arch && front ? f.length / 2 + (b.arch.x - b.x) * f.dx + (b.arch.y - b.y) * f.dy : null;
  const inHole = (i, k) => hole !== null && k < 2 && (i + 1) * bay > hole - ARCH.width / 2 - 0.4 && i * bay < hole + ARCH.width / 2 + 0.4;

  if (!front) {
    /* The blind end, with one row of kitchen windows in it, or none. */
    const windows = rng.chance(0.5) ? Math.floor(bays / 2) : -1;
    for (let k = 0; k < b.storeys; k += 1) {
      const [u0, u1] = [PLINTH + k * FLOOR, PLINTH + (k + 1) * FLOOR];
      for (let i = 0; i < bays; i += 1) {
        if (i === windows && k > 0) windowBay(m, f, i * bay, (i + 1) * bay, u0, u1, hex, stateOf(rng), rng, { wide: 0.9 });
        else plain(m, f, i * bay, (i + 1) * bay, u0, u1, hex, rng.range(0.94, 1.03));
      }
    }
  } else {
    for (let i = 0; i < bays; i += 1) {
      const [s0, s1] = [i * bay, (i + 1) * bay];
      for (let k = 0; k < b.storeys; k += 1) {
        const [u0, u1] = [PLINTH + k * FLOOR, PLINTH + (k + 1) * FLOOR];
        if (inHole(i, k)) continue;
        if (doorSide && k === 0 && i % 5 === 2) {
          door(m, f, s0, s1, u1, hex, rng);
          continue;
        }
        windowBay(m, f, s0, s1, u0, u1, hex, burnt(i, k) ? (rng.chance(0.2) ? 'hole' : 'burnt') : stateOf(rng), rng);
      }
    }
  }
  if (hole !== null) {
    const taken = [];
    for (let i = 0; i < bays; i += 1) if (inHole(i, 0)) taken.push(i);
    const [lo, hi] = [taken[0] * bay, (taken[taken.length - 1] + 1) * bay];
    const [a, c] = [hole - ARCH.width / 2, hole + ARCH.width / 2];
    plain(m, f, lo, a, PLINTH, PLINTH + 2 * FLOOR, hex);
    plain(m, f, c, hi, PLINTH, PLINTH + 2 * FLOOR, hex);
    plain(m, f, a, c, ARCH.height, PLINTH + 2 * FLOOR, hex, 0.9);
    plain(m, f, 0, a, -1, PLINTH, PLINTH_TONE);
    plain(m, f, c, f.length, -1, PLINTH, PLINTH_TONE);
    /* A frame of render round it. */
    for (const [p, q, r, t] of [[a - 0.35, a, 0, ARCH.height + 0.35], [c, c + 0.35, 0, ARCH.height + 0.35], [a, c, ARCH.height, ARCH.height + 0.35]]) {
      m.quad(f.point(p, r, 0.06), f.point(q, r, 0.06), f.point(q, t, 0.06), f.point(p, t, 0.06), RENDER, { shade: 1.1 });
    }
    if (side[1] === '+') {
      const deep = b.long === 'x' ? b.sy : b.sx;
      const at = (s, u, back) => f.point(s, u, -back);
      m.quad(at(a, 0, 0), at(a, 0, deep), at(a, ARCH.height, deep), at(a, ARCH.height, 0), RENDER, { shade: [0.75, 0.75, 0.45, 0.45] });
      m.quad(at(c, 0, deep), at(c, 0, 0), at(c, ARCH.height, 0), at(c, ARCH.height, deep), RENDER, { shade: [0.75, 0.75, 0.45, 0.45] });
      m.quad(at(a, ARCH.height, 0), at(a, ARCH.height, deep), at(c, ARCH.height, deep), at(c, ARCH.height, 0), RENDER, { shade: 0.42 });
    }
  } else plain(m, f, 0, f.length, -1, PLINTH, PLINTH_TONE);
  /* The edge of the roof, and snow blown against the foot of the wall. */
  m.quad(f.point(0, top - 0.02, 0.12), f.point(f.length, top - 0.02, 0.12), f.point(f.length, top + 0.36, 0.12), f.point(0, top + 0.36, 0.12), hex, { shade: 0.7 });
  m.quad(f.point(0, top - 0.02), f.point(f.length, top - 0.02), f.point(f.length, top - 0.02, 0.12), f.point(0, top - 0.02, 0.12), hex, { shade: 0.4 });
  m.quad(f.point(0, top + 0.36, 0.12), f.point(f.length, top + 0.36, 0.12), f.point(f.length, top + 0.36, -0.22), f.point(0, top + 0.36, -0.22), SNOW, { shade: 0.95 });
  m.quad(f.point(f.length, top, -0.22), f.point(0, top, -0.22), f.point(0, top + 0.36, -0.22), f.point(f.length, top + 0.36, -0.22), hex, { shade: 0.65 });
  drift(m, f, rng, hole === null ? null : [hole - ARCH.width / 2, hole + ARCH.width / 2]);
}

function drift(m, f, rng, gap = null) {
  const step = 2.1;
  let last = rng.range(0.05, 0.4);
  for (let s = 0; s < f.length - 0.1; s += step) {
    const e = Math.min(f.length, s + step);
    const next = rng.range(0.03, 0.5);
    if (!gap || e < gap[0] || s > gap[1]) {
      m.quad(f.point(s, 0, 0.3 + 1.6 * last), f.point(e, 0, 0.3 + 1.6 * next), f.point(e, next, 0.01), f.point(s, last, 0.01), SNOW, { shade: 0.9 });
    }
    last = next;
  }
}

function door(m, f, s0, s1, u1, hex, rng) {
  const mid = (s0 + s1) / 2;
  const [a, b, h] = [mid - 0.95, mid + 0.95, 2.25];
  plain(m, f, s0, a, PLINTH, u1, hex);
  plain(m, f, b, s1, PLINTH, u1, hex);
  plain(m, f, a, b, h, u1, hex);
  const at = (s, u, out) => f.point(s, u, out);
  m.quad(at(a, 0, 0.01), at(b, 0, 0.01), at(b, h, 0.01), at(a, h, 0.01), DARK);
  /* One leaf stands open. */
  m.quad(at(a, 0.05, 0.02), at(a + 0.25, 0.05, 0.85), at(a + 0.25, h - 0.05, 0.85), at(a, h - 0.05, 0.02), rng.pick([0x5b4a3a, 0x4f5a55, 0x6a4236]), { shade: 0.9 });
  const lid = at(mid, 2.62, 0.75);
  m.box({ x: lid[0], y: lid[1], z: lid[2], sx: f.side[0] === 'x' ? 1.5 : 2.9, sy: f.side[0] === 'x' ? 2.9 : 1.5, sz: 0.16 }, RENDER, { top: SNOW, bottom: true });
  const bench = at(mid + 1.9, 0, 1.6);
  m.box({ x: bench[0], y: bench[1], z: bench[2], sx: f.side[0] === 'x' ? 0.4 : 1.4, sy: f.side[0] === 'x' ? 1.4 : 0.4, sz: 0.44 }, 0x6b5a45, { top: SNOW });
}

function balcony(m, b, stack, rng) {
  const f = faceOf(b, `${b.long === 'x' ? 'y' : 'x'}${stack.face > 0 ? '+' : '-'}`);
  const s = f.length / 2 + (b.long === 'x' ? stack.s * f.dx : stack.s * f.dy);
  const paint = pick(PAINTS, b.tone * 0.999);
  const [a, c, out] = [s - stack.wide / 2, s + stack.wide / 2, stack.deep];
  for (let k = 1; k < b.storeys; k += 1) {
    const u = PLINTH + k * FLOOR;
    const at = (q, up, o) => f.point(q, u + up, o);
    const gone = rng.chance(0.08);
    m.quad(at(a, -0.14, out), at(c, -0.14, out), at(c, 0, out), at(a, 0, out), RENDER, { shade: 0.9 });
    m.quad(at(a, -0.14, 0), at(c, -0.14, 0), at(c, -0.14, out), at(a, -0.14, out), RENDER, { shade: 0.45 });
    m.quad(at(a, 0, out), at(c, 0, out), at(c, 0, 0), at(a, 0, 0), SNOW, { shade: 0.95 });
    m.quad(at(a, -0.14, 0), at(a, -0.14, out), at(a, 0, out), at(a, 0, 0), RENDER, { shade: 0.8 });
    m.quad(at(c, -0.14, out), at(c, -0.14, 0), at(c, 0, 0), at(c, 0, out), RENDER, { shade: 0.8 });
    if (gone) continue;
    const shade = rng.range(0.7, 1);
    m.quad(at(a, 0.08, out), at(c, 0.08, out), at(c, 1.02, out), at(a, 1.02, out), paint, { shade });
    m.quad(at(a, 0.08, 0), at(a, 0.08, out), at(a, 1.02, out), at(a, 1.02, 0), paint, { shade: 0.8 * shade });
    m.quad(at(c, 0.08, out), at(c, 0.08, 0), at(c, 1.02, 0), at(c, 1.02, out), paint, { shade: 0.8 * shade });
    m.quad(at(a, 1.02, out + 0.03), at(c, 1.02, out + 0.03), at(c, 1.03, out - 0.09), at(a, 1.03, out - 0.09), SNOW);
    if (rng.chance(0.28)) {
      /* Glazed in by the tenant, once. */
      for (const q of [a + 0.04, a + stack.wide / 3, c - stack.wide / 3, c - 0.04]) {
        m.quad(at(q - 0.04, 1.02, out - 0.02), at(q + 0.04, 1.02, out - 0.02), at(q + 0.04, 2.5, out - 0.02), at(q - 0.04, 2.5, out - 0.02), FRAME, { shade: 0.8 });
      }
      m.quad(at(a, 2.42, out - 0.02), at(c, 2.42, out - 0.02), at(c, 2.54, out - 0.02), at(a, 2.54, out - 0.02), FRAME, { shade: 0.8 });
    } else if (rng.chance(0.3)) {
      /* What nobody carried down five flights. */
      const thing = at(rng.range(a + 0.5, c - 0.5), 0, 0.5);
      const [w, h, tint] = rng.pick([[0.55, 1.45, 0xc9c8c2], [0.5, 1.2, 0x7a5a3e], [0.9, 0.7, 0x5c6a72], [0.12, 1.9, 0x9c4a3a]]);
      m.box({ x: thing[0], y: thing[1], z: thing[2], sx: w, sy: w, sz: h, turn: rng.range(-0.2, 0.2) }, tint, { top: SNOW });
    }
  }
}

/* The roof: felt where the wind has been, snow where it has not; the material
 * decides that, from metres on the map (ROOF and more). */
function roofField(m, b, up) {
  const [x0, x1, y0, y1, z] = [b.x - b.sx / 2, b.x + b.sx / 2, b.y - b.sy / 2, b.y + b.sy / 2, b.z + up];
  const on = (x, y) => [ROOF - m.shift + x - x0 + (b.seed % 100), y - y0];
  m.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], 0x565350, { wall: [on(x0, y0), on(x1, y0), on(x1, y1), on(x0, y1)] });
}

function roofThings(m, b, rng) {
  for (const t of b.roof ?? []) {
    const z = b.z + b.height;
    if (t.type === 'stairs') {
      m.box({ x: t.x, y: t.y, z, sx: t.sx, sy: t.sy, sz: t.up }, 0x8d877c, { top: SNOW });
      m.box({ x: t.x, y: t.y, z: z + t.up - 0.02, sx: t.sx + 0.4, sy: t.sy + 0.4, sz: 0.12 }, 0x6b6861, { top: SNOW, bottom: true });
      /* Its door, open. */
      const f = faceOf({ ...t, z }, b.long === 'x' ? 'y+' : 'x+');
      m.quad(f.point(f.length / 2 - 0.45, 0, 0.02), f.point(f.length / 2 + 0.45, 0, 0.02), f.point(f.length / 2 + 0.45, 1.95, 0.02), f.point(f.length / 2 - 0.45, 1.95, 0.02), DARK);
    } else {
      m.box({ x: t.x, y: t.y, z, sx: t.sx, sy: t.sy, sz: t.up }, 0x8b5f4b, { top: 0x2a2826 });
      m.box({ x: t.x, y: t.y, z: z + t.up + 0.12, sx: t.sx + 0.25, sy: t.sy + 0.25, sz: 0.06 }, 0x5a5854, { top: SNOW, bottom: true });
    }
  }
  /* Aerials, that still point at the capital. */
  for (let i = rng.int(1, 3); i > 0; i -= 1) {
    const [x, y] = [b.x + rng.range(-0.42, 0.42) * b.sx, b.y + rng.sign() * 0.36 * b.sy];
    const lean = rng.range(-0.15, 0.15);
    m.box({ x, y, z: b.z + b.height, sx: 0.03, sy: 0.03, sz: 2.4, tilt: lean }, 0x3c3c3a);
    for (const u of [1.7, 2, 2.3]) m.box({ x: x - lean * u, y, z: b.z + b.height + u, sx: 0.018, sy: 0.9 - 0.2 * (u - 1.7), sz: 0.018 }, 0x3c3c3a);
  }
}

/* The end that the shell took the next staircase from: four rooms wide open. */
function tornEnd(m, b, side, rng) {
  const f = faceOf(b, side);
  const rooms = 3;
  const w = f.length / rooms;
  for (let k = 0; k < b.storeys; k += 1) {
    const u = PLINTH + k * FLOOR;
    for (let i = 0; i < rooms; i += 1) {
      const [a, c, deep] = [i * w + 0.12, (i + 1) * w - 0.12, -1.1];
      const at = (s, up, out) => f.point(s, u + up, out);
      const paper = rng.pick(WALLPAPERS);
      const sag = rng.range(0, 0.25);
      m.quad(at(a, 0.2, deep), at(c, 0.2, deep), at(c, FLOOR, deep), at(a, FLOOR, deep), paper, { shade: rng.range(0.55, 0.85) });
      m.quad(at(a, 0.2, deep), at(a, FLOOR, deep), at(a, FLOOR, 0), at(a, 0.2, 0), paper, { shade: 0.5 });
      m.quad(at(c, 0.2, 0), at(c, FLOOR, 0), at(c, FLOOR, deep), at(c, 0.2, deep), paper, { shade: 0.5 });
      m.quad(at(a, 0.2, 0.2 - sag), at(c, 0.2, 0.2), at(c, 0.2, deep), at(a, 0.2, deep), rng.chance(0.5) ? SNOW : 0x6e5a48, { shade: 0.9 });
      m.quad(at(a, 0, 0.2 - sag), at(c, 0, 0.2), at(c, 0.2, 0.2), at(a, 0.2, 0.2 - sag), RENDER, { shade: 0.6 });
      m.quad(at(a, FLOOR, deep), at(c, FLOOR, deep), at(c, FLOOR, 0), at(a, FLOOR, 0), RENDER, { shade: 0.3 });
      const roll = rng.float();
      const lay = (s, up, wide, high, thick, hex) => {
        const [x, y, z] = f.point(s, u + up, deep + thick / 2);
        const across = f.side[0] === 'x';
        m.box({ x, y, z, sx: across ? thick : wide, sy: across ? wide : thick, sz: high }, hex);
      };
      if (roll < 0.35) lay(a + 0.8, 0.2, 0.85, 1.95, 0.06, 0x5d4a38);
      else if (roll < 0.6) { lay((a + c) / 2, 0.2, 1.6, 1.8, 0.45, 0x5e3f2a); lay((a + c) / 2, 2, 1.6, 0.05, 0.45, SNOW); } else if (roll < 0.75) lay((a + c) / 2, 1.3, 0.7, 0.5, 0.04, 0x3f3427);
      /* The bath stayed on the third floor. */
      if (k === 2 && i === 1) {
        const [x, y, z] = f.point((a + c) / 2, u + 0.22, -0.1);
        m.box({ x, y, z, sx: f.side[0] === 'x' ? 0.8 : 1.6, sy: f.side[0] === 'x' ? 1.6 : 0.8, sz: 0.55 }, 0xd8d8d2, { top: 0x8a8a86, bottom: true });
      }
    }
    for (let i = 0; i <= rooms; i += 1) {
      const s = Math.min(f.length - 0.12, Math.max(0.12, i * w));
      m.quad(f.point(s - 0.12, u, 0), f.point(s + 0.12, u, 0), f.point(s + 0.12, u + FLOOR, 0), f.point(s - 0.12, u + FLOOR, 0), RENDER, { shade: 0.8 });
    }
  }
  plain(m, f, 0, f.length, -1, PLINTH, PLINTH_TONE);
}

/* A heap of what a house is made of. */
function heap(m, r, lift, high, rng, hexes) {
  const n = [Math.max(4, Math.round(r.sx / 0.8)), Math.max(4, Math.round(r.sy / 0.8))];
  const p = [];
  for (let i = 0; i <= n[0]; i += 1) {
    p.push([]);
    for (let j = 0; j <= n[1]; j += 1) {
      const [a, b] = [(i / n[0]) * 2 - 1, (j / n[1]) * 2 - 1];
      const dome = Math.max(0, 1 - Math.max(a * a, b * b) ** 1.5);
      p[i].push([r.x + (a * r.sx) / 2 + rng.range(-0.3, 0.3), r.y + (b * r.sy) / 2 + rng.range(-0.3, 0.3), r.z + lift + high * dome * (0.35 + noise3(a * 3 + r.x, b * 3, 1) * 0.9 + rng.range(-0.06, 0.1))]);
    }
  }
  /* Snow in the hollows and on the lee of it, in patches a stride across. */
  const tint = (q) => (noise3(q[0] * 0.7, q[1] * 0.7, 4) + rng.range(-0.12, 0.12) > 0.47 ? SNOW : rng.pick(hexes));
  for (let i = 0; i < n[0]; i += 1) {
    for (let j = 0; j < n[1]; j += 1) {
      m.tri(p[i][j], p[i + 1][j], p[i + 1][j + 1], tint(p[i][j]), rng.range(0.7, 1));
      m.tri(p[i][j], p[i + 1][j + 1], p[i][j + 1], tint(p[i][j]), rng.range(0.7, 1));
    }
  }
  /* Slabs that came down whole, and iron. */
  for (let i = Math.round((r.sx * r.sy) / 14); i > 0; i -= 1) {
    const [x, y] = [r.x + rng.range(-0.36, 0.36) * r.sx, r.y + rng.range(-0.36, 0.36) * r.sy];
    m.box({ x, y, z: r.z + lift + high * rng.range(0.2, 0.8), sx: rng.range(1.2, 3), sy: rng.range(0.8, 1.8), sz: 0.2, turn: rng.range(0, 6), tilt: rng.range(-0.6, 0.6) }, rng.pick(hexes), { top: rng.chance(0.6) ? SNOW : RENDER, bottom: true });
    m.box({ x: x + 0.5, y, z: r.z + lift + high * 0.6, sx: 0.04, sy: 0.04, sz: rng.range(0.8, 1.8), tilt: rng.range(-0.9, 0.9), turn: rng.range(0, 6) }, 0x5a4032);
  }
}

const RUBBLE = [0x8b857a, 0x6e675e, 0x9d9484, 0x57504a, CHARRED];

function flats(m, b, rng, town) {
  const hex = pick(PANELS, b.tone);
  const across = b.long === 'x' ? 'x' : 'y';
  let torn = null;
  if (b.type === 'torn') {
    const next = town.buildings.find((o) => o.type === 'stump' && Math.hypot(o.x - b.x, o.y - b.y) < 45);
    if (next) torn = `${across}${next[across] > b[across] ? '+' : '-'}`;
  }
  for (const side of ['x+', 'x-', 'y+', 'y-']) {
    if (side === torn) tornEnd(m, b, side, rng);
    else flatsFace(m, b, side, hex, rng);
  }
  for (const stack of b.stacks ?? []) balcony(m, b, stack, rng);
  roofField(m, b, b.height);
  roofThings(m, b, rng);
}

function stump(m, b, rng) {
  const hex = pick(PANELS, b.tone);
  for (const side of ['x+', 'x-', 'y+', 'y-']) {
    const f = faceOf(b, side);
    const bays = Math.max(2, Math.round(f.length / BAY));
    const bay = f.length / bays;
    plain(m, f, 0, f.length, -1, PLINTH, PLINTH_TONE);
    for (let i = 0; i < bays; i += 1) {
      for (let k = 0; k < b.storeys; k += 1) windowBay(m, f, i * bay, (i + 1) * bay, PLINTH + k * FLOOR, PLINTH + (k + 1) * FLOOR, hex, rng.chance(0.35) ? 'hole' : 'burnt', rng);
    }
    drift(m, f, rng);
  }
  m.quad([b.x - b.sx / 2, b.y - b.sy / 2, b.z + b.height - 0.3], [b.x + b.sx / 2, b.y - b.sy / 2, b.z + b.height - 0.3], [b.x + b.sx / 2, b.y + b.sy / 2, b.z + b.height - 0.3], [b.x - b.sx / 2, b.y + b.sy / 2, b.z + b.height - 0.3], RENDER);
  heap(m, b, b.height - 0.35, 1.5, rng, RUBBLE);
}

/* The long low shop: big panes, gone. */
function shops(m, b, rng) {
  m.shift = PLASTER;
  const hex = pick([0xa39c8c, 0x8f9a97, 0xab9a80], b.tone);
  const u = b.height;
  for (const side of ['x+', 'x-', 'y+', 'y-']) {
    const f = faceOf(b, side);
    const front = side === `${b.long === 'x' ? 'y' : 'x'}${b.doors > 0 ? '+' : '-'}`;
    plain(m, f, 0, f.length, -1, 0.5, PLINTH_TONE);
    const bays = Math.max(1, Math.round(f.length / (front ? 4 : 5)));
    const w = f.length / bays;
    for (let i = 0; i < bays; i += 1) {
      if (front || (side[0] === (b.long === 'x' ? 'y' : 'x') && rng.chance(0.5))) {
        windowBay(m, f, i * w, (i + 1) * w, 0.5, 3.4, hex, rng.chance(front ? 0.7 : 0.3) ? 'broken' : 'boarded', rng, front ? { wide: w - 0.7, high: 2.3, sill: 0.2 } : { wide: 1.2, high: 0.8, sill: 1.6 });
      } else plain(m, f, i * w, (i + 1) * w, 0.5, 3.4, hex, 0.95);
    }
    plain(m, f, 0, f.length, 3.4, u + 0.25, hex);
    if (front) {
      /* The board over the door, and the pegs the name hung on. */
      const c = pick(PAINTS, (b.tone * 5.3) % 1);
      m.quad(f.point(f.length * 0.08, 3.5, 0.14), f.point(f.length * 0.92, 3.5, 0.14), f.point(f.length * 0.92, 4.4, 0.14), f.point(f.length * 0.08, 4.4, 0.14), c, { shade: 0.75 });
      m.quad(f.point(f.length * 0.08, 4.4, 0.14), f.point(f.length * 0.92, 4.4, 0.14), f.point(f.length * 0.92, 4.4, 0), f.point(f.length * 0.08, 4.4, 0), SNOW);
      const awning = f.point(f.length / 2, 3.25, 0.7);
      m.box({ x: awning[0], y: awning[1], z: awning[2], sx: f.side[0] === 'x' ? 1.4 : f.length * 0.96, sy: f.side[0] === 'x' ? f.length * 0.96 : 1.4, sz: 0.12 }, RENDER, { top: SNOW, bottom: true });
    }
    m.quad(f.point(0, u + 0.25), f.point(f.length, u + 0.25), f.point(f.length, u + 0.25, -0.25), f.point(0, u + 0.25, -0.25), SNOW);
    drift(m, f, rng);
  }
  roofField(m, b, u);
}

function garages(m, b, rng) {
  m.shift = PLASTER;
  const tints = [0x6b4a3a, 0x4d5b52, 0x59636b, 0x7a6a4c, 0x5a4b45];
  const front = b.doors !== 0 ? `${b.long === 'x' ? 'y' : 'x'}${b.doors > 0 ? '+' : '-'}` : null;
  for (const side of ['x+', 'x-', 'y+', 'y-']) {
    const f = faceOf(b, side);
    plain(m, f, 0, f.length, -1, b.height, 0x8f7a68);
    if (front === null ? f.length > 8 : side === front) {
      const n = Math.max(1, Math.floor(f.length / 3.2));
      const w = f.length / n;
      for (let i = 0; i < n; i += 1) {
        const [a, c] = [i * w + 0.3, (i + 1) * w - 0.3];
        const open = rng.chance(0.2);
        m.quad(f.point(a, 0, 0.03), f.point(c, 0, 0.03), f.point(c, 2.2, 0.03), f.point(a, 2.2, 0.03), open ? DARK : rng.pick(tints), { shade: rng.range(0.7, 1.05) });
        if (open) m.quad(f.point(a, 0.05, 0.04), f.point(a - 0.5, 0.05, 1.2), f.point(a - 0.5, 2.15, 1.2), f.point(a, 2.15, 0.04), rng.pick(tints), { shade: 0.8 });
      }
    }
    drift(m, f, rng);
  }
  roofField(m, { ...b, sx: b.sx + 0.3, sy: b.sy + 0.3 }, b.height + 0.06);
}

/* The house of culture: columns, and over them a round pale place where
 * something has been taken down. */
function hall(m, b, rng) {
  m.shift = PLASTER;
  const hex = 0xb9a67c;
  const trim = 0xc6c0b0;
  const front = `${b.doors > 0 ? 'y+' : 'y-'}`;
  for (const side of ['x+', 'x-', 'y+', 'y-']) {
    const f = faceOf(b, side);
    plain(m, f, 0, f.length, -1, 0.9, PLINTH_TONE);
    const bays = Math.max(2, Math.round(f.length / 4));
    const w = f.length / bays;
    for (let i = 0; i < bays; i += 1) {
      windowBay(m, f, i * w, (i + 1) * w, 0.9, 6.6, hex, rng.chance(0.6) ? 'broken' : rng.chance(0.5) ? 'boarded' : 'whole', rng, { wide: 1.6, high: 4, sill: 0.8 });
    }
    plain(m, f, 0, f.length, 6.6, b.height, hex);
    m.quad(f.point(0, b.height - 0.5, 0.25), f.point(f.length, b.height - 0.5, 0.25), f.point(f.length, b.height + 0.15, 0.25), f.point(0, b.height + 0.15, 0.25), trim);
    m.quad(f.point(0, b.height - 0.5), f.point(f.length, b.height - 0.5), f.point(f.length, b.height - 0.5, 0.25), f.point(0, b.height - 0.5, 0.25), trim, { shade: 0.5 });
    m.quad(f.point(0, b.height + 0.15, 0.25), f.point(f.length, b.height + 0.15, 0.25), f.point(f.length, b.height + 0.15, -0.3), f.point(0, b.height + 0.15, -0.3), SNOW);
    if (side !== front) drift(m, f, rng);
  }
  roofField(m, b, b.height);
  const f = faceOf(b, front);
  const mid = f.length / 2;
  const at = (s, up, out) => f.point(s, up, out);
  const [a, c] = [mid - 13, mid + 13];
  /* Steps, columns, the beam on them and its gable. */
  for (const [out, up] of [[4.6, 0.15], [4.2, 0.3], [3.8, 0.45]]) {
    const p = at(mid, 0, out / 2);
    m.box({ x: p[0], y: p[1], z: b.z, sx: 27, sy: out, sz: up }, 0x8f8b82, { top: rng.chance(0.5) ? SNOW : SNOW_DIRTY });
  }
  for (let i = 0; i < 6; i += 1) {
    const p = at(mid - 12 + 4.8 * i, 0, 3);
    for (let k = 0; k < 8; k += 1) {
      const [p0, p1] = [(k / 8) * Math.PI * 2, ((k + 1) / 8) * Math.PI * 2];
      const q = (g, u, r) => [p[0] + Math.cos(g) * r, p[1] + Math.sin(g) * r, b.z + u];
      m.quad(q(p0, 0.45, 0.46), q(p1, 0.45, 0.46), q(p1, 6.6, 0.38), q(p0, 6.6, 0.38), trim, { shade: rng.range(0.85, 1) });
    }
    m.box({ x: p[0], y: p[1], z: b.z + 6.3, sx: 1.05, sy: 1.05, sz: 0.3 }, trim, { bottom: true });
  }
  const beam = at(mid, 0, 1.8);
  m.box({ x: beam[0], y: beam[1], z: b.z + 6.6, sx: 26.4, sy: 3.9, sz: 0.9 }, trim, { bottom: true });
  const [g0, g1, g2] = [at(a, 7.5, 3.75), at(c, 7.5, 3.75), at(mid, 10.2, 3.75)];
  m.tri(g0, g1, g2, hex);
  const back = [at(a, 7.5, 0), at(c, 7.5, 0), at(mid, 10.2, 0)];
  m.quad(g0, g2, back[2], back[0], SNOW, { shade: 0.95 });
  m.quad(g1, back[1], back[2], g2, SNOW, { shade: 0.95 });
  m.tri(back[1], back[0], back[2], hex, 0.8);
  for (let k = 0; k < 14; k += 1) {
    const [p, q] = [(k / 14) * Math.PI * 2, ((k + 1) / 14) * Math.PI * 2];
    const on = (g) => at(mid + 0.85 * Math.cos(g), 8.65 + 0.85 * Math.sin(g), 3.79);
    m.tri(at(mid, 8.65, 3.79), on(p), on(q), 0xd9cfae);
  }
}

function fence(m, t, rng) {
  const alongX = t.sx > t.sy;
  const length = alongX ? t.sx : t.sy;
  const tint = pick([0x5f6f5b, 0x6b5d4a, 0x5a6670, 0x76695a], t.tone);
  for (let s = 0; s < length; s += 0.42) {
    if (rng.chance(0.14)) continue;
    const at = s - length / 2;
    m.box({ x: t.x + (alongX ? at : 0), y: t.y + (alongX ? 0 : at), z: t.z, sx: alongX ? 0.3 : 0.04, sy: alongX ? 0.04 : 0.3, sz: rng.range(1.15, 1.4), tilt: rng.chance(0.12) ? rng.range(-0.3, 0.3) : 0 }, tint, { shade: rng.range(0.7, 1) });
  }
}

const DRAW = {
  flats, torn: flats, stump, shops, garages, hall,
  heap: (m, b, rng) => heap(m, b, 0, b.height, rng, RUBBLE),
};

export function* townSteps(terrain) {
  const { town } = terrain;
  const out = [buildTownGround(terrain)];
  yield out[0].material.map;
  const material = wallMaterial(terrain.seed);
  for (const block of town.blocks) {
    const m = createMason();
    const mine = (b) => b.x >= block.x0 && b.x <= block.x1 && b.y >= block.y0 && b.y <= block.y1;
    for (const b of town.buildings.filter(mine)) {
      m.shift = 0;
      DRAW[b.type](m, b, createRng(terrain.seed, `wall ${b.seed}`), town);
    }
    for (const t of town.things) if (t.type === 'fence' && mine(t)) fence(m, t, createRng(terrain.seed, `fence ${t.seed}`));
    if (m.count === 0) continue;
    const origin = { x: (block.x0 + block.x1) / 2, y: (block.y0 + block.y1) / 2, z: town.z };
    const mesh = new THREE.Mesh(m.geometry(origin), material);
    simPosToThree(origin.x, origin.y, origin.z, mesh.position);
    mesh.updateMatrixWorld();
    out.push(mesh);
    yield;
  }
  out.push(...buildTownThings(town.things.filter((t) => t.type !== 'fence')));
  return out;
}
