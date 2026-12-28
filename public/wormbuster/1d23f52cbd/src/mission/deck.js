/*
 * deck.js: what this player has read already. A joke is funny once, so every
 * line that is shown is written down, for longer than a hunt and longer than
 * a visit, and of the lines that fit, the one shown longest ago comes next.
 * Pure but for the storage it is handed; no Math.random().
 *
 *   createDeck(storage?) -> {
 *     show(lines),      these are on the screen now: English texts, or the
 *                       paths of pictures. Anything empty is left out. Only
 *                       this counts a line; drawing one does not
 *     last(line),       when it was last shown: 0 never, else a number that
 *                       only grows
 *     resting(line),    it was shown within the last QUIET reports: better
 *                       nothing than that one again
 *     turns(id),        how many reports of this sortie have been read, by the
 *                       key the caller chose for it: what makes a retry new
 *     turn(id),         one more has been
 *     page(id) -> { turn, last, resting }   all of that as it stands now, and
 *                       it stays so: what a report is written from. Written
 *                       again in another language it is the same report
 *   }
 *   pickFrom(rng, list, page, textOf) -> one of list, the one shown longest
 *                       ago; the seed decides between equals, and alone when
 *                       there is no page (or deck). textOf: item -> its text
 *
 * Kept in the browser under KEY: a short hash of each English line, so a
 * change of language is no change here. Storage may be missing, full or
 * forbidden, as in src/ui/settings.js; it then lasts as long as the page.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { hashString } from '../util/rng.js';

const KEY = 'fpvstrike.deck.v1';

/* Reports for which a line about nobody in particular keeps quiet. */
export const QUIET = 12;
/* More lines than the game has, and more sorties than anybody goes back to. */
const MOST_LINES = 2500;
const MOST_TURNS = 80;

const short = (text) => hashString(String(text)).toString(36);
const isCount = (n) => typeof n === 'number' && Number.isInteger(n) && n > 0;
const entriesOf = (raw) => Object.entries(raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}).filter(([, n]) => isCount(n));

function browserStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/* Whatever was stored, made whole and valid. */
function sanitize(raw) {
  const seen = new Map(entriesOf(raw?.seen));
  return {
    n: Math.max(0, isCount(raw?.n) ? raw.n : 0, ...seen.values()),
    seen,
    turns: new Map(entriesOf(raw?.turns)),
    /* The number of the first line of each of the last reports. */
    starts: Array.isArray(raw?.starts) ? raw.starts.filter((n) => Number.isInteger(n) && n >= 0).slice(-QUIET) : [],
  };
}

/* A map keeps the order of writing, so what is oldest stands first. */
function put(map, key, value, most) {
  map.delete(key);
  map.set(key, value);
  if (map.size > most) map.delete(map.keys().next().value);
}

export function createDeck(storage = browserStorage()) {
  const state = load();

  function load() {
    try {
      return sanitize(JSON.parse(storage.getItem(KEY)));
    } catch {
      return sanitize(null);
    }
  }
  function save() {
    try {
      storage.setItem(KEY, JSON.stringify({
        n: state.n, seen: Object.fromEntries(state.seen), turns: Object.fromEntries(state.turns), starts: state.starts,
      }));
    } catch {
      /* It lasts as long as the page, then. */
    }
  }
  const lastIn = (seen) => (line) => seen.get(short(line)) ?? 0;
  const last = (line) => lastIn(state.seen)(line);
  /* What had been shown by the first of the last QUIET reports. */
  const since = () => (state.starts.length < QUIET ? 0 : state.starts[0]);

  return {
    last,
    resting: (line) => last(line) > since(),
    show(lines) {
      const said = lines.filter(Boolean);
      if (said.length === 0) return;
      for (const line of said) {
        state.n += 1;
        put(state.seen, short(line), state.n, MOST_LINES);
      }
      save();
    },
    page(id) {
      const then = lastIn(new Map(state.seen));
      const start = since();
      return Object.freeze({ turn: state.turns.get(id) ?? 0, last: then, resting: (line) => then(line) > start });
    },
    turns: (id) => state.turns.get(id) ?? 0,
    turn(id) {
      put(state.turns, id, (state.turns.get(id) ?? 0) + 1, MOST_TURNS);
      state.starts.push(state.n);
      state.starts = state.starts.slice(-QUIET);
      save();
    },
  };
}

export function pickFrom(rng, list, page = null, textOf = (item) => item) {
  if (!page) return rng.pick(list);
  let oldest = Infinity;
  let open = [];
  for (const item of list) {
    const at = page.last(textOf(item));
    if (at > oldest) continue;
    if (at < oldest) {
      oldest = at;
      open = [];
    }
    open.push(item);
  }
  return rng.pick(open);
}
