/*
 * world.js: thin functions over the module's solid world (world.c in
 * vendor/webfpv/src/native; sim_abi.h is the contract).
 *
 * EVERYTHING HERE IS THE PHYSICS FRAME: right-handed, Z up, metres, m/s,
 * radians. No Three.js conversion; drawing code converts in
 * src/render/frame.js.
 *
 * Order of use:
 *   clearWorld(sim)                 empties shapes, roads, vehicles, clock
 *   addBox / addCapsule ...         each returns its shape index (0, 1, ...)
 *   buildWorld(sim)                 files the shapes; nothing collides before
 *   addRoad ...                     after clearWorld, any time
 *   addVehicle ...                  onto an uploaded road
 *   setMover                        a plain moving box, set again each time
 *                                   it moves
 * then, each step or frame:
 *   readVehiclePoses, readContacts, readVehicleContacts
 *
 * Limits (world.c): 49152 shapes, 16 roads, 8192 points per road as given
 * and 16384 in total after the module cuts segments to 1 m, 64 vehicle
 * slots. Boxes are axis aligned only; there is no rotated box.
 *
 * Material: e is low-speed restitution 0..1, mu is Coulomb friction 0..2.
 *
 * Derived from WebFPVSimulator's src/game/plantworld.js.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export const MAX_SHAPES = 49152;
export const MAX_ROADS = 16;
export const MAX_ROAD_POINTS = 8192;
export const VEHICLE_SLOTS = 64;
/* A road may turn at most this much at one point, in plan. */
export const ROAD_MAX_TURN_DEG = 30;

const POSE_DOUBLES = 16;
const CONTACT_DOUBLES = 12;
const MAX_CONTACTS = 96;
const REPORT_DOUBLES = 11;

/* Vehicle contact parts, readVehicleContacts' `part`. */
export const PART_HULL = 0;
export const PART_LENS = 1;
export const PART_PROP = 2;

/* One scratch block per module instance, and a view rebuilt on memory growth. */
const SCRATCH = new WeakMap();
const SCRATCH_DOUBLES = VEHICLE_SLOTS * POSE_DOUBLES + MAX_CONTACTS * CONTACT_DOUBLES + REPORT_DOUBLES;

function scratch(sim) {
  let s = SCRATCH.get(sim.e);
  if (!s) {
    const ptr = sim.e.malloc(SCRATCH_DOUBLES * 8);
    if (!ptr) throw new Error('sim.wasm malloc failed');
    s = { ptr, view: null };
    SCRATCH.set(sim.e, s);
  }
  if (s.view === null || s.view.buffer !== sim.e.memory.buffer) {
    s.view = new Float64Array(sim.e.memory.buffer, s.ptr, SCRATCH_DOUBLES);
  }
  return s;
}

/*
 * Empty the world: shapes, roads, vehicles, and the vehicle clock back to 0.
 * Also pins the module's world frame to the plant frame, so one set of
 * coordinates serves the craft, the ground plane and every shape.
 */
export function clearWorld(sim) {
  sim.e.sim_world_clear();
  const code = sim.e.sim_world_frame(0, 0, 0, 0);
  if (code !== 0) throw new Error(`sim_world_frame: ${code}`);
}

/* Axis-aligned box from min corner to max corner, metres. Returns its shape
 * index. A box top under the craft acts as ground (it can land on a roof). */
export function addBox(sim, x0, y0, z0, x1, y1, z1, e = 0.2, mu = 0.8) {
  const i = sim.e.sim_world_box(
    Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1),
    Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), e, mu,
  );
  if (i < 0) throw new Error(`sim_world_box refused: ${i}`);
  return i;
}

/* Capsule: segment a to b with radius r > 0, metres. a == b is a sphere.
 * Returns its shape index. */
export function addCapsule(sim, ax, ay, az, bx, by, bz, r, e = 0.2, mu = 0.8) {
  const i = sim.e.sim_world_capsule(ax, ay, az, bx, by, bz, r, e, mu);
  if (i < 0) throw new Error(`sim_world_capsule refused: ${i}`);
  return i;
}

/* File the shapes in the collision grid. Call once after the last add, also
 * for an empty world. Returns the shape count; throws if the grid is full. */
export function buildWorld(sim) {
  const n = sim.e.sim_world_build();
  if (n < 0) throw new Error(`sim_world_build failed: ${n}`);
  return n;
}

export function shapeCount(sim) {
  return sim.e.sim_world_count();
}

