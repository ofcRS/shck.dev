/*
 * coach.js: one prompt at a time over the picture: which key, and what it
 * does, in eight words at most. A prompt comes up when its thing is new and
 * possible now, goes the moment it has been done, and never comes back:
 * what has been done once is remembered in the player's browser.
 *
 * THE PURE PART (tests/coach.test.js)
 *
 *   createPrompts(storage?) -> {
 *     key(code, down, live),   every key press and release; live false:
 *                           nobody is flying, so it teaches nothing, but a
 *                           key that stays down counts once somebody is
 *     used(action),         done with a switch of the radio instead of its key
 *                           (ACTIONS of src/input/bindings.js)
 *     release(),            the window lost the keyboard: all keys are up
 *     update(now, dt) -> prompt | null,   once a frame while flying
 *     newBird(),            a prompt nobody answered may be shown again
 *     forget(),             as if never played
 *     knows(id),
 *   }
 *   now     { mode: 'ASSISTED' | 'ANGLE' | 'ACRO', source: 'keyboard' |
 *             'gamepad' | 'touch', sticks: { roll, pitch, yaw, throttle },
 *             level,        the sortie's id, or 'open'
 *             lost,         birds lost in this sortie so far
 *             waiting,      the bird hangs there until a control is touched
 *             bearing,      the help's arrow, radians off the nose, + to the
 *                           left; null without one
 *             approach,     approachOf() the nearest of them, or null
 *             astray,       this bird has got away: mission.astray
 *             parked,       it stands where it was put, on the ground
 *             last,         and there is none after it
 *             canLock,      brackets are up and holding would work
 *             holding,      the machine is flying at him now
 *             distance,     metres to the nearest man at large, or null
 *             reach,        and how near him the warhead does something, metres;
 *                           6 without it
 *             above, climb, metres over his head, and m/s
 *             handsUp,      people.givingUp(pos) !== null
 *             switches,     createSwitches' (src/input/switches.js): with the
 *                           radio flying, a prompt names the switch that does
 *                           it, if there is one
 *             dark,         the light is bad enough for the thermal picture
 *             thermal,      it is on
 *             blind,        it is night and the picture is the day camera's
 *             busy }        a warning or a shout is up where the prompt would
 *                           be, or was a moment ago: only an urgent one is
 *                           shown now, and the others lose none of their time.
 *                           All optional but mode
 *   approachOf(telemetry, target) -> { seconds, side, over } | null
 *           where the bird passes the target if nobody touches anything: in
 *           how long, how far to the side and how far above, metres (below
 *           is negative). null: it is not coming nearer. Of a target that
 *           moves, vx and vy are where it goes meanwhile
 *   prompt  { id, keys: [[...], ...], text }   keys: rows of key caps, each what is
 *             written on it, or for thumbs { icon }, a name in touchicons.js: the
 *             button that does it or the way a thumb goes
 *
 * THE DRAWN PART
 *
 *   createCoach(container, { storage }) -> { update(now, dt), hide(),
 *     newBird(), forget(), used(action), setPicture({ barrel, letterbox }),
 *     showing, icon }
 * showing is the id of the prompt that is up, or null; icon the picture on its cap,
 * or null, so that the same button on the glass can be lit (touchsticks.js).
 * container is the #osd element. It listens for keys by itself, to learn
 * what the player already knows; it never acts on one. With help switched
 * off, call hide() and nothing else.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { pictureRect } from '../render/lens.js';
import { gridCell, fillGlyph, pixelRatio } from './osdink.js';
import { CELL_W, CELL_H, DOT } from './osdfont.js';
import { switchCap } from './switches.js';
import { THUMB, fillIcon, iconSize } from './touchicons.js';
import { HOVER_THROTTLE } from '../input/keyboard.js';
import { mark, onLang, say } from '../i18n/index.js';

const KEY = 'fpvstrike.coach.v1';

/* A stick this far over is being used. */
const MOVED = 0.25;
/* A throttle on the glass this far off hover has been moved. */
const NUDGED = 0.03;
/* Nothing between the sticks and the drone: then the pilots' own words. */
const bare = (now) => now.mode === 'ACRO';
const pad = (now) => now.source === 'gamepad';
const glass = (now) => now.source === 'touch';
/* What lies in the middle by itself, with nothing to press. */
const sticks = (now) => pad(now) || glass(now);
const thumb = (side, way) => [[{ icon: THUMB[side][way] }]];
/* The one cap of an action: its switch on the radio, its button on the glass, or
 * else its key. */
