/*
 * ladder.js: how the game gets harder: ten sorties that each add one thing,
 * then the open hunt for ever, and a record of how far the player has come.
 * Pure data and small functions; the seeds are fixed and were chosen by
 * looking at what they give (tests/ladder.test.js holds them to it).
 *
 *   LEVELS         the ten, in order. A level is
 *     {
 *       id,              'standing'
 *       title, order, adds,   its name, the one line of the order and the
 *                        thing that is new: dossier.js levelWords. order is
 *                        null in the open hunt, whose intel is its own
 *       seed, kind,      for generateTerrain and placeHunt; kind null: any
 *       target,          'washer' | 'men'
 *       who,             what the seed does not give: see hunt.js; or null
 *       launch,          { min, max, glide } metres to the nearest of
 *                        them, in quick pace only; glide: from the height
 *                        from which the up arrow alone hits (plan.js), and
 *                        not from the usual 15 m; behind: a cosine, so nearly
 *                        straight behind them, later birds too (plan.js);
 *                        same: every bird starts where the first one did
 *       first,           'vehicle'; optional: for as long as there is one, the
 *                        help and the next bird are about that and nothing else
 *       riddle,          seconds; optional: for so long the help does not say
 *                        which of the things there is the one (guide.js)
 *       waits,           true: a bird that starts in the air hangs there,
 *                        and the world with it, until the player touches a
 *                        control. Reading costs nothing
 *       area,            metres, the least radius of the circle on the map,
 *                        in quick pace only
 *       birds,           Infinity in the first
 *       help,            'full' | 'some' | 'none' (guide.js)
 *       pointAt,         'man' | 'trail': what full help points at
 *       lock,            metres within which the drone could be told to fly
 *                        at him by itself; 0 = not. No flight mode does that
 *                        yet, and main.js hands the guide a 0
 *       men,             for createPeople's tuning (src/targets/tuning.js);
 *                        null: as they are
 *       light,           a key of SKIES (src/render/sky.js) when the sortie
 *                        needs that light. Of the ten, 'evening' only, and
 *                        that one's seed gives it already; the open hunt has
 *                        'night' now and then, which no seed gives by itself.
 *                        view.setWorld has to be told, and the order says so
 *     }
 *   SPECIALS       six more, beside the ladder: specials.js. They have a level's
 *                  shape, and the record keeps their best like any other's
 *   levelById(id)              one of the ten or of the specials, or null
 *   openLevel(heat, seed, { pace })   the open hunt, the same shape. heat
 *                              0..HEAT_MAX. From heat 1 on about one in
 *                              three is at night, by its seed, at either
 *                              pace. In 'real' pace the men are not
 *                              tuned: that is the hunt as it always was
 *   helpedLevel(level, failures)      the level after that many failures in a
 *                              row: every second one raises the help a step
 *                              and widens the lock. The guide does this for
 *                              itself, so give IT the plain level
 *   createProgress(storage?) -> {
 *     current,           id of the sortie to play, or 'open'. A special that
 *                        was selected is current until something else is, or
 *                        until the page is closed: where the ladder stands is
 *                        kept apart from it, and nothing done in a special
 *                        moves that
 *     done(id),          cleared at least once
 *     record(id, { cleared, birds, seconds }),   a sortie is over. For
 *                        'open' this is what moves the heat
 *     best(id),          { birds, seconds } or null: fewest birds, then time
 *     failures(id),      in a row, since it was last cleared
 *     offersSkip(id),    after SKIP_AFTER of them
 *     next(),            what comes after the report: the next sortie once
 *                        the current one is cleared, the same one again if
 *                        not. After a special, cleared or not, the next
 *                        special, and after the last of them the ladder where
 *                        it stands. Moves current and returns it
 *     select(id),        play this one: from the start screen
 *     skip(id),          never mind this one. Moves current and returns it
 *     heat, reset(),
 *   }
 *
 * A sortie is cleared when its target is destroyed, dead or captured
 * (mission.result.outcome 'cleared'). Failing never sends anybody back.
 * Storage may be missing, full or forbidden, as in src/ui/settings.js; the
 * record then lasts as long as the page.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { MEN_TUNING } from '../targets/tuning.js';
import { levelWords, HEAT_MAX } from './dossier.js';
import { SPECIALS, specialById } from './specials.js';
import { createRng } from '../util/rng.js';

export { MEN_TUNING, HEAT_MAX, SPECIALS };

const men = (changes) => Object.freeze({ ...MEN_TUNING, ...changes });

/* blastScale and runScale are kinder than they would be if the drone could fly
 * at a man by itself: the player has to do that by hand. They and the birds
 * were set by flying every sortie with a scripted beginner until the way up
 * had no step in it (docs/design-notes.md). So were the speeds in who: a driver
 * who hears the bird goes a third faster, and whoever flies slowly must still
 * be able to catch him up from behind. */