/*
 * Upload a road centre line: points are {x, y, z} at road level, metres.
 * closed joins the last point to the first (do not repeat it). Returns the
 * road index, 0 upward in upload order.
 *
 * The module refuses (this throws) a road with fewer than 2 points, a
 * segment under 1 cm in plan, or a point where the road turns more than 30
 * degrees in plan. Ease every bend over several points, a point a metre or
 * closer on a bend.
 */
export function addRoad(sim, points, closed = false) {
  const n = points.length;
  const ptr = sim.e.malloc(Math.max(1, n * 3) * 8);
  if (!ptr) throw new Error('sim.wasm malloc failed');
  try {
    const f = new Float64Array(sim.e.memory.buffer, ptr, n * 3);
    for (let i = 0; i < n; i += 1) {
      f[3 * i] = points[i].x;
      f[3 * i + 1] = points[i].y;
      f[3 * i + 2] = points[i].z;
    }
    const road = sim.e.sim_world_road(ptr, n, closed ? 1 : 0);
    if (road < 0) throw new Error(`sim_world_road refused a road of ${n} points: ${road}`);
    return road;
  } finally {
    sim.e.free(ptr);
  }
}

/* A road as the module keeps it: { points, length (m), closed }. */
export function roadInfo(sim, road) {
  const s = scratch(sim);
  const code = sim.e.sim_world_road_info(road, s.ptr);
  if (code !== 0) throw new Error(`sim_world_road_info: ${code}`);
  const f = scratch(sim).view;
  return { points: f[0], length: f[1], closed: f[2] === 1 };
}

/*
 * Put a vehicle in slot (0..63) on a road. The module drives it: its pose
 * is a pure function of the vehicle clock, so a run repeats exactly.
 *   offset     metres along the route at clock 0. An open road is driven
 *              out and back, a closed one round and round.
 *   speed      top speed, m/s, 0.1..100; it slows for bends by itself
 *   lateral    cornering acceleration limit, m/s^2, 0.1..50
 *   length, width, height   body box, metres, up to 50
 *   clearance  gap under the body, metres
 * The body stands upright on the road point under its centre; it does not
 * pitch with the slope. A vehicle is never ground: nothing lands on it.
 */
export function addVehicle(sim, slot, road, v) {
  const code = sim.e.sim_world_vehicle(
    slot, road, v.offset ?? 0, v.speed, v.lateral ?? 3, 0,
    v.length, v.width, v.height, v.clearance ?? 0, v.e ?? 0.1, v.mu ?? 0.8,
  );
  if (code !== 0) throw new Error(`sim_world_vehicle refused slot ${slot} on road ${road}: ${code}`);
}

/*
 * A solid box that is put where the caller says, in one of the same 64
 * slots: a man on foot. box is { x0, y0, z0, x1, y1, z1 }, axis aligned;
 * vx, vy its velocity, which a contact reads. It shows up in readContacts as
 * `vehicle: slot`, not in readVehicleContacts or readVehiclePoses.
 */
export function setMover(sim, slot, box, vx = 0, vy = 0, e = 0.05, mu = 0.8) {
  const code = sim.e.sim_world_mover(slot, box.x0, box.y0, box.z0, box.x1, box.y1, box.z1, vx, vy, 0, e, mu);
  if (code !== 0) throw new Error(`sim_world_mover refused slot ${slot}: ${code}`);
}

