/*
 * sim.js: load vendor/webfpv/sim.wasm and wrap the flight part of its ABI
 * (vendor/webfpv/src/native/sim_abi.h, the source of truth).
 *
 * Environment-neutral: the caller supplies the module bytes and the
 * Betaflight diff text, read from disk under Bun or fetched in the browser.
 * The solid world (boxes, roads, vehicles) is wrapped in world.js.
 *
 * Frames and units: world is right-handed, Z up, metres, SI. Body is x
 * forward, y left, z up. Sticks are roll/pitch/yaw -1..+1 (+roll right,
 * +pitch nose up, +yaw nose right) and throttle 0..1. Rates are NOT applied
 * here: they are Betaflight's, set through the diff (src/config/rates.js).
 *
 * Derived from WebFPVSimulator's tests/lib/simmod.js.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export const SIM_OK = 0;
export const SIM_ABI_VERSION = 1;
export const SIM_STEP_HZ = 1000;
export const STATE_DOUBLES = 20;

/* Offsets into the raw state block, for hot paths that skip decoding. */
export const ST = Object.freeze({
  T: 0, X: 1, Y: 2, Z: 3, VX: 4, VY: 5, VZ: 6,
  QW: 7, QX: 8, QY: 9, QZ: 10, P: 11, Q: 12, R: 13,
  RPM0: 14, VOLTS: 18, AMPS: 19,
});

const ERROR_NAMES = { 0: 'OK', '-1': 'NOT_IMPLEMENTED', '-2': 'BAD_ARG', '-3': 'BAD_STATE', '-4': 'CONFIG_PARSE' };

export function simErrorName(code) {
  return ERROR_NAMES[code] ?? `ERR_${code}`;
}

/* The module is STANDALONE_WASM: any libc shim it imports gets a no-op. */
function stubImports() {
  const fn = () => 0;
  const mod = new Proxy({}, { get: () => fn });
  return new Proxy({}, { get: () => mod });
}

const REQUIRED = [
  'sim_abi_version', 'sim_init', 'sim_reset', 'sim_input', 'sim_step', 'sim_rest',
  'sim_motor_override', 'sim_set_pose', 'sim_set_angle_mode', 'sim_set_ground',
  'sim_ground_contacts', 'sim_set_gravity', 'sim_set_air', 'sim_state_size', 'sim_state',
  'malloc', 'free',
];

/* Instantiate the module only. Most callers want createSim. */
export async function loadSim(wasmBytes) {
  const { instance } = await WebAssembly.instantiate(wasmBytes, stubImports());
  const e = instance.exports;
  if (typeof e._initialize === 'function') e._initialize();
  for (const name of REQUIRED) {
    if (typeof e[name] !== 'function') throw new Error(`sim.wasm does not export ${name}`);
  }
  if (!(e.memory instanceof WebAssembly.Memory)) throw new Error('sim.wasm does not export its memory');
  if (e.sim_abi_version() !== SIM_ABI_VERSION) {
    throw new Error(`sim.wasm ABI ${e.sim_abi_version()}, expected ${SIM_ABI_VERSION}`);
  }
  return new Sim(e);
}

/* Load, then sim_init with the given Betaflight CLI diff text. */
export async function createSim(wasmBytes, diffText) {
  const sim = await loadSim(wasmBytes);
  sim.init(diffText);
  return sim;
}

/* A fresh decoded-state object, for Sim.decode to fill. */
export function makeState() {
  return {
    t: 0,
    pos: { x: 0, y: 0, z: 0 },
    vel: { x: 0, y: 0, z: 0 },
    quat: { w: 1, x: 0, y: 0, z: 0 },
    rates: { p: 0, q: 0, r: 0 },
    rpm: [0, 0, 0, 0],
    volts: 0,
    amps: 0,
  };
}

/* Raw 20-double block to a plain object. Pure; no module call. */
export function decodeState(raw, out = makeState()) {
  out.t = raw[0];
  out.pos.x = raw[1]; out.pos.y = raw[2]; out.pos.z = raw[3];
  out.vel.x = raw[4]; out.vel.y = raw[5]; out.vel.z = raw[6];
  out.quat.w = raw[7]; out.quat.x = raw[8]; out.quat.y = raw[9]; out.quat.z = raw[10];
  out.rates.p = raw[11]; out.rates.q = raw[12]; out.rates.r = raw[13];
  out.rpm[0] = raw[14]; out.rpm[1] = raw[15]; out.rpm[2] = raw[16]; out.rpm[3] = raw[17];
  out.volts = raw[18];
  out.amps = raw[19];
  return out;
}

function check(code, what) {
  if (code !== SIM_OK) throw new Error(`${what}: ${simErrorName(code)}`);
}

export class Sim {
  constructor(exports) {
    /* Raw exports, for world.js and for anything not wrapped here. */
    this.e = exports;
    this.statePtr = exports.malloc(STATE_DOUBLES * 8);
    if (!this.statePtr) throw new Error('sim.wasm malloc failed');
    this.view = null;
    this.motorsHeld = false;
  }