const cap = (now, action, key) => [[glass(now) ? { icon: action } : (pad(now) && now.switches && switchCap(now.switches, action)) || key]];
const stick = (now, ...names) => Object.values(names).some((n) => Math.abs(now.sticks?.[n] ?? 0) > MOVED);

const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
/* Metres within which setting it off by hand is worth asking for, where it
 * does something at all: nobody is told to press a key that does nothing. And
 * on a line that goes by him, not into him: the seconds before that, so that
 * whoever reads it and then finds the key is about there. */
const TRIGGER_NEAR = 6;
const TRIGGER_AHEAD = 0.65;
const GOES_BY = [1.2, 8];
/* The first two need one key, and it is not this lesson's business to spoil
 * that: what the arrow up does there, and to what. */
const ONE_KEY = { whitegoods: mark('FLY INTO IT'), standing: mark('FLY INTO HIM') };
/* The line passes him by more than this, metres up or down, within so many
 * seconds: then height is what is wrong. */
const HEIGHT_OFF = 3;
const HEIGHT_SECONDS = 12;
/* The arrow this far off the nose: turn first. Radians. */
const TURN_OFF = 0.7;
/* A radio's throttle is left standing in the middle by whoever is new to it,
 * and hover is lower than that: so far over him the bird is only getting away,
 * metres. This fast it comes down again, m/s. */
const TOO_HIGH = 40;
const SINKS = -1;
/* The display is written twelve times a second (osd.js) and this at once: a shout
 * that is over still stands there for so long, seconds. */
const CLEARS = 0.12;

export function approachOf({ pos, vel }, target) {
  if (!target) return null;
  const vx = vel.x - (target.vx ?? 0);
  const vy = vel.y - (target.vy ?? 0);
  const v2 = vx * vx + vy * vy;
  if (v2 < 4) return null;
  const dx = target.x - pos.x;
  const dy = target.y - pos.y;
  const seconds = (dx * vx + dy * vy) / v2;
  if (seconds <= 0) return null;
  return { seconds, side: Math.hypot(dx - vx * seconds, dy - vy * seconds), over: pos.z + vel.z * seconds - target.z };
}

const oneKey = (now) => (bare(now) ? undefined : ONE_KEY[now.level]);
const within = (now) => Math.min(TRIGGER_NEAR, now.reach ?? TRIGGER_NEAR);
const goesBy = ({ approach: a, reach = GOES_BY[1] }) => {
  if (!a || a.seconds > TRIGGER_AHEAD) return false;
  const miss = Math.hypot(a.side, a.over);
  return miss > GOES_BY[0] && miss < Math.min(GOES_BY[1], reach);
};
const wrongHeight = ({ approach: a }) => Boolean(a) && a.seconds < HEIGHT_SECONDS && Math.abs(a.over) > HEIGHT_OFF;
const pointsAway = (now) => Number.isFinite(now.bearing) && Math.abs(now.bearing) > TURN_OFF;

/*
 * Tried top to bottom; the first that is new and possible is shown.
 *   when     possible now
 *   doing    being done now; `need` seconds of it, all told, is done
 *   on       or: the one key press that is all there is to it. `late` ones
 *            count only while it is possible
 *   action   the same thing on a switch of the radio
 *   wait     seconds it must have been possible first: whoever does it
 *            unasked is never told
 *   stay     seconds before it gives up until the next bird
 *   urgent   shown even when `busy`
 *   remind   shown again to somebody who knows it
 *   least    once up it stays this many seconds, or it would only flash
 * One with neither `doing` nor `on` is no lesson: it is up whenever it is
 * possible.
 */
