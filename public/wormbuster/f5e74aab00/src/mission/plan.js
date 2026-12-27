/*
 * plan.js: what the order knows before the flight: where the birds are
 * launched from, the rough circle the men are in, and the numbers for the
 * text. Pure data from the seed; no Three.js, no Math.random().
 *
 *   planMission({ seed, terrain, hunt, pace, level }) -> {
 *     launch,       { x, y, yaw }  LAUNCH_MIN to LAUNCH_MAX metres from
 *                   every man, facing the circle. In quick pace see below
 *     targetArea,   { x, y, radius }
 *     brief,        { kind, count, distance, bearing }: distance (metres)
 *                   and compass bearing (degrees) from the launch point to
 *                   the circle's centre
 *   }
 *   nextLaunch({ seed, terrain, left, vehicles, from, bird, level }) -> launch
 *                   quick pace: where bird number `bird` starts, near the man
 *                   or thing of `left` (leftOf in goal.js) that is nearest to
 *                   `from`; null with none left
 *   glideDrop(metres) -> metres
 *                   how far below its start a bird is by then whose pilot
 *                   holds the up arrow and nothing else, in angle mode
 *
 * QUICK PACE. The launch is { x, y, yaw, air: { altitude } }: in the air
 * over that point, hanging level, facing the way to go. The first is
 * level.launch.min to .max metres from the nearest of them, the circle is
 * small, and what full help will point at is in front of the lens and in
 * the open: the man, the washing machine, or the old end of his trail. A
 * vehicle is met head on, not chased; with level.launch.behind every bird starts
 * behind it and looks after it, or behind what stands: within so much of straight
 * behind, a cosine. Later birds start at most NEXT_MAX
 * metres from the man, and where help is full they face him exactly.
 *
 * THE GLIDE. With level.launch.glide every bird starts at just the height
 * from which the up arrow alone, held all the way, comes down on what is
 * there, over ground that lets it. level is one of src/mission/ladder.js; real pace
 * does not read it.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { createRng } from '../util/rng.js';
import { navFor } from '../targets/nav.js';
import { routePose } from '../targets/route.js';
import { VEHICLE_LAYOUT } from '../targets/layout.js';
import { sightLine } from '../targets/sight.js';
import { PROP_TYPES } from '../targets/props.js';
import { wantsMen } from '../targets/goal.js';
import { floorAt } from '../world/deck.js';

/* The launch point is this far from each man's start, metres. */
export const LAUNCH_MIN = 600;
export const LAUNCH_MAX = 1300;
/* The circle covers where they get to in this long. */
const AREA_SECONDS = 60;
const WALK_SPEED = 1.2;
const AREA_MIN_RADIUS = 180;
/* A vehicle should still be within this of the launch point a minute into
 * the hunt, not over the horizon. */
const CHASE_MAX = 1500;

/* Quick pace. Metres over the launch point, over any tree near it. */
export const AIR_ALTITUDE = 15;
/* The glide, measured in the physics at hover throttle (tests/plan.test.js
 * holds it there): [metres flown, metres lost], a straight line after that. */
const GLIDE = [[0, 0], [10, 2.05], [20, 3.03], [30, 3.71], [40, 4.25], [50, 4.71], [60, 5.13]];
const GLIDE_SLOPE = 0.0357;
/* It comes in at the machine's door, or at a man's belt; and on the way
 * there it clears the ground by this much. Metres. */
const AT_DOOR = 0.4;
const AT_BELT = 0.8;
const GLIDE_CLEAR = 0.7;
/* What a start is worth having: not in the grass, not up in the sky. */
const GLIDE_START = [3.5, 14];
/* The circle holds where they get to in this long. */
const QUICK_SECONDS = 20;
/* What a level without a ladder gets. */
const QUICK_LEVEL = { launch: { min: 240, max: 300 }, area: 90, help: 'some', pointAt: 'man' };
/* Metres from the man to the next bird. Out of his rifle's reach, and he is
 * a man and not a dot. */
