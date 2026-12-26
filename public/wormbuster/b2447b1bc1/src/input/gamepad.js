/*
 * gamepad.js: find the radio or gamepad through the browser's Gamepad API
 * and read its raw axes. No mapping here; see mapping.js.
 *
 * A browser shows a gamepad only after the page has seen it move or a
 * button pressed, so a radio appears the first time a stick is touched.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/* The first connected device with at least four axes, or null. Polled, not
 * cached: Chrome hands out a fresh snapshot per call. */
export function findGamepad(nav = globalThis.navigator) {
  if (!nav || typeof nav.getGamepads !== 'function') return null;
  let pads;
  try {
    pads = nav.getGamepads();
  } catch {
    return null;
  }
  for (const pad of pads) {
    if (pad && pad.connected && pad.axes.length >= 4) return pad;
  }
  return null;
}

/* A short name for the screen: the id without its vendor/product tail. */
export function gamepadName(pad) {
  /* Chrome writes the USB numbers behind the name, Firefox in front of it. */
  return pad.id.replace(/\s*\((STANDARD GAMEPAD\s*)?Vendor:.*\)\s*$/i, '').replace(/^[0-9a-f]{1,4}-[0-9a-f]{1,4}-/i, '').trim() || pad.id;
}