const PROMPTS = [
  {
    id: 'take', keys: (now) => cap(now, 'prisoner', 'E'), text: () => say('TAKE HIM PRISONER'),
    when: (now) => now.handsUp, on: 'KeyE', action: 'prisoner', late: true, wait: 2.5, stay: 20,
  },
  {
    id: 'hold', keys: () => [[say('SPACE##the space bar')]], text: () => say('HOLD. IT KNOWS THE WAY'),
    when: (now) => now.canLock || now.holding, doing: (now) => now.holding, need: 0.7, wait: 0.15, stay: 30,
  },
  {
    id: 'trigger', keys: (now) => cap(now, 'detonate', 'F'), text: () => say('SET IT OFF'),
    when: (now) => !now.holding && !now.handsUp && Number.isFinite(now.distance) && (now.distance < within(now) || goesBy(now)),
    on: 'KeyF', action: 'detonate', wait: 0, stay: 8, urgent: true, least: 0.35,
  },
  {
    id: 'again', keys: (now) => cap(now, 'giveup', 'R'), text: (now) => (now.last ? say('GIVE IT UP') : say('NEXT BIRD')),
    when: (now) => Boolean(now.astray), wait: 0.3, stay: Infinity,
  },
  {
    /* The warning says that it takes the throttle, and not which thumb that is. */
    id: 'lift', keys: () => thumb('left', 'up'), text: () => say('TAKE OFF'),
    when: (now) => glass(now) && Boolean(now.parked), wait: 0.4, stay: Infinity, urgent: true,
  },
  {
    id: 'sink', keys: (now) => (glass(now) ? thumb('left', 'down') : [[say('LEFT STICK')]]), text: () => say('DOWN A LITTLE'),
    when: (now) => sticks(now) && now.above > TOO_HIGH && now.climb > SINKS,
    doing: (now) => sticks(now) && now.above > TOO_HIGH && now.climb <= SINKS, need: 1, wait: 0.6, stay: 12,
  },
  {
    /* The day camera shows nothing at night, so this one does not wait long. */
    id: 'night', keys: (now) => cap(now, 'night', 'N'), text: () => say('NIGHT VISION'),
    when: (now) => Boolean(now.blind), on: 'KeyN', action: 'night', wait: 1.5, stay: 14,
  },
  {
    id: 'thermal', keys: (now) => cap(now, 'thermal', 'T'), text: (now) => (now.level === 'balloons' ? say('THERMAL. ONE IS WARM') : say('THERMAL. HE IS WARM')),
    when: (now) => now.dark || now.level === 'warm' || now.level === 'balloons', on: 'KeyT', action: 'thermal', wait: 4, stay: 14,
  },
  {
    id: 'fly', keys: (now) => (glass(now) ? thumb('right', oneKey(now) ? 'up' : 'all') : pad(now) ? [[say('RIGHT STICK')]] : oneKey(now) ? [['↑']] : [['↑'], ['←', '↓', '→']]),
    text: (now) => (oneKey(now) ? say(oneKey(now)) : bare(now) ? say('TILT') : say('FLY')),
    when: () => true, remind: (now) => Boolean(now.waiting), doing: (now, held) => (sticks(now) ? stick(now, 'roll', 'pitch') : ARROWS.some((k) => held.has(k))), need: 0.6, wait: 0.5, stay: 15,
  },
  {
    /* Only when the way is not ahead, and then the one key for that side. */
    id: 'turn', keys: (now) => (glass(now) ? thumb('left', !pointsAway(now) ? 'sides' : now.bearing > 0 ? 'left' : 'right') : pad(now) ? [[say('LEFT STICK')]] : pointsAway(now) ? [[now.bearing > 0 ? 'A' : 'D']] : [['A', 'D']]), text: () => say('TURN'),
    when: (now) => !Number.isFinite(now.bearing) || pointsAway(now),
    doing: (now, held) => (sticks(now) ? stick(now, 'yaw') : held.has('KeyA') || held.has('KeyD')), need: 0.4, wait: (now) => (pointsAway(now) ? 0.25 : 1.5), stay: 8,
  },
  {
    id: 'climb', keys: (now) => (glass(now) ? thumb('left', now.approach?.over > 0 ? 'down' : 'up') : pad(now) ? [[say('LEFT STICK')]] : [['W', 'S']]),
    text: (now) => (bare(now) ? say('THROTTLE') : say('UP AND DOWN')),
    /* A throttle stick is never at rest in the middle: only keys teach it, and
     * the glass, where it begins at hover.
     * And only when height is what is wrong: on a line that is right, this
     * key is the one that spoils it. */
    when: (now) => !pad(now) && wrongHeight(now) && (!oneKey(now) || now.lost > 0), doing: (now, held) => (glass(now) ? Math.abs(now.sticks.throttle - HOVER_THROTTLE) > NUDGED : held.has('KeyW') || held.has('KeyS')), need: 0.5, wait: 0.8, stay: 8,
  },
  {
    id: 'mode', keys: (now) => cap(now, 'mode', 'M'), text: () => say('LESS HELP FROM THE MACHINE'),
    when: (now) => now.level === 'open' && now.mode !== 'ACRO', on: 'KeyM', action: 'mode', wait: 3, stay: 7, once: true,
  },
];
export const PROMPT_IDS = Object.freeze(PROMPTS.map((p) => p.id));

function browserStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function createPrompts(storage = browserStorage()) {
  const held = new Set();
  /* Pressed and let go between two frames still counts. */
  const tapped = new Set();
  const known = new Set(load());
  let state = fresh();
  let sinceBusy = Infinity;

  function fresh() {
    return new Map(PROMPTS.map((p) => [p.id, { possible: 0, done: 0, shown: 0, up: 0 }]));
  }
  function load() {
    try {
      const list = JSON.parse(storage.getItem(KEY));
      return Array.isArray(list) ? list.filter((id) => PROMPT_IDS.includes(id)) : [];
    } catch {
      return [];
    }
  }
  function learn(id) {
    known.add(id);
    try {
      storage.setItem(KEY, JSON.stringify([...known]));
    } catch {
      /* Known for as long as the page lasts, then. */
    }
  }

  function done(p) {
    if (!known.has(p.id) && (!p.late || state.get(p.id).possible > 0)) learn(p.id);
  }

  return {
    key(code, down, live = true) {
      if (down) {
        held.add(code);
        if (!live) return;
        tapped.add(code);
        for (const p of PROMPTS) if (p.on === code) done(p);
      } else {
        held.delete(code);
      }
    },
    used(action) {
      for (const p of PROMPTS) if (p.action === action) done(p);
    },
    release() {
      held.clear();
    },
    update(now, dt) {
      for (const code of held) tapped.add(code);
      sinceBusy = now.busy ? 0 : sinceBusy + dt;
      let up = null;
      for (const p of PROMPTS) {
        const s = state.get(p.id);
        const knows = known.has(p.id);
        if (knows && !p.remind?.(now)) continue;
        if (!knows && p.doing?.(now, tapped)) {
          s.done += dt;
          if (s.done >= p.need) {
            learn(p.id);
            continue;
          }
        }
        if (!p.when(now) && !(s.up > 0 && s.up < (p.least ?? 0))) {
          s.possible = 0;
          s.up = 0;
          continue;
        }
        s.possible += dt;
        const wait = typeof p.wait === 'function' ? p.wait(now) : p.wait;
        if (up !== null || s.possible < wait || s.shown >= p.stay || (sinceBusy < CLEARS && !p.urgent)) continue;
        /* Nothing goes on until it is done: then it is not taken away either. */
        if (!(now.waiting && p.id === 'fly')) s.shown += dt;
        s.up += dt;
        if (p.once && s.shown >= p.stay) learn(p.id);
        up = p;
      }
      tapped.clear();
      return up && { id: up.id, keys: up.keys(now), text: up.text(now) };
    },
    newBird() {
      const before = state;
      state = fresh();
      /* What was half learnt stays half learnt. */
      for (const [id, s] of state) s.done = before.get(id).done;
    },
    forget() {
      known.clear();
      state = fresh();
      try {
        storage.removeItem(KEY);
      } catch {
        /* Nothing was kept. */
      }
    },
    knows: (id) => known.has(id),
  };
}

/* The prompt as words, for tools and tests: 'SPACE  HOLD. IT KNOWS THE WAY'. */
export function promptWords(prompt) {
  if (!prompt) return '';
  const keys = prompt.id === 'fly' && prompt.keys.length > 1 ? say('ARROWS##the arrow keys') : prompt.keys.flat().map((key) => key.icon ? `[${key.icon}]` : key).join(' ');
  return `${keys}  ${prompt.text}`;
}

/* ---- Drawing. ---- */

/* Rows below the top of the picture, for one row of keys and for two: sky,
 * under the warnings and above the metres over whoever is being looked for. */
const PROMPT_ROW = [4, 3.4];
/* A key cap in font pixels: the letters in it, air round them, the lip. */
const CAP_AIR = 4;
const CAP_LIP = 3;
const CAP_GAP = 3;
const TEXT_GAP = 10;
/* Of the picture's width. */
const WIDEST = 0.94;