const NEXT_MIN = 95;
export const NEXT_MAX = 140;
/* It faces him this roughly, radians to either side. */
const NEXT_AIM = 0.25;
/* Nothing solid this far ahead of a bird that starts without a view. */
const AHEAD = 90;
/* The old end of the trail is this near the first bird, metres. */
const TRAIL_NEAR = [30, 95];
/* A vehicle comes this much nearer in MEET_SECONDS if nobody moves. */
const MEET_SECONDS = 10;
const MEET_GAIN = 45;

/* Clear ground kept around the parked drone, metres beyond a tree's crown
 * or a wall, and from roads. */
const CLEAR_SOLID = 9;
const CLEAR_ROAD = 12;
/* Flat: the ground may differ by this much 5 m and 15 m away. */
const FLAT_NEAR = 0.4;
const FLAT_FAR = 1.5;
const RING = [[1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071]];

function flat(terrain, x, y) {
  const h = terrain.heightAt(x, y);
  for (const [ux, uy] of RING) {
    if (Math.abs(terrain.heightAt(x + 5 * ux, y + 5 * uy) - h) > FLAT_NEAR) return false;
    if (Math.abs(terrain.heightAt(x + 15 * ux, y + 15 * uy) - h) > FLAT_FAR) return false;
  }
  return true;
}

/* A random point in the unit disc, by rejection: no trigonometry, so the
 * same seed gives the same plan in every engine. */
function inDisc(rng, least = 0) {
  let x = 0;
  let y = 0;
  do {
    x = rng.range(-1, 1);
    y = rng.range(-1, 1);
  } while (x * x + y * y > 1 || x * x + y * y < least * least);
  return { x, y };
}

/* What the hunt is for: the men, or the thing in the field, or the things. What
 * is on a vehicle is where that starts. */
function marksOf(terrain, hunt) {
  if (hunt.target) return [hunt.target];
  if (wantsMen(hunt)) return hunt.people;
  return hunt.props.filter((p) => p.counts !== false).map((p) => {
    const v = hunt.vehicles[p.vehicle];
    return v ? routePose(terrain.roads[v.road], v.startDistance) : p;
  });
}

/* Where they are over the first `seconds`, if nothing disturbs them. */
function whereabouts(terrain, hunt, seconds) {
  const spots = marksOf(terrain, hunt).map(({ x, y }) => ({ x, y }));
  for (const p of hunt.people) {
    let left = seconds * WALK_SPEED;
    for (let i = 1; i < p.path.length && left > 0; i += 1) {
      left -= Math.hypot(p.path[i].x - p.path[i - 1].x, p.path[i].y - p.path[i - 1].y);
      spots.push(p.path[i]);
    }
  }
  for (const v of hunt.vehicles) {
    for (let t = 0; t <= seconds; t += 4) spots.push(routePose(terrain.roads[v.road], v.startDistance + v.speed * t));
  }
  return spots;
}

/*
 * The launch point: open, flat, off the road, in the distance band. Each
 * pass asks for less, so a crowded or hilly map still gets a usable one;
 * the solids are never given up, since a drone spawned inside one is lost
 * before it flies.
 */
