/*
 * bindings.js: which control of the radio or gamepad does what, besides the
 * sticks, and where that is kept. Pure, plus an injectable storage, so it runs
 * under Bun. switches.js reads the controls, switchlearn.js finds a new one.
 *
 *   ACTIONS     the six things a control can do, most important first
 *   a binding   { input: 'axis' | 'button', index, at, momentary }
 *                 index      into the Gamepad's axes or buttons
 *                 at         where the control stands when it means it: the raw
 *                            value of an axis, 1 or 0 of a button
 *                 momentary  it springs back by itself
 *   bindings    { [action]: binding }, an action that is not set left out
 *
 * How it arrives: EdgeTX in Classic mode sends channels 1 to 8 as axes and 9
 * to 32 as buttons 1 to 24, so a switch may be either. One with three positions
 * is an axis at about -1, 0 and +1.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export const ACTIONS = Object.freeze(['detonate', 'thermal', 'night', 'prisoner', 'go', 'giveup']);

const KEY = 'fpvstrike.switches.v1:';
/* Two positions of one axis nearer than this are the same one. A switch with
 * six positions has them 0.4 apart. */
const SAME = 0.3;

/* What a gamepad with the browser's own `standard` layout does before anybody
 * has set anything: A, X, Y, B, Start, Back. */
const STANDARD = Object.freeze({ detonate: 0, thermal: 2, night: 3, prisoner: 1, go: 9, giveup: 8 });

const press = (index) => ({ input: 'button', index, at: 1, momentary: true });

/* A radio has none: nobody can guess what its channels carry. */
export function defaultBindings(standard) {
  return standard ? Object.fromEntries(ACTIONS.map((action) => [action, press(STANDARD[action])])) : {};
}

export function validBinding(b) {
  return Boolean(b) && Number.isInteger(b.index) && b.index >= 0 && typeof b.momentary === 'boolean'
    && (b.input === 'axis' ? Number.isFinite(b.at) && Math.abs(b.at) <= 1.5 : b.input === 'button' && (b.at === 0 || b.at === 1));
}

/* The same control in the same place: only one action can have it. */
export function samePlace(a, b) {
  return a.input === b.input && a.index === b.index && Math.abs(a.at - b.at) < SAME;
}

/* Whatever was stored, as bindings that can be used together, or null. */
export function sanitizeBindings(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  for (const action of ACTIONS) {
    const b = Object.hasOwn(raw, action) ? raw[action] : null;
    if (!validBinding(b) || Object.values(out).some((other) => samePlace(other, b))) continue;
    out[action] = { input: b.input, index: b.index, at: b.at, momentary: b.momentary };
  }
  return out;
}

/* The stored bindings of a device id, or null when it has none. */
export function loadBindings(storage, id) {
  try {
    return sanitizeBindings(JSON.parse(storage.getItem(KEY + id)));
  } catch {
    return null;
  }
}

export function saveBindings(storage, id, bindings) {
  try {
    storage.setItem(KEY + id, JSON.stringify(bindings));
    return true;
  } catch {
    return false;
  }
}
