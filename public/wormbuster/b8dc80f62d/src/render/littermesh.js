/*
 * littermesh.js: what the men have put down where they start: a crate, a
 * can, a stove, a mat, cartons, bottles. Drawing only: nothing is solid and
 * nobody walks round it, so it is kept off every line a man means to walk
 * or has walked, out of holes and roads, and from under trees.
 *
 *   createLitter(terrain, hunt, seed?) -> { group }
 *         THREE.Group with one mesh, for the scene; empty for men who are
 *         driven, for a hunt with nobody in it, and when the model
 *         (assets/models/litter.glb) did not load. The same hunt on the
 *         same map always has the same litter; seed defaults to the map's
 *   placeLitter(terrain, hunt, seed?) -> [{ name, x, y, heading }]
 *         the same as plain data, physics frame, for tests
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { createRng } from '../util/rng.js';
import { segDist2 } from '../world/geometry.js';
import { navFor } from '../targets/nav.js';
import { simPosToThree, simDirToThree, simHeadingToThree } from './frame.js';
import { createClothMaterial, noise3 } from './meshkit.js';
import { model, joinPieces } from './models.js';

const THINGS = ['crate', 'jerrycan', 'stove', 'mat', 'cartons', 'bottles'];
/* Metres from where he starts; from any line walked; between two things. */
const NEAR = 2.2;
const FAR = 6.5;
const OFF_THE_LINE = 1.6;
const APART = 1.7;
/* The stove and the mat are lived round; the rest is dropped anywhere. */
const LEAST = 3;

function lineDistance(x, y, points) {
  let best = Infinity;
  for (let i = 1; i < points.length; i += 1) best = Math.min(best, segDist2(x, y, points[i - 1].x, points[i - 1].y, points[i].x, points[i].y));
  return Math.sqrt(best);
}

export function placeLitter(terrain, hunt, seed = terrain.seed) {
  const camp = hunt.people.filter((p) => p.vehicle === null);
  if (camp.length === 0) return [];
  const rng = createRng(seed, 'litter');
  const nav = navFor(terrain);
  const lines = camp.flatMap((p) => [p.path, p.trail]).filter((line) => line.length > 1);
  const left = THINGS.slice();
  const out = [];
  const count = rng.int(LEAST, THINGS.length);
  /* All of it lies to one side of the first man, as at a halt. */
  const side = rng.range(-Math.PI, Math.PI);
  for (let i = 0; i < 90 && out.length < count; i += 1) {
    const man = rng.pick(camp);
    const a = side + rng.range(-1.5, 1.5);
    const r = rng.range(NEAR, FAR);
    const x = man.x + r * Math.cos(a);
    const y = man.y + r * Math.sin(a);
    const heading = rng.range(-Math.PI, Math.PI);
    if (!nav.open(x, y, 0.9) || nav.hole(x, y) > 0 || nav.roadDistance(x, y) < 4) continue;
    if (camp.some((p) => Math.hypot(p.x - x, p.y - y) < NEAR)) continue;
    if (lines.some((line) => lineDistance(x, y, line) < OFF_THE_LINE)) continue;
    if (out.some((o) => Math.hypot(o.x - x, o.y - y) < APART)) continue;
    out.push({ name: left.splice(rng.int(0, left.length - 1), 1)[0], x, y, heading });
  }
  return out;
}

const UP = new THREE.Vector3(0, 1, 0);

export function createLitter(terrain, hunt, seed = terrain.seed) {
  const group = new THREE.Group();
  const nodes = model('litter')?.nodes;
  const things = nodes ? placeLitter(terrain, hunt, seed).filter(({ name }) => nodes[name]) : [];
  if (things.length === 0) return { group };

  simPosToThree(things[0].x, things[0].y, terrain.heightAt(things[0].x, things[0].y), group.position);
  const at = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const lie = new THREE.Quaternion();
  const turn = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const e = 0.6;
  const geometry = joinPieces(things.map(({ name, x, y, heading }) => {
    simPosToThree(x, y, terrain.heightAt(x, y), at).sub(group.position);
    simDirToThree(-(terrain.heightAt(x + e, y) - terrain.heightAt(x - e, y)) / (2 * e), -(terrain.heightAt(x, y + e) - terrain.heightAt(x, y - e)) / (2 * e), 1, normal);
    simHeadingToThree(Math.cos(heading), Math.sin(heading), turn);
    lie.setFromUnitVectors(UP, normal.normalize()).multiply(turn);
    euler.setFromQuaternion(lie, 'YXZ');
    return {
      geometry: nodes[name].geometry, at: at.toArray(), turn: [euler.x, euler.y, euler.z],
      tint: (px, py, pz, nx, ny, nz, out, material) => {
        /* The streak of snow on the blanket is too neat by half. */
        if (name === 'mat' && material === 'snow') out.set(0x6d4c38);
        out.multiplyScalar(0.85 + 0.28 * noise3(px * 21, py * 21, pz * 21));
      },
    };
  }));
  group.add(new THREE.Mesh(geometry, createClothMaterial().material));
  return { group };
}
