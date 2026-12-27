/*
 * padreader.js: what the connected radio or gamepad says about everything
 * that is not a stick, and when to believe that something has moved.
 *
 *   createPadReader({ nav, sticks }) -> {
 *     poll(now),    once a frame, now in seconds
 *     device,       { id, name, standard } or null; a new object whenever it is
 *                   another device, or the same one plugged in again
 *     steady,       false while a change may be nothing but news: the device
 *                   has just appeared, has just begun to talk, or the page has
 *                   been away. What stands somewhere then has not moved there
 *     axes, buttons how many there are
 *     axis(i)       raw value; NaN for a stick, an axis that is not there, and
 *                   one that has not been heard from yet
 *     button(i)     1 down, 0 up, NaN when there is no such button
 *     moved(i)      this axis has spoken for the first time, and it was a move
 *     silent        a radio that sends its sticks and nothing else: every other
 *                   axis has stood at its exact middle, and no button has been
 *                   down, for as long as it has been here. EdgeTX sends that for
 *                   a channel nobody has put anything on; a new model has only
 *                   the four sticks
 *   }
 *   sticks() -> the axes the sticks are on (input.stickAxes); they are never
 *   switches, and until they are known no axis is
 *
 * NOT HEARD FROM. A browser says exactly 0 for an axis until its first value
 * comes in, and a real radio's middle is 0.0005. The first report brings all
 * the axes at once and moves nobody. But where the browser hears only of
 * changes, one axis that speaks up alone, long after the others, has been
 * moved.
 *
 * Only one device counts, the one the sticks are read from (gamepad.js).
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { findGamepad, gamepadName } from './gamepad.js';

/* A device that has just appeared may still be telling its first news. */
const SETTLE = 0.3;
/* No frame for this long, a lid shut or a hidden page: nobody knows when
 * anything was moved. Seconds. */
const AWAY = 1;
/* An analog trigger is down above the one and up below the other. */
const DOWN = 0.6;
/* An unused channel is 1024 of 2047, which is 0.0005. Less than one step of a
 * trim, so nothing a hand has moved stands here for long. */
const UNUSED = 0.002;
const UP = 0.4;

export function createPadReader({ nav, sticks }) {
  let pad = null;
  let device = null;
  let index = -1;
  let heard = [];
  let down = [];
  let since = 0;
  let last = -Infinity;
  let steady = false;
  let alone = -1;
  let used = false;

  const count = () => pad?.buttons?.length ?? 0;

  function meet() {
    device = { id: pad.id, name: gamepadName(pad), standard: pad.mapping === 'standard' };
    index = pad.index;
    heard = [];
    down = [];
    used = false;
  }

  function listen(now) {
    const theirs = sticks();
    const talking = heard.includes(true);
    let news = 0;
    let which = -1;
    for (let i = 0; i < pad.axes.length; i += 1) {
      if (heard[i] || pad.axes[i] === 0) continue;
      heard[i] = true;
      if (theirs?.includes(i)) continue;
      news += 1;
      which = i;
    }
    if (theirs) for (let i = 0; i < pad.axes.length; i += 1) used ||= !theirs.includes(i) && Math.abs(pad.axes[i]) > UNUSED;
    for (let i = 0; i < count(); i += 1) {
      const b = pad.buttons[i];
      const value = typeof b === 'number' ? b : b.value || (b.pressed ? 1 : 0);
      down[i] = value > (down[i] ? UP : DOWN);
      used ||= down[i];
    }
    if (news > 1 || (!talking && heard.includes(true))) steady = false;
    else if (steady) alone = which;
  }

  return {
    get device() { return device; },
    get steady() { return steady; },
    get axes() { return pad ? pad.axes.length : 0; },
    get buttons() { return count(); },
    axis(i) {
      const theirs = sticks();
      return pad && heard[i] && i < pad.axes.length && theirs && !theirs.includes(i) ? pad.axes[i] : NaN;
    },
    button(i) {
      return i < count() ? (down[i] ? 1 : 0) : NaN;
    },
    moved: (i) => i === alone,
    get silent() { return Boolean(device) && !device.standard && steady && !used && heard.includes(true); },
    poll(now) {
      pad = findGamepad(nav);
      alone = -1;
      if (!pad) {
        device = null;
        return;
      }
      if (!device || device.id !== pad.id || index !== pad.index) {
        meet();
        since = now;
      } else if (now - last > AWAY) since = now;
      last = now;
      steady = now - since >= SETTLE;
      listen(now);
    },
  };
}
