/*
 * hunt.js: who is out there tonight: one or two men, and what they came in.
 * Pure data from the seed; no Three.js, no Math.random().
 *
 *   HUNT_KINDS   { field | treeline | trench | moto | van | armour: share }
 *
 *   placeHunt(terrain, seed, { kind, level }) -> {
 *     kind,          a key of HUNT_KINDS, or 'street' on a map with a town
 *                    (terrain.town). The option forces one, for tests
 *                    and previews; a map that cannot hold the kind (no road,
 *                    no trench) gets a 'field' hunt instead. 'washer',
 *                    which chance never picks, is a hunt with nobody in it
 *     vehicles: [{   none or one; its index is its physics slot
 *       type,            a key of VEHICLE_TYPES
 *       road,            index into terrain.roads
 *       startDistance,   metres along the ROUTE at time 0 (route.js)
 *       speed,           at his ease, m/s; frightened he goes faster (drive.js)
 *       length, width, height, clearance,    body box, metres
 *       primary: true,
 *       crew,            [person id, ...], the driver first
 *       bare,            true: drawn without what its model carries by itself
 *     }],
 *     people: [{     one or two; 18 in a 'lorry'
 *       id,              index in this array
 *       x, y, heading,   start; radians counter-clockwise from +x
 *       path,            [{x, y}] where he means to walk, his start first;
 *                        [] when he means to stay
 *       trail,           [{x, y}] where he came from, oldest first, ending
 *                        where he stands, 80 to 250 m; [] if he was driven
 *       vehicle, seat,   slot and seat index (layout.js), or null
 *       armed, nerve,    bool; 0..1, low gives up, high shoots
 *       cloak,           wears a thermal poncho
 *       kit,             'white' | 'olive' | 'mixed'
 *       stands,          true: he stands where he is and never sits down;
 *                        only a level asks for it, else it is not there
 *     }],
 *       rounds,          [{ x, y, heading, thing }]: he runs from one of these to the
 *                        next and pumps up hunt.props[thing] (mind.js). Only a
 *                        scene has one, else it is not there
 *     enough,        only where not every one of them is asked for: the hunt
 *                    is over when so many are dead, wounded or captured
 *     goal,          what else, or what instead of the men, has to be out of it:
 *                    goal.js; null for them
 *     props: [...],  things that can be broken, props.js; mostly none
 *     target,        only in a 'washer' hunt, whose people and vehicles are
 *                    empty: { type: 'washer', x, y, z, heading }, z the
 *                    ground it stands on. It is WASHER_SIZE, upright, and
 *                    never moves
 *   }
 *
 * level is a sortie of src/mission/ladder.js. It gives the kind when `kind`
 * does not, and level.who overrides what the seed says about the men:
 * { count, vehicle, speed, stands, armed, nerve, cloak, kit, enough }, each
 * optional; speed is the vehicle's, m/s.
 *
 * A special (src/mission/specials.js) may have a scene of its own, which goes
 * before its kind: src/targets/scenes.js.
 *
 * Start points, paths and trails stay out of houses, out from under trees
 * and off the map edge (nav.js `open`).
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { createRng } from '../util/rng.js';
import { resample, polylineLength } from '../world/geometry.js';
import { navFor } from './nav.js';
import { roadLength, routePose } from './route.js';
import { VEHICLE_TYPES } from './targets.js';
import { VEHICLE_LAYOUT } from './layout.js';
import { SCENES } from './scenes.js';

/* The washing machine: metres, its front and back `width` across. */
export const WASHER_SIZE = Object.freeze({ width: 0.6, depth: 0.6, height: 0.85 });

/* Shares of a hundred. */
export const HUNT_KINDS = Object.freeze({ field: 25, treeline: 25, trench: 15, moto: 18, van: 10, armour: 7 });

/* Trails, metres. The second man walks behind the first on the same trail,
 * so it is made long enough for both. */
const TRAIL_MIN = 80;
const TRAIL_MAX = 250;
const FOLLOW_MAX = 13;
/* How far a man on foot means to go. Shorter than PATH_MIN is a dead end
 * and another spot is tried. */
