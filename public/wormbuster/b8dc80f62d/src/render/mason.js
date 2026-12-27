/*
 * mason.js: many flat faces in one geometry, for the walls of the town
 * (townmesh.js). Where meshkit.js bakes rounded solids, this lays quads on the
 * faces of houses, in the physics frame, thousands at a time.
 *
 *   const m = createMason();
 *   m.quad(a, b, c, d, colour, { shade, wall })   corners [x, y, z] of the
 *                      physics frame, counter-clockwise from the front. colour
 *                      a hex; shade a factor, or one for each corner; wall
 *                      [s, u] for each corner, metres along the wall and up it,
 *                      where the material draws panel joints and dirt
 *   m.tri(a, b, c, colour, shade)
 *   m.box({ x, y, z, sx, sy, sz, turn, tilt }, colour, { top, bottom, shade })   standing on
 *                      z, turned by turn round the upright and tipped by tilt
 *                      along its x; top is the colour of the upper face
 *   m.shift            added to every s of wall from here on: which kind of wall it is
 *   m.geometry(origin) -> THREE.BufferGeometry   position (from origin, already
 *                      in the Three.js frame), normal, color, aWall
 *   m.count            quads so far
 *
 *   faceOf(rect, side) -> { point(s, up, out), length }
 *       one face of a house { x, y, sx, sy, z }: side 'x+', 'x-', 'y+' or 'y-'
 *       is the way it looks. s runs from its left end to its right one seen
 *       from in front, up from the ground, out from the wall
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { simPosToThree } from './frame.js';

const OFF = [-1000, -1000];
const colour = new THREE.Color();
const v = new THREE.Vector3();

export function createMason() {
  const position = [];
  const normal = [];
  const color = [];
  const wall = [];
  const index = [];
  let count = 0;

  function face(points, hex, shade, walls) {
    const [a, b] = points;
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const last = points[points.length - 1];
    const [vx, vy, vz] = [last[0] - a[0], last[1] - a[1], last[2] - a[2]];
    let [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    colour.set(hex);
    const first = position.length / 3;
    points.forEach((p, i) => {
      position.push(p[0], p[1], p[2]);
      normal.push(nx, ny, nz);
      const k = Array.isArray(shade) ? shade[i] : shade;
      color.push(colour.r * k, colour.g * k, colour.b * k);
      const w = walls ? walls[i] : OFF;
      wall.push(walls ? w[0] + m.shift : w[0], w[1]);
    });
    index.push(first, first + 1, first + 2);
    if (points.length === 4) index.push(first, first + 2, first + 3);
    count += 1;
  }

  const m = {
    shift: 0,
    get count() {
      return count;
    },
    quad: (a, b, c, d, hex, { shade = 1, wall: walls = null } = {}) => face([a, b, c, d], hex, shade, walls),
    tri: (a, b, c, hex, shade = 1) => face([a, b, c], hex, shade, null),
    box({ x, y, z, sx, sy, sz, turn = 0, tilt = 0 }, hex, { top = hex, bottom = false, shade = 1 } = {}) {
      const [ct, st, ci, si] = [Math.cos(turn), Math.sin(turn), Math.cos(tilt), Math.sin(tilt)];
      const at = (i, j, k) => {
        const [lx, ly, lz] = [(i - 0.5) * sx, (j - 0.5) * sy, k * sz];
        const [tx, tz] = [lx * ci - lz * si, lx * si + lz * ci];
        return [x + tx * ct - ly * st, y + tx * st + ly * ct, z + tz];
      };
      m.quad(at(1, 0, 0), at(1, 1, 0), at(1, 1, 1), at(1, 0, 1), hex, { shade });
      m.quad(at(0, 1, 0), at(0, 0, 0), at(0, 0, 1), at(0, 1, 1), hex, { shade });
      m.quad(at(1, 1, 0), at(0, 1, 0), at(0, 1, 1), at(1, 1, 1), hex, { shade: 0.95 * shade });
      m.quad(at(0, 0, 0), at(1, 0, 0), at(1, 0, 1), at(0, 0, 1), hex, { shade: 0.95 * shade });
      m.quad(at(0, 0, 1), at(1, 0, 1), at(1, 1, 1), at(0, 1, 1), top, { shade });
      if (bottom) m.quad(at(0, 1, 0), at(1, 1, 0), at(1, 0, 0), at(0, 0, 0), hex, { shade: 0.6 * shade });
    },
    geometry({ x: ox, y: oy, z: oz }) {
      const turned = (list, dx, dy, dz) => {
        const out = new Float32Array(list.length);
        for (let i = 0; i < list.length; i += 3) {
          simPosToThree(list[i] - dx, list[i + 1] - dy, list[i + 2] - dz, v);
          out[i] = v.x; out[i + 1] = v.y; out[i + 2] = v.z;
        }
        return out;
      };
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(turned(position, ox, oy, oz), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(turned(normal, 0, 0, 0), 3));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(color), 3));
      g.setAttribute('aWall', new THREE.BufferAttribute(new Float32Array(wall), 2));
      g.setIndex(index);
      return g;
    },
  };
  return m;
}

export function faceOf(rect, side) {
  const n = side[1] === '+' ? 1 : -1;
  const [nx, ny] = side[0] === 'x' ? [n, 0] : [0, n];
  /* To the right, for somebody who looks at the wall. */
  const [dx, dy] = [-ny, nx];
  const length = side[0] === 'x' ? rect.sy : rect.sx;
  const half = (side[0] === 'x' ? rect.sx : rect.sy) / 2;
  return {
    length, nx, ny, dx, dy, side,
    point: (s, up, out = 0) => {
      const along = s - length / 2;
      return [rect.x + nx * (half + out) + dx * along, rect.y + ny * (half + out) + dy * along, rect.z + up];
    },
  };
}