/* Empty a slot, vehicle or box. */
export function clearSlot(sim, slot) {
  sim.e.sim_world_mover(slot, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
}

/*
 * The vehicle clock in whole 1 ms steps. sim.step advances it by itself;
 * sim.reset does NOT rewind it, so set it to 0 when restarting a run.
 */
export function setVehicleClock(sim, step) {
  const code = sim.e.sim_world_clock(step);
  if (code !== 0) throw new Error(`sim_world_clock refused ${step}: ${code}`);
}

/* One pose object per slot, for readVehiclePoses to fill. */
export function makeVehiclePoses() {
  const out = [];
  for (let m = 0; m < VEHICLE_SLOTS; m += 1) {
    out.push({
      on: false,
      x: 0, y: 0, z: 0,
      hx: 1, hy: 0,
      speed: 0, distance: 0,
      vx: 0, vy: 0, vz: 0,
      yawRate: 0,
    });
  }
  return out;
}

/*
 * Every slot's pose at the module's clock, physics frame, into `out`.
 *   on           false for an empty slot (other fields stale)
 *   x, y, z      the road point under the body's centre; the body's bottom
 *                is `clearance` above it
 *   hx, hy       heading in plan, unit vector (nose direction)
 *   speed        m/s along the road      distance   metres driven
 *   vx, vy, vz   velocity, m/s           yawRate    rad/s about +z
 * Allocates nothing after the first call.
 */
export function readVehiclePoses(sim, out) {
  const s = scratch(sim);
  const n = sim.e.sim_world_vehicle_poses(s.ptr);
  if (n !== VEHICLE_SLOTS) throw new Error(`sim_world_vehicle_poses: ${n}`);
  const f = scratch(sim).view;
  for (let m = 0; m < VEHICLE_SLOTS; m += 1) {
    const o = out[m];
    const b = m * POSE_DOUBLES;
    o.on = f[b] === 1;
    if (!o.on) continue;
    o.x = f[b + 1]; o.y = f[b + 2]; o.z = f[b + 3];
    o.hx = f[b + 4]; o.hy = f[b + 5];
    o.speed = f[b + 6]; o.distance = f[b + 7];
    o.vx = f[b + 8]; o.vy = f[b + 9]; o.vz = f[b + 10];
    o.yawRate = f[b + 11];
  }
  return out;
}

export function makeContactReport() {
  return { steps: 0, closingSpeed: 0, deltaV: 0, shape: -1, vehicle: -1, nx: 0, ny: 0, nz: 0, propSteps: 0, frameSteps: 0, depth: 0, support: -1 };
}

/*
 * What the craft touched since the last call, then cleared in the module.
 * Covers boxes, capsules, vehicles and movers, NOT the ground plane (see
 * sim.groundContacts).
 *   steps         steps with any obstacle contact (0: nothing touched)
 *   closingSpeed  largest closing speed, m/s
 *   deltaV        largest CG velocity change in one step, m/s
 *   shape         shape index of that hit, or -1
 *   vehicle       vehicle or mover slot of that hit, or -1
 *   nx, ny, nz    its normal, out of the solid
 *   propSteps, frameSteps   steps with a prop / frame or lens contact
 *   depth         deepest penetration, m
 *   support       the box acting as ground now, or -1 for the ground plane
 */
export function readContacts(sim, out = makeContactReport()) {
  const s = scratch(sim);
  const base = VEHICLE_SLOTS * POSE_DOUBLES + MAX_CONTACTS * CONTACT_DOUBLES;
  sim.e.sim_world_report(s.ptr + base * 8);
  const f = scratch(sim).view;
  out.steps = f[base];
  out.closingSpeed = f[base + 1];
  out.deltaV = f[base + 2];
  const idx = f[base + 3];
  out.shape = idx >= 0 ? idx : -1;
  out.vehicle = idx <= -2 ? -2 - idx : -1;
  out.nx = f[base + 4]; out.ny = f[base + 5]; out.nz = f[base + 6];
  out.propSteps = f[base + 7];
  out.frameSteps = f[base + 8];
  out.depth = f[base + 9];
  out.support = f[base + 10];
  return out;
}

/*
 * The LAST STEP's contacts against vehicles, so read it after every step
 * that matters. Returns an array (empty when nothing touched) of
 *   slot         vehicle slot
 *   part         PART_HULL, PART_LENS or PART_PROP
 *   x, y, z      contact point, world, metres
 *   nx, ny, nz   normal from the vehicle toward the craft
 *   vx, vy, vz   the vehicle's surface velocity there, m/s
 *   depth        metres
 */
export function readVehicleContacts(sim) {
  const s = scratch(sim);
  const base = VEHICLE_SLOTS * POSE_DOUBLES;
  const all = sim.e.sim_world_vehicle_contacts(s.ptr + base * 8, MAX_CONTACTS);
  if (!(all > 0)) return NO_CONTACTS;
  const f = scratch(sim).view;
  const n = Math.min(all, MAX_CONTACTS);
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const b = base + i * CONTACT_DOUBLES;
    out.push({
      slot: f[b], part: f[b + 1],
      x: f[b + 2], y: f[b + 3], z: f[b + 4],
      nx: f[b + 5], ny: f[b + 6], nz: f[b + 7],
      vx: f[b + 8], vy: f[b + 9], vz: f[b + 10],
      depth: f[b + 11],
    });
  }
  return out;
}

const NO_CONTACTS = Object.freeze([]);
