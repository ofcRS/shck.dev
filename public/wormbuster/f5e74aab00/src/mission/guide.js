/*
 * guide.js: the help. It knows where they are, and says as much of it as the
 * sortie, the player's setting and the time already lost call for: an arrow,
 * brackets, a circle that closes, and the second operator, who sits beside
 * you and is not impressed. Pure: src/ui/guide.js draws the answer.
 *
 *   createGuide({ level, setting, failures, terrain, area, words, voice }) -> {
 *     update({ time, telemetry, targets, trail, dt, holding, quiet }) -> cue,
 *     target,      what the drone could be told to fly at now, one of
 *                  `targets`, or null: in the frame, within the lock range
 *                  and with nothing solid between. For flight.setLock. It
 *                  does not depend on the setting. While `holding` it stays
 *                  on the one it was on, in the frame or not: a drone that
 *                  noses over at him must not lose him by it. Something
 *                  solid between them still breaks it, except in the last
 *                  metres, when there is no stopping
 *     lockRange,   metres: level.lock, wider after failures
 *     help,        'full' | 'some' | 'none', raised after failures
 *     setSetting(setting),   the player has changed his mind in the air
 *   }
 *   listTargets({ hunt, people, props, mission, poses, scale }) -> targets
 *                scale is the sortie's level.men.blastScale
 *
 * One guide lasts one sortie, through all its birds. Call update once a
 * frame while flying. level is one of ladder.js, as it is: the guide raises
 * the help itself from `failures`, how many times in a row it was failed.
 * setting is 'auto' | 'always' | 'off'. area is mission.targetArea; without
 * terrain nothing is ever hidden. time and dt are seconds of game time;
 * trail is hunt.people[0]?.trail, or null; holding is true while the
 * player has the drone fly at guide.target. words is dossier.js
 * ({ operatorLine }). voice is src/ui/voice.js: the operator asks it before he
 * says anything; without one he keeps the same silence by himself. quiet is true
 * while his line would not be seen, and then he saves it.
 *
 * WHAT HE SAYS is what the picture does not show: that somebody shoots, has his
 * hands up, may give up, is behind something, how to hit what moves. Which way to
 * turn is the arrow's business.
 *
 *   target = { id, type: 'man' | 'vehicle' | 'washer' | 'thing', x, y, z, vx, vy, vz,
 *              foot, height, width, pose, reach }
 *            x, y, z is the middle of it, foot the z of its lowest part. id:
 *            the man's, or 'vehicle' or 'washer' or 'prop 3'. A thing on a
 *            vehicle is the vehicle, and whatever the hunt does not ask for
 *            (goal.js) is nothing. Men inside a vehicle are
 *            the vehicle until they get off; men on top of one are men. reach:
 *            a charge this near the middle of it does something to it, metres
 *
 *   cue = { arrow:   { bearing, distance, x, y, z } | null,  bearing in
 *                    radians from the drone's nose, + to the LEFT, as
 *                    headings go here; metres over the ground; the point
 *                    meant, the top of a man. x, y, z only with a terrain
 *           bracket: { id, locked, x, y, z, height, width } | null,  whom to
 *                    frame, in the physics frame; locked: it is `target`
 *           area:    { x, y, radius } | null,
 *           line:    string | null }                8 words at most
 *
 * HOW MUCH. 'always' is full help and 'off' is none, except that whoever can
 * be locked is always bracketed: that is the drone talking.
 *   full   the arrow all the time, the brackets within 250 m. When the
 *          level points at the trail, the arrow leads to it, then along it,
 *          and there are no brackets until he is near
 *   some   an arrow to the circle; after 20 s without a sight of them the
 *          circle halves, after 40 s the arrow is on him, after 60 s the
 *          brackets too. Whoever is lost again after that has a small
 *          circle where he was, the clock goes on from 20 s, and once he has
 *          been about for 20 s he is bracketed whenever he is in sight
 *   none   nothing, and after 90 s the arrow
 * With level.riddle, seconds, finding out which of them it is belongs to the
 * hunt: for so long he only knows where they all are, unless the player has asked
 * for 'always'. A lost bird takes 20 s off that too.
 * A lost bird moves the clock on 20 s. The circle never closes on the wrong
 * place: it is dragged along when they leave it.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { VEHICLE_LAYOUT } from '../targets/layout.js';
import { disablesAt } from '../targets/people.js';
import { reachOf } from '../targets/props.js';
import { WASHER_RADIUS, WOUND_RADIUS } from './blast.js';
import { WASHER_SIZE } from '../targets/hunt.js';
import { inFrame, sightLine } from '../targets/sight.js';
import { leftOf, tally } from '../targets/goal.js';
import { floorAt } from '../world/deck.js';
import { helpedLevel } from './ladder.js';
import * as dossier from './dossier.js';

/* Seconds without a sight of them. */
const HALVE_AFTER = 20;
const POINT_AFTER = 40;
const BRACKET_AFTER = 60;
const NONE_AFTER = 90;
const BIRD_COSTS = 20;
/* Found, and still there after this long: he is a slippery one. */
const STILL_THERE = 20;
/* Metres. A man is seen within the first, a vehicle within the second. */
const SEEN_WITHIN = 60;
const SEEN_VEHICLE = 130;
/* A thing as high as that is seen like a vehicle. */
const LARGE = 1.5;
const BRACKET_WITHIN = 250;
const BRACKET_TRAIL = 80;
/* The circle round the place where he was last seen, and the least it
 * closes to, with a drone that sees nothing in it. */
