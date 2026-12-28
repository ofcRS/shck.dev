/*
 * replay.js: the last two seconds of a bird, kept, so that the second drone
 * can show the hit from a moment before it. Who draws it is huntscene.js.
 * Pure: no Three.js, no DOM, so it is tested under Bun.
 *
 *   createReplay(people, vehicleCount) -> {
 *     record(state, poses, marks?, stale?),
 *                       once a frame while a bird flies, and once more at the
 *                       contact BEFORE anybody is struck. state is flight.curr
 *                       (its own clock is the time), poses
 *                       flight.vehiclePoses. marks: up to MARKS numbers of
 *                       the caller's, given back as they were. stale: the
 *                       poses are from before this instant, and the last ones
 *                       are carried on by their speed instead
 *     clear(),          a new bird: forget the last one
 *     empty,            nothing has been recorded
 *     begin(lead),      from `lead` seconds before the last record
 *     advance(dt),      dt seconds of the player's time; the last stretch
 *                       goes slower (REPLAY in src/mission/mission.js)
 *     seek(left),       or any moment: seconds before the contact, 0 the
 *                       contact itself
 *     playing,          from begin until it has got there
 *     left,             seconds before the contact
 *     frame,            the moment itself: { bird: { x, y, z, qw, qx, qy, qz },
 *                       people, poses, marks }. people and poses are what
 *                       peoplemesh.js and vehicles.js take. One object, always
 *                       the same; each seek writes it anew
 *   }
 *   leftAfter(seconds, lead) -> seconds before the contact, so long after the
 *                       beginning
 *
 * Everything lies in buffers made once; recording allocates nothing. A bird
 * that was put somewhere else (a jump no drone can fly, which is what the
 * browser check does) has its replay begin after the jump: until then it
 * hangs where it landed.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ST } from '../sim/sim.js';
import { REPLAY, replaySeconds } from '../mission/mission.js';

/* This many records, of which any three take up at least so many seconds:
 * over two seconds of them, however fast the screen is. */
const ROOM = 512;
const APART = 0.008;
export const MARKS = 6;
/* Metres a second beyond which it was put there and did not fly. */
const JUMP = 120;

const BIRD = [ST.X, ST.Y, ST.Z, ST.QW, ST.QX, ST.QY, ST.QZ];
const BIRD_FIELDS = ['x', 'y', 'z', 'qw', 'qx', 'qy', 'qz'];
/* Of a man: what goes on between two records, and what changes all at once. */
const MAN_FLOWS = ['x', 'y', 'z', 'heading', 'speed', 'phase', 'poseTime', 'height', 'lean'];
const MAN_HOLDS = ['pose', 'health', 'vehicle', 'seat', 'armed', 'thrown', 'captured', 'surrendered'];
const HEADING = MAN_FLOWS.indexOf('heading');
const POSE_FLOWS = ['x', 'y', 'z', 'hx', 'hy', 'speed'];
const SPEED = POSE_FLOWS.indexOf('speed');

export function leftAfter(seconds, lead) {
  const slow = Math.min(lead, REPLAY.slow);
  const fast = lead - slow;
  if (seconds < fast) return lead - Math.max(0, seconds);
  return seconds >= replaySeconds(lead) - 1e-9 ? 0 : slow - (seconds - fast) * REPLAY.rate;
}

