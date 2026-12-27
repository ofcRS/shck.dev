/*
 * act.js: men who have a part to play. While nobody disturbs them they do the
 * same thing over and over, in time with each other; when the drone comes each
 * goes on with it a moment too long (mind.js), and is then a man like any other.
 *
 *   plan.plays, of a man of a scene (src/targets/scenes):
 *     { role, late, ... }
 *     role    'actor'     raises the flag, salutes it, goes on saluting when it
 *                         has come down again, and picks it up
 *             'camera'    films it, and what comes after it
 *             'director'  waves him on, and holds his head
 *             'officer'   salutes `slot`, that vehicle, whenever it passes:
 *                         after `slow` seconds, with `hand` 'salute' or
 *                         'saluteleft'; `always`: he has not put it down since
 *     late    seconds he goes on after he has understood
 *   His place and the way he faces there are those of the plan.
 *
 *   perform(world, person, mind, seconds)    one tick with nobody about, once he
 *                                            is at his place (mind.js)
 *   caught(world, person, mind, seconds)     one in which he should do something
 *                                            else
 *   leanAt(t) -> 0..1       the flag, t seconds into a take: 0 upright, 1 down
 *   fall(lean, seconds) -> lean        with nobody at it
 *   TAKE, SALUTE            seconds: a take, and [from, to] of the salute in it
 *
 *   world.time is in seconds, world.poseOf(slot) where a vehicle is.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { setPose } from './body.js';

/* One take: up with it, a salute, down it comes, and he is still saluting. */
const UP = [0.5, 2.6];
const DOWN = [7.2, 8.6];
export const SALUTE = [2.6, 10.6];
const DESPAIR = [8.4, 11.6];
export const TAKE = 13;

/* A vehicle nearer than that is passing, metres. */
const PASSES = 13;
/* How far he turns after it, radians. */
const FOLLOWS = 0.8;
const TURN = 2.5;

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const share = (t, [from, to]) => Math.min(1, Math.max(0, (t - from) / (to - from)));
const within = (t, [from, to]) => t >= from && t < to;

/* Up unsteadily; down slowly at first, as things fall. */
export function leanAt(t) {
  if (t < UP[1]) {
    const k = share(t, UP);
    return 1 - k * k * (3 - 2 * k);
  }
  return share(t, DOWN) ** 2.4;
}

export const fall = (lean, seconds) => Math.min(1, lean + (0.12 + 2.4 * lean) * seconds);

function turnTo(person, heading, seconds) {
  const off = wrap(heading - person.heading);
  person.heading = wrap(person.heading + Math.sign(off) * Math.min(Math.abs(off), TURN * seconds));
}

const ROLES = {
  actor(world, person) {
    const t = world.time % TAKE;
    person.lean = leanAt(t);
    if (within(t, SALUTE)) return 'salute';
    return t < SALUTE[0] ? 'raise' : 'stoop';
  },

  camera: (world) => (within(world.time % TAKE, [0.4, DESPAIR[0] + 0.7]) ? 'film' : 'walk'),

  director(world) {
    const t = world.time % TAKE;
    return within(t, DESPAIR) ? 'despair' : within(t, [3.6, 6]) ? 'walk' : 'direct';
  },

  officer(world, person, mind, seconds) {
    const { slot, slow = 0, hand = 'salute', always = false } = mind.plays;
    const pose = world.poseOf(slot);
    const way = Math.atan2(pose.y - person.y, pose.x - person.x);
    const passes = !world.stopped(slot) && Math.hypot(pose.x - person.x, pose.y - person.y) < PASSES;
    /* What he means to do he does a little later. */
    mind.late = passes === mind.up ? 0 : mind.late + seconds;
    if (mind.late > slow) mind.up = passes;
    const off = wrap(way - mind.home.heading);
    turnTo(person, mind.home.heading + (mind.up ? Math.max(-FOLLOWS, Math.min(FOLLOWS, off)) : 0), seconds);
    return mind.up || always ? hand : 'walk';
  },
};

export function perform(world, person, mind, seconds) {
  if (mind.plays.role !== 'officer') turnTo(person, mind.home.heading, seconds);
  setPose(person, ROLES[mind.plays.role](world, person, mind, seconds));
  person.speed = 0;
}

/* The one salutes, the next films it, and the third tells it where to stand. */
const CAUGHT = { actor: 'salute', camera: 'film', director: 'direct' };

export function caught(world, person, mind, seconds) {
  const { role, hand = 'salute' } = mind.plays;
  setPose(person, CAUGHT[role] ?? hand);
  person.speed = 0;
  if ((role === 'camera' || role === 'director') && mind.from) turnTo(person, Math.atan2(mind.from.y - person.y, mind.from.x - person.x), seconds);
}