function chooseLaunch(rng, terrain, hunt, later) {
  const nav = navFor(terrain);
  const marks = marksOf(terrain, hunt);
  const [from] = marks;
  const inBand = (p) => marks.every((m) => {
    const d = Math.hypot(m.x - p.x, m.y - p.y);
    return d >= LAUNCH_MIN && d <= LAUNCH_MAX;
  });
  const near = (p) => Math.hypot(later.x - p.x, later.y - p.y) < CHASE_MAX;
  const offRoad = (p) => nav.roadDistance(p.x, p.y) > CLEAR_ROAD && nav.hole(p.x, p.y) === 0;
  const passes = [
    (p) => inBand(p) && near(p) && nav.open(p.x, p.y, CLEAR_SOLID) && flat(terrain, p.x, p.y) && offRoad(p),
    (p) => inBand(p) && nav.open(p.x, p.y, CLEAR_SOLID) && flat(terrain, p.x, p.y) && offRoad(p),
    (p) => inBand(p) && nav.open(p.x, p.y, 3),
    (p) => nav.open(p.x, p.y, 1.5),
  ];
  for (const ok of passes) {
    for (let i = 0; i < 400; i += 1) {
      const d = inDisc(rng, LAUNCH_MIN / LAUNCH_MAX);
      const p = { x: from.x + d.x * LAUNCH_MAX, y: from.y + d.y * LAUNCH_MAX };
      if (ok(p)) return p;
    }
  }
  return { x: 0, y: 0 };
}

/*
 * The circle on the map. It holds everywhere they can be in the first
 * minute, then is pushed off centre and widened to match: they are
 * somewhere inside, but the middle is not where to look.
 */