const SEEN_AREA = 40;
const AREA_LEAST = 20;
/* Held already, he is kept out to this many times the lock range, and
 * whatever is in the way within so many metres. */
const HOLD_REACH = 1.5;
const COMMITTED = 10;
/* The arrow leads to the trail until the drone is this near it, and then
 * this far on along it. */
const TRAIL_JOIN = 35;
const TRAIL_AHEAD = 45;
/* Another man takes over from this one only when he is this much nearer. */
const SWITCH = 0.75;

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const plan = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export function listTargets({ hunt, people, props = null, mission = null, poses = null, scale = 1 }) {
  const out = [];
  const { target } = hunt;
  if (target && !mission?.target?.destroyed) {
    out.push({
      id: target.type, type: target.type, x: target.x, y: target.y, z: target.z + WASHER_SIZE.height / 2,
      vx: 0, vy: 0, vz: 0, foot: target.z, height: WASHER_SIZE.height, width: WASHER_SIZE.width, pose: null, reach: WASHER_RADIUS,
    });
  }
  const inside = new Set();
  /* A vehicle that is asked for by itself, whoever is in it. */
  const { vehicles: machines } = hunt.goal?.vehicles === undefined ? {} : tally({ hunt, people, props });
  if (machines && machines.out < machines.enough) {
    hunt.vehicles.forEach((_, slot) => {
      if (poses?.[slot] && !['disabled', 'destroyed'].includes(people.vehicles[slot].verdict)) addVehicle(slot, poses[slot]);
    });
  }
  const left = hunt.goal ? leftOf({ hunt, people, props }) : people.list;
  for (const p of left) {
    if (p.health === 'dead' || p.captured) continue;
    const pose = p.vehicle === null ? null : poses?.[p.vehicle];
    const moving = pose?.on ? pose : null;
    if (p.vehicle !== null && (p.size || !VEHICLE_LAYOUT[hunt.vehicles[p.vehicle].type].open)) {
      if (inside.has(p.vehicle)) continue;
      addVehicle(p.vehicle, moving ?? p, moving ?? { vx: p.speed * Math.cos(p.heading), vy: p.speed * Math.sin(p.heading), vz: 0 });
      continue;
    }
    if (p.size) {
      const [along, across, up] = p.size;
      out.push({
        id: `prop ${p.id}`, type: 'thing', x: p.x, y: p.y, z: p.z + up / 2, vx: 0, vy: 0, vz: 0,
        foot: p.z, height: up, width: Math.max(along, across), pose: null, reach: Math.min(along, across) / 2 + reachOf(p.type, scale),
      });
      continue;
    }
    out.push({
      id: p.id, type: 'man', x: p.x, y: p.y, z: p.z + p.height / 2,
      vx: moving?.vx ?? p.speed * Math.cos(p.heading), vy: moving?.vy ?? p.speed * Math.sin(p.heading), vz: moving?.vz ?? 0,
      foot: p.z, height: p.height, width: Math.max(0.8, 2 * p.radius), pose: p.pose, reach: WOUND_RADIUS * scale,
    });
  }
  return out;

  function addVehicle(slot, at, { vx, vy, vz } = at) {
    inside.add(slot);
    const v = hunt.vehicles[slot];
    out.push({
      id: 'vehicle', type: 'vehicle', x: at.x, y: at.y, z: at.z + v.clearance + v.height / 2, vx, vy, vz,
      foot: at.z + v.clearance, height: v.height, width: v.length, pose: null, reach: v.width / 2 + disablesAt(v.type, scale),
    });
  }
}

