/*
 * switchlearn.js: which control has just been moved, and to where: how a
 * switch is learnt by flipping it. Pure; switches.js feeds it every frame
 * while somebody is setting an action.
 *
 *   createLearner({ pressOnly }) -> {
 *     update(pad, now) -> binding | null,      pad from padreader.js
 *     found,      the control that is being watched, as { input, index, at }
 *                 where it stands now, or null: nothing has moved yet
 *   }
 *   now         seconds
 *   pressOnly   every button springs back, as on a gamepad, so letting go of
 *               one means nothing and nobody has to wait to find out
 *
 * It compares with how everything stood at the first update. What has moved
 * most is the control. Then it waits: back where it was within SPRING seconds
 * means that it springs back, and what counts is how far it went; standing
 * still for that long somewhere else means that it stays there. A switch that
 * goes through its middle on the way is still moving.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/* Seconds within which a momentary control is let go of. */
export const SPRING = 0.7;
/* An axis that has moved by this has been moved by somebody. Less than one
 * step of a switch with six positions, far more than a worn knob's noise. */
const MOVED = 0.3;
/* It stands still while it stays within this. */
const STILL = 0.1;
/* It is back when it is this near to where it was. */
const BACK = 0.15;

export function createLearner({ pressOnly = false } = {}) {
  let baseAxes = null;
  let baseButtons = null;
  let found = null;
  let from = 0;
  let furthest = 0;
  let leftAt = 0;
  let stillSince = 0;

  function look(pad, now) {
    let most = MOVED;
    for (let i = 0; i < baseAxes.length; i += 1) {
      const value = pad.axis(i);
      /* The first word from an axis says where it is, not that it has moved.
       * Unless it was a move: then it came from the other side. */
      if (Number.isNaN(baseAxes[i])) baseAxes[i] = pad.moved(i) ? (value < 0 ? 1 : -1) : value;
      const moved = Math.abs(value - baseAxes[i]);
      if (moved > most) {
        most = moved;
        found = { input: 'axis', index: i, at: value };
        from = baseAxes[i];
      }
    }
    for (let i = 0; i < baseButtons.length; i += 1) {
      const value = pad.button(i);
      if (pressOnly && value === 0) baseButtons[i] = 0;
      if (value !== baseButtons[i] && most < 1) {
        most = 1;
        found = { input: 'button', index: i, at: value };
        from = baseButtons[i];
      }
    }
    if (!found) return;
    furthest = found.at;
    leftAt = now;
    stillSince = now;
  }

  return {
    get found() { return found; },
    update(pad, now) {
      if (!baseAxes || !pad.steady || baseAxes.length !== pad.axes || baseButtons.length !== pad.buttons) {
        baseAxes = Array.from({ length: pad.axes }, (_, i) => pad.axis(i));
        baseButtons = Array.from({ length: pad.buttons }, (_, i) => pad.button(i));
        found = null;
        return null;
      }
      if (!found) {
        look(pad, now);
        return found?.input === 'button' && pressOnly ? { ...found, momentary: true } : null;
      }
      const value = found.input === 'axis' ? pad.axis(found.index) : pad.button(found.index);
      if (Number.isNaN(value)) {
        found = null;
        return null;
      }
      if (Math.abs(value - from) > Math.abs(furthest - from)) furthest = value;
      if (Math.abs(value - from) < BACK) {
        const sprang = now - leftAt <= SPRING;
        const binding = { ...found, at: furthest, momentary: true };
        found = null;
        /* Slowly there and back again: somebody looking for the right knob. */
        return sprang ? binding : null;
      }
      if (Math.abs(value - found.at) > STILL) {
        found.at = value;
        stillSince = now;
      }
      return now - stillSince >= SPRING ? { ...found, at: value, momentary: false } : null;
    },
  };
}
