/*
 * settings.js: the player's choices, kept in localStorage: how the picture
 * looks and sounds, how the drone flies, who helps, and how fast it goes.
 *
 *   createSettings(storage?) -> {
 *     values,              { videoLook, letterbox, cameraTiltDeg, sound,
 *                            vibration, deathFrame, limbs, flight, help, pace, lang }
 *     set(patch),          change some, store, tell the subscribers
 *     subscribe(fn),       fn(values) now and after every change
 *     radio(calibrated),   whether what flies is a calibrated radio. A
 *                          player who has never chosen a flight mode gets
 *                          'acro' with one and 'angle' without
 *   }
 *   nextOf(FLIGHTS, 'angle') -> 'acro'     the next in a list, round and round
 *
 * lang is one of LANGS (src/i18n/index.js). Whoever has never chosen gets the
 * browser's. It is set here, before any subscriber hears of it: nobody else
 * calls setLang.
 *
 * flight, help and pace are three separate things, and none of them is
 * called easy. 'acro', 'off' and 'real' together are the game without any
 * of it.
 *
 * Storage may be missing, full or forbidden (private windows, file: pages):
 * every access is guarded and the game then runs on the defaults, keeping
 * changes for the session only.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { CAMERA_TILT_DEG } from '../config/flight.js';
import { LANGS, browserLang, setLang } from '../i18n/index.js';

const KEY = 'fpvstrike.picture.v1';

export const TILT_MIN_DEG = 0;
export const TILT_MAX_DEG = 60;
export const TILT_STEP_DEG = 5;

export const DEFAULTS = Object.freeze({
  /* The analog video look; off is a clean full-resolution picture. */
  videoLook: true,
  /* Show the analog picture as a centred 4:3 frame, as the goggles do,
   * instead of filling the window. */
  letterbox: true,
  cameraTiltDeg: CAMERA_TILT_DEG,
  sound: true,
  /* A hit is felt, where a phone can do that. */
  vibration: true,
  /* The last picture of a man who is hit stands still for a moment. */
  deathFrame: true,
  /* A direct hit takes some off. */
  limbs: true,
  flight: 'angle',
  help: 'auto',
  pace: 'quick',
  lang: 'en',
});

/* What each may be, in the order the screens and the M key offer them. The
 * design has a third flight mode, 'assisted', and the screens have the words
 * for it, but the flight has not got it: see docs/design-notes.md. */
export const FLIGHTS = Object.freeze(['angle', 'acro']);
export const HELPS = Object.freeze(['auto', 'always', 'off']);
export const PACES = Object.freeze(['quick', 'real']);

export const nextOf = (list, value) => list[(list.indexOf(value) + 1) % list.length];

/* Whatever was stored, as a complete and valid settings object. */
export function sanitize(raw) {
  const out = { ...DEFAULTS, lang: browserLang() };
  if (!raw || typeof raw !== 'object') return out;
  if (typeof raw.videoLook === 'boolean') out.videoLook = raw.videoLook;
  if (typeof raw.letterbox === 'boolean') out.letterbox = raw.letterbox;
  if (typeof raw.sound === 'boolean') out.sound = raw.sound;
  if (typeof raw.vibration === 'boolean') out.vibration = raw.vibration;
  if (typeof raw.deathFrame === 'boolean') out.deathFrame = raw.deathFrame;
  if (typeof raw.limbs === 'boolean') out.limbs = raw.limbs;
  if (FLIGHTS.includes(raw.flight)) out.flight = raw.flight;
  if (HELPS.includes(raw.help)) out.help = raw.help;
  if (PACES.includes(raw.pace)) out.pace = raw.pace;
  if (LANGS.includes(raw.lang)) out.lang = raw.lang;
  if (typeof raw.cameraTiltDeg === 'number' && Number.isFinite(raw.cameraTiltDeg)) {
    out.cameraTiltDeg = Math.min(TILT_MAX_DEG, Math.max(TILT_MIN_DEG, Math.round(raw.cameraTiltDeg)));
  }
  return out;
}

/* Merely touching window.localStorage can throw. */
function browserStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function readStored(storage) {
  try {
    return JSON.parse(storage.getItem(KEY));
  } catch {
    return null;
  }
}

export function loadSettings(storage) {
  return sanitize(readStored(storage));
}

/* True when the values reached the storage. */
export function saveSettings(storage, values) {
  try {
    storage.setItem(KEY, JSON.stringify(values));
    return true;
  } catch {
    return false;
  }
}

export function createSettings(storage = browserStorage()) {
  const stored = readStored(storage);
  let values = sanitize(stored);
  /* The flight mode is stored only once the player has picked one, so that a
   * radio plugged in later still counts; and so is the language. */
  let chosen = FLIGHTS.includes(stored?.flight);
  let spoken = LANGS.includes(stored?.lang);
  const subscribers = [];
  const tell = () => {
    setLang(values.lang);
    for (const fn of subscribers) fn({ ...values });
  };
  setLang(values.lang);
  return {
    get values() {
      return { ...values };
    },
    set(patch) {
      values = sanitize({ ...values, ...patch });
      if (FLIGHTS.includes(patch.flight)) chosen = true;
      if (LANGS.includes(patch.lang)) spoken = true;
      /* JSON leaves out what is undefined. */
      saveSettings(storage, { ...values, flight: chosen ? values.flight : undefined, lang: spoken ? values.lang : undefined });
      tell();
    },
    radio(calibrated) {
      const flight = calibrated ? 'acro' : DEFAULTS.flight;
      if (chosen || values.flight === flight) return;
      values = { ...values, flight };
      tell();
    },
    subscribe(fn) {
      subscribers.push(fn);
      fn({ ...values });
    },
  };
}
