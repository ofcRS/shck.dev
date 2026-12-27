/*
 * effects.js: what a strike leaves in the air and on the snow.
 *
 * INTERFACE (positions and directions in the physics frame, metres)
 *
 *   createEffects(terrain?, { crowd }?) -> {    crowd: how many men a strike may
 *                             mark at once; two without it
 *     group,                  THREE.Group, for the scene
 *     blast(pos, { size, ground, clears, near }?),
 *                             flash, thrown snow and earth, smoke that hangs
 *                             for a quarter of a minute, a scorch on the
 *                             ground. size 1 is a man's warhead; ground
 *                             false: too high up to mark the snow (default:
 *                             measured, or true without a terrain).
 *                             clears: the smoke is gone within a second,
 *                             because there is something to see under it.
 *                             near: seen from beside it and not from high up:
 *                             a smaller, shorter flash and a thinner veil of
 *                             snow and smoke, or they would hide the very
 *                             thing that is looked at
 *     blood(pos, dir?, { from, after, size, stain }?),
 *                             red thrown along dir ({ x, y }), and a stain
 *                             that spreads for some seconds. It is thrown at
 *                             `from`, else at pos, and marks pos `after`
 *                             seconds later, when he has come down there.
 *                             size 1 is a man's, a third of it a limb's.
 *                             stain false: only thrown
 *     fuel(pos, { size, near }?),   a tank of fuel goes up: a ball of fire that
 *                             rises, and hardly any earth
 *     smoke(pos),             one puff off a coat that is on fire a little
 *     shot(from, to),         a muzzle flash and one tracer, on past `to`
 *     burn(pos, { size, seconds }?) -> { move(pos), stop() }
 *                             flames and black smoke from a wreck, until
 *                             stopped or for `seconds`. While it is moved the
 *                             flames lean back and the smoke stays behind
 *     setThermal(on),         flames far brighter than daylight, which is how
 *                             the thermal picture knows them for hot
 *     update(dt, camera),     every frame
 *   }
 *
 * With a terrain the stains follow the ground; without one they lie level.
 * Everything is two draw calls: the particles and the marks.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { simPosToThree } from './frame.js';
import { createParticles } from './particles.js';
import { createMarks } from './marks.js';
import { floorAt } from '../world/deck.js';

/* A light wind, so smoke leans; metres a second, Three.js frame. */
const WIND = [0.7, 0, -0.45];
/* A blast higher than this leaves no scorch. */
const SCORCH_REACH = 2.2;
/* Tracers: metres a second, and the length of the streak that is seen. */
const TRACER_SPEED = 620;
const TRACER_LENGTH = 9;
const TRACER_PAST = 45;

/* The flash, metres across and seconds: from high up, and from beside it. */
const FLASH = { far: [7, 0.09], near: [3, 0.06] };
/* How thick the snow and the smoke of a hit are for whoever is near. */
const NEAR_VEIL = 0.36;

const THERMAL_GLOW = 14;

const SNOW = [0.5, 0.52, 0.56];
const EARTH = [0.085, 0.066, 0.05];
const SOOT = [0.035, 0.034, 0.036];
const GREY = [0.23, 0.23, 0.24];
const RED = [0.2, 0.008, 0.006];
const FLAME = [1.5, 0.52, 0.1];

const at = new THREE.Vector3();
const to = new THREE.Vector3();

