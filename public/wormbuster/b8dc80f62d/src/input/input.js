/*
 * input.js: the one place the game asks "where are the sticks". It merges
 * the gamepad (through its stored or default mapping) and the keyboard into
 * { roll, pitch, yaw, throttle } in the module's ranges: -1..+1 with +roll
 * right, +pitch nose up, +yaw right, and throttle 0..1.
 *
 * Whichever device moved last is the one flown: touching a stick takes
 * over from the keyboard, pressing a flight key takes over from the radio.
 * Only the sticks count: a switch is no reason to hand a bird over, and nor is
 * a radio that shows up while the keyboard is flying one. stickAxes says which
 * raw axes they are, for switches.js, which has the others.
 *
 * setAssisted(on) says what the throttle means. Off, it is a throttle. On,
 * it is a climb command: 0.5 hold, 1 climb, 0 sink. The keyboard's springs
 * back to the middle and a radio's gets a dead band there. Nothing calls it
 * yet: no flight mode reads the throttle that way (docs/design-notes.md).
 *
 * touched says whether anything has been done with the controls since the last
 * clear(), that is, with this bird: a flight key pressed or still held, or a
 * stick of the radio moved off its middle.
 *
 * A bird that starts in the air has its throttle at hover, while the radio's
 * stick lies wherever the last bird left it. So after clear({ air: true }) the
 * radio flies on hover throttle until its stick moves, and from there the stick
 * works at once, both ways: each move takes the same share of what is left to
 * that end. So the two meet by themselves, without a jump and without a stick
 * that seems dead until it has been brought to some height.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { findGamepad, gamepadName } from './gamepad.js';
import { createKeyboard, HOVER_THROTTLE } from './keyboard.js';
import { applyMapping, deadenMiddle, defaultMapping, loadMapping, saveMapping } from './mapping.js';

/* Axis travel that counts as "the pilot touched the radio". */
const TOUCH = 0.05;
/* The radio's throttle and its stick have met when they are this near. */
const MEETS = 0.005;
/* A throttle stick that has moved by this has been moved by somebody. */
const TAKEN = 0.02;
/* A stick this far off its middle is being flown. */
const OFF_CENTRE = 0.12;

/* Nobody gets a throttle from the middle to here within one frame. */
const AT_AN_END = 0.95;
const CHANNELS = ['roll', 'pitch', 'yaw', 'throttle'];

/* Merely touching window.localStorage can throw; the mapping functions put up
 * with null. */
function browserStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function createInput({ target = window, storage = browserStorage(), nav = navigator } = {}) {
  const keyboard = createKeyboard(target);
  const out = { roll: 0, pitch: 0, yaw: 0, throttle: 0 };
  const padSticks = { roll: 0, pitch: 0, yaw: 0, throttle: 0 };
  let padId = null;
  let mapping = null;
  let calibrated = false;
  /* Raw axes of the sticks, null without a device, and where each was when it
   * last counted as touched. */
  let stickAxes = null;
  const lastSticks = [0, 0, 0, 0];
  let lastPresses = 0;
  let source = 'keyboard';
  let assisted = false;
  /* The radio's throttle and its stick do not agree yet, after a start in the
   * air: null, or { stick, out }, stick null until it has been heard from. */
  let apart = null;
  let taken = false;          // that stick has been moved since
  let touched = false;
  let pressesBefore = 0;      // keyboard.presses at the last clear

  function use(next, axes) {
    mapping = next;
    stickAxes = CHANNELS.map((channel) => mapping[channel].axis);
    remember(axes);
  }

  function remember(axes) {
    for (let i = 0; i < stickAxes.length; i += 1) lastSticks[i] = axes[stickAxes[i]];
  }

  function adopt(pad) {
    padId = pad.id;
    const stored = loadMapping(storage, pad.id);
    calibrated = stored !== null;
    use(stored ?? defaultMapping(pad.mapping === 'standard'), pad.axes);
    /* Browsers show a radio when anything on it moves, a switch included. */
    if (!keyboard.down && keyboard.presses === pressesBefore) source = 'gamepad';
  }

  /* Whether somebody has moved a stick. */
  function sticksMoved(axes) {
    for (let i = 0; i < stickAxes.length; i += 1) {
      const raw = axes[stickAxes[i]];
      if (!(Math.abs(raw - lastSticks[i]) > TOUCH)) continue;
      /* The first word of a throttle that lies at an end: 0 only meant that
       * nothing had been heard from it. */
      if (CHANNELS[i] === 'throttle' && lastSticks[i] === 0 && Math.abs(raw) > AT_AN_END) {
        lastSticks[i] = raw;
        continue;
      }
      remember(axes);
      return true;
    }
    return false;
  }

  /* The throttle for this stick while they are apart. */
  function bringTogether(stick, raw) {
    if (apart.stick === null) {
      if (raw !== 0) apart.stick = stick;
      return apart.out;
    }
    const by = stick - apart.stick;
    if (!taken && Math.abs(by) < TAKEN) return apart.out;
    taken = true;
    if (by > 0) apart.out += (by * (1 - apart.out)) / (1 - apart.stick);
    else if (by < 0) apart.out += (by * apart.out) / apart.stick;
    apart.stick = stick;
    if (Math.abs(apart.out - stick) > MEETS) return apart.out;
    apart = null;
    return stick;
  }

  const input = {
    /* 'gamepad' or 'keyboard': what sample() is returning. */
    get source() { return source; },
    /* Whether the pilot has done anything with this bird yet. */
    get touched() { return touched; },
    /* { id, name, calibrated } of the connected device, or null. */
    get device() {
      const pad = findGamepad(nav);
      return pad ? { id: pad.id, name: gamepadName(pad), calibrated: pad.id === padId && calibrated } : null;
    },

    /* The raw axes the sticks are on, or null. The same array until the
     * mapping changes. */
    get stickAxes() { return stickAxes; },

    /* Raw axes of the connected device (for the calibration screen), or null. */
    rawAxes() {
      const pad = findGamepad(nav);
      return pad ? pad.axes : null;
    },

    /* Store a mapping for the connected device and use it from now on. */
    setMapping(next) {
      const pad = findGamepad(nav);
      if (!pad) return false;
      saveMapping(storage, pad.id, next);
      padId = pad.id;
      use(next, pad.axes);
      calibrated = true;
      return true;
    },

    /* Sticks now. dt is the frame time in seconds (keyboard easing only);
     * 0 while nobody is flying, or keys pressed in a menu move the throttle. */
    sample(dt) {
      const keys = keyboard.sample(dt);
      const pad = findGamepad(nav);
      if (pad) {
        if (pad.id !== padId) adopt(pad);
        if (sticksMoved(pad.axes)) source = 'gamepad';
      } else if (padId !== null) {
        padId = null;
        stickAxes = null;
        source = 'keyboard';
      }
      if (keyboard.presses !== lastPresses) {
        lastPresses = keyboard.presses;
        source = 'keyboard';
      }
      const from = source === 'gamepad' && pad ? applyMapping(pad.axes, mapping, padSticks) : keys;
      out.roll = from.roll; out.pitch = from.pitch; out.yaw = from.yaw; out.throttle = from.throttle;
      if (from === padSticks) {
        if (assisted) out.throttle = deadenMiddle(from.throttle);
        else if (apart) out.throttle = bringTogether(from.throttle, pad.axes[mapping.throttle.axis]);
        if (!apart || taken || Math.max(Math.abs(from.roll), Math.abs(from.pitch), Math.abs(from.yaw)) > OFF_CENTRE) touched = true;
      } else if (keyboard.down || keyboard.presses !== pressesBefore) touched = true;
      return out;
    },

    /* Whether the throttle is a climb command, see above. */
    setAssisted(on) {
      assisted = Boolean(on);
      keyboard.setAssisted(assisted);
    },

    /* Slow throttle and yaw keys, for the self-levelling mode. */
    setGentle(on) {
      keyboard.setGentle(on);
    },

    /* Centre the keyboard sticks, leaving its throttle where it is. */
    release() {
      keyboard.release();
    },

    /* Centre the keyboard sticks and cut its throttle, or with { air: true }
     * leave it at hover for a bird that starts flying. */
    clear(options) {
      apart = options?.air === true ? { stick: null, out: HOVER_THROTTLE } : null;
      taken = false;
      touched = false;
      pressesBefore = keyboard.presses;
      keyboard.clear(options);
    },
  };
  return input;
}