const TEN = [
  {
    id: 'whitegoods',
    seed: 12, kind: 'washer', target: 'washer', who: null,
    launch: { min: 60, max: 75, glide: true }, waits: true, area: 40, birds: Infinity, help: 'full', pointAt: 'man', lock: 80,
    men: men({}),
  },
  {
    id: 'standing',
    seed: 67, kind: 'field', target: 'men', who: { count: 1, stands: true, armed: false, nerve: 0.5, cloak: false, kit: 'olive' },
    launch: { min: 115, max: 140, glide: true }, waits: true, area: 45, birds: 5, help: 'full', pointAt: 'man', lock: 70,
    men: men({ hearRadius: 45, reactSeconds: [2.5, 4], shotChance: [0, 0], runScale: 0.45, blastScale: 1.9 }),
  },
  {
    id: 'footprints',
    seed: 29, kind: 'field', target: 'men', who: { count: 1, armed: false, nerve: 0.5, cloak: false, kit: 'white' },
    launch: { min: 185, max: 220 }, area: 60, birds: 5, help: 'full', pointAt: 'trail', lock: 60,
    men: men({ hearRadius: 60, reactSeconds: [1.6, 2.8], shotChance: [0, 0], runScale: 0.5, blastScale: 1.8 }),
  },
  {
    id: 'warm',
    seed: 97, kind: 'treeline', target: 'men', who: { count: 1, armed: false, nerve: 0.5, cloak: false, kit: 'olive' },
    launch: { min: 200, max: 240 }, area: 70, birds: 5, help: 'some', pointAt: 'man', lock: 55,
    men: men({ hearRadius: 70, reactSeconds: [1.2, 2.4], shotChance: [0, 0], runScale: 0.6, blastScale: 1.65 }), light: 'evening',
  },
  {
    id: 'hands',
    seed: 14, kind: 'field', target: 'men', who: { count: 1, armed: true, nerve: 0.08, cloak: false },
    launch: { min: 200, max: 240 }, area: 75, birds: 5, help: 'some', pointAt: 'man', lock: 50,
    men: men({ hearRadius: 80, reactSeconds: [1, 2], shotChance: [0, 0.01], runScale: 0.65, blastScale: 1.5, meek: [36, 8, 1.5] }),
  },
  {
    id: 'two',
    seed: 61, kind: 'field', target: 'men', who: { count: 2 },
    launch: { min: 260, max: 300 }, area: 85, birds: 6, help: 'some', pointAt: 'man', lock: 45,
    men: men({ hearRadius: 95, reactSeconds: [0.8, 1.8], shotChance: [0.005, 0.015], runScale: 0.6, blastScale: 1.8 }),
  },
  {
    id: 'shooter',
    seed: 69, kind: 'field', target: 'men', who: { count: 1, armed: true, nerve: 0.92, cloak: false },
    launch: { min: 280, max: 320 }, area: 95, birds: 5, help: 'some', pointAt: 'man', lock: 40,
    men: men({ hearRadius: 110, reactSeconds: [0.6, 1.5], shotChance: [0.03, 0.05], runScale: 0.75, blastScale: 1.5 }),
  },
  {
    id: 'moto',
    seed: 91, kind: 'moto', target: 'men', who: { count: 2, speed: 5.2 },
    launch: { min: 320, max: 380 }, area: 100, birds: 6, help: 'some', pointAt: 'man', lock: 40,
    men: men({ hearRadius: 115, shotChance: [0.01, 0.025], runScale: 0.7, blastScale: 1.7 }),
  },
  {
    id: 'van',
    seed: 37, kind: 'van', target: 'men', who: { count: 2, speed: 4.5 },
    launch: { min: 370, max: 430 }, area: 110, birds: 6, help: 'some', pointAt: 'man', lock: 35,
    men: men({ hearRadius: 120, shotChance: [0.005, 0.015], runScale: 0.65, blastScale: 1.65 }),
  },
  {
    id: 'armour',
    seed: 51, kind: 'armour', target: 'men', who: { count: 2, vehicle: 'tank', speed: 5 },
    launch: { min: 420, max: 480 }, area: 120, birds: 6, help: 'some', pointAt: 'man', lock: 35,
    men: men({ shotChance: [0.008, 0.018], runScale: 0.8, blastScale: 1.6 }),
  },
];