  abiVersion() {
    return this.e.sim_abi_version();
  }

  /*
   * Parse a Betaflight CLI diff and reset. Modes (gravity, air, angle mode)
   * survive this; the ground plane and the motor hold do not.
   */
  init(diffText) {
    const bytes = new TextEncoder().encode(diffText);
    const ptr = this.e.malloc(bytes.length || 1);
    if (!ptr) throw new Error('sim.wasm malloc failed');
    new Uint8Array(this.e.memory.buffer, ptr, bytes.length).set(bytes);
    const code = this.e.sim_init(ptr, bytes.length);
    this.e.free(ptr);
    check(code, 'sim_init');
    this.motorsHeld = false;
  }

  /*
   * t = 0, level and at rest at the origin, motors stopped, ARMED (the
   * module has no disarmed state, see holdMotors). Clears the ground plane,
   * the motor hold and the input queue; the world's shapes, the vehicle
   * clock and the modes are kept.
   */
  reset() {
    check(this.e.sim_reset(), 'sim_reset');
    this.motorsHeld = false;
  }

  /*
   * One stick sample stamped on the SIMULATED clock, seconds since reset.
   * Timestamps must not decrease, and a sample must arrive before the step
   * its timestamp falls in. The queue is finite: feed at most one sample per
   * step. Each sample is one RC frame to Betaflight; 250 Hz is a good rate.
   */
  input(tSeconds, roll, pitch, yaw, throttle) {
    return this.e.sim_input(tSeconds, roll, pitch, yaw, throttle);
  }

  /* Advance n steps of exactly 1 ms. Batching does not change the result. */
  step(n = 1) {
    return this.e.sim_step(n);
  }

  /* The raw state block copied into a caller-owned Float64Array(20). */
  readInto(out) {
    check(this.e.sim_state(this.statePtr), 'sim_state');
    /* The view dies when wasm memory grows; rebuild only then. */
    if (this.view === null || this.view.buffer !== this.e.memory.buffer) {
      this.view = new Float64Array(this.e.memory.buffer, this.statePtr, STATE_DOUBLES);
    }
    out.set(this.view);
    return out;
  }

  /* Decoded state. Pass `out` (from makeState) to avoid allocating. */
  state(out = makeState()) {
    check(this.e.sim_state(this.statePtr), 'sim_state');
    if (this.view === null || this.view.buffer !== this.e.memory.buffer) {
      this.view = new Float64Array(this.e.memory.buffer, this.statePtr, STATE_DOUBLES);
    }
    return decodeState(this.view, out);
  }

  /*
   * Place the craft: position in metres, quaternion w x y z body to world.
   * Velocity, body rates and motor speeds are untouched unless still is
   * true, which also zeroes velocity and rates (sim_rest).
   */
  setPose(x, y, z, qw = 1, qx = 0, qy = 0, qz = 0, still = true) {
    check(this.e.sim_set_pose(x, y, z, qw, qx, qy, qz), 'sim_set_pose');
    if (still) check(this.e.sim_rest(), 'sim_rest');
  }

  /* Zero linear velocity and body rates, keeping everything else. */
  rest() {
    check(this.e.sim_rest(), 'sim_rest');
  }

  /*
   * Disarm stand-in. The module is always armed, so "disarmed" is all four
   * motors overridden to zero duty while the controller keeps running.
   */
  holdMotors(on) {
    check(this.e.sim_motor_override(-1, on ? 0 : -1), 'sim_motor_override');
    this.motorsHeld = Boolean(on);
  }

  /* Betaflight ANGLE mode (self levelling). Off is acro. Survives reset. */
  setAngleMode(on) {
    check(this.e.sim_set_angle_mode(on ? 1 : 0), 'sim_set_angle_mode');
  }

  /*
   * The single ground plane: unit normal n out of the ground and a point p
   * on it, metres. mu is Coulomb friction 0..2, e restitution 0..1. A few
   * assignments inside the module, so calling it every step is free.
   * sim_reset turns the plane off.
   */
  setGround(nx, ny, nz, px, py, pz, mu, e) {
    check(this.e.sim_set_ground(1, nx, ny, nz, px, py, pz, mu, e), 'sim_set_ground');
  }

  clearGround() {
    check(this.e.sim_set_ground(0, 0, 0, 1, 0, 0, 0, 0, 0), 'sim_set_ground');
  }

  /* Hull points touching the ground plane (or a box roof) on the last step. */
  groundContacts() {
    return this.e.sim_ground_contacts();
  }

  /* Weight scale, 0.5..2.5. Thrust and inertia unchanged. Survives reset. */
  setGravity(scale) {
    check(this.e.sim_set_gravity(scale), 'sim_set_gravity');
  }

  /* Drag scale, 0.5..2.0. Survives reset. */
  setAir(scale) {
    check(this.e.sim_set_air(scale), 'sim_set_air');
  }

  gravity() {
    return this.e.sim_gravity();
  }

  air() {
    return this.e.sim_air();
  }
}