const PATH_MIN = 120;
const PATH_MAX = 420;
const STREET_MIN = 60;
/* Room between a man and a crown or a wall where he starts and walks. */
const MARGIN = 0.8;
/* Start points keep this far inside the map edge, so a launch point can lie
 * on any side of them. */
const INSET = 450;
const VEHICLE_INSET = 250;
const TRIES = 150;

/* A vehicle needs a road this long, and starts this far from its ends. */
const ROAD_MIN = 260;
const ROAD_GOOD = 1200;
const END_MARGIN = 80;

function pickKind(rng) {
  let r = rng.float() * 100;
  for (const [kind, share] of Object.entries(HUNT_KINDS)) {
    r -= share;
    if (r < 0) return kind;
  }
  return 'field';
}

function unit(a, b) {
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
}

/*
 * A line walked on foot from (x, y): legs of a dozen metres that bend a
 * little each time and go round what is in the way. Stops where nothing is
 * free. Returns the points, the start first.
 */
function wander(rng, nav, x, y, heading, length) {
  const points = [{ x, y }];
  let h = heading;
  let left = length;
  while (left > 1) {
    const step = Math.min(left, rng.range(8, 14));
    h += rng.range(-0.22, 0.22);
    const side = rng.sign();
    const from = points[points.length - 1];
    let next = null;
    for (const turn of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2]) {
      const a = h + side * turn;
      const p = { x: from.x + step * Math.cos(a), y: from.y + step * Math.sin(a) };
      if (nav.lineOpen(from.x, from.y, p.x, p.y, MARGIN)) {
        next = p;
        h = a;
        break;
      }
    }
    if (!next) break;
    points.push(next);
    left -= step;
  }
  return points;
}

/* The part of a polyline from `from` metres on, its new first point exact. */
function cutFrom(points, from) {
  let left = from;
  for (let i = 1; i < points.length; i += 1) {
    const d = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    if (left < d) {
      const u = unit(points[i - 1], points[i]);
      return [{ x: points[i - 1].x + u.x * left, y: points[i - 1].y + u.y * left }, ...points.slice(i)];
    }
    left -= d;
  }
  return [points[points.length - 1]];
}

/*
 * One or two men on foot from a path and a trail that both begin where the
 * first of them stands. The second is a few metres back on the trail and
 * means to walk the same way: two lines in the snow that merge.
 */
function onFoot(rng, nav, count, path, trail) {
  const men = [walker(path, trail)];
  if (count === 2) {
    const gap = rng.range(6, FOLLOW_MAX);
    const back = cutFrom(trail, gap);
    const between = trail.slice(1, trail.length - back.length + 1).reverse();
    /* His own line, a step to one side where there is room for it. */
    const side = rng.sign() * rng.range(0.8, 1.8);
    men.push(walker(aside(nav, [back[0], ...between, ...path], side), aside(nav, back, -side)));
  }
  return men;
}

/* The line moved `off` metres to its left, or left alone if that is not
 * free all the way. */
function aside(nav, points, off) {
  const moved = points.map((p, i) => {
    const u = unit(points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]);
    return { x: p.x - u.y * off, y: p.y + u.x * off };
  });
  const ok = moved.every((p, i) => i === 0 || nav.lineOpen(moved[i - 1].x, moved[i - 1].y, p.x, p.y, 0.5));
  return ok ? moved : points;
}

/* `trail` runs back from where he stands; the caller sees it oldest first. */
function walker(path, trail) {
  const { x, y } = path[0];
  const ahead = path[1] ?? { x: 2 * x - (trail[1]?.x ?? x - 1), y: 2 * y - (trail[1]?.y ?? y) };
  const came = trail.slice().reverse();
  came[came.length - 1] = { x, y };
  return {
    x, y, heading: Math.atan2(ahead.y - y, ahead.x - x),
    path: path.length > 1 ? path : [], trail: came, vehicle: null, seat: null,
  };
}

const longEnough = (points, least) => polylineLength(points) >= least;