export const LEVELS = Object.freeze(TEN.map((level) => Object.freeze({ ...levelWords(level.id), light: null, waits: false, ...level })));

const rungById = (id) => LEVELS.find((level) => level.id === id) ?? null;
export const levelById = (id) => rungById(id) ?? specialById(id);

/* ---- The open hunt. ---- */

/* A failure cools it by this much; a cleared hunt warms it by one. */
const HEAT_FALL = 2;
const OPEN_BIRDS = 3;
/* One more while the player is new to it. */
const COOL_BIRDS = 4;
const COOL_BELOW = 3;
/* The first open hunts are by day: one new thing at a time. */
const NIGHT_FROM = 1;
const NIGHT_SHARE = 1 / 3;
/* So is the town: the same two men, and corners to go round. */
const TOWN_FROM = 1;
const TOWN_SHARE = 1 / 6;

const clampHeat = (heat) => Math.min(HEAT_MAX, Math.max(0, Math.round(Number(heat) || 0)));

export function openLevel(heat, seed, { pace = 'quick' } = {}) {
  const h = clampHeat(heat);
  const at = (cold, hot) => cold + ((hot - cold) * h) / HEAT_MAX;
  const town = pace !== 'real' && h >= TOWN_FROM && createRng(seed, 'town').chance(TOWN_SHARE);
  return {
    id: 'open', ...levelWords('open'), order: null,
    seed, kind: null, map: town ? 'town' : null, target: 'men', who: null,
    launch: { min: at(240, 400), max: at(300, 450) }, area: at(90, 200),
    birds: pace !== 'real' && h < COOL_BELOW ? COOL_BIRDS : OPEN_BIRDS, help: 'some', pointAt: 'man', lock: at(45, 20),
    men: pace === 'real' ? null : men({
      hearRadius: at(105, 165),
      reactSeconds: [at(0.7, 0.2), at(1.8, 0.8)],
      shotChance: [at(0.01, 0.028), at(0.025, 0.052)],
      runScale: at(0.7, 1),
      blastScale: at(1.6, 1.1),
    }),
    light: h >= NIGHT_FROM && createRng(seed, 'night').chance(NIGHT_SHARE) ? 'night' : null, waits: false,
  };
}

/* ---- A hand for whoever is stuck. ---- */

/* Failures in a row for each step of help, and for the offer to skip. */
export const HELP_EVERY = 2;
export const SKIP_AFTER = 3;
const WIDER = 1.4;
const STEPS = ['none', 'some', 'full'];

export function helpedLevel(level, failures = 0) {
  const steps = Math.floor(Math.max(0, failures) / HELP_EVERY);
  if (steps === 0) return level;
  const at = STEPS.indexOf(level.help) + steps;
  return {
    ...level,
    help: STEPS[Math.min(STEPS.length - 1, at)],
    /* Past the last step the arrow gives up on the trail and tells. */
    pointAt: at >= STEPS.length ? 'man' : level.pointAt,
    lock: Math.round(level.lock * (1 + (WIDER - 1) * Math.min(steps, 2))),
  };
}

