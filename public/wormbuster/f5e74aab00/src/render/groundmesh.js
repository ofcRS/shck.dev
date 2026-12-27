/*
 * groundmesh.js: the shape of the ground as triangles.
 *
 * The drone rests on terrain.heightAt, so the drawn ground has to be that
 * surface, close enough that a parked drone or a truck neither floats nor
 * sinks. Hills need a vertex every 16 m; a trench needs one every half
 * metre. So the map is cut into 16 m cells and each cell is meshed as finely
 * as what it holds (terrain.detail.level): 1, 8, 16 or 32 squares a side.
 * Where a fine cell meets a coarser one, its edge vertices are moved onto
 * the coarser cell's straight edge, so there are no cracks.
 *
 * Beyond the map the hills fade to level ground in a straight line
 * (src/world/heights.js), which an apron of long strips matches exactly,
 * and a level ring carries on past the far plane.
 *
 *   buildGroundGeometries(terrain) -> [THREE.BufferGeometry]
 *   groundSteps(terrain)           the same ones, yielded one at a time, for
 *                                  building without holding up a frame
 *
 * Positions, normals and map uv, in the Three.js frame via frame.js.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { simPosToThree, simDirToThree } from './frame.js';
import { APRON } from '../world/heights.js';

/* Squares along a cell's side, by detail level. Each divides the next. */
const RES = [1, 8, 16, 32];
/* The map is drawn as CHUNKS x CHUNKS meshes so the ones behind the camera
 * are culled. */
const CHUNKS = 5;
/* The level ring reaches this far from the map centre; the far plane is 7 km. */
const RING = 9000;

const v = new THREE.Vector3();

/* Typed arrays being filled, and how far. */
function createWriter(vertices, indices) {
  return {
    position: new Float32Array(vertices * 3),
    normal: new Float32Array(vertices * 3),
    uv: new Float32Array(vertices * 2),
    index: new Uint32Array(indices),
    nv: 0,
    ni: 0,
  };
}

function toGeometry(w) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(w.position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(w.normal, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(w.uv, 2));
  geometry.setIndex(new THREE.BufferAttribute(w.index, 1));
  return geometry;
}

/* One vertex at physics (x, y, h) with ground slopes gx, gy. */
function vertex(w, size, x, y, h, gx, gy) {
  simPosToThree(x, y, h, v);
  const i = w.nv * 3;
  w.position[i] = v.x; w.position[i + 1] = v.y; w.position[i + 2] = v.z;
  /* Canvas rows run down, texture v runs up. */
  w.uv[w.nv * 2] = v.x / size + 0.5;
  w.uv[w.nv * 2 + 1] = 0.5 - v.z / size;
  const inv = 1 / Math.sqrt(gx * gx + gy * gy + 1);
  simDirToThree(-gx * inv, -gy * inv, inv, v);
  w.normal[i] = v.x; w.normal[i + 1] = v.y; w.normal[i + 2] = v.z;
  w.nv += 1;
}

/* Two triangles per square of an nx x ny lattice whose first vertex is
 * `base`, wound to face up. */
function lattice(w, base, nx, ny) {
  for (let iy = 0; iy < ny; iy += 1) {
    for (let ix = 0; ix < nx; ix += 1) {
      const a = base + iy * (nx + 1) + ix;
      const b = a + 1;
      const c = a + nx + 1;
      const d = c + 1;
      const { index, ni } = w;
      index[ni] = a; index[ni + 1] = b; index[ni + 2] = d;
      index[ni + 3] = a; index[ni + 4] = d; index[ni + 5] = c;
      w.ni += 6;
    }
  }
}

/* A plain rectangle of ground, nx x ny squares, heights straight from
 * heightAt. For the apron. */
function patch(w, terrain, x0, y0, x1, y1, nx, ny) {
  const base = w.nv;
  const sx = (x1 - x0) / nx;
  const sy = (y1 - y0) / ny;
  const e = 2;
  for (let iy = 0; iy <= ny; iy += 1) {
    for (let ix = 0; ix <= nx; ix += 1) {
      const x = x0 + ix * sx;
      const y = y0 + iy * sy;
      const gx = (terrain.heightAt(x + e, y) - terrain.heightAt(x - e, y)) / (2 * e);
      const gy = (terrain.heightAt(x, y + e) - terrain.heightAt(x, y - e)) / (2 * e);
      vertex(w, terrain.size, x, y, terrain.heightAt(x, y), gx, gy);
    }
  }
  lattice(w, base, nx, ny);
}