/* A spot in the open, away from belts, roads and villages. */
function openSpot(rng, terrain, nav, margin) {
  const reach = terrain.size / 2 - INSET;
  const x = rng.range(-reach, reach);
  const y = rng.range(-reach, reach);
  if (!nav.open(x, y, margin) || nav.hole(x, y) > 0) return null;
  for (const v of terrain.villages ?? []) if (Math.hypot(v.x - x, v.y - y) < v.radius + 30) return null;
  return nav.roadDistance(x, y) < 30 ? null : { x, y };
}

/* Crossing open snow, away from everything. */
function field(rng, terrain, nav, count) {
  for (let i = 0; i < TRIES; i += 1) {
    const at = openSpot(rng, terrain, nav, i < TRIES / 2 ? 20 : 4);
    const heading = rng.range(-Math.PI, Math.PI);
    if (!at) continue;
    const path = wander(rng, nav, at.x, at.y, heading, rng.range(250, PATH_MAX));
    const trail = wander(rng, nav, at.x, at.y, heading + Math.PI, rng.range(120, TRAIL_MAX - 2));
    if (!longEnough(path, PATH_MIN) || !longEnough(trail, TRAIL_MIN + FOLLOW_MAX + 5)) continue;
    return { vehicles: [], people: onFoot(rng, nav, count, path, trail) };
  }
  return null;
}

/* Along a shelter belt, close in under its edge. */
function treeline(rng, terrain, nav, count) {
  const lines = (terrain.treeLines ?? []).filter((l) => polylineLength(l.points) > PATH_MIN + TRAIL_MIN + 60);
  if (lines.length === 0) return null;
  const reach = terrain.size / 2 - INSET;
  for (let i = 0; i < TRIES; i += 1) {
    const line = rng.pick(lines);
    const points = resample(line.points, 9);
    if (rng.chance(0.5)) points.reverse();
    const step = polylineLength(points) / (points.length - 1);
    const at = rng.int(Math.ceil((TRAIL_MIN + FOLLOW_MAX + 15) / step), points.length - 1 - Math.ceil(PATH_MIN / step));
    const side = rng.sign();
    const off = line.width / 2 + rng.range(0.5, 2);
    const back = Math.ceil(rng.range(120, TRAIL_MAX - 25) / step);
    const start = points[at];
    if (!start || Math.abs(start.x) > reach || Math.abs(start.y) > reach) continue;
    /* The same distance out from the belt at every point, further out where
     * a tree or a wall is in the way. */
    const beside = (from, to, dir) => {
      const out = [];
      for (let k = from; k >= 0 && k < points.length && k !== to; k += dir) {
        const u = unit(points[Math.max(0, k - 1)], points[Math.min(points.length - 1, k + 1)]);
        let next = null;
        for (let more = 0; more < 8 && !next; more += 1) {
          const d = side * (off + more);
          const p = { x: points[k].x - u.y * d, y: points[k].y + u.x * d };
          const last = out[out.length - 1] ?? p;
          if (nav.lineOpen(last.x, last.y, p.x, p.y, MARGIN)) next = p;
        }
        if (!next) break;
        out.push(next);
      }
      return out;
    };
    const path = beside(at, Math.min(points.length, at + Math.ceil(PATH_MAX / step)), 1);
    const trail = beside(at, Math.max(-1, at - back), -1);
    if (!longEnough(path, PATH_MIN) || !longEnough(trail, TRAIL_MIN + FOLLOW_MAX + 5)) continue;
    if (nav.roadDistance(path[0].x, path[0].y) < 5) continue;
    return { vehicles: [], people: onFoot(rng, nav, count, path, trail) };
  }
  return null;
}

/* In the streets of a town, from corner to corner. A little further than its
 * last house nobody is at home here either, so his trail may come from there. */
function street(rng, terrain, nav, count) {
  const { town } = terrain;
  if (!town) return null;
  for (let i = 0; i < TRIES; i += 1) {
    const { x0, x1, y0, y1, along } = rng.pick(town.streets);
    const at = { x: rng.range(x0, x1), y: rng.range(y0, y1) };
    if (!nav.open(at.x, at.y, MARGIN)) continue;
    const heading = (along === 'x' ? 0 : Math.PI / 2) + (rng.chance(0.5) ? Math.PI : 0);
    const path = wander(rng, nav, at.x, at.y, heading, rng.range(PATH_MIN, 260));
    const trail = wander(rng, nav, at.x, at.y, heading + Math.PI, rng.range(120, TRAIL_MAX - 2));
    if (!longEnough(path, STREET_MIN) || !longEnough(trail, TRAIL_MIN + FOLLOW_MAX + 5)) continue;
    return { vehicles: [], people: onFoot(rng, nav, count, path, trail) };
  }
  return null;
}