/* ---- The record. ---- */

const KEY = 'fpvstrike.progress.v1';
const known = (id) => id === 'open' || levelById(id) !== null;
const onLadder = (id) => id === 'open' || rungById(id) !== null;

function browserStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

const isCount = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0;

function better(a, b) {
  return !b || a.birds < b.birds || (a.birds === b.birds && a.seconds < b.seconds);
}

/* Whatever was stored, made whole and valid. */
function sanitize(raw) {
  const out = { current: LEVELS[0].id, sorties: {}, heat: 0 };
  if (!raw || typeof raw !== 'object') return out;
  if (onLadder(raw.current)) out.current = raw.current;
  out.heat = clampHeat(raw.heat);
  for (const [id, s] of Object.entries(raw.sorties && typeof raw.sorties === 'object' ? raw.sorties : {})) {
    if (!known(id) || !s || typeof s !== 'object') continue;
    const { best } = s;
    out.sorties[id] = {
      done: s.done === true, skipped: s.skipped === true, failures: isCount(s.failures) ? Math.floor(s.failures) : 0,
      best: best && isCount(best.birds) && isCount(best.seconds) ? { birds: best.birds, seconds: best.seconds } : null,
    };
  }
  return out;
}

export function createProgress(storage = browserStorage()) {
  let state = load();
  /* The special in hand, or null. Not kept: the next visit begins on the ladder. */
  let special = null;

  function load() {
    try {
      return sanitize(JSON.parse(storage.getItem(KEY)));
    } catch {
      return sanitize(null);
    }
  }
  function save() {
    try {
      storage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* It lasts as long as the page, then. */
    }
  }
  const read = (id) => state.sorties[id] ?? { done: false, skipped: false, failures: 0, best: null };
  const settled = (id) => read(id).done || read(id).skipped;

  /* The first one after `id` that still has something to show. */
  function after(id) {
    const from = LEVELS.findIndex((level) => level.id === id);
    if (from < 0) return 'open';
    return LEVELS.slice(from + 1).find((level) => !settled(level.id))?.id ?? 'open';
  }

  const progress = {
    get current() { return special ?? state.current; },
    get heat() { return state.heat; },
    done: (id) => read(id).done,
    best: (id) => (read(id).best ? { ...read(id).best } : null),
    failures: (id) => read(id).failures,
    offersSkip: (id) => id !== 'open' && onLadder(id) && read(id).failures >= SKIP_AFTER,

    record(id, { cleared = false, birds = 0, seconds = 0 } = {}) {
      if (!known(id)) return;
      const old = read(id);
      const run = { birds, seconds };
      state.sorties[id] = cleared
        ? { done: true, skipped: false, failures: 0, best: better(run, old.best) ? run : old.best }
        : { ...old, failures: old.failures + 1 };
      if (id === 'open') state.heat = clampHeat(cleared ? state.heat + 1 : state.heat - HEAT_FALL);
      save();
    },
    next() {
      if (special !== null) {
        special = SPECIALS[SPECIALS.findIndex((s) => s.id === special) + 1]?.id ?? null;
        return progress.current;
      }
      const { current } = state;
      if (current !== 'open' && settled(current)) state.current = after(current);
      save();
      return state.current;
    },
    select(id) {
      if (known(id)) special = onLadder(id) ? null : id;
      if (onLadder(id)) state.current = id;
      save();
      return progress.current;
    },
    skip(id) {
      if (id !== 'open' && onLadder(id)) {
        state.sorties[id] = { ...read(id), skipped: true, failures: 0 };
        state.current = after(id);
      }
      save();
      return progress.current;
    },
    reset() {
      state = sanitize(null);
      special = null;
      save();
    },
  };
  /* Closed after a cleared sortie and before the next: go on from there. */
  if (state.current !== 'open' && settled(state.current)) state.current = after(state.current);
  return progress;
}
