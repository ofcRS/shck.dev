/*
 * mapping.js: raw gamepad axes to the four stick channels, and where the
 * calibrated mapping is kept. Pure maths plus an injectable storage, so it
 * runs under Bun.
 *
 * A mapping is { deadband, roll, pitch, yaw, throttle }, each channel
 *   { axis, lo, centre, hi }
 * axis is the Gamepad axes index. lo and hi are the RAW values at the two
 * ends, named by meaning, not by size: hi is roll right, nose UP, yaw
 * right, full throttle. So a reversed axis simply has hi < lo. centre is
 * the raw value at rest; throttle ignores it.
 *
 * Output ranges are the module's: roll, pitch, yaw -1..+1, throttle 0..1.
 * No rates or expo here; Betaflight applies those (src/config/rates.js).
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

const KEY = 'fpvstrike.sticks.v1:';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/* A self-centring axis to -1..+1. Each side is scaled by its own span, so
 * an off-centre stick still reaches exactly -1 and +1. */
export function normaliseCentred(raw, cal, deadband = 0) {
  const d = raw - cal.centre;
  const spanHi = cal.hi - cal.centre;
  const spanLo = cal.lo - cal.centre;
  let v = 0;
  if (d * spanHi > 0) v = d / spanHi;
  else if (d * spanLo > 0) v = -d / spanLo;
  v = clamp(v, -1, 1);
  const a = Math.abs(v);
  if (a <= deadband) return 0;
  return Math.sign(v) * (a - deadband) / (1 - deadband);
}

/* The throttle to 0..1, straight from end to end. A radio throttle does not
 * spring back and rests at an END (raw -1), so its centre means nothing. */
export function normaliseThrottle(raw, cal) {
  const span = cal.hi - cal.lo;
  if (span === 0) return 0;
  /* + 0 turns a reversed axis's -0 into 0. */
  return clamp((raw - cal.lo) / span, 0, 1) + 0;
}

/* A throttle 0..1 with a dead band about its middle, for assisted flight,
 * where the middle means hold this height. Both ends are kept, and the
 * stick leaves the band without a step. */
export function deadenMiddle(throttle, band = 0.08) {
  const d = throttle - 0.5;
  const a = Math.abs(d);
  if (a <= band) return 0.5;
  return 0.5 + (Math.sign(d) * 0.5 * (a - band)) / (0.5 - band);
}

/* axes (array of raw values) through a mapping into out. A missing axis
 * reads as centred, throttle as zero. */
export function applyMapping(axes, mapping, out) {
  const read = (ch) => (ch.axis < axes.length ? axes[ch.axis] : NaN);
  const centred = (ch) => {
    const raw = read(ch);
    return Number.isFinite(raw) ? normaliseCentred(raw, ch, mapping.deadband) : 0;
  };
  out.roll = centred(mapping.roll);
  out.pitch = centred(mapping.pitch);
  out.yaw = centred(mapping.yaw);
  const t = read(mapping.throttle);
  out.throttle = Number.isFinite(t) ? normaliseThrottle(t, mapping.throttle) : 0;
  return out;
}

/*
 * A guess for a device nobody calibrated.
 * Standard gamepad: mode 2, left stick yaw and throttle, right stick roll
 * and pitch; up on a stick is raw -1.
 * Anything else is taken for a radio in USB joystick mode with the usual
 * AETR channel order: axes 0..3 are roll, pitch, throttle, yaw, and up is +1.
 * So pitch is reversed here: pushing it away is +1, and that is nose down.
 */
export function defaultMapping(standard) {
  if (standard) {
    return {
      deadband: 0.08,
      yaw: { axis: 0, lo: -1, centre: 0, hi: 1 },
      throttle: { axis: 1, lo: 1, centre: 0, hi: -1 },
      roll: { axis: 2, lo: -1, centre: 0, hi: 1 },
      pitch: { axis: 3, lo: -1, centre: 0, hi: 1 },
    };
  }
  return {
    deadband: 0.01,
    roll: { axis: 0, lo: -1, centre: 0, hi: 1 },
    pitch: { axis: 1, lo: 1, centre: 0, hi: -1 },
    throttle: { axis: 2, lo: -1, centre: 0, hi: 1 },
    yaw: { axis: 3, lo: -1, centre: 0, hi: 1 },
  };
}

function validChannel(ch) {
  return ch && Number.isInteger(ch.axis) && ch.axis >= 0
    && [ch.lo, ch.centre, ch.hi].every(Number.isFinite) && ch.lo !== ch.hi;
}

export function validMapping(m) {
  return Boolean(m) && Number.isFinite(m.deadband)
    && ['roll', 'pitch', 'yaw', 'throttle'].every((k) => validChannel(m[k]));
}

/* Until calibrations were marked with this, a gentle stir passed for the whole
 * travel of a stick. One without the mark counts only if it is even and long. */
const MADE = 2;

function wholeTravel(m) {
  return Math.abs(m.throttle.hi - m.throttle.lo) >= 1.6
    && ['roll', 'pitch', 'yaw'].every((k) => Math.min(Math.abs(m[k].hi - m[k].centre), Math.abs(m[k].centre - m[k].lo)) >= 0.8);
}

/* The stored mapping for a gamepad id, or null. storage is localStorage or
 * anything with getItem / setItem. */
export function loadMapping(storage, id) {
  try {
    const { made, ...m } = JSON.parse(storage.getItem(KEY + id));
    return validMapping(m) && (made === MADE || wholeTravel(m)) ? m : null;
  } catch {
    return null;
  }
}

export function saveMapping(storage, id, mapping) {
  try {
    storage.setItem(KEY + id, JSON.stringify({ ...mapping, made: MADE }));
    return true;
  } catch {
    return false;
  }
}

export function forgetMapping(storage, id) {
  try {
    storage.removeItem(KEY + id);
  } catch { /* Nothing is kept there, so nothing is left. */ }
}