export function createEffects(terrain = null, { crowd = 2 } = {}) {
  const more = Math.max(0, crowd - 2);
  const group = new THREE.Group();
  const air = createParticles(900 + 45 * more);
  const marks = createMarks(terrain, 72 + 2 * more);
  group.add(marks.mesh, air.mesh);
  const fires = new Set();
  /* Stains to come: { left, pos, dir, size }. */
  const stains = [];
  /* Drawing only, nothing the hunt depends on: plain randomness will do. */
  const r = (lo, hi) => lo + (hi - lo) * Math.random();

  function ring(speed) {
    const a = r(0, Math.PI * 2);
    return [Math.cos(a) * speed, Math.sin(a) * speed];
  }

  function mark({ pos, dir: d, size }) {
    const hx = d ? d.x : 0;
    const hy = d ? d.y : 0;
    if (d) marks.add('spatter', { x: pos.x + hx * 0.9 * size, y: pos.y + hy * 0.9 * size, z: pos.z }, { radius: 1.6 * size, dir: d });
    marks.add('pool', { x: pos.x + hx * 0.2 * size, y: pos.y + hy * 0.2 * size, z: pos.z }, { radius: 0.85 * size });
  }

  return {
    group,

    blast(pos, { size = 1, ground, clears = false, near = false } = {}) {
      simPosToThree(pos.x, pos.y, pos.z, at);
      const floor = terrain ? floorAt(terrain, pos.x, pos.y) : pos.z;
      const low = ground ?? pos.z - floor < SCORCH_REACH;
      const { x, y, z } = at;
      const s = size;
      const veil = near ? NEAR_VEIL : 1;
      /* Flash: two frames of white, then a ball of fire going out. */
      const [across, life] = near ? FLASH.near : FLASH.far;
      air.emit({ kind: near ? 'flash' : 'fire', x, y: y + 0.3, z, life, size: across * s, colour: [4, 3.4, 2.4], alpha: 1 });
      for (let i = 0; i < 9; i += 1) {
        const [vx, vz] = ring(r(1, 7) * s);
        air.emit({ kind: 'fire', x, y: y + 0.3, z, vx, vy: r(0, 6), vz, drag: 6, life: r(0.16, 0.38), size: 0.8 * s, grow: r(1, 2.4) * s, colour: FLAME, alpha: 0.95, spin: r(-2, 2) });
      }
      /* Bits of ground, metal and kit, thrown hard. */
      for (let i = 0; i < 90; i += 1) {
        const [vx, vz] = ring(r(2, 15) * s);
        const dirt = low && Math.random() < 0.62;
        air.emit({ kind: 'clod', x, y: y + 0.1, z, vx, vy: r(3, 14) * Math.sqrt(s), vz, gravity: 9.8, drag: 0.35, life: r(0.6, 1.9), size: r(0.05, 0.24) * s, colour: dirt ? EARTH : low ? SNOW : SOOT, spin: r(-9, 9) });
      }
      if (low) {
        /* A skirt of snow along the ground, a column of earth over it. */
        for (let i = 0; i < (clears ? 18 : 44 * veil); i += 1) {
          const [vx, vz] = ring(r(4, 13) * s);
          air.emit({ x, y: y + 0.25, z, vx, vy: r(0.3, 2.2), vz, drag: 2.6, life: r(0.9, 2.8) * (clears ? 0.4 : veil), size: 1.1 * s, grow: r(2.4, 5) * s, colour: SNOW, alpha: r(0.15, 0.4), spin: r(-0.5, 0.5) });
        }
        for (let i = 0; i < 22; i += 1) {
          const [vx, vz] = ring(r(0.2, 2.6) * s);
          air.emit({ x, y: y + 0.2, z, vx, vy: r(3, 13) * s, vz, gravity: 5, drag: 1.5, life: r(0.9, 2.4) * (clears ? 0.4 : veil), size: 0.6 * s, grow: r(1, 2.3) * s, colour: EARTH, alpha: 0.85, spin: r(-1, 1) });
        }
      }
      /* The smoke that is still there when the second drone looks. */
      for (let i = 0; i < (clears ? 6 : 16 * veil); i += 1) {
        const [vx, vz] = ring(r(0.4, 3.4) * s);
        const k = Math.random();
        air.emit({ x, y: y + 0.5, z, vx: vx + WIND[0], vy: r(0.5, 3.2), vz: vz + WIND[2], gravity: -0.12, drag: 0.8, life: clears ? r(0.5, 1) : r(4, 13), size: 1 * s, grow: r(2, 5) * s, colour: k < 0.5 ? GREY : SOOT, alpha: r(0.2, 0.42) * (0.4 + 0.6 * veil), spin: r(-0.2, 0.2), delay: r(0, 0.12) });
      }
      if (low) marks.add('scorch', pos, { radius: 3.4 * s });
    },

    blood(pos, dir, { from = pos, after = 0, size = 1, stain: leaves = true } = {}) {
      const d = dir && Math.hypot(dir.x, dir.y) > 0.01 ? dir : null;
      simPosToThree(from.x, from.y, from.z, at);
      const hx = d ? d.x : 0;
      const hy = d ? d.y : 0;
      simPosToThree(hx, hy, 0, to);
      for (let i = 0; i < 22 * size; i += 1) {
        const [ox, oz] = ring(r(0, 1.6));
        const k = r(0.5, 5);
        air.emit({ kind: 'clod', x: at.x, y: at.y + 0.6, z: at.z, vx: to.x * k + ox, vy: r(0.5, 3.2), vz: to.z * k + oz, gravity: 9.8, life: r(0.35, 0.8), size: r(0.03, 0.09), colour: RED });
      }
      if (!leaves) return;
      const stain = { left: after, pos: { x: pos.x, y: pos.y, z: pos.z }, dir: d, size };
      if (after > 0) stains.push(stain);
      else mark(stain);
    },

    fuel(pos, { size = 1, near = false } = {}) {
      simPosToThree(pos.x, pos.y, pos.z, at);
      const { x, y, z } = at;
      const s = size;
      if (!near) air.emit({ kind: 'fire', x, y: y + 0.6, z, life: 0.08, size: 6 * s, colour: [4, 3, 1.8], alpha: 1 });
      for (let i = 0; i < 26; i += 1) {
        const [vx, vz] = ring(r(0.5, 4.5) * s);
        air.emit({ kind: 'fire', x: x + 0.15 * vx, y: y + r(0, 0.8), z: z + 0.15 * vz, vx, vy: r(2, 9) * s, vz, gravity: -1.5, drag: 2.4, life: r(0.45, 1.1), size: r(0.9, 1.7) * s, grow: r(0.6, 1.9) * s, colour: FLAME, alpha: 0.9, spin: r(-2, 2), delay: r(0, 0.1) });
      }
      for (let i = 0; i < 28; i += 1) {
        const [vx, vz] = ring(r(3, 12) * s);
        air.emit({ kind: 'clod', x, y: y + 0.4, z, vx, vy: r(4, 13), vz, gravity: 9.8, drag: 0.3, life: r(0.8, 2.2), size: r(0.05, 0.2) * s, colour: SOOT, spin: r(-9, 9) });
      }
      for (let i = 0; i < (near ? 9 : 14); i += 1) {
        const [vx, vz] = ring(r(0.3, 1.8) * s);
        air.emit({ x, y: y + 1.6, z, vx: vx + WIND[0], vy: r(2.5, 5.5), vz: vz + WIND[2], drag: 0.5, life: r(4, 9), size: 1.2 * s, grow: r(2.5, 4.5) * s, colour: SOOT, alpha: r(0.3, 0.5), spin: r(-0.3, 0.3), delay: r(0.15, 0.45) });
      }
    },

    smoke(pos) {
      simPosToThree(pos.x, pos.y, pos.z, at);
      air.emit({ x: at.x + r(-0.12, 0.12), y: at.y, z: at.z + r(-0.12, 0.12), vx: WIND[0] * 0.6, vy: r(0.5, 1.1), vz: WIND[2] * 0.6, drag: 0.3, life: r(0.9, 2), size: 0.16, grow: r(0.35, 0.7), colour: GREY, alpha: 0.42, spin: r(-0.6, 0.6) });
    },

    shot(from, target) {
      simPosToThree(from.x, from.y, from.z, at);
      simPosToThree(target.x, target.y, target.z, to);
      const far = Math.max(0.1, at.distanceTo(to));
      to.sub(at).divideScalar(far);
      const len = Math.min(TRACER_LENGTH, far * 0.6);
      air.emit({
        kind: 'streak', x: at.x, y: at.y, z: at.z, vx: to.x * TRACER_SPEED, vy: to.y * TRACER_SPEED, vz: to.z * TRACER_SPEED,
        life: (far + TRACER_PAST) / TRACER_SPEED, size: 0.035, colour: [0.9, 2.2, 0.8], alpha: 1, axis: [to.x * len, to.y * len, to.z * len],
      });
      air.emit({ kind: 'fire', x: at.x, y: at.y, z: at.z, life: 0.06, size: 0.42, colour: [3, 1.9, 0.8], alpha: 1 });
      air.emit({ x: at.x, y: at.y, z: at.z, vx: to.x * 2, vy: 0.4, vz: to.z * 2, drag: 2, life: 0.7, size: 0.12, grow: 0.5, colour: GREY, alpha: 0.25 });
    },

    burn(pos, { size = 1, seconds = Infinity } = {}) {
      const fire = { x: 0, y: 0, z: 0, size, left: seconds, owed: 0, was: null };
      const handle = {
        move(p) {
          simPosToThree(p.x, p.y, p.z, at);
          fire.x = at.x; fire.y = at.y; fire.z = at.z;
        },
        stop() { fires.delete(fire); },
      };
      handle.move(pos);
      fires.add(fire);
      return handle;
    },

    setThermal(on) { air.glow(on ? THERMAL_GLOW : 1); },

    update(dt, camera) {
      for (const f of fires) {
        f.left -= dt;
        if (f.left <= 0) { fires.delete(f); continue; }
        f.owed = Math.min(6, f.owed + dt * 24);
        /* A little of the way it has goes along with the flames. */
        f.was ??= { x: f.x, z: f.z };
        const [gx, gz] = dt > 0 ? [(0.55 * (f.x - f.was.x)) / dt, (0.55 * (f.z - f.was.z)) / dt] : [0, 0];
        f.was.x = f.x;
        f.was.z = f.z;
        while (f.owed >= 1) {
          f.owed -= 1;
          const [ox, oz] = ring(r(0, 0.75) * f.size);
          if (Math.random() < 0.62) {
            air.emit({ kind: 'fire', x: f.x + ox, y: f.y + r(-0.2, 0.3), z: f.z + oz, vx: WIND[0] * 0.5 + gx, vy: r(1.4, 3.4), vz: WIND[2] * 0.5 + gz, life: r(0.35, 0.85), size: r(0.5, 1.1) * f.size, grow: -0.3 * f.size, colour: FLAME, alpha: 0.8, spin: r(-2, 2) });
          } else {
            air.emit({ x: f.x + ox * 0.6, y: f.y + 0.8 * f.size, z: f.z + oz * 0.6, vx: WIND[0] * r(0.8, 1.8), vy: r(1.8, 3.2), vz: WIND[2] * r(0.8, 1.8), drag: 0.08, life: r(5, 10), size: 0.8 * f.size, grow: r(2.5, 5) * f.size, colour: SOOT, alpha: 0.55, spin: r(-0.4, 0.4) });
          }
        }
      }
      for (let i = stains.length - 1; i >= 0; i -= 1) {
        stains[i].left -= dt;
        if (stains[i].left <= 0) mark(stains.splice(i, 1)[0]);
      }
      air.update(dt, camera);
      marks.update(dt);
    },
  };
}
