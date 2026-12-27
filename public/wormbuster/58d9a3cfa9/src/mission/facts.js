/*
 * facts.js: what happened to each man and to each bird, in numbers, so that
 * the report can say it (src/mission/remarks.js). Pure: no DOM, no clock, no
 * Math.random(). The mission holds one, hands it every event and every frame
 * it sees itself, and puts what comes out into its result.
 *
 *   createFacts(people) -> {
 *     hear(event, time),   an event of src/targets/people.js, or { type: 'blast',
 *                          id }: something went off beside him. What a dead man
 *                          is told of was done to him and not by him: a man
 *                          blown off a lorry has not jumped. Whoever drives hears
 *                          it for everybody aboard: people.js says it only once
 *     frame(time),         once per frame: where they have got to
 *     about(id) -> {       one man, for as long as the hunt went
 *       ran,               metres he ran after he heard it; a walk is not a
 *                          run, nor is a crawl
 *       moved,             metres on his own feet all in all, heard or not
 *       heard,             whole seconds from hearing it to his end, or to the
 *                          end of the hunt; null: he never heard anything
 *       shots, hits,       bullets, and drones they brought down
 *       jumped,            off a vehicle
 *       last,              the English of the last thing he shouted, or null
 *       armed },           he set out with a rifle
 *   }
 *   didSomething(strike) -> bool      to anybody, or to anything
 *   countStrikes(strikes, distance, flightTime) -> {
 *     ground, tree, house, vehicle, trigger, shot, strayed, left,
 *                          birds that ended there or so
 *     missed,              metres, whole: how near the nearest came of all the
 *                          birds that did nothing to anybody; null: none was
 *     fast,                km/h at which a man was struck, or null
 *     metres, seconds }    flown, all birds together
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/* Further in one frame than this is not a man running: he was put there. */
const LEAP = 3;
const NO_RUN = new Set(['walk', 'crawl']);

const gone = (p) => p.health === 'dead' || p.captured;

export function createFacts(people) {
  const notes = new Map(people.list.map((p) => [p.id, { man: p, ran: 0, moved: 0, from: null, until: null, shots: 0, hits: 0, jumped: false, last: null, at: null, armed: Boolean(p.armed) }]));
  let now = 0;

  return {
    hear(event, time) {
      now = Math.max(now, time);
      const note = notes.get(event.id);
      if (!note || note.man.health === 'dead') return;
      note.from ??= time;
      if (event.type === 'spotted' && typeof note.man.vehicle === 'number') {
        for (const mate of notes.values()) if (mate.man.vehicle === note.man.vehicle && !gone(mate.man)) mate.from ??= time;
      }
      if (event.type === 'shot') note.shots += 1;
      else if (event.type === 'droneHit') note.hits += 1;
      else if (event.type === 'dismount') note.jumped ||= note.man.health === 'ok';
      if (event.line?.en) note.last = event.line.en;
    },
    frame(time) {
      now = Math.max(now, time);
      for (const p of people.list) {
        const note = notes.get(p.id);
        if (gone(p)) {
          note.until ??= time;
          continue;
        }
        const step = note.at ? Math.hypot(p.x - note.at.x, p.y - note.at.y) : 0;
        if ((p.vehicle ?? null) === null && step < LEAP) {
          note.moved += step;
          if (note.from !== null && !NO_RUN.has(p.pose)) note.ran += step;
        }
        note.at = { x: p.x, y: p.y };
      }
    },
    about(id) {
      const { ran, moved, from, until, shots, hits, jumped, last, armed } = notes.get(id);
      return { ran: Math.round(ran), moved: Math.round(moved), heard: from === null ? null : Math.round((until ?? now) - from), shots, hits, jumped, last, armed };
    },
  };
}

export const didSomething = ({ casualties = [], verdict = null, wrecks = [], things = [] }) =>
  casualties.some((c) => c.after !== c.before) || verdict !== null || wrecks.length > 0 || things.length > 0;

export function countStrikes(strikes, distance = 0, flightTime = 0) {
  const n = { ground: 0, tree: 0, house: 0, vehicle: 0, trigger: 0, shot: 0, strayed: 0, left: 0, prop: 0 };
  let missed = null;
  let fast = null;
  for (const s of strikes) {
    if (s.kind in n) n[s.kind] += 1;
    if (s.kind === 'person') fast = Math.round(s.impactSpeed * 3.6);
    if (!didSomething(s) && typeof s.nearest === 'number' && !['left', 'strayed', 'shot'].includes(s.kind)) missed = Math.min(missed ?? Infinity, s.nearest);
  }
  return { ...n, missed: missed === null ? null : Math.max(1, Math.round(missed)), fast, metres: Math.round(distance), seconds: Math.round(flightTime) };
}
