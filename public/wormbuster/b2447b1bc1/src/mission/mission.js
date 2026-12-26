/*
 * mission.js: the hunt as a pure state machine. No DOM, no Three.js, no
 * clock of its own, no Math.random(): it only sees the events it is handed,
 * and what they do to the men it does through `people`.
 *
 *   createMission({ seed, terrain, hunt, people, words, pace, level }) -> {
 *     state,        'briefing' | 'flying' | 'impact' | 'spotter' | 'next' |
 *                   'result'
 *     launch,       { x, y, yaw } where every bird is parked, physics frame.
 *                   In quick pace also air: { altitude }, for
 *                   flight.spawn; it is a new one for every bird, there
 *                   already when the state becomes 'flying'
 *     targetArea,   { x, y, radius } for the map
 *     brief,        { kind, count, distance, bearing, intel }; intel is
 *                   level.order where the level has one
 *     birds,        { total, used, left }; used counts the one in the air.
 *                   total and left are Infinity where there is no limit
 *     astray,       quick pace: the bird in the air has got away from where
 *                   they are, and giving it up (R) is the way on
 *     target,       null, or for a hunt with nobody in it hunt.target and
 *                   whether it is gone: { type, x, y, z, heading, destroyed }.
 *                   heading is its own here: the door faces the launch point,
 *                   or nearly, so that it can be told what it is
 *     focus,        { x, y, z } the last detonation, for the spotter camera,
 *                   or null
 *     lastStrike,   how the last bird ended (buildStrike below), or null
 *     result,       null until 'result' (buildResult below)
 *     dispatch(event) -> state
 *   }
 * hunt is placeHunt's, people createPeople's. words is dossier.js
 * ({ makeFile, closing, intelLine }); tests hand in their own. level is a
 * sortie of ladder.js, or null: three birds and the seed's own hunt. pace is
 * 'real' (without it) or 'quick'.
 *
 * Events:
 *   { type: 'launch' }       the next bird goes up: from 'briefing' and 'next'
 *   { type: 'frame', time, telemetry }
 *                            once per rendered frame in every state after the
 *                            briefing. time is seconds of unpaused game time;
 *                            telemetry matters only while 'flying'
 *   { type: 'contact', ... } from src/sim/flight.js, see there
 *   { type: 'capture', id }  the player accepts his surrender
 *   { type: 'abandon' }      from 'flying' the bird is lost, on to 'next' or
 *                            'result'; from 'next' the hunt is over
 *   { type: 'skip' }         ends 'spotter', in either pace
 * Any other pairing of event and state changes nothing.
 *
 * THE RULES. Any hard contact, or the trigger, sets the warhead off there
 * and then: the men are struck in the same call. A bird that is shot down
 * falls without going off. Then IMPACT_SECONDS of 'impact' (static), then
 * 'spotter': the replay, if there is one, and SPOTTER_SECONDS more, through
 * which the world should go on; it may through 'next' (flight.coast). Then
 * 'next' if anyone is left and a bird is, else 'result'. The hunt is over
 * when every man is dead or captured: a wounded man counts as alive until he
 * has bled out, and if the last one does so while a bird is waiting or in the
 * air, that ends it too.
 *
 * QUICK PACE has no 'next': 'spotter' goes to 'flying' by itself, and the
 * bird is already counted. QUICK_SECONDS holds its waits: the static, the
 * spotter's view after a hit on somebody and after a miss. A bird given up
 * goes through the static alone, so that the state always changes between
 * two birds; whoever sees 'flying' come has to spawn mission.launch.
 * There is an end to the sky: a bird that stays higher or further out than
 * STRAYED is lost, as if given up. In real pace it flies on for ever.
 *
 * THE HIT FROM A MOMENT BEFORE. The spotter's view of a bird that hit
 * something begins shortly before the contact (src/render/replay.js) and the
 * world stands still until it has got there. lastStrike.replay says whether
 * and how long, and 'spotter' lasts that much longer. In quick pace a bird
 * that hit nobody and nothing has none.
 *
 * THE WASHING MACHINE goes when it is struck, or when the warhead goes off
 * within WASHER_RADIUS of it, and then the hunt is cleared.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { planMission, nextLaunch } from './plan.js';
import { WASHER_RADIUS } from './blast.js';
import { WASHER_SIZE } from '../targets/hunt.js';
import { describeHit } from './hitlocation.js';
import * as dossier from './dossier.js';

export const BIRDS = 3;
export const IMPACT_SECONDS = 1.0;
export const SPOTTER_SECONDS = 6.0;
export const QUICK_SECONDS = Object.freeze({ impact: 0.25, hit: 2.5, miss: 0.9 });
/* The hit, shown again: from `lead` seconds before it, the last `slow` of
 * them at `rate` of their speed. Shorter than `least` is not worth showing. */
