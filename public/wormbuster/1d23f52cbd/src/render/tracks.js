/*
 * tracks.js: what was pressed into the snow: boot prints with the trodden
 * line they make together, wheel and track ruts, the furrow of a man
 * dragging himself. Far off it is a thread that ends at somebody.
 *
 * INTERFACE
 *
 *   createTracks(terrain, hunt) -> {
 *     group,                          THREE.Group, for the scene
 *     update(list, vehiclePoses),     every frame; people.list and
 *                                     flight.vehiclePoses (or null)
 *   }
 *
 * What was there before the hunt began is laid from each man's `trail` and
 * from the road behind each vehicle; the rest is added as they move. Two
 * draw calls: one ribbon mesh, one instanced print. Both lie on
 * terrain.heightAt and are drawn after the ground without writing depth. In
 * terrain.covered, [{ x0, x1, y0, y1 }], something lies on it and takes none.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { simPosToThree } from './frame.js';
import { overGroundMaterial } from './meshkit.js';
import { routePose } from '../targets/route.js';
import { floorOf } from '../world/deck.js';

const LIFT = 0.035;
/* Room for this many ribbon points and prints; when it is used up the snow
 * keeps what it has. */
const MAX_POINTS = 14000;
const MAX_PRINTS = 6000;
/* Metres between ribbon points: men, vehicles. */
const STEP_MAN = 0.4;
const STEP_VEHICLE = 1.4;
/* How much of the road behind a vehicle shows it has passed. */
const BEHIND = 320;
/* Half a stride, metres, and how far each foot is from the line. */
const PACE = { walk: 0.575, run: 1.13 };
const FOOT_OUT = 0.11;

/* Shaded snow, packed and wet snow, blood in it: colour and strength. Dark
 * against snow, and still a little lighter than bare black earth. */
const TRODDEN = [0.07, 0.078, 0.1, 0.62];
const RUT = [0.045, 0.045, 0.05, 0.6];
const FURROW = [0.06, 0.06, 0.075, 0.68];
const BLEEDING = [0.12, 0.009, 0.008, 0.8];

/* Each rut: its distance from the centre line and its half width. */
const RUTS = {
  moto: [[0, 0.09]],
  van: [[0.72, 0.12], [-0.72, 0.12]],
  truck: [[1.0, 0.26], [-1.0, 0.26]],
  apc: [[1.2, 0.2], [-1.2, 0.2]],
  tank: [[1.42, 0.29], [-1.42, 0.29]],
  oldtank: [[0.74, 0.14], [-0.74, 0.14]],
  shed: [[1.42, 0.29], [-1.42, 0.29]],
};

/* Repeatable unevenness, 0..1. */
const rough = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

/* A ribbon's cross-section: where each vertex is, in half widths, and
 * whether it is the trodden bottom (1), the snow kicked up beside it (2) or
 * the faded edge (0). Dark against snow and pale against bare earth, so the
 * line can be followed over both. */
const SECTION = [[1.55, 0], [1.05, 2], [0.6, 1], [-0.6, 1], [-1.05, 2], [-1.55, 0]];
const ACROSS = SECTION.length;
const KICKED = [0.5, 0.52, 0.56, 0.7];
/* A man's line is two pixels wide from where the drone searches, so it is
 * drawn wider with distance: true size to SPREAD_FROM metres, then in step
 * with the distance up to SPREAD_MOST times. That is for the drone's 110
 * degree lens (0.7 below); a longer lens sees true size from further off. */
const SPREAD_FROM = 16;
const SPREAD_MOST = 3.2;