/* ---- The second operator. ---- */

/* One thing at a time: how long it is up, and how long he then keeps his
 * mouth shut (the two make the eight seconds of voice.js); the same subject waits
 * longer, and longer each time. Seconds. */
const LINE_SECONDS = 2.4;
const LINE_GAP = 5.6;
const SAME_GAP = 9;
/* What has just changed is still news for this long, and advice about the
 * last bird is good for this much of the next one. */
const NEWS_SECONDS = 2.5;
const ADVICE_SECONDS = 6;
/* The last bird came this near him and then went on for at least so far. */
const WENT_BY = 15;
const AND_ON = 10;
/* A tree this near him could be him. */
const BUSH = 12;

function createOperator(words, seed, voice, own = {}) {
  let line = null;
  let until = -Infinity;
  const lastSaid = {};
  const count = {};
  return {
    /* wants: subjects in order of importance, keys of dossier.js OPERATOR. */
    speak(wants, him, time, quiet) {
      if (line !== null && time < until) return line;
      line = null;
      if (quiet || time < until + (voice ? 0 : LINE_GAP)) return null;
      for (const subject of wants) {
        const n = (count[subject] ?? -1) + 1;
        if (time < (lastSaid[subject] ?? -Infinity) + n * SAME_GAP) continue;
        /* A special has things of its own to say (specials.js). */
        const text = own[subject]?.[n % own[subject].length] ?? words.operatorLine(subject, seed, n, him.type === 'washer' || him.type === 'thing');
        if (!text) continue;
        if (voice && !voice.take()) return null;
        lastSaid[subject] = time;
        count[subject] = n;
        line = text;
        until = time + LINE_SECONDS;
        return line;
      }
      return null;
    },
  };
}

/* ---- The guide. ---- */

