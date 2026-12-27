/*
 * mission.js: the hunt as a pure state machine. No DOM, no Three.js, no
 * clock of its own, no Math.random(): it only sees the events it is handed,
 * and what they do to the men it does through `people`.
 *
 *   createMission({ seed, terrain, hunt, people, props, words, pace, level, page }) -> {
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
 *     tally,        null, or { out, enough }: for a hunt that asks for a number of
 *                   them, how many it has by now. Things before men where it
 *                   asks for both; out is never more than enough
 *     asksForThings,   the tally is of things
 *     focus,        { x, y, z } the last detonation, for the spotter camera,
 *                   or null
 *     lastStrike,   how the last bird ended (buildStrike below), or null
 *     result,       null until 'result' (buildResult below)
 *     dispatch(event) -> state
 *   }
 * hunt is placeHunt's, people createPeople's, props createProps's or null. words is dossier.js
 * ({ makeFile, closing, intelLine }); tests hand in their own. level is a
 * sortie of ladder.js, or null: three birds and the seed's own hunt. pace is
 * 'real' (without it) or 'quick'. page is what the player has read already
 * (deck.page() of deck.js), for the lines of the report; it goes into the result
 * as it is, and without it the seed alone chooses them.
 *
 * Events:
 *   { type: 'launch' }       the next bird goes up: from 'briefing' and 'next'
 *   { type: 'frame', time, telemetry }
 *                            once per rendered frame in every state after the
 *                            briefing. time is seconds of unpaused game time;
 *                            telemetry matters only while 'flying'
 *   { type: 'contact', ... } from src/sim/flight.js, see there
 *   { type: 'heard', event } something a man did (people.takeEvents), whatever
 *                            the state: only the report wants to know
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
 * air, that ends it too. A crowd is different: where the hunt has an `enough`
 * it is over once so many are dead, captured or wounded, and nobody has to
 * look for the last three.
 *
 * THINGS. A hunt may ask for things as well, or instead (src/targets/goal.js):
 * one that is broken or thrown is out of it.
 *
 * QUICK PACE has no 'next': 'spotter' goes to 'flying' by itself, and the
 * bird is already counted. QUICK_SECONDS holds its waits: the static, the
 * spotter's view after a hit on somebody, after one on a vehicle, which
 * takes its time to stop, and after a miss. A bird given up
 * goes through the static alone, so that the state always changes between
 * two birds; a thing worth a look of its own (strike.encore) keeps it there until
 * that has come down and been seen. Whoever sees 'flying' come has to spawn mission.launch.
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
import { floorAt } from '../world/deck.js';
import { WASHER_RADIUS } from './blast.js';
import { WASHER_SIZE } from '../targets/hunt.js';
import { PROP_TYPES, encoreOf, quietAfter, rainsUntil } from '../targets/props.js';
import { tally, leftOf, countsHurt } from '../targets/goal.js';
import { describeHit } from './hitlocation.js';
import { createFacts, countStrikes, didSomething } from './facts.js';
import * as dossier from './dossier.js';

export const BIRDS = 3;
export const IMPACT_SECONDS = 1.0;
export const SPOTTER_SECONDS = 6.0;
export const QUICK_SECONDS = Object.freeze({ impact: 0.25, hit: 2.5, wreck: 3.6, miss: 0.9, encore: 1.7 });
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

/* Things that are still in the air are waited for, and looked at. Seconds. */
const LAST_DOWN = Object.freeze({ more: 0.7, most: 5 });

/* A box seen square on is a square: turn the washing machine this far. */
const DOOR_ASIDE = 0.45;

const SCENERY = new Set(['ground', 'tree', 'house']);

/* [prop] -> how many of each type, in the order they come in. Two of one name,
 * rolled up and laid out, are one. */
function kindsOf(list) {
  const kinds = new Map();
  for (const { type, state } of list) {
    const name = PROP_TYPES[type]?.name ?? type;
    if (!kinds.has(name)) kinds.set(name, { type, out: 0, all: 0 });
    const kind = kinds.get(name);
    kind.all += 1;
    if (state !== 'whole') kind.out += 1;
  }
  return [...kinds.values()];
}