/* One mesh holding any number of ribbons. */
function createRibbons(terrain) {
  const geometry = new THREE.BufferGeometry();
  const out = new THREE.BufferAttribute(new Float32Array(MAX_POINTS * ACROSS * 2), 2).setUsage(THREE.DynamicDrawUsage);
  const position = new THREE.BufferAttribute(new Float32Array(MAX_POINTS * ACROSS * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const colour = new THREE.BufferAttribute(new Float32Array(MAX_POINTS * ACROSS * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const index = new THREE.BufferAttribute(new Uint32Array(MAX_POINTS * (ACROSS - 1) * 6), 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setAttribute('color', colour);
  geometry.setAttribute('aOut', out);
  geometry.setIndex(index);
  geometry.setDrawRange(0, 0);
  const material = overGroundMaterial(3);
  const clamped = material.onBeforeCompile;
  material.onBeforeCompile = (shader) => {
    clamped(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aOut;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
float spread = clamp(distance(cameraPosition, position) / (${SPREAD_FROM.toFixed(1)} * projectionMatrix[1][1] / 0.7), 1.0, ${SPREAD_MOST.toFixed(1)});
transformed.xz += aOut * (spread - 1.0);`);
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  const v = new THREE.Vector3();
  const centre = new THREE.Vector3();
  let points = 0;
  let indices = 0;
  let sentPoints = 0;
  let sentIndices = 0;

  return {
    mesh,
    /* A ribbon beside the line it follows; the next point goes on its end.
     * `spreads`: it widens with distance. */
    begin(off, half, spreads = false) { return { last: -1, off, half, spreads }; },
    add(ribbon, x, y, hx, hy, look, wear) {
      if (points >= MAX_POINTS) return;
      const base = points * ACROSS;
      const { off, half } = ribbon;
      simPosToThree(x, y, 0, centre);
      for (let k = 0; k < ACROSS; k += 1) {
        const [place, part] = SECTION[k];
        /* Snow does not break along a ruler. */
        const ragged = rough(base * 1.37 + k * 5.1);
        const across = off + half * place * (0.82 + 0.36 * ragged);
        const px = x - hy * across;
        const py = y + hx * across;
        simPosToThree(px, py, terrain.heightAt(px, py) + LIFT, v);
        position.setXYZ(base + k, v.x, v.y, v.z);
        const c = part === 1 ? look : KICKED;
        colour.setXYZW(base + k, c[0], c[1], c[2], part === 0 ? 0 : part === 2 ? c[3] * (0.12 + 0.88 * rough(base * 2.11 + k * 3.7)) : c[3] * wear);
        out.setXY(base + k, ribbon.spreads ? v.x - centre.x : 0, ribbon.spreads ? v.z - centre.z : 0);
      }
      if (ribbon.last >= 0) {
        const a = ribbon.last * ACROSS;
        for (let k = 0; k + 1 < ACROSS; k += 1) {
          index.array.set([a + k, a + k + 1, base + k, base + k, a + k + 1, base + k + 1], indices);
          indices += 6;
        }
      }
      ribbon.last = points;
      points += 1;
    },
    flush() {
      if (points === sentPoints) return;
      for (const b of [position, colour, out]) {
        b.clearUpdateRanges();
        b.addUpdateRange(sentPoints * ACROSS * b.itemSize, (points - sentPoints) * ACROSS * b.itemSize);
        b.needsUpdate = true;
      }
      index.clearUpdateRanges();
      index.addUpdateRange(sentIndices, indices - sentIndices);
      index.needsUpdate = true;
      geometry.setDrawRange(0, indices);
      sentPoints = points;
      sentIndices = indices;
    },
  };
}

/* A boot-shaped hole: dark at the bottom, a lit lip on one side. */
function printGeometry() {
  const n = 16;
  const verts = [0, 0, 0];
  const colours = [0.012, 0.013, 0.018, 0.85];
  const index = [];
  const rings = [[0.72, 0.014, 0.85], [1, 0.03, 0.7], [1.35, 0.55, 0]];
  rings.forEach(([r, shade, alpha]) => {
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2;
      const toe = Math.cos(a);
      /* Narrow at the waist, wider at the ball of the foot. */
      const w = 0.066 * (1 + 0.18 * toe) * (1 - 0.16 * Math.exp(-((toe + 0.2) ** 2) * 14));
      verts.push(Math.sin(a) * w * r, 0, -toe * 0.17 * r);
      const lip = shade > 0.5 ? 0.3 * Math.max(0, Math.sin(a)) : 0;
      colours.push(shade, shade * 1.02, shade * 1.08, alpha + lip);
    }
  });
  for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n;
    index.push(0, 1 + j, 1 + i);
    for (let r = 0; r < 2; r += 1) {
      const a = 1 + r * n;
      index.push(a + i, a + j, a + n + i, a + n + i, a + j, a + n + j);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 4));
  g.setIndex(index);
  return g;
}

function createPrints(terrain) {
  const floor = floorOf(terrain);
  const mesh = new THREE.InstancedMesh(printGeometry(), overGroundMaterial(4), MAX_PRINTS);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.count = 0;
  const m = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  let sent = 0;
  return {
    mesh,
    add(x, y, hx, hy, scale) {
      if (mesh.count >= MAX_PRINTS) return;
      const e = 0.18;
      simPosToThree(x, y, floor(x, y) + LIFT, at);
      simPosToThree(x + hx * e, y + hy * e, floor(x + hx * e, y + hy * e) + LIFT, ahead).sub(at).normalize();
      simPosToThree(x + hy * e, y - hx * e, floor(x + hy * e, y - hx * e) + LIFT, side).sub(at).normalize();
      up.crossVectors(side, ahead).normalize();
      side.crossVectors(ahead, up).multiplyScalar(scale);
      ahead.multiplyScalar(-scale);
      m.makeBasis(side, up, ahead).setPosition(at);
      mesh.setMatrixAt(mesh.count, m);
      mesh.count += 1;
    },
    flush() {
      if (mesh.count === sent) return;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(sent * 16, (mesh.count - sent) * 16);
      mesh.instanceMatrix.needsUpdate = true;
      sent = mesh.count;
    },
  };
}

export function createTracks(terrain, hunt) {
  const group = new THREE.Group();
  const ribbons = createRibbons(terrain);
  const prints = createPrints(terrain);
  group.add(ribbons.mesh, prints.mesh);

  /* One walker: turns ground covered into ribbon points and prints. */
  function createWalker(id) {
    const walker = { ribbon: ribbons.begin(0, 0.3, true), x: null, y: null, footX: 0, footY: 0, foot: 1, n: id * 1000 };
    walker.go = (x, y, pose) => {
      if (walker.x === null) { walker.x = x; walker.y = y; walker.footX = x; walker.footY = y; return; }
      const far = Math.hypot(x - walker.x, y - walker.y);
      const crawls = pose === 'crawl';
      if (far > 1.2) {
        /* Driven or thrown there: no marks between. */
        walker.ribbon = ribbons.begin(0, 0.3, true);
        walker.x = x; walker.y = y; walker.footX = x; walker.footY = y;
        return;
      }
      if (far >= STEP_MAN) {
        const hx = (x - walker.x) / far;
        const hy = (y - walker.y) / far;
        walker.n += 1;
        const wear = 0.6 + 0.4 * rough(walker.n);
        const reach = crawls ? 0.36 : pose === 'run' ? 0.25 : 0.3;
        walker.ribbon.half = reach * (0.8 + 0.4 * rough(walker.n + 0.5));
        /* He bleeds more at some places than at others. */
        const bled = Math.max(0, 0.45 + 0.4 * Math.sin(walker.n * 0.9) + 0.35 * (rough(walker.n * 1.7) - 0.5));
        const look = crawls ? FURROW.map((c, i) => c + (BLEEDING[i] - c) * bled) : TRODDEN;
        ribbons.add(walker.ribbon, x, y, hx, hy, look, wear);
        walker.x = x; walker.y = y;
      }
      const pace = PACE[pose] ?? PACE.walk;
      const strode = Math.hypot(x - walker.footX, y - walker.footY);
      if (!crawls && strode >= pace) {
        const hx = (x - walker.footX) / strode;
        const hy = (y - walker.footY) / strode;
        const out = FOOT_OUT * walker.foot * (0.8 + 0.4 * rough(walker.n + 0.2));
        prints.add(x - hy * out, y + hx * out, hx, hy, 1 + 0.2 * rough(walker.n + 0.8));
        walker.foot = -walker.foot;
        walker.footX = x; walker.footY = y;
      }
    };
    return walker;
  }

  const walkers = hunt.people.map((p) => {
    const walker = createWalker(p.id);
    /* The way he came, in small steps so that every print is set. */
    const trail = p.trail || [];
    for (let i = 1; i < trail.length; i += 1) {
      const a = trail[i - 1];
      const b = trail[i];
      const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.12));
      for (let k = 0; k <= n; k += 1) walker.go(a.x + ((b.x - a.x) * k) / n, a.y + ((b.y - a.y) * k) / n, 'walk');
    }
    return walker;
  });

  /* Where something has been laid over the snow. */
  const covered = (x, y) => terrain.covered?.some((r) => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1) ?? false;

  const rollers = hunt.vehicles.map((vehicle, slot) => {
    const ruts = (RUTS[vehicle.type] ?? RUTS.truck).map(([off, half]) => ribbons.begin(off, half));
    const road = terrain.roads && terrain.roads[vehicle.road];
    const roller = { ruts, x: 0, y: 0, n: slot * 500, fresh: true };
    /* Round and round, it goes in its own ruts from the second time on. */
    let left = road?.closed ? road.length / STEP_VEHICLE : Infinity;
    roller.go = (x, y, hx, hy) => {
      if (left <= 0 || (!roller.fresh && Math.hypot(x - roller.x, y - roller.y) < STEP_VEHICLE)) return;
      left -= 1;
      if (covered(x, y)) {
        for (const rut of ruts) rut.last = -1;
        Object.assign(roller, { x, y, fresh: false });
        return;
      }
      roller.fresh = false;
      roller.x = x; roller.y = y;
      roller.n += 1;
      for (const rut of ruts) ribbons.add(rut, x, y, hx, hy, RUT, 0.65 + 0.35 * rough(roller.n + rut.off));
    };
    if (road && vehicle.startDistance !== undefined) {
      const pose = {};
      const back = road.closed ? BEHIND : Math.min(BEHIND, vehicle.startDistance);
      for (let d = back; d > 0; d -= STEP_VEHICLE) {
        routePose(road, vehicle.startDistance - d, pose);
        roller.go(pose.x, pose.y, pose.hx, pose.hy);
      }
    }
    return roller;
  });
  ribbons.flush();
  prints.flush();

  return {
    group,
    update(list, vehiclePoses) {
      list.forEach((p, i) => {
        const walker = walkers[i];
        if (!walker) return;
        if (p.vehicle !== null && p.vehicle !== undefined) { walker.x = null; return; }
        walker.go(p.x, p.y, p.pose);
      });
      if (vehiclePoses) {
        rollers.forEach((roller, i) => {
          const pose = vehiclePoses[i];
          if (pose && pose.on) roller.go(pose.x, pose.y, pose.hx, pose.hy);
        });
      }
      ribbons.flush();
      prints.flush();
    },
  };
}
