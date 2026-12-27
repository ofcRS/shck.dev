/*
 * calibration.js: the stick calibration procedure as a pure state machine.
 * Feed it raw axes and elapsed time; it says what to ask the player and, at
 * the end, returns a mapping (see mapping.js). No DOM: src/ui/calibrate.js
 * draws it.
 *
 * Steps:
 *   rest      sticks centred, throttle fully down, hands off: the baseline
 *   throttle  push throttle fully up     -> which axis, which way is "up"
 *   yaw       push yaw fully right
 *   pitch     push pitch fully forward   (forward is nose DOWN, the lo end)
 *   roll      push roll fully right
 *   sweep     stir both sticks through their whole range: the end points
 *   done
 *
 * Built for a radio whose throttle rests at raw -1 and does not spring
 * back: the throttle is found by its travel away from the rest pose, and
 * its range comes from the sweep, never from a centre. That also covers
 * browsers that report 0 for an axis until it first moves.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export const CAL_STEPS = Object.freeze(['rest', 'throttle', 'yaw', 'pitch', 'roll', 'sweep', 'done']);

export const CAL_PROMPTS = Object.freeze({
  rest: 'Centre both sticks, pull the throttle fully down, and hold still.',
  throttle: 'Push the THROTTLE fully up and hold it.',
  yaw: 'Push YAW fully to the right and hold it.',
  pitch: 'Push PITCH fully forward (away from you) and hold it.',
  roll: 'Push ROLL fully to the right and hold it.',
  sweep: 'Move both sticks around their full range a few times. Then centre them, throttle down, and hold still.',
  done: 'Calibration saved.',
});

/* An axis counts as pushed when it is this far from its rest value. */
const PUSH = 0.5;
/* Still means every axis moved less than this ... */
const STILL = 0.03;
/* ... for this long, seconds. */
const HOLD_REST = 1.0;
const HOLD_PUSH = 0.5;
/* The sweep ends by itself when every channel has travelled this far and
 * the sticks are back at rest. */
const SWEEP_MIN_RANGE = 1.0;
const SWEEP_MIN_RANGE_THROTTLE = 0.8;
const BACK_AT_REST = 0.15;

/* Whether pushing the stick as asked moves toward the channel's hi end. */
const PUSH_IS_HI = { throttle: true, yaw: true, pitch: false, roll: true };

export function createCalibration() {
  let last = null;
  let stillFor = 0;
  let baseline = null;
  let min = null;
  let max = null;
  const found = {};

  const cal = {
    step: 'rest',
    /* 0..1 while the current hold is filling, for a progress bar. */
    hold: 0,
    /* Raw axis index detected per channel so far, for the display. */
    found,

    get prompt() { return CAL_PROMPTS[cal.step]; },

    /* Feed the current raw axes; dt in seconds. Returns the step. */
    update(axes, dt) {
      if (cal.step === 'done' || !axes || axes.length < 4) return cal.step;
      let moved = 0;
      if (last && last.length === axes.length) {
        for (let i = 0; i < axes.length; i += 1) moved = Math.max(moved, Math.abs(axes[i] - last[i]));
      } else {
        moved = Infinity;
      }
      last = Array.from(axes);
      stillFor = moved < STILL ? stillFor + dt : 0;

      if (cal.step === 'rest') {
        cal.hold = Math.min(1, stillFor / HOLD_REST);
        if (stillFor >= HOLD_REST) {
          baseline = Array.from(axes);
          advance();
        }
      } else if (cal.step === 'sweep') {
        updateSweep(axes);
      } else {
        updatePush(axes);
      }
      return cal.step;
    },

    /* End the sweep now (a Done button), if every channel has a range. */
    confirm() {
      if (cal.step !== 'sweep') return false;
      for (const k of Object.keys(found)) {
        if (!(max[found[k].axis] - min[found[k].axis] > 0.2)) return false;
      }
      cal.step = 'done';
      return true;
    },

    /* The mapping, once step is 'done'; null before. */
    result() {
      if (cal.step !== 'done') return null;
      const mapping = { deadband: 0.01 };
      for (const k of Object.keys(found)) {
        const { axis, sign } = found[k];
        const hiIsMax = (sign > 0) === PUSH_IS_HI[k];
        mapping[k] = {
          axis,
          lo: hiIsMax ? min[axis] : max[axis],
          centre: k === 'throttle' ? (min[axis] + max[axis]) / 2 : baseline[axis],
          hi: hiIsMax ? max[axis] : min[axis],
        };
      }
      return mapping;
    },
  };

  function advance() {
    cal.step = CAL_STEPS[CAL_STEPS.indexOf(cal.step) + 1];
    cal.hold = 0;
    stillFor = 0;
    if (cal.step === 'sweep') {
      min = Array.from(baseline);
      max = Array.from(baseline);
    }
  }

  /* The unassigned axis furthest from rest, held still past PUSH. */
  function updatePush(axes) {
    const taken = new Set(Object.values(found).map((f) => f.axis));
    let best = -1;
    let bestDelta = 0;
    for (let i = 0; i < Math.min(axes.length, baseline.length); i += 1) {
      if (taken.has(i)) continue;
      const d = axes[i] - baseline[i];
      if (Math.abs(d) > Math.abs(bestDelta)) {
        best = i;
        bestDelta = d;
      }
    }
    if (best < 0 || Math.abs(bestDelta) < PUSH) {
      cal.hold = 0;
      stillFor = 0;
      return;
    }
    cal.hold = Math.min(1, stillFor / HOLD_PUSH);
    if (stillFor >= HOLD_PUSH) {
      found[cal.step] = { axis: best, sign: Math.sign(bestDelta) };
      advance();
    }
  }

  function updateSweep(axes) {
    let complete = true;
    let atRest = true;
    for (const k of Object.keys(found)) {
      const a = found[k].axis;
      min[a] = Math.min(min[a], axes[a]);
      max[a] = Math.max(max[a], axes[a]);
      const need = k === 'throttle' ? SWEEP_MIN_RANGE_THROTTLE : SWEEP_MIN_RANGE;
      if (max[a] - min[a] < need) complete = false;
      /* Rest for the throttle is its low end, wherever the sweep found it. */
      const rest = k === 'throttle' ? ((found[k].sign > 0) ? min[a] : max[a]) : baseline[a];
      if (Math.abs(axes[a] - rest) > BACK_AT_REST) atRest = false;
    }
    if (complete && atRest) {
      cal.hold = Math.min(1, stillFor / HOLD_REST);
      if (stillFor >= HOLD_REST) cal.step = 'done';
    } else {
      cal.hold = 0;
    }
  }

  return cal;
}