function buildApron(terrain, cells) {
  const half = terrain.size / 2;
  const a = half + APRON;
  /* [x0, y0, x1, y1, nx, ny]: four strips sharing the map's edge vertices,
   * four corners, four level slabs. */
  const parts = [
    [-a, -half, -half, half, 1, cells], [half, -half, a, half, 1, cells],
    [-half, -a, half, -half, cells, 1], [-half, half, half, a, cells, 1],
    [-a, -a, -half, -half, 8, 8], [half, -a, a, -half, 8, 8], [-a, half, -half, a, 8, 8], [half, half, a, a, 8, 8],
    [-RING, -RING, -a, RING, 1, 1], [a, -RING, RING, RING, 1, 1], [-a, -RING, a, -a, 1, 1], [-a, a, a, RING, 1, 1],
  ];
  let vertices = 0;
  let indices = 0;
  for (const p of parts) {
    vertices += (p[4] + 1) * (p[5] + 1);
    indices += p[4] * p[5] * 6;
  }
  const w = createWriter(vertices, indices);
  for (const p of parts) patch(w, terrain, ...p);
  return toGeometry(w);
}

export function buildGroundGeometries(terrain) {
  return [...groundSteps(terrain)];
}

export function* groundSteps(terrain) {
  const size = terrain.size;
  const half = size / 2;
  const cell = terrain.detail?.cell ?? 16;
  const n = Math.round(size / cell);
  const levels = terrain.detail?.level;
  const { heightAt } = terrain;
  const resAt = (cx, cy) => (levels && cx >= 0 && cy >= 0 && cx < n && cy < n ? RES[levels[cy * n + cx]] : 1);

  /* Heights of one cell's lattice plus a ring one step outside it, for the
   * slopes at its edge. */
  const side = RES[RES.length - 1] + 3;
  const g = new Float32Array(side * side);

  /* Nearly every cell is a single square, and its neighbours ask for the same
   * corners: the heights at all cell corners, one ring beyond the map. */
  const wide = n + 3;
  const corners = new Float32Array(wide * wide);
  for (let iy = 0; iy < wide; iy += 1) {
    for (let ix = 0; ix < wide; ix += 1) corners[iy * wide + ix] = heightAt(-half + (ix - 1) * cell, -half + (iy - 1) * cell);
  }

  function emitCell(w, cx, cy) {
    const res = resAt(cx, cy);
    const step = cell / res;
    const x0 = -half + cx * cell;
    const y0 = -half + cy * cell;
    const m = res + 3;
    for (let iy = -1; iy <= res + 1; iy += 1) {
      for (let ix = -1; ix <= res + 1; ix += 1) {
        g[(iy + 1) * m + ix + 1] = res === 1
          ? corners[(cy + iy + 1) * wide + cx + ix + 1]
          : heightAt(x0 + ix * step, y0 + iy * step);
      }
    }
    const at = (ix, iy) => g[(iy + 1) * m + ix + 1];
    /* How many of this cell's steps make one step of each neighbour. */
    const west = res / resAt(cx - 1, cy);
    const east = res / resAt(cx + 1, cy);
    const south = res / resAt(cx, cy - 1);
    const north = res / resAt(cx, cy + 1);
    const base = w.nv;
    for (let iy = 0; iy <= res; iy += 1) {
      for (let ix = 0; ix <= res; ix += 1) {
        let h = at(ix, iy);
        /* On an edge shared with a coarser cell: lie on its straight edge. */
        const alongY = ix === 0 ? west : ix === res ? east : 1;
        const alongX = iy === 0 ? south : iy === res ? north : 1;
        if (alongY > 1 && iy % alongY !== 0) {
          const from = iy - (iy % alongY);
          h = at(ix, from) + ((at(ix, from + alongY) - at(ix, from)) * (iy - from)) / alongY;
        } else if (alongX > 1 && ix % alongX !== 0) {
          const from = ix - (ix % alongX);
          h = at(from, iy) + ((at(from + alongX, iy) - at(from, iy)) * (ix - from)) / alongX;
        }
        const gx = (at(ix + 1, iy) - at(ix - 1, iy)) / (2 * step);
        const gy = (at(ix, iy + 1) - at(ix, iy - 1)) / (2 * step);
        vertex(w, size, x0 + ix * step, y0 + iy * step, h, gx, gy);
      }
    }
    lattice(w, base, res, res);
  }

  const per = Math.ceil(n / CHUNKS);
  for (let by = 0; by < n; by += per) {
    for (let bx = 0; bx < n; bx += per) {
      let vertices = 0;
      let indices = 0;
      for (let cy = by; cy < Math.min(n, by + per); cy += 1) {
        for (let cx = bx; cx < Math.min(n, bx + per); cx += 1) {
          const res = resAt(cx, cy);
          vertices += (res + 1) * (res + 1);
          indices += res * res * 6;
        }
      }
      const w = createWriter(vertices, indices);
      for (let cy = by; cy < Math.min(n, by + per); cy += 1) {
        for (let cx = bx; cx < Math.min(n, bx + per); cx += 1) emitCell(w, cx, cy);
      }
      yield toGeometry(w);
    }
  }
  yield buildApron(terrain, n);
}