function chooseArea(rng, spots, least = null) {
  const xs = spots.map((p) => p.x);
  const ys = spots.map((p) => p.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const reach = Math.max(...spots.map((p) => Math.hypot(p.x - cx, p.y - cy)));
  const off = inDisc(rng, 0.4);
  if (least !== null) {
    const nudge = 0.45 * least;
    return { x: cx + off.x * nudge, y: cy + off.y * nudge, radius: Math.ceil(Math.max(least, reach + nudge * Math.hypot(off.x, off.y) + 10)) };
  }
  const push = Math.max(90, 0.35 * reach);
  const radius = Math.max(AREA_MIN_RADIUS, reach + push * Math.hypot(off.x, off.y) + rng.range(40, 90));
  return { x: cx + off.x * push, y: cy + off.y * push, radius: Math.ceil(radius / 10) * 10 };
}

/* Compass degrees of a physics-frame direction: +x is north and +y is
 * west, so east is -y. */
function compass(dx, dy) {
  return ((Math.atan2(-dy, dx) * 180) / Math.PI + 360) % 360;
}

const bearingTo = (from, to) => Math.atan2(to.y - from.y, to.x - from.x);
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/* The lens of a bird that starts over p, and a man's chest. */
const eye = (terrain, p, up = AIR_ALTITUDE) => ({ x: p.x, y: p.y, z: terrain.heightAt(p.x, p.y) + up });
const chest = (terrain, p) => ({ x: p.x, y: p.y, z: floorAt(terrain, p.x, p.y) + 1.2 });
/* A house is as high as he would be: over a town he starts above the roofs. */
const OVER_HOUSES = 10;
/* They may be on a roof, and he starts as high over them as over anybody. */
const rise = (terrain, goal) => Math.max(terrain.town ? OVER_HOUSES : 0, floorAt(terrain, goal.x, goal.y) - terrain.heightAt(goal.x, goal.y));
const sees = (terrain, p, goal, up = AIR_ALTITUDE + rise(terrain, goal)) => sightLine(terrain, eye(terrain, p, up), chest(terrain, goal));

/* Nothing in front of a bird that starts here and flies at `goal`. */
function clearAhead(terrain, p, goal) {
  const from = eye(terrain, p, AIR_ALTITUDE + rise(terrain, goal));
  const k = Math.min(1, AHEAD / (apart(p, goal) || 1));
  return sightLine(terrain, from, { x: p.x + k * (goal.x - p.x), y: p.y + k * (goal.y - p.y), z: from.z - 3 });
}

/* The first of `passes` that any point in the ring round `centre` meets. */
function pickInRing(rng, centre, min, max, passes) {
  for (const ok of passes) {
    for (let i = 0; i < 300; i += 1) {
      const d = inDisc(rng, min / max);
      const p = { x: centre.x + d.x * max, y: centre.y + d.y * max };
      if (ok(p)) return p;
    }
  }
  return null;
}

export function glideDrop(metres) {
  for (let i = 1; i < GLIDE.length; i += 1) {
    const [d0, h0] = GLIDE[i - 1];
    const [d1, h1] = GLIDE[i];
    if (metres <= d1) return h0 + ((h1 - h0) * (metres - d0)) / (d1 - d0);
  }
  const [d, h] = GLIDE[GLIDE.length - 1];
  return h + GLIDE_SLOPE * (metres - d);
}

/* Metres over p to start from so that the glide comes in `into` metres
 * above the ground at goal. */
function glideFrom(terrain, p, goal, into) {
  return terrain.heightAt(goal.x, goal.y) + into + glideDrop(apart(p, goal)) - terrain.heightAt(p.x, p.y);
}

/* And whether nothing is in its way. */
function glides(terrain, p, goal, into) {
  const up = glideFrom(terrain, p, goal, into);
  if (up < GLIDE_START[0] || up > GLIDE_START[1]) return false;
  const d = apart(p, goal);
  const z = terrain.heightAt(p.x, p.y) + up;
  for (let s = 5; s < d - 8; s += 3) {
    const k = s / d;
    if (z - glideDrop(s) - terrain.heightAt(p.x + k * (goal.x - p.x), p.y + k * (goal.y - p.y)) < GLIDE_CLEAR) return false;
  }
  return sees(terrain, p, goal, up);
}

const before = ({ x, y }, way) => ({ x: x + Math.cos(way), y: y + Math.sin(way) });

/* Behind something that is here and looks there, or will be there. */
function inTheWake(p, here, there, much) {
  const long = apart(here, there) || 1;
  return ((p.x - here.x) * (there.x - here.x) + (p.y - here.y) * (there.y - here.y)) / long < -much * apart(p, here);
}

/* The first bird in quick pace, already in the air. */
function quickLaunch(rng, terrain, hunt, level, area) {
  const nav = navFor(terrain);
  const marks = marksOf(terrain, hunt);
  const { min, max, glide = false } = level.launch;
  const into = hunt.target ? AT_DOOR : AT_BELT;
  const trail = level.pointAt === 'trail' ? hunt.people[0]?.trail : null;
  /* Full help begins with something to look at; less of it, with a circle.
   * Between houses a circle is no use to anybody: there he looks down a street. */
  const goal = trail?.[0] ?? (level.help === 'full' || terrain.town ? marks[0] : area);
  const over = AIR_ALTITUDE + rise(terrain, marks[0]);
  const inBand = (p) => marks.every((m) => apart(p, m) >= min) && marks.some((m) => apart(p, m) <= max);
  const byTrail = (p) => !trail?.length || (apart(p, goal) >= TRAIL_NEAR[0] && apart(p, goal) <= TRAIL_NEAR[1]);
  const [v] = hunt.vehicles;
  const { behind = 0 } = level.launch;
  /* What goes round and round is nowhere else later. */
  const later = v
    ? !terrain.roads[v.road].closed && routePose(terrain.roads[v.road], v.startDistance + v.speed * MEET_SECONDS)
    : behind > 0 && before(marks[0], marks[0].heading);
  const met = (p) => !later || (behind > 0 ? inTheWake(p, marks[0], later, behind) : apart(p, marks[0]) - apart(p, later) > MEET_GAIN);
  const p = pickInRing(rng, marks[0], min, max, [
    ...(glide ? [(q) => inBand(q) && nav.open(q.x, q.y, CLEAR_SOLID) && glides(terrain, q, goal, into)] : []),
    (q) => inBand(q) && nav.open(q.x, q.y, CLEAR_SOLID) && byTrail(q) && met(q) && sees(terrain, q, goal, over),
    (q) => inBand(q) && nav.open(q.x, q.y, CLEAR_SOLID) && byTrail(q) && met(q) && clearAhead(terrain, q, goal),
    (q) => inBand(q) && nav.open(q.x, q.y, 3) && clearAhead(terrain, q, goal),
    (q) => nav.open(q.x, q.y, 3),
  ]) ?? { x: 0, y: 0 };
  return { x: p.x, y: p.y, yaw: bearingTo(p, goal), air: { altitude: glide ? startUp(terrain, p, goal, into) : over } };
}

/* The glide's height over p, or the nearest one that is worth having. */
const startUp = (terrain, p, goal, into) => Math.min(GLIDE_START[1], Math.max(GLIDE_START[0], glideFrom(terrain, p, goal, into)));

export function nextLaunch({ seed, terrain, left, vehicles = [], from, bird, level = null }) {
  const glide = level?.launch.glide === true;
  const aim = level?.help === 'full' ? 0 : NEXT_AIM;
  const rng = createRng(seed, `bird ${bird}`);
  const nav = navFor(terrain);
  if (left.length === 0) return null;
  const him = left.reduce((a, b) => (from && apart(b, from) < apart(a, from) ? b : a));
  const clearOfAll = (p) => left.every((m) => apart(p, m) >= NEXT_MIN);
  /* Something that drives is met, not chased: from ahead of it. */
  const drives = him.vehicle !== null && him.speed > 2;
  /* Whoever sits on a bench looks to the side of where he is going. */
  const way = drives ? him.way ?? him.heading - (VEHICLE_LAYOUT[vehicles[him.vehicle]?.type]?.seats[him.seat]?.turn ?? 0) : 0;
  const behind = level?.launch.behind ?? 0;
  const met = (p) => (behind > 0 ? inTheWake(p, him, before(him, drives ? way : him.heading), behind) : !drives || (p.x - him.x) * Math.cos(way) + (p.y - him.y) * Math.sin(way) > 0.6 * apart(p, him));
  const p = pickInRing(rng, him, NEXT_MIN, NEXT_MAX, [
    ...(glide ? [(q) => nav.open(q.x, q.y, CLEAR_SOLID) && glides(terrain, q, him, AT_BELT)] : []),
    (q) => clearOfAll(q) && met(q) && nav.open(q.x, q.y, CLEAR_SOLID) && sees(terrain, q, him),
    (q) => met(q) && nav.open(q.x, q.y, 3) && clearAhead(terrain, q, him),
    (q) => nav.open(q.x, q.y, 3),
    (q) => nav.open(q.x, q.y, 0.5),
  ]) ?? { x: him.x, y: him.y };
  return { x: p.x, y: p.y, yaw: bearingTo(p, him) + rng.range(-aim, aim), air: { altitude: glide ? startUp(terrain, p, him, AT_BELT) : AIR_ALTITUDE + rise(terrain, him) } };
}

export function planMission({ seed, terrain, hunt, pace = 'real', level = null }) {
  const rng = createRng(seed, 'mission');
  const quick = pace === 'quick' ? level ?? QUICK_LEVEL : null;
  /* Which of them it is, the map does not say either. */
  const spots = level?.riddle ? hunt.props.filter((p) => PROP_TYPES[p.type].solid) : whereabouts(terrain, hunt, quick ? QUICK_SECONDS : AREA_SECONDS);
  const targetArea = chooseArea(rng.fork('area'), spots, quick ? quick.area : null);
  const p = quick ? quickLaunch(rng.fork('launch'), terrain, hunt, quick, targetArea)
    : chooseLaunch(rng.fork('launch'), terrain, hunt, spots[spots.length - 1]);
  const dx = targetArea.x - p.x;
  const dy = targetArea.y - p.y;
  return {
    launch: quick ? p : { x: p.x, y: p.y, yaw: Math.atan2(dy, dx) },
    targetArea,
    brief: { kind: hunt.kind, count: hunt.people.length, distance: Math.hypot(dx, dy), bearing: compass(dx, dy) },
  };
}