export const REPLAY = Object.freeze({ lead: 1.2, slow: 0.4, rate: 0.5, least: 0.3 });
/* How long that takes to look at, seconds. */
export const replaySeconds = (lead) => lead + Math.min(lead, REPLAY.slow) * (1 / REPLAY.rate - 1);
/* Quick pace: a bird this high, or this far outside the map, for so many
 * seconds is not coming back. Metres and seconds. */
export const STRAYED = Object.freeze({ up: 150, out: 100, seconds: 3 });
/* And this is when to say so: this high, or this many times as far from them
 * as it started and at least so much further. */
const ASTRAY = Object.freeze({ up: 80, times: 2, more: 100 });

/* A box seen square on is a square: turn the washing machine this far. */
const DOOR_ASIDE = 0.45;

const SCENERY = new Set(['ground', 'tree', 'house']);

/* From a point to the nearest part of the washing machine, metres. */
function toWasher({ x, y, z }, pos) {
  const flat = Math.max(0, Math.hypot(pos.x - x, pos.y - y) - WASHER_SIZE.width / 2);
  return Math.hypot(flat, Math.max(0, z - pos.z, pos.z - z - WASHER_SIZE.height));
}

export function createMission({ seed, terrain, hunt, people, words = dossier, pace = 'real', level = null }) {
  const plan = planMission({ seed, terrain, hunt, pace, level });
  const quick = pace === 'quick';
  const total = level?.birds ?? BIRDS;
  const target = hunt.target ? {
    ...hunt.target,
    heading: Math.atan2(plan.launch.y - hunt.target.y, plan.launch.x - hunt.target.x) + DOOR_ASIDE,
    destroyed: false,
  } : null;

  /* The whole hunt's log. */
  let flightTime = 0;
  let distance = 0;
  let abandoned = false;
  const strikes = [];
  /* Which bird did it to him: person id -> bird number. */
  const doneBy = new Map();
  /* This bird's. */
  let armTime = null;       // sim seconds when its motors first ran
  let lastTime = 0;         // sim seconds at the latest frame
  let lastPos = null;
  let stateSince = null;    // game time of the first frame in this state
  let startedFrom = null;   // metres to the nearest of them at its first frame
  let strayedSince = null;  // game time since which it has been too far off

  function track(pos) {
    if (lastPos) distance += Math.hypot(pos.x - lastPos.x, pos.y - lastPos.y, pos.z - lastPos.z);
    lastPos = { x: pos.x, y: pos.y, z: pos.z };
  }

  const atLarge = (p) => p.health !== 'dead' && !p.captured;
  const over = () => (target ? target.destroyed : !people.list.some(atLarge));

  function enter(state) {
    mission.state = state;
    stateSince = null;
    if (state === 'result') mission.result = buildResult();
  }

  function launch() {
    mission.birds.used += 1;
    mission.birds.left -= 1;
    armTime = null;
    lastTime = 0;
    lastPos = null;
    startedFrom = null;
    strayedSince = null;
    mission.astray = false;
    enter('flying');
  }

  function endFlight(time) {
    flightTime += armTime === null ? 0 : Math.max(0, time - armTime);
  }

  /* Metres from a point to the nearest man still at large, or to what is
   * there instead of one; or null. */
  function nearest(pos) {
    let best = target && !target.destroyed ? toWasher(target, pos) : null;
    for (const p of people.list) {
      if (!atLarge(p)) continue;
      const d = Math.hypot(p.x - pos.x, p.y - pos.y, p.z + p.height / 2 - pos.z);
      if (best === null || d < best) best = d;
    }
    return best;
  }

  /* Did it do anything to anybody, or to the thing? */
  const struck = ({ casualties, verdict }) => casualties.some((c) => c.after !== c.before) || verdict !== null;

  /* A bird that has flown for less than that has less to show. */
  function replayOf(strike, flown) {
    const lead = Math.min(REPLAY.lead, flown);
    return lead >= REPLAY.least && (!quick || struck(strike)) ? { lead, seconds: replaySeconds(lead) } : null;
  }

  /*
   * One bird's end:
   *   bird          1, 2, 3
   *   kind          'person' | 'vehicle' | 'ground' | 'tree' | 'house' |
   *                 'washer' | 'trigger' | 'shot' | 'left' (abandoned) |
   *                 'strayed' (too high or too far out)
   *   impactSpeed   m/s; relative to what it struck
   *   casualties    what people.wreck and people.blast returned: everyone
   *                 near enough to notice, unhurt ones with after 'ok'
   *   where, verdict   vehicle: the place struck and the damage; the
   *                 washing machine, when this one did it: its name and
   *                 'destroyed'; else null
   *   cause         'ground' | 'tree' | 'house' when it struck that, else null
   *   nearest       metres to the nearest man at large just before it went
   *                 off, or null when there was none
   *   replay        { lead, seconds }: the spotter's view starts this long
   *                 before the contact and takes so long to get to it; or null
   */
  function buildStrike(contact, without) {
    const strike = {
      bird: mission.birds.used, kind: contact?.kind ?? without, impactSpeed: contact?.speed ?? 0,
      casualties: [], where: null, verdict: null,
      cause: contact && SCENERY.has(contact.kind) ? contact.kind : null, nearest: null, replay: null,
    };
    const pos = contact?.pos ?? lastPos;
    if (pos) strike.nearest = nearest(pos);
    if (!contact || contact.kind === 'shot') return strike;
    if (contact.kind === 'vehicle') {
      const hit = describeHit(hunt.vehicles[contact.vehicle], contact.local);
      strike.where = hit.where;
      strike.verdict = hit.verdict;
      strike.casualties.push(...people.wreck(contact.vehicle, hit.verdict, contact.point ?? pos));
    }
    if (target && !target.destroyed && (contact.kind === 'washer' || strike.nearest <= WASHER_RADIUS)) {
      target.destroyed = true;
      strike.where = 'the washing machine';
      strike.verdict = 'destroyed';
    }
    strike.casualties.push(...people.blast(pos, { direct: contact.kind === 'person' ? contact.person : null }));
    for (const c of strike.casualties) if (c.after !== c.before) doneBy.set(c.id, strike.bird);
    strike.replay = replayOf(strike, contact.time);
    return strike;
  }

  /* without: what it is called when nothing was struck. */
  function finishBird(contact, without = 'left') {
    endFlight(contact ? contact.time : lastTime);
    if (contact) {
      track(contact.pos);
      /* A bird that was shot down falls. */
      const down = contact.kind === 'shot' ? terrain.heightAt(contact.pos.x, contact.pos.y) : contact.pos.z;
      mission.focus = { x: contact.pos.x, y: contact.pos.y, z: down };
    }
    mission.lastStrike = buildStrike(contact, without);
    strikes.push(mission.lastStrike);
  }

  function afterBird() {
    if (over() || mission.birds.left <= 0) return enter('result');
    if (!quick) return enter('next');
    /* The washing machine is where it was, and so is the way to it. */
    mission.launch = nextLaunch({ seed, terrain, people, from: lastPos, bird: mission.birds.used + 1, level }) ?? plan.launch;
    return launch();
  }

  function secondsOf(state) {
    if (state === 'impact') return quick ? QUICK_SECONDS.impact : IMPACT_SECONDS;
    const before = mission.lastStrike.replay?.seconds ?? 0;
    if (!quick) return before + SPOTTER_SECONDS;
    return before + (struck(mission.lastStrike) ? QUICK_SECONDS.hit : QUICK_SECONDS.miss);
  }

  /*
   *   outcome      'cleared'    every man dead or captured, or the washing
   *                             machine destroyed
   *                'partial'    somebody dead, captured or wounded
   *                'abandoned'  nobody touched, and the player walked away
   *                'nothing'    nobody touched
   *   kind, vehicle (its type, or null), birdsUsed, birdsTotal, flightTime
   *   (s, motors on, all birds), distance (m)
   *   people       [{ id, fate, surrendered, how, bird, file }]
   *                fate 'dead' | 'wounded' | 'captured' | 'escaped'; how
   *                'direct' | 'blast' | 'vehicle' | 'bled' | null; bird the
   *                one that did it, also to a man who bled out later
   *   target       only for a hunt with nobody in it, people then being []:
   *                { type, destroyed }
   *   strikes      one per bird, in order
   *   ledger, line from words.closing
   */
  function buildResult() {
    const men = people.list.map((p) => ({
      id: p.id,
      fate: p.health === 'dead' ? 'dead' : p.captured ? 'captured' : p.health === 'wounded' ? 'wounded' : 'escaped',
      surrendered: p.surrendered,
      how: p.how,
      bird: doneBy.get(p.id) ?? null,
      file: words.makeFile(seed, p.id),
    }));
    let outcome = 'nothing';
    if (over()) outcome = 'cleared';
    else if (men.some((m) => m.fate !== 'escaped')) outcome = 'partial';
    else if (abandoned) outcome = 'abandoned';
    const result = { outcome, kind: hunt.kind, vehicle: hunt.vehicles[0]?.type ?? null, birdsUsed: mission.birds.used, birdsTotal: total, flightTime, distance, people: men, strikes };
    if (target) result.target = { type: target.type, destroyed: target.destroyed };
    const { ledger, line } = words.closing(result, seed);
    return { ...result, ledger, line };
  }

  /* Nobody goes to look at a bird that was put down on purpose, or that is
   * still up there somewhere. */
  const afterStatic = () => (mission.lastStrike.kind === 'left' || mission.lastStrike.kind === 'strayed' ? afterBird() : enter('spotter'));

  /* A bird that struck nothing is gone. */
  function giveUp(why) {
    finishBird(null, why);
    if (quick && mission.birds.left > 0) enter('impact');
    else afterBird();
  }

  function watchStray(time, { pos, altitude = 0 }) {
    const far = nearest(pos) ?? 0;
    startedFrom ??= far;
    mission.astray = altitude > ASTRAY.up || far > Math.max(ASTRAY.times * startedFrom, startedFrom + ASTRAY.more);
    const outside = Math.max(Math.abs(pos.x), Math.abs(pos.y)) - terrain.size / 2;
    if (altitude <= STRAYED.up && outside <= STRAYED.out) strayedSince = null;
    else strayedSince ??= time;
    if (strayedSince !== null && time - strayedSince >= STRAYED.seconds) giveUp('strayed');
  }

  function onFrame({ time, telemetry }) {
    const { state } = mission;
    stateSince ??= time;
    if (state === 'flying') {
      if (telemetry) {
        if (armTime === null && telemetry.armed) armTime = telemetry.time;
        lastTime = telemetry.time;
        track(telemetry.pos);
      }
      if (over()) {
        endFlight(lastTime);
        enter('result');
      } else if (quick && telemetry) {
        watchStray(time, telemetry);
      }
    } else if (state === 'impact') {
      if (time - stateSince >= secondsOf('impact')) afterStatic();
    } else if (state === 'spotter') {
      if (time - stateSince >= secondsOf('spotter')) afterBird();
    } else if (state === 'next' && over()) {
      enter('result');
    }
  }

  const mission = {
    state: 'briefing',
    launch: plan.launch,
    targetArea: plan.targetArea,
    brief: { ...plan.brief, intel: level?.order ?? words.intelLine(hunt.kind, hunt.people.length, seed, hunt.vehicles[0]?.type ?? null) },
    birds: { total, used: 0, left: total },
    astray: false,
    target,
    focus: null,
    lastStrike: null,
    result: null,

    dispatch(event) {
      const { state } = mission;
      if (event.type === 'frame') {
        onFrame(event);
      } else if (event.type === 'launch') {
        if (state === 'briefing' || state === 'next') launch();
      } else if (event.type === 'contact') {
        if (state === 'flying' && event.crash) {
          finishBird(event);
          enter('impact');
        }
      } else if (event.type === 'capture') {
        if (state === 'flying' && people.capture(event.id)) {
          doneBy.set(event.id, mission.birds.used);
          if (over()) {
            endFlight(lastTime);
            enter('result');
          }
        }
      } else if (event.type === 'abandon') {
        if (state === 'flying') {
          abandoned = true;
          giveUp('left');
        } else if (state === 'next') {
          abandoned = true;
          enter('result');
        }
      } else if (event.type === 'skip') {
        if (state === 'spotter') afterBird();
      }
      return mission.state;
    },
  };
  return mission;
}