/* Living in a trench, or in a shell hole that will do for one. */
function trench(rng, terrain, nav, count) {
  const reach = terrain.size / 2 - INSET;
  const inside = (p) => Math.abs(p.x) < reach && Math.abs(p.y) < reach;
  const trenches = terrain.trenches.filter((t) => polylineLength(t.points) > 30);
  const craters = terrain.craters.filter((c) => c.radius >= 2.4 && inside(c));
  for (let i = 0; i < TRIES; i += 1) {
    const dug = rng.chance(0.7) ? trenches.length > 0 : craters.length === 0;
    const spots = [];
    if (dug && trenches.length > 0) {
      const line = resample(rng.pick(trenches).points, 3);
      const at = rng.int(2, line.length - 3);
      const apart = rng.int(2, 4) * (at > line.length / 2 ? -1 : 1);
      const end = Math.min(line.length - 1, Math.max(0, at + apart * 4));
      const run = line.slice(Math.min(at, end), Math.max(at, end) + 1);
      if (end < at) run.reverse();
      spots.push(run);
      if (count === 2) spots.push([line[at + apart] ?? line[at + 1]]);
    } else if (craters.length > 0) {
      const c = rng.pick(craters);
      const a = rng.range(-Math.PI, Math.PI);
      const r = count === 2 ? 0.35 * c.radius : 0.2 * c.radius;
      spots.push([{ x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) }]);
      if (count === 2) spots.push([{ x: c.x - r * Math.cos(a), y: c.y - r * Math.sin(a) }]);
    } else {
      return null;
    }
    const men = [];
    const out = rng.range(-Math.PI, Math.PI);
    const length = rng.range(100, TRAIL_MAX - 2);
    for (const run of spots) {
      const p = run[0];
      if (!inside(p) || !nav.open(p.x, p.y, 0.3)) break;
      const trail = wander(rng, nav, p.x, p.y, out + rng.range(-0.15, 0.15), length);
      if (!longEnough(trail, TRAIL_MIN)) break;
      men.push(walker(run.map(({ x, y }) => ({ x, y })), trail));
    }
    if (men.length === count) return { vehicles: [], people: men };
  }
  return null;
}

/* Men in or on something that drives, one on every seat it has. */
function driven(types) {
  return (rng, terrain, nav, count, who) => {
    const picked = rng.pick(types);
    const type = types.includes(who.vehicle) ? who.vehicle : picked;
    const t = VEHICLE_TYPES[type];
    const all = terrain.roads.map((road, index) => ({ road, index, length: roadLength(road) })).filter((r) => r.length >= ROAD_MIN);
    if (all.length === 0) return null;
    const long = all.filter((r) => r.length >= ROAD_GOOD);
    const reach = terrain.size / 2 - VEHICLE_INSET;
    for (let i = 0; i < TRIES; i += 1) {
      const { road, index, length } = rng.pick(long.length > 0 ? long : all);
      const own = t.speed * rng.range(0.7, 0.9);
      const speed = who.speed ?? own;
      /* In the first part of a leg, so it has road ahead of it. */
      const startDistance = road.closed ? rng.range(0, length)
        : rng.range(END_MARGIN, Math.max(END_MARGIN, 0.6 * length)) + (rng.chance(0.5) ? length : 0);
      const pose = routePose(road, startDistance);
      if (i < TRIES - 1 && (Math.abs(pose.x) > reach || Math.abs(pose.y) > reach)) continue;
      const people = VEHICLE_LAYOUT[type].seats.map((seat, k) => ({
        x: pose.x + seat.along * pose.hx - seat.across * pose.hy,
        y: pose.y + seat.along * pose.hy + seat.across * pose.hx,
        heading: Math.atan2(pose.hy, pose.hx) + (seat.turn ?? 0),
        path: [], trail: [], vehicle: 0, seat: k,
      }));
      return {
        vehicles: [{
          type, road: index, startDistance, speed,
          length: t.length, width: t.width, height: t.height, clearance: t.clearance,
          primary: true, crew: people.map((_, k) => k),
        }],
        people,
      };
    }
    return null;
  };
}

