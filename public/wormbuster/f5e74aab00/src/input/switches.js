/*
 * switches.js: the switches and buttons of the radio: what has just been asked
 * for with one, and how an action gets one. Everything but the sticks; those
 * are input.js. No words and no DOM: src/ui/switches.js has both.
 *
 *   createSwitches({ sticks, nav?, storage?, clock? }) -> {
 *     sample(screen, bird) -> { events, picture },   once a frame, on every
 *                      screen, after input.sample. screen is main.js's, bird
 *                      the number of the bird that is out. Both are the
 *                      object's own and good until the next call
 *                      events    actions to carry out now, usually none
 *                      picture   null, or 'day' | 'thermal' | 'night' to
 *                                change to now, because a switch was moved
 *     live(action),    whether its control stands where it means it
 *     device,          { id, name, standard } or null
 *     bindings,        { [action]: binding } of this device (bindings.js)
 *     count,           how many are set
 *     learn(action),   the next control that is moved becomes this action's;
 *                      learn(null) stops asking. Until then nothing fires
 *     learning,        that action, or null
 *     found,           the control being watched for it already, or null
 *     displaced,       { action, by }: what the last one took the control from
 *     set(action, binding), clear(action),
 *     silent,          the radio sends its sticks and nothing else (padreader.js)
 *     channels,        what it sends besides the sticks, for a picture of it:
 *                      { axes: [{ n, value }], buttons: [n, ...] }, n as on the
 *                      radio (channel 5 is axis 4), the buttons that are down
 *     revision,        goes up whenever anything to be drawn has changed
 *   }
 *   sticks() -> input.stickAxes; clock() -> seconds
 *
 * A BIRD NEVER GOES OFF BY ITSELF. An action fires on arriving, once. Arriving
 * takes having been seen somewhere else first: on this screen, with this bird,
 * on this device since it was plugged in. Whatever stands in its place when
 * one of those changes has to leave and come back; whatever arrives while the
 * action means nothing is used up by that. The middle of a switch counts only
 * when it stays there, because the way from one end to the other leads through
 * it.
 *
 * THE PICTURE follows a switch that stays put: at its place it is that
 * picture, elsewhere day, so one switch with three positions is all three. It
 * is asked for once per move, so whatever else changes the picture later wins.
 * A move nobody could see, in a menu, counts when there is a picture again.
 * On a control that springs back 'thermal' and 'night' are events: toggle it.
 * A new order (screen 'briefing') starts from scratch: a switch that still
 * stands at a picture asks for it again.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ACTIONS, defaultBindings, loadBindings, samePlace, saveBindings, validBinding } from './bindings.js';
import { createPadReader } from './padreader.js';
import { createLearner } from './switchlearn.js';

const PICTURES = ['thermal', 'night'];
const PICTURE_SCREENS = ['flying', 'spotter', 'next'];
/* The screens an action works on. */
const WORKS = Object.freeze({
  detonate: ['flying'],
  thermal: PICTURE_SCREENS,
  night: PICTURE_SCREENS,
  prisoner: ['flying'],
  go: ['briefing', 'next', 'impact', 'spotter', 'result', 'paused'],
  giveup: ['flying'],
});
/* A paper just opened, or a blast just seen, is not to be waved away by a
 * switch that was already moving. Seconds; as long as main.js makes Enter
 * wait. */
export const GO_AFTER = Object.freeze({ result: 0.6, briefing: 0.4, impact: 0.35, spotter: 0.35 });

/* An axis is at its place this near to it, and has left it this far off. */
const ARRIVE = 0.15;
const LEAVE = 0.25;
/* A position this far from both ends is passed through on the way. */
const END = 0.75;
/* It has stopped there after this long, seconds; EdgeTX waits as long. */
const PASSING = 0.15;

/* Merely touching window.localStorage can throw; the functions put up with
 * null. */
function browserStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function createSwitches({ sticks, nav = globalThis.navigator, storage = browserStorage(), clock = () => performance.now() / 1000 }) {
  const pad = createPadReader({ nav, sticks });
  const out = { events: [], picture: null };
  /* Per action: at its place; may fire on arriving; at its place since. */
  const states = Object.fromEntries(ACTIONS.map((action) => [action, { on: false, armed: false, since: 0 }]));
  /* Device id -> bindings: what the storage would not take lasts as long as
   * the page. */
  const kept = new Map();
  let device = null;
  let lastId = null;
  let bindings = {};
  let revision = 0;
  let silent = false;
  let screen = null;
  let bird = 0;
  let openedAt = 0;
  let learning = null;
  let learner = null;
  let displaced = null;
  /* The picture the switches stand for, since when, and which was passed on
   * last. again: a new order, and it has to be passed on once more. */
  let asked = null;
  let askedSince = 0;
  let passedOn = null;
  let again = false;

  const reading = (b) => (b.input === 'axis' ? pad.axis(b.index) : pad.button(b.index));
  const follows = (action) => bindings[action]?.momentary === false && PICTURES.includes(action);

  /* Nothing has been seen anywhere yet. */
  function startOver() {
    for (const action of ACTIONS) {
      states[action].on = false;
      states[action].armed = false;
    }
    revision += 1;
  }

  function meet() {
    device = pad.device;
    learner = null;
    displaced = null;
    if (device) {
      bindings = kept.get(device.id) ?? loadBindings(storage, device.id) ?? defaultBindings(device.standard);
      /* The same radio, plugged in again, has said what it stands for. */
      if (device.id !== lastId) passedOn = null;
      lastId = device.id;
    } else {
      bindings = {};
    }
    startOver();
  }

  function store() {
    kept.set(device.id, bindings);
    saveBindings(storage, device.id, bindings);
    if (!PICTURES.some(follows)) passedOn = null;
    startOver();
  }

  /* Whether this action's control has just arrived. */
  function arrived(action, changed, now) {
    const b = bindings[action];
    const state = states[action];
    if (!b) return false;
    const value = reading(b);
    if (Number.isNaN(value)) {
      state.on = false;
      state.armed = false;
      return false;
    }
    const off = Math.abs(value - b.at);
    if (off > LEAVE) {
      state.on = false;
      state.armed = true;
      return false;
    }
    if (!state.on && off <= ARRIVE) {
      state.on = true;
      state.since = now;
      if (b.input === 'axis' && pad.moved(b.index)) state.armed = true;
    }
    if (changed || !pad.steady) state.armed = false;
    if (!state.on || !state.armed) return false;
    if (b.input === 'axis' && Math.abs(b.at) < END && now - state.since < PASSING) return false;
    state.armed = false;
    return true;
  }

  const works = (action, now) => WORKS[action].includes(screen) && !(action === 'go' && now - openedAt < (GO_AFTER[screen] ?? 0));

  /* The picture of the switch that arrived last, or day when none is there;
   * null when none has anything to say. */
  function standsFor() {
    let wants = null;
    for (const action of PICTURES) {
      if (!follows(action) || Number.isNaN(reading(bindings[action]))) continue;
      if (states[action].on && (wants === null || wants === 'day' || states[action].since > states[wants].since)) wants = action;
      else wants ??= 'day';
    }
    return wants;
  }

  function followPicture(now) {
    if (!pad.steady) return;
    const wants = standsFor();
    if (wants !== asked) {
      asked = wants;
      askedSince = now;
    }
    if (asked === null || now - askedSince < PASSING || !PICTURE_SCREENS.includes(screen)) return;
    /* A switch that has always stood at day has not asked for anything. */
    const news = asked === 'day' ? passedOn !== null && passedOn !== 'day' : asked !== passedOn || again;
    if (news) out.picture = asked;
    passedOn = asked;
    again = false;
  }

  const switches = {
    get device() { return device; },
    get bindings() { return bindings; },
    get count() { return Object.keys(bindings).length; },
    get learning() { return learning; },
    get found() { return learner?.found ?? null; },
    get displaced() { return displaced; },
    get revision() { return revision; },
    get silent() { return silent; },
    get channels() {
      const axes = [];
      for (let i = 0; i < pad.axes; i += 1) if (!Number.isNaN(pad.axis(i))) axes.push({ n: i + 1, value: pad.axis(i) });
      return { axes, buttons: Array.from({ length: pad.buttons }, (_, i) => i + 1).filter((n) => pad.button(n - 1) === 1) };
    },

    sample(nextScreen, nextBird = 0) {
      const now = clock();
      pad.poll(now);
      out.events.length = 0;
      out.picture = null;
      if (pad.device !== device) meet();
      if (pad.silent !== silent) {
        silent = pad.silent;
        revision += 1;
      }
      const changed = nextScreen !== screen || nextBird !== bird;
      if (nextScreen !== screen) {
        openedAt = now;
        if (nextScreen === 'briefing') again = true;
      }
      screen = nextScreen;
      bird = nextBird;
      if (!device) return out;
      if (learning) {
        learner ??= createLearner({ pressOnly: device.standard });
        const before = learner.found?.at;
        const binding = learner.update(pad, now);
        if (learner.found?.at !== before) revision += 1;
        if (binding) switches.set(learning, binding);
        return out;
      }
      for (const action of ACTIONS) {
        if (arrived(action, changed, now) && !follows(action) && works(action, now)) out.events.push(action);
      }
      followPicture(now);
      return out;
    },

    live(action) {
      const b = bindings[action];
      return Boolean(b) && Math.abs(reading(b) - b.at) <= LEAVE;
    },

    learn(action) {
      learning = ACTIONS.includes(action) ? action : null;
      learner = null;
      displaced = null;
      startOver();
    },

    set(action, binding) {
      if (!device || !ACTIONS.includes(action) || !validBinding(binding)) return false;
      learning = null;
      learner = null;
      displaced = null;
      bindings = { ...bindings, [action]: { ...binding, at: Math.round(binding.at * 1000) / 1000 } };
      for (const other of ACTIONS) {
        if (other === action || !bindings[other] || !samePlace(bindings[other], binding)) continue;
        delete bindings[other];
        displaced = { action: other, by: action };
      }
      store();
      return true;
    },

    clear(action) {
      if (!device || !bindings[action]) return;
      displaced = null;
      bindings = { ...bindings };
      delete bindings[action];
      store();
    },
  };
  return switches;
}
