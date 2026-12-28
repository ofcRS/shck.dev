/*
 * keyboard.js: fly without a radio. Keys become stick positions that ease
 * in and out, because a key is all or nothing and a stick is not.
 *
 *   W / S         throttle up / down (it stays where you leave it)
 *   X             throttle to zero
 *   A / D         yaw left / right
 *   Arrow Up/Down pitch forward (nose down) / back
 *   Arrow L/R     roll left / right
 *
 * In assisted flight W and S are held commands instead: throttle 1 is climb,
 * 0 is sink, and it springs back to 0.5, which means hold this height. The
 * other keys use the whole stick there and ease faster.
 *
 * setGentle(true) makes the throttle and yaw keys slow, for the self-levelling
 * mode: there a tap should nudge the height or the nose, not throw the bird
 * at the clouds or turn it round.
 *
 * A key that is down stays down through a pause, a lost bird and the next one:
 * only letting it go, or the window losing the keyboard, ends it. While dt is
 * 0 nobody is flying, and no key moves anything. A key pressed and let go
 * between two samples counts as down for the next one, so a slow frame does not
 * swallow a tap.
 *
 * stepKeyboard and stepAssisted are pure; createKeyboard binds them to key
 * events.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/* Full key deflection as a fraction of the stick: acro on keys at full
 * rate is unflyable. */
export const DEFLECT = 0.55;
/* Stick units per second toward the key's target, and back to centre. */
const EASE = 5.0;
/* Throttle travel per second while W or S is held. */
const THROTTLE_RATE = 0.55;
/* The gentle keys: throttle travel per second, and how far the yaw goes. */
export const GENTLE = Object.freeze({ throttleRate: 0.18, yaw: 0.3 });
const PLAIN = Object.freeze({ throttleRate: THROTTLE_RATE, yaw: DEFLECT });

/* Assisted flight: stick units per second, and where the throttle rests. */
const ASSISTED_EASE = 8.0;
export const THROTTLE_CENTRE = 0.5;
/* What a drone taken over in the air is handed: the throttle at which it
 * neither climbs nor sinks with the sticks centred, once its motors have
 * caught (tests/input.test.js holds it to that). */
export const HOVER_THROTTLE = 0.347;

export const FLIGHT_KEYS = Object.freeze(['KeyW', 'KeyS', 'KeyX', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

function ease(v, target, dt, rate = EASE) {
  const d = target - v;
  const max = rate * dt;
  return Math.abs(d) <= max ? target : v + Math.sign(d) * max;
}

/* Advance sticks {roll, pitch, yaw, throttle} by dt seconds given the set
 * of held key codes. Mutates and returns sticks. */
export function stepKeyboard(sticks, held, dt, { throttleRate, yaw } = PLAIN) {
  if (!(dt > 0)) return sticks;
  const axis = (neg, pos, most = DEFLECT) => (held.has(pos) ? most : 0) - (held.has(neg) ? most : 0);
  sticks.roll = ease(sticks.roll, axis('ArrowLeft', 'ArrowRight'), dt);
  sticks.pitch = ease(sticks.pitch, axis('ArrowUp', 'ArrowDown'), dt);
  sticks.yaw = ease(sticks.yaw, axis('KeyA', 'KeyD', yaw), dt);
  let t = sticks.throttle;
  if (held.has('KeyW')) t += throttleRate * dt;
  if (held.has('KeyS')) t -= throttleRate * dt;
  if (held.has('KeyX')) t = 0;
  sticks.throttle = Math.min(1, Math.max(0, t));
  return sticks;
}

/* The same for assisted flight, where the throttle springs to its middle. */
export function stepAssisted(sticks, held, dt) {
  const axis = (neg, pos) => (held.has(pos) ? 1 : 0) - (held.has(neg) ? 1 : 0);
  sticks.roll = ease(sticks.roll, axis('ArrowLeft', 'ArrowRight'), dt, ASSISTED_EASE);
  sticks.pitch = ease(sticks.pitch, axis('ArrowUp', 'ArrowDown'), dt, ASSISTED_EASE);
  sticks.yaw = ease(sticks.yaw, axis('KeyA', 'KeyD'), dt, ASSISTED_EASE);
  const climb = THROTTLE_CENTRE + 0.5 * axis('KeyS', 'KeyW');
  sticks.throttle = ease(sticks.throttle, climb, dt, ASSISTED_EASE / 2);
  return sticks;
}

/* target: something with addEventListener (window). */
export function createKeyboard(target) {
  const held = new Set();
  /* Pressed since the last sample, whether still down or not. */
  const tapped = new Set();
  const sticks = { roll: 0, pitch: 0, yaw: 0, throttle: 0 };
  let assisted = false;
  let gentle = false;
  const kb = {
    /* Bumped on every flight key press, so input.js can see keyboard use. */
    presses: 0,
    /* Whether a flight key is down now. */
    get down() { return held.size > 0; },
    sample(dt) {
      const down = tapped.size > 0 ? new Set([...held, ...tapped]) : held;
      tapped.clear();
      if (assisted) return stepAssisted(sticks, down, dt);
      return stepKeyboard(sticks, down, dt, gentle ? GENTLE : PLAIN);
    },
    setGentle(on) {
      gentle = Boolean(on);
    },
    /* Which of the two the keys mean. The throttle is moved to where the new
     * meaning keeps the bird about where it is. */
    setAssisted(on) {
      if (assisted === Boolean(on)) return;
      assisted = Boolean(on);
      sticks.throttle = assisted ? THROTTLE_CENTRE : HOVER_THROTTLE;
    },
    /* Whoever flew until now had the throttle there. */
    take(throttle) {
      if (!assisted) sticks.throttle = throttle;
    },
    /* Centre the sticks. The throttle stays where it was left, so a bird
     * paused in the air is still in the air after. In assisted flight it is
     * centred too. A key still held takes hold again with the next sample:
     * the keyboard will not say a second time that it is down. */
    release() {
      tapped.clear();
      sticks.roll = 0; sticks.pitch = 0; sticks.yaw = 0;
      if (assisted) sticks.throttle = THROTTLE_CENTRE;
    },
    /* The same, and the throttle cut: for a bird that is parked. With air
     * the next bird starts flying, so the throttle is left at hover. */
    clear({ air = false } = {}) {
      kb.release();
      if (!assisted) sticks.throttle = air ? HOVER_THROTTLE : 0;
    },
  };
  target.addEventListener('keydown', (ev) => {
    if (!FLIGHT_KEYS.includes(ev.code) || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    ev.preventDefault();
    if (!held.has(ev.code)) kb.presses += 1;
    held.add(ev.code);
    tapped.add(ev.code);
  });
  target.addEventListener('keyup', (ev) => held.delete(ev.code));
  target.addEventListener('blur', () => { held.clear(); tapped.clear(); });
  return kb;
}