/* Alone in the open, on ground level enough for a spin cycle. */
function washer(rng, terrain, nav) {
  let at = null;
  for (let i = 0; i < TRIES && !at; i += 1) {
    const spot = openSpot(rng, terrain, nav, 20);
    if (!spot) continue;
    const { x, y } = spot;
    const slope = Math.hypot(terrain.heightAt(x + 2, y) - terrain.heightAt(x - 2, y), terrain.heightAt(x, y + 2) - terrain.heightAt(x, y - 2)) / 4;
    if (slope < 0.06) at = spot;
  }
  const { x, y } = at ?? { x: 0, y: 0 };
  return { vehicles: [], people: [], target: { type: 'washer', x, y, z: terrain.heightAt(x, y), heading: rng.range(-Math.PI, Math.PI) } };
}

/* The last resort on a map with no room at all: a man standing at its
 * centre, which every generated map keeps clear. */
function nowhere() {
  return { vehicles: [], people: [walker([{ x: 0, y: 0 }], [{ x: 0, y: 0 }])] };
}

const BUILD = { washer, field, treeline, trench, street, moto: driven(['moto']), van: driven(['van']), armour: driven(['tank', 'apc']), lorry: driven(['truck']), shed: driven(['shed']) };

/* A full truck is dealt with when so many of its eighteen are dead, hurt or
 * taken: nobody has to hunt for all of them. */
const LORRY_ENOUGH = 15;

export function placeHunt(terrain, seed, { kind: forced = null, level = null } = {}) {
  const rng = createRng(seed, 'hunt');
  const nav = navFor(terrain);
  const who = level?.who ?? {};
  let kind = forced ?? level?.kind ?? (terrain.town ? 'street' : pickKind(rng.fork('kind')));
  const count = who.count ?? (rng.fork('count').chance(0.55) ? 2 : 1);
  const build = (of, more = {}) => BUILD[of](rng.fork(of), terrain, nav, more.count ?? count, { ...who, ...more });
  const scene = forced === null ? SCENES[level?.id] : null;
  let made = scene ? scene({ rng: rng.fork('scene'), terrain, nav, level, build }) : build(kind);
  if (made?.kind) ({ kind } = made);
  if (!made) {
    kind = 'field';
    made = field(rng.fork('field'), terrain, nav, count) ?? nowhere();
  }
  /* Who they are. One draw each, always in the same order. */
  const men = rng.fork('men');
  const white = men.float();
  const people = made.people.map((p, id) => {
    const man = {
      id, ...p,
      armed: men.chance(kind === 'trench' || kind === 'armour' ? 0.9 : 0.75),
      nerve: men.float(),
      cloak: men.chance(p.vehicle === null ? 0.22 : 0),
      kit: white < 0.45 ? 'white' : men.chance(0.5) ? 'olive' : 'mixed',
    };
    /* What a scene says of one of them goes before the draw. */
    for (const key of ['armed', 'nerve', 'cloak', 'kit']) if (p[key] !== undefined) man[key] = p[key];
    for (const key of ['armed', 'nerve', 'cloak', 'kit']) if (who[key] !== undefined) man[key] = who[key];
    if (who.stands && p.vehicle === null) Object.assign(man, { stands: true, path: [] });
    return man;
  });
  const enough = who.enough ?? (kind === 'lorry' ? LORRY_ENOUGH : null);
  return {
    kind, vehicles: made.vehicles, people, props: made.props ?? [], goal: made.goal ?? (forced === null ? level?.goal : null) ?? null,
    ...(made.target && { target: made.target }),
    ...(enough !== null && people.length > 0 && { enough: Math.min(enough, people.length) }),
  };
}