export function createReplay(people, vehicleCount) {
  const men = people.length;
  const times = new Float64Array(ROOM);
  const bird = new Float64Array(ROOM * BIRD.length);
  const flows = new Float64Array(ROOM * men * MAN_FLOWS.length);
  const holds = new Array(ROOM * men * MAN_HOLDS.length).fill(null);
  const cars = new Float64Array(ROOM * vehicleCount * POSE_FLOWS.length);
  const seen = new Uint8Array(ROOM * vehicleCount);
  const marks = new Float64Array(ROOM * MARKS);
  /* The place of the next record, and how many there are. */
  let next = 0;
  let count = 0;
  let lead = 0;
  let played = 0;
  let playing = false;
  let left = 0;
  let first = 0;
  const between = { a: 0, b: 0, t: 0 };

  const frame = {
    bird: { x: 0, y: 0, z: 0, qw: 1, qx: 0, qy: 0, qz: 0 },
    people: people.map((p) => ({ ...p })),
    poses: Array.from({ length: vehicleCount }, () => ({ on: false, x: 0, y: 0, z: 0, hx: 1, hy: 0, speed: 0 })),
    marks: new Float64Array(MARKS),
  };

  /* The i-th record from the oldest. */
  const slot = (i) => (next - count + i + ROOM * 2) % ROOM;

  function record(state, poses, given = null, stale = false) {
    const time = state[ST.T];
    const last = count > 0 ? slot(count - 1) : -1;
    /* The one at the contact takes the place of one just before it. */
    let at = next;
    if (count > 1 && time - times[slot(count - 2)] < APART) at = last;
    else {
      next = (next + 1) % ROOM;
      count = Math.min(ROOM, count + 1);
    }
    const since = last >= 0 ? time - times[last] : 0;
    for (let v = 0; v < vehicleCount; v += 1) {
      const to = (at * vehicleCount + v) * POSE_FLOWS.length;
      const pose = poses[v];
      if (stale && last >= 0) {
        const from = (last * vehicleCount + v) * POSE_FLOWS.length;
        const metres = cars[from + SPEED] * since;
        for (let k = 0; k < POSE_FLOWS.length; k += 1) cars[to + k] = cars[from + k];
        cars[to] += cars[to + 3] * metres;
        cars[to + 1] += cars[to + 4] * metres;
        seen[at * vehicleCount + v] = seen[last * vehicleCount + v];
      } else {
        for (let k = 0; k < POSE_FLOWS.length; k += 1) cars[to + k] = pose[POSE_FLOWS[k]] || 0;
        seen[at * vehicleCount + v] = pose.on ? 1 : 0;
      }
    }
    times[at] = time;
    for (let k = 0; k < BIRD.length; k += 1) bird[at * BIRD.length + k] = state[BIRD[k]];
    for (let i = 0; i < men; i += 1) {
      const flow = (at * men + i) * MAN_FLOWS.length;
      for (let k = 0; k < MAN_FLOWS.length; k += 1) flows[flow + k] = people[i][MAN_FLOWS[k]];
      const hold = (at * men + i) * MAN_HOLDS.length;
      for (let k = 0; k < MAN_HOLDS.length; k += 1) holds[hold + k] = people[i][MAN_HOLDS[k]];
    }
    for (let k = 0; k < MARKS; k += 1) marks[at * MARKS + k] = given && k < given.length ? given[k] : 0;
  }

  /* The first record since which the bird has flown and not been put. */
  function landed() {
    for (let i = count - 1; i > 0; i -= 1) {
      const a = slot(i - 1) * BIRD.length;
      const b = slot(i) * BIRD.length;
      const metres = Math.hypot(bird[b] - bird[a], bird[b + 1] - bird[a + 1], bird[b + 2] - bird[a + 2]);
      if (metres > 0.5 + JUMP * (times[slot(i)] - times[slot(i - 1)])) return i;
    }
    return 0;
  }

  /* Record a, record b and how far from the one to the other, 0..1. */
  function find(time, from) {
    let i = count - 1;
    while (i > from && times[slot(i)] > time) i -= 1;
    const a = slot(i);
    const b = slot(Math.min(count - 1, i + 1));
    const span = times[b] - times[a];
    between.a = a;
    between.b = b;
    between.t = span > 0 ? Math.min(1, Math.max(0, (time - times[a]) / span)) : 0;
  }

  function seek(seconds) {
    left = Math.max(0, seconds);
    const time = times[slot(count - 1)] - left;

    find(time, first);
    const from = between.a * BIRD.length;
    const to = between.b * BIRD.length;
    let dot = 0;
    for (let k = 3; k < BIRD.length; k += 1) dot += bird[from + k] * bird[to + k];
    for (let k = 0; k < BIRD.length; k += 1) {
      /* An attitude and its negative are the same one: the short way. */
      const end = k >= 3 && dot < 0 ? -bird[to + k] : bird[to + k];
      frame.bird[BIRD_FIELDS[k]] = bird[from + k] + (end - bird[from + k]) * between.t;
    }

    find(time, 0);
    const { a, b, t } = between;
    for (let i = 0; i < men; i += 1) {
      const p = frame.people[i];
      const fa = (a * men + i) * MAN_FLOWS.length;
      const fb = (b * men + i) * MAN_FLOWS.length;
      const ha = (a * men + i) * MAN_HOLDS.length;
      const hb = (b * men + i) * MAN_HOLDS.length;
      /* Off the vehicle or down on his face from one record to the next:
       * nothing in between. */
      const same = holds[ha] === holds[hb] && holds[ha + 2] === holds[hb + 2];
      for (let k = 0; k < MAN_FLOWS.length; k += 1) {
        let d = flows[fb + k] - flows[fa + k];
        if (k === HEADING) d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
        p[MAN_FLOWS[k]] = flows[fa + k] + (same ? d * t : 0);
      }
      for (let k = 0; k < MAN_HOLDS.length; k += 1) p[MAN_HOLDS[k]] = holds[ha + k];
    }
    for (let v = 0; v < vehicleCount; v += 1) {
      const pose = frame.poses[v];
      const ca = (a * vehicleCount + v) * POSE_FLOWS.length;
      const cb = (b * vehicleCount + v) * POSE_FLOWS.length;
      for (let k = 0; k < POSE_FLOWS.length; k += 1) pose[POSE_FLOWS[k]] = cars[ca + k] + (cars[cb + k] - cars[ca + k]) * t;
      const long = Math.hypot(pose.hx, pose.hy) || 1;
      pose.hx /= long;
      pose.hy /= long;
      pose.on = seen[a * vehicleCount + v] === 1;
    }
    for (let k = 0; k < MARKS; k += 1) frame.marks[k] = marks[a * MARKS + k];
  }

  return {
    frame,
    record,
    clear() {
      count = 0;
      first = 0;
      playing = false;
    },
    begin(seconds) {
      lead = seconds;
      played = 0;
      first = landed();
      playing = true;
      seek(lead);
    },
    advance(dt) {
      if (!playing) return;
      played += dt;
      seek(leftAfter(played, lead));
      if (left <= 0) playing = false;
    },
    seek,
    get empty() { return count === 0; },
    get playing() { return playing; },
    get left() { return left; },
  };
}