export function createGuide({ level, setting: first = 'auto', failures = 0, terrain = null, area = null, words = dossier, voice = null }) {
  const helped = helpedLevel(level, failures);
  let setting;
  let help;
  const operator = createOperator(words, level.seed ?? 0, voice, level.words?.operator);
  /* Seconds since anybody was seen, and in the air at all. */
  let clock = 0;
  let halved = false;
  let riddle = level.riddle ?? 0;
  let circle = area ? { x: area.x, y: area.y, radius: area.radius } : null;
  let bird = null;
  let pick = null;            // id of the one this is about
  let everSeen = false;
  let foundFor = 0;           // seconds since he was first seen
  let trailAt = -1;           // last trail point reached, -1 before the first
  let news = null;            // what has just changed: a subject, and until when
  let held = null;            // id of the last frame's guide.target
  let closest = Infinity;     // metres, this bird so far
  let latest = Infinity;      // and where it was last
  let adviceUntil = -Infinity;

  const clear = (pos, target, crowns) => terrain === null || sightLine(terrain, pos, target, { crowns });

  /* The one nearest, and he stays the one until another is much nearer. Where
   * the vehicle is what it is all about, that, for as long as there is one. */
  function choose(all, pos) {
    const first = helped.first ? all.filter((t) => t.type === helped.first) : [];
    const targets = first.length > 0 ? first : all;
    let best = null;
    for (const t of targets) if (!best || apart(t, pos) < apart(best, pos)) best = t;
    const same = targets.find((t) => t.id === pick);
    if (same && best && apart(best, pos) > SWITCH * apart(same, pos)) best = same;
    pick = best ? best.id : null;
    return best;
  }

  /* Anybody who can be locked, the chosen one before the others. */
  function lockable(targets, chosen, telemetry, holding) {
    if (!(helped.lock > 0)) return null;
    const { pos } = telemetry;
    const kept = holding && targets.find((t) => t.id === held);
    if (kept) {
      const far = apart(kept, pos);
      if (far < COMMITTED || (far < HOLD_REACH * helped.lock && clear(pos, kept, true))) return kept;
    }
    const order = [chosen, ...targets.filter((t) => t !== chosen).sort((a, b) => apart(a, pos) - apart(b, pos))];
    return order.find((t) => t && apart(t, pos) < helped.lock && inFrame(telemetry, t) && clear(pos, t, true)) ?? null;
  }

  /* The circle goes where they go, and closes round them. */
  function keepCircle(him, now) {
    if (!circle) return;
    if (!halved && clock >= HALVE_AFTER) {
      halved = true;
      /* Only 'some' help draws the circle he is talking about. */
      if (help === 'some') news = { subject: 'halved', until: now + NEWS_SECONDS };
      const radius = Math.max(AREA_LEAST, circle.radius / 2);
      const k = radius / circle.radius;
      circle = { x: him.x + (circle.x - him.x) * k, y: him.y + (circle.y - him.y) * k, radius };
    }
    const d = plan(circle, him);
    const most = 0.85 * circle.radius;
    if (d > most) {
      circle.x = him.x + ((circle.x - him.x) * most) / d;
      circle.y = him.y + ((circle.y - him.y) * most) / d;
    }
  }

  /* Where on his trail to send the drone, or null at the end of it. The
   * point only ever moves on, towards him. */
  function alongTrail(trail, pos) {
    let near = 0;
    for (let i = 1; i < trail.length; i += 1) if (plan(trail[i], pos) < plan(trail[near], pos)) near = i;
    if (trailAt < 0) {
      if (plan(trail[near], pos) > TRAIL_JOIN) return { x: trail[near].x, y: trail[near].y };
      trailAt = near;
    }
    if (plan(trail[near], pos) < TRAIL_JOIN) trailAt = Math.max(trailAt, near);
    let left = TRAIL_AHEAD;
    for (let i = trailAt + 1; i < trail.length; i += 1) {
      left -= plan(trail[i], trail[i - 1]);
      if (left <= 0) return trail[i];
    }
    return null;
  }

  const arrowTo = (telemetry, spot) => {
    const { pos } = telemetry;
    const arrow = { bearing: wrap(Math.atan2(spot.y - pos.y, spot.x - pos.x) - (telemetry.heading ?? 0)), distance: plan(spot, pos) };
    if (terrain) Object.assign(arrow, { x: spot.x, y: spot.y, z: spot.type ? spot.foot + spot.height : floorAt(terrain, spot.x, spot.y) });
    return arrow;
  };

  const guide = {
    target: null,
    lockRange: helped.lock,
    help: null,

    setSetting(next) {
      setting = next;
      help = setting === 'always' ? 'full' : helped.help;
      guide.help = setting === 'off' ? 'none' : help;
    },

    update({ time, telemetry, targets, trail = null, dt = 0, holding = false, quiet = false }) {
      const cue = { arrow: null, bracket: null, area: null, line: null };
      const { pos } = telemetry;
      const him = choose(targets, pos);
      guide.target = him ? lockable(targets, him, telemetry, holding) : null;
      const bracketOf = (t) => ({ id: t.id, locked: t === guide.target, x: t.x, y: t.y, z: t.z, height: t.height, width: t.width });
      if (guide.target) cue.bracket = bracketOf(guide.target);
      const lost = guide.target ? null : targets.find((t) => t.id === held);
      held = guide.target?.id ?? null;
      if (!him || setting === 'off') return cue;
      if (lost && apart(lost, pos) < helped.lock && !clear(pos, lost, true)) news = { subject: 'broken', until: time + NEWS_SECONDS };

      riddle -= dt;
      if (bird !== null && telemetry.bird > bird) {
        clock += BIRD_COSTS;
        riddle -= BIRD_COSTS;
        if (closest < WENT_BY && latest > closest + AND_ON) adviceUntil = time + ADVICE_SECONDS;
        closest = Infinity;
      }
      bird = telemetry.bird ?? bird;
      const distance = apart(him, pos);
      latest = distance;
      closest = Math.min(closest, distance);
      const framed = inFrame(telemetry, him);
      const seen = framed && distance < (him.type === 'vehicle' || (him.type === 'thing' && him.height > LARGE) ? SEEN_VEHICLE : SEEN_WITHIN) && clear(pos, him, false);
      if (seen) {
        clock = Math.min(clock, HALVE_AFTER);
        halved = true;
        circle = { x: him.x, y: him.y, radius: Math.min(SEEN_AREA, circle?.radius ?? SEEN_AREA) };
      } else {
        clock += dt;
        keepCircle(him, time);
      }

      if (everSeen) foundFor += dt;
      const slippery = foundFor > STILL_THERE;

      const onTrail = help === 'full' && helped.pointAt === 'trail' && trail?.length > 1 && !everSeen;
      let spot = null;
      if (help === 'full') {
        const lead = onTrail && distance > BRACKET_TRAIL ? alongTrail(trail, pos) : null;
        spot = lead ?? him;
        if (!cue.bracket && distance < (onTrail ? BRACKET_TRAIL : BRACKET_WITHIN) && clear(pos, him, false)) cue.bracket = bracketOf(him);
      } else if (help === 'some') {
        if (clock >= POINT_AFTER) spot = him;
        else if (circle) {
          if (!seen) cue.area = { ...circle };
          if (plan(circle, pos) > circle.radius) spot = circle;
        }
        if (!cue.bracket && (clock >= BRACKET_AFTER || (seen && slippery))) cue.bracket = bracketOf(him);
      } else if (clock >= NONE_AFTER) {
        spot = him;
      }
      if (spot) cue.arrow = arrowTo(telemetry, spot);

      if (help !== 'none') cue.line = operator.speak(remarks({ time, telemetry, him, framed, seen, distance }), him, time, quiet);
      if (seen) everSeen = true;
      if (riddle > 0 && setting !== 'always') {
        guide.target = null;
        cue.bracket = null;
        cue.area = area && !seen && help === 'some' ? { ...area } : null;
        cue.arrow = area && help === 'some' && plan(area, pos) > area.radius ? arrowTo(telemetry, area) : null;
      }
      return cue;
    },
  };

  /* What there is to say now, the most pressing first: subjects of
   * dossier.js OPERATOR. */
  function remarks({ time, telemetry, him, framed, seen, distance }) {
    const wants = [];
    const { speed = 0, altitude = 0 } = telemetry;
    const near = distance < SEEN_WITHIN;
    if (him.pose === 'aim' && near && speed < 9) wants.push('hover');
    if (him.pose === 'handsup' && near) wants.push('hands');
    if (level.id === 'hands' && him.pose !== 'handsup' && distance < 110 && framed && speed > 7) wants.push('slow');
    if (time < adviceUntil) wants.push('wentby');
    if (seen && !everSeen) wants.push(terrain?.trees.some((t) => plan(t, him) < BUSH) ? 'bush' : 'seen');
    if (news && time < news.until) wants.push(news.subject);
    if (altitude > 70) wants.push('high');
    if (everSeen && near && framed && !seen) wants.push(terrain?.town ? 'corner' : 'hidden');
    if (seen && Math.hypot(him.vx, him.vy) > 6) wants.push('lead');
    if (level.id === 'armour' && distance < 150 && framed) wants.push('soft');
    if (level.light === 'evening' && !telemetry.thermal && !seen && clock > 8) wants.push('thermal');
    return wants;
  }

  guide.setSetting(first);
  return guide;
}