export function createCoach(container, { storage } = {}) {
  const prompts = storage === undefined ? createPrompts() : createPrompts(storage);
  const canvas = document.createElement('canvas');
  canvas.className = 'coach';
  canvas.style.display = 'none';
  const mirror = document.createElement('pre');
  mirror.className = 'readout osd-mirror coach-mirror';
  container.append(canvas, mirror);

  let shape = { letterbox: false };
  let showing = null;
  let drawn = '';
  let listening = false;

  window.addEventListener('keydown', (ev) => { if (!ev.repeat) prompts.key(ev.code, true, listening); });
  window.addEventListener('keyup', (ev) => prompts.key(ev.code, false));
  window.addEventListener('blur', () => prompts.release());
  new ResizeObserver(() => { drawn = ''; }).observe(container);
  onLang(() => { drawn = ''; });

  function draw(prompt) {
    const words = promptWords(prompt);
    if (words === drawn) return;
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    drawn = words;
    mirror.textContent = words;
    const rect = pictureRect(width, height, shape.letterbox);
    const cell = gridCell(rect);
    const ratio = pixelRatio();
    /* A picture on a cap is higher than a letter. */
    const capH = Math.max(CELL_H + 2 * CAP_AIR - 4, ...prompt.keys.flat().map((key) => (key.icon ? iconSize(key.icon).h * DOT + 2 * CAP_AIR : 0)));
    const capW = (key) => Math.max(capH, (key.icon ? iconSize(key.icon).w * DOT : key.length * CELL_W) + 2 * CAP_AIR);
    const rowW = (row) => row.reduce((w, text) => w + capW(text) + CAP_GAP, -CAP_GAP);
    const keysW = Math.max(...prompt.keys.map(rowW));
    const rowH = capH + CAP_LIP + 1;
    const w = keysW + TEXT_GAP + prompt.text.length * CELL_W + 2;
    const h = prompt.keys.length * rowH + 2;
    /* The name of a switch is longer than a key, and other languages than
     * this one are longer too: smaller letters rather than half a word. */
    const fp = Math.min(cell.fp, (rect.width * WIDEST) / w) * ratio;
    canvas.width = Math.ceil(w * fp);
    canvas.height = Math.ceil(h * fp);
    canvas.style.width = `${(w * fp) / ratio}px`;
    canvas.style.height = `${(h * fp) / ratio}px`;
    canvas.style.left = `${rect.x + rect.width / 2 - (w * fp) / ratio / 2}px`;
    canvas.style.top = `${rect.y + PROMPT_ROW[prompt.keys.length - 1] * cell.cellH}px`;
    const ctx = canvas.getContext('2d');
    const fill = (colour, x, y, bw, bh) => {
      ctx.fillStyle = colour;
      const x0 = Math.round(x * fp);
      const y0 = Math.round(y * fp);
      ctx.fillRect(x0, y0, Math.round((x + bw) * fp) - x0, Math.round((y + bh) * fp) - y0);
    };
    prompt.keys.forEach((row, r) => {
      let x = 1 + (keysW - rowW(row)) / 2;
      const y = 1 + r * rowH;
      for (const text of row) {
        const cw = capW(text);
        /* A white key, its front edge in shadow, black letters. */
        fill('#000', x - 1, y - 1, cw + 2, capH + CAP_LIP + 2);
        fill('#9a9a9a', x, y, cw, capH + CAP_LIP);
        fill('#fff', x, y, cw, capH);
        ctx.fillStyle = '#000';
        const left = x + (cw - text.length * CELL_W) / 2;
        if (text.icon) {
          const { w: across, h: high } = iconSize(text.icon);
          fillIcon(ctx, text.icon, (x + (cw - across * DOT) / 2) * fp, (y + (capH - high * DOT) / 2) * fp, DOT * fp);
        } else [...text].forEach((ch, i) => fillGlyph(ctx, ch, Math.round((left + i * CELL_W) * fp), Math.round((y + (capH - CELL_H) / 2) * fp), fp));
        x += cw + CAP_GAP;
      }
    });
    /* The words stand level with the last row of keys. */
    const ty = 1 + (prompt.keys.length - 1) * rowH + (capH - CELL_H) / 2;
    for (const grow of [1, 0]) {
      ctx.fillStyle = grow ? '#000' : '#fff';
      [...prompt.text].forEach((ch, i) => fillGlyph(ctx, ch, Math.round((keysW + TEXT_GAP + i * CELL_W) * fp), Math.round(ty * fp), fp, { grow }));
    }
  }

  function show(prompt) {
    if (prompt) draw(prompt);
    else mirror.textContent = '';
    if ((prompt === null) !== (showing === null)) canvas.style.display = prompt ? '' : 'none';
    if (!prompt) drawn = '';
    showing = prompt;
  }

  return {
    update(now, dt) {
      listening = true;
      show(prompts.update(now, dt));
    },
    hide() {
      listening = false;
      show(null);
    },
    newBird: prompts.newBird,
    forget: prompts.forget,
    used: (action) => { if (listening) prompts.used(action); },
    setPicture(next) {
      shape = { letterbox: next.letterbox };
      drawn = '';
    },
    get showing() { return showing?.id ?? null; },
    get icon() { return showing?.keys[0][0].icon ?? null; },
  };
}