/* From a point to the nearest part of the washing machine, metres. */
function toWasher({ x, y, z }, pos) {
  const flat = Math.max(0, Math.hypot(pos.x - x, pos.y - y) - WASHER_SIZE.width / 2);
  return Math.hypot(flat, Math.max(0, z - pos.z, pos.z - z - WASHER_SIZE.height));
}

export function createMission({ seed, terrain, hunt, people, props = null, words = dossier, pace = 'real', level = null, page = null }) {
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
  const facts = createFacts(people);
  let now = 0;              // game time at the latest frame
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
  const counts = () => tally({ hunt, people, props });
  const over = () => (target ? target.destroyed : counts().done);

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
   * there instead of one, or asked for as well; or null. */
  function nearest(pos) {
    let best = target && !target.destroyed ? toWasher(target, pos) : null;
    for (const p of [...people.list.filter(atLarge), ...leftOf({ hunt, people, props }).filter((q) => q.size)]) {
      const d = Math.hypot(p.x - pos.x, p.y - pos.y, p.z + (p.height ?? p.size[2]) / 2 - pos.z);
      if (best === null || d < best) best = d;
    }
    return best;
  }

  /* A bird that has flown for less than that has less to show. */
  function replayOf(strike, flown) {
    const lead = Math.min(REPLAY.lead, flown);
    return lead >= REPLAY.least && (!quick || didSomething(strike)) ? { lead, seconds: replaySeconds(lead) } : null;
  }

  /*
   * One bird's end:
   *   bird          1, 2, 3
   *   kind          'person' | 'vehicle' | 'ground' | 'tree' | 'house' |
   *                 'washer' | 'prop' | 'trigger' | 'shot' | 'left' (abandoned) |
   *                 'strayed' (too high or too far out)
   *   impactSpeed   m/s; relative to what it struck
   *   casualties    what people.wreck and people.blast returned: everyone
   *                 near enough to notice, unhurt ones with after 'ok'
   *   where, verdict   vehicle: the place struck and the damage; the
   *                 washing machine, when this one did it: its name and
   *                 'destroyed'; a thing: its name, and null; else null
   *   wrecks        [{ slot, verdict }]: every vehicle this bird left the
   *                 worse for it, struck or only near enough
   *   things        what props.wreck and props.blast returned: every thing it
   *                 broke or threw
   *   encore        null, or encoreOf(things): what the spotter looks at last
   *   rains         seconds that things are high up in the air after it
 *   spared        null, or the slot of the vehicle that would have had it, but for
 *                 what is built round it (`shields` in props.js)
 *   dud           true: it struck something full of air (`soft` in props.js),
 *                 and the warhead did not go off. Nobody is hurt by that
   *   cause         'ground' | 'tree' | 'house' when it struck that, else null
   *   nearest       metres to the nearest man at large just before it went
   *                 off, or null when there was none
   *   replay        { lead, seconds }: the spotter's view starts this long
   *                 before the contact and takes so long to get to it; or null
   */
  function buildStrike(contact, without) {
    const strike = {
      bird: mission.birds.used, kind: contact?.kind ?? without, impactSpeed: contact?.speed ?? 0,
      casualties: [], where: null, verdict: null, wrecks: [], things: [], encore: null, rains: 0,
      cause: contact && SCENERY.has(contact.kind) ? contact.kind : null, nearest: null, replay: null, dud: false, spared: null,
    };
    const pos = contact?.pos ?? lastPos;
    if (pos) strike.nearest = nearest(pos);
    if (!contact || contact.kind === 'shot') return strike;
    if (contact.kind === 'prop' && PROP_TYPES[props.list[contact.prop].type].soft) {
      strike.dud = true;
      strike.where = PROP_TYPES[props.list[contact.prop].type].name;
      strike.things.push(...props.bump(contact.prop, pos));
      strike.encore = encoreOf(strike.things);
      strike.replay = replayOf(strike, contact.time);
      return strike;
    }
    const were = (people.vehicles ?? []).map((v) => v.verdict);
    /* What is built round a vehicle takes it, or has a gap there. */
    const sheltered = new Set();
    hunt.vehicles.forEach((vehicle, slot) => {
      const own = contact.kind === 'vehicle' && contact.vehicle === slot;
      const round = props?.shelter?.(slot, pos, own ? contact.local : null) ?? null;
      if (round !== null && round.thing !== null) {
        sheltered.add(slot);
        strike.spared = own || round.near ? slot : strike.spared;
        if (own) strike.where = PROP_TYPES[props.list[round.thing].type].name;
      } else if (own || round?.near) {
        const hit = describeHit(vehicle, round?.local ?? contact.local);
        strike.where = hit.where;
        strike.verdict = hit.verdict;
        strike.casualties.push(...people.wreck(slot, hit.verdict, contact.point ?? pos));
      }
    });
    if (target && !target.destroyed && (contact.kind === 'washer' || strike.nearest <= WASHER_RADIUS)) {
      target.destroyed = true;
      strike.where = 'the washing machine';
      strike.verdict = 'destroyed';
    }
    strike.casualties.push(...people.blast(pos, { direct: contact.kind === 'person' ? contact.person : null, sheltered }));
    (people.vehicles ?? []).forEach((v, slot) => {
      if (v.verdict === were[slot]) return;
      strike.wrecks.push({ slot, verdict: v.verdict });
      if (props) strike.things.push(...props.wreck(slot, v.verdict, pos));
    });
    if (contact.kind === 'prop') strike.where = PROP_TYPES[props.list[contact.prop].type].name;
    if (props) strike.things.push(...props.blast(pos, { direct: contact.kind === 'prop' ? contact.prop : null }));
    for (const c of strike.casualties) {
      if (c.after !== c.before) doneBy.set(c.id, strike.bird);
      facts.hear({ type: 'blast', id: c.id }, now);
    }
    strike.encore = encoreOf(strike.things);
    strike.rains = rainsUntil(strike.things);
    strike.replay = replayOf(strike, contact.time);
    return strike;
  }

  /* without: what it is called when nothing was struck. */
  function finishBird(contact, without = 'left') {
    endFlight(contact ? contact.time : lastTime);
    if (contact) {
      track(contact.pos);
      /* A bird that was shot down falls. */
      const down = contact.kind === 'shot' ? floorAt(terrain, contact.pos.x, contact.pos.y) : contact.pos.z;
      mission.focus = { x: contact.pos.x, y: contact.pos.y, z: down };
    }
    mission.lastStrike = buildStrike(contact, without);
    strikes.push(mission.lastStrike);
  }

  function afterBird() {
    if (over() || mission.birds.left <= 0) return enter('result');
    if (!quick) return enter('next');
    /* The washing machine is where it was, and so is the way to it. */
    const left = leftOf({ hunt, people, props });
    const first = level?.first === 'vehicle' ? left.filter((q) => q.vehicle !== null) : [];
    mission.launch = level?.launch.same ? plan.launch : nextLaunch({ seed, terrain, left: first.length > 0 ? first : left, vehicles: hunt.vehicles, from: lastPos, bird: mission.birds.used + 1, level }) ?? plan.launch;
    return launch();
  }

  function secondsOf(state) {
    if (state === 'impact') return quick ? QUICK_SECONDS.impact : IMPACT_SECONDS;
    const before = mission.lastStrike.replay?.seconds ?? 0;
    if (!quick) return before + SPOTTER_SECONDS;
    const { lastStrike } = mission;
    const wrecked = lastStrike.wrecks.some((w) => w.verdict !== 'damaged');
    const after = wrecked ? QUICK_SECONDS.wreck : didSomething(lastStrike) ? QUICK_SECONDS.hit : QUICK_SECONDS.miss;
    /* Not before the last of it has come down. */
    const { things, encore } = lastStrike;
    const down = things.length > 0 ? Math.min(LAST_DOWN.most, quietAfter(things) + LAST_DOWN.more) : 0;
    return before + Math.max(after, down, encore ? encore.after + (encore.stays ?? QUICK_SECONDS.encore) : 0);
  }

  /*
   *   outcome      'cleared'    every man dead or captured, or the washing
   *                             machine destroyed; or as many of the men and
   *                             things as the hunt asks for
   *                'partial'    somebody dead, captured or wounded, or something
   *                             that was asked for broken
   *                'abandoned'  nobody touched, and the player walked away
   *                'nothing'    nobody touched
   *   kind, vehicle (its type, or null), birdsUsed, birdsTotal, flightTime
   *   (s, motors on, all birds), distance (m)
   *   people       [{ id, fate, surrendered, how, bird, file }]
   *                fate 'dead' | 'wounded' | 'captured' | 'escaped'; how
   *                'direct' | 'blast' | 'vehicle' | 'bled' | null; bird the
   *                one that did it, also to a man who bled out later
   *   enough, out  only for a hunt that asks for a number of them: how many
   *                it asked for, and how many are dead, captured or wounded
   *   things       only where it asks for things: { out, enough, all, kinds:
   *                [{ type, out, all }] }, those that count, by type
   *   machines     only where it asks for vehicles, and has had one or nobody
   *                at all: { out, kinds }, the same of those
   *   sortie       level.id, or null
   *   target       only for a hunt with nobody in it, people then being []:
   *                { type, destroyed }
   *   strikes      one per bird, in order
   *   facts        { men: { [id]: about(id) }, ...countStrikes() }: facts.js
   *   page         as it was handed in
   *   ledger, line from words.closing
   */
  function buildResult() {
    const men = people.list.map((p) => ({
      id: p.id,
      fate: p.health === 'dead' ? 'dead' : p.captured ? 'captured' : p.health === 'wounded' ? 'wounded' : 'escaped',
      surrendered: p.surrendered,
      how: p.how,
      bird: doneBy.get(p.id) ?? null,
      file: words.makeFile(seed, p.id, page),
    }));
    let outcome = 'nothing';
    if (over()) outcome = 'cleared';
    else if (men.some((m) => m.fate !== 'escaped') || counts().things?.out > 0) outcome = 'partial';
    else if (abandoned) outcome = 'abandoned';
    const result = { outcome, kind: hunt.kind, vehicle: hunt.vehicles[0]?.type ?? null, birdsUsed: mission.birds.used, birdsTotal: total, flightTime, distance, people: men, strikes, page, sortie: level?.id ?? null };
    result.facts = { men: Object.fromEntries(men.map((m) => [m.id, facts.about(m.id)])), ...countStrikes(strikes, distance, flightTime) };
    if (hunt.enough !== undefined) Object.assign(result, { enough: hunt.enough, out: counts().men?.out ?? 0 });
    if (counts().things) result.things = { ...counts().things, kinds: kindsOf(props.list.filter((p) => p.counts)) };
    const { vehicles } = counts();
    if (vehicles && (vehicles.out > 0 || outcome === 'nothing' || outcome === 'abandoned')) {
      const { out } = vehicles;
      result.machines = { out, kinds: kindsOf(hunt.vehicles.map(({ type }, slot) => ({ type, state: people.vehicles[slot].verdict ?? 'whole' }))) };
    }
    if (target) result.target = { type: target.type, destroyed: target.destroyed };
    const { ledger, line } = words.closing(result, seed, page);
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
    now = time;
    facts.frame(time);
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
    brief: { ...plan.brief, intel: level?.order ?? words.intelLine(hunt.kind, hunt.people.length, seed, hunt.vehicles[0]?.type ?? null, page) },
    birds: { total, used: 0, left: total },
    astray: false,
    target,
    get tally() {
      const { men, things, done } = counts();
      const n = things ?? (countsHurt(hunt) ? men : null);
      /* It was settled in another way: nobody asks for that number any more. */
      if (done && n && n.out < n.enough) return null;
      /* One of one is no score. */
      return n && !target && n.enough > 1 ? { out: Math.min(n.out, n.enough), enough: n.enough } : null;
    },
    asksForThings: hunt.goal?.things !== undefined,
    focus: null,
    lastStrike: null,
    result: null,

    dispatch(event) {
      const { state } = mission;
      if (event.type === 'frame') {
        onFrame(event);
      } else if (event.type === 'heard') {
        facts.hear(event.event, now);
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
