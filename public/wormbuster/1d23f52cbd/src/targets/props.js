/*
 * props.js: things that can be broken: what is on a truck, in a yard, on a
 * roof. Which there are and where, whether each is still whole, and where the
 * blast has put it. Pure data from the seed; no Three.js, no Math.random().
 * How one looks, and how it gets there, is src/render/props.js.
 *
 *   PROP_TYPES   { type: { ... } }, all that the files in src/targets/props
 *                bring along, one file a special (src/mission/specials.js):
 *     name,      mark('spare wheel##thing'): the report calls it that
 *     size,      [along, across, up], metres, its bottom centre being where it is
 *     mass,      kg. How far it is thrown goes by that
 *     solid,     the drone hits it (see SOLID below). Without it the drone flies
 *                through, and only the warhead finds it
 *     breaks,    a charge this near its hull breaks it where it is, metres; 2.5
 *     reach,     and this near throws it, 6. Both grow with the sortie's
 *                blastScale. Of what is on a vehicle nothing goes until that is
 *                destroyed, or the charge is within `reach` of it
 *     tough,     it never breaks, it is only thrown
 *     fragile,   thrown, it breaks where it comes down. One that is neither
 *                lies there afterwards
 *     lands,     'side' (without it) | 'upright', whatever anybody expected
 *     late,      it goes up high and nearly straight, and comes down last
 *     up,        [least, most] m/s it leaves the ground with, other than usual:
 *                it goes high and far, and the second drone stays low to see it
 *     rolls,     [least, most] metres it goes on by itself once it is down, along
 *                the ground, for as long as nothing is in the way
 *     settles,   and then it takes so long to lie down, seconds; 0.9
 *     bursts,    { reach, breaks, after: [least, most] }: struck, it goes off
 *                itself so many seconds later, and does to the things round it
 *                what the warhead would, within these metres. It is a gas
 *                bottle: men and vehicles do not mind it
 *     encore,    the second operator goes to look at this one when it is down
 *     hits,      { along, across, up }, [least, most] metres of each from where it
 *                stands: what of it is solid, when that is not all of `size`
 *     loose,     lying on the men or the load: it also leaves a vehicle that is
 *                only disabled
 *     shields,   it is built round the vehicle it is on: for as long as it is
 *                whole there, that is not hurt (see SHELTER below). A number: a
 *                charge this near a gap in it goes in by the gap, metres
 *     soft,      full of air: the charge does not go off on it. Struck, it goes
 *                its own way, and may knock on the next one of its type
 *     flies,     { metres: [least, most], seconds, sags }: let go, it does not fall
 *                where it is thrown but flies so far, in so many seconds, and
 *                comes down flat; or, with the chance `sags`, stays and sags.
 *                Never the first of them, which everybody is looking at
 *     knocks,    [least, most]: so many of its type go with it, the next one over
 *                first, each a moment later
 *     startles,  metres: when this goes, everything soft within them goes too, the
 *                nearest first, once whatever `squashes` is down
 *     scene,     { long, stays }: what happens round it is the encore: long as if it
 *                were so long itself, looked at the way it stood, for so many
 *                seconds
 *     throws,    a type: broken, it sends off the one of that nearest to it
 *     squashes,  thrown, it comes down on the nearest thing that is soft
 *
 *   createProps(terrain, hunt, seed, { scale }) -> {
 *     list,      [prop], one for each of hunt.props, prop.id its index
 *     version,   grows whenever a thing is struck
 *     ride(poses, men),        what is on a vehicle goes with it, and what a man
 *                              carries with him; men is people.list
 *     follow(people),          and what somebody holds up lies there when he has
 *                              dropped it: people is createPeople's list
 *     wreck(slot, verdict, pos),    that vehicle was 'disabled' or 'destroyed'
 *     blast(pos, { direct }),  the warhead went off at pos; direct: the id of the
 *                              thing struck bodily, or null. Call it after
 *                              wreck, whose things it leaves alone
 *     bump(id, pos),           the bird struck something soft, and nothing went off
 *     shelter(slot, pos, local) -> null | { thing, local, near }
 *                              null: nothing was ever built round that vehicle.
 *                              thing: the id of what stands between it and a
 *                              charge at pos, or null for a gap; local: the place
 *                              on its hull, as in flight.js, or the one nearest
 *                              to pos; near: close enough to get in by a gap
 *   }
 * The first three return [change] for the things something happened to. scale is the
 * sortie's level.men.blastScale.
 *
 *   hunt.props: [{ type, x, y, heading, ... }] from placeHunt (a scene of
 *   src/targets/scenes puts them there), each with, optionally,
 *     z,         its bottom; without it the ground, or the roof (deck.js)
 *     size, mass, solid    other than its type's
 *     vehicle, at          it is on that vehicle, at { along, across, up, turn }
 *                          of layout.js, and needs no x, y and heading
 *     holder,    the id of a man: it stands as long as he sees to it (his `lean`,
 *                act.js), and what lies there is in nobody's way
 *     man, at, held        a man carries it, by his id: at where he works with it,
 *                { along, across, up } of him, held on the way there
 *     counts,    false: the hunt does not ask for it (goal.js) and the report
 *                does not count it
 *     tint,      a colour times its own, for the drawing
 *   prop = the same, complete, and
 *     id, speed, way,      way: the vehicle's heading, or its own
 *     state,     'whole' | 'thrown' | 'broken'. Anything but whole is struck, and
 *                counts; it is not solid any more
 *
 *   change = { id, type, before, after, distance, flight, delay }
 *     flight,    null, or how it went from where it was:
 *                { from: {x, y, z}, to: {x, y, z}, up, late, roll, heading, seed }:
 *                up m/s at the start; to: where it has done with bouncing;
 *                roll: { x, y, z } where it ends if it rolls on, else null.
 *                The prop is at the end of it at once. What `flies` has besides
 *                seconds, and its up is 0
 *     delay,     only where it is not at once: so many seconds after the bang
 *     by,        only for what `bursts` and what that struck: { x, y, z } where
 *                the second bang was
 *
 *   encoreOf(changes) -> null | { x, y, z, after, long, early?, look?, stays? }
 *                              where he looks, and from how many seconds after the
 *                              bang; how long it is, metres; early: he is there
 *                              that long before, to see it come; and of a `scene`
 *                              the heading he looks along and for how many
 *                              seconds. What rolls is waited for where it will lie
 *   reachOf(type, scale) -> metres     how near its hull a charge breaks or throws it
 *   ROLL_SPEED, rollSeconds(flight)    m/s it sets off with, less and less of it
 *                              until it stands; and how long that takes
 *   quietAfter(changes) -> seconds     until the last of them is down
 *   rainsUntil(changes) -> seconds     the same for what goes high; 0 without
 *
 * SHELTER. What is built round a vehicle takes the hit for it: the charge goes
 * off on tin and planks, some of them fly, and the vehicle drives on. Where they
 * are gone, or have never been, it is hit like any other.
 *
 * SOLID. A solid thing is one of the 64 moving boxes of the physics
 * (src/sim/flight.js), after the vehicles, the men and the washing machine:
 * the upright box square to the axes round `size` turned by its heading, so
 * give anything long a heading of whole quarter turns. MOST_BOXES of them in
 * all, and a hunt that asks for more is refused. Nothing on a vehicle is solid:
 * the vehicle is. A house for good is not a prop but one of terrain.houses
 * (src/world/maps.js), of which there may be thousands.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { createRng } from '../util/rng.js';
import { floorAt } from '../world/deck.js';
import { navFor } from './nav.js';
import { routePose } from './route.js';
import outing from './props/outing.js';
import removal from './props/removal.js';
import shed from './props/shed.js';
import balloons from './props/balloons.js';
import roof from './props/roof.js';
import parade from './props/parade.js';

export const PROP_TYPES = Object.freeze({ ...outing, ...removal, ...shed, ...balloons, ...roof, ...parade });
export const MOST_BOXES = 64;

const BREAKS = 2.5;
const REACH = 6;
/* Something of so many kg right beside the charge goes THROWN metres, a lighter
 * one further, a heavier one less, within these limits. */
const THROWN = 5;
const THROWN_MASS = 30;
const THROWN_LIMITS = [0.4, 16];
const THROWN_OFF = [2.6, 9];
/* What goes high also goes so much further. */
const HIGH_FAR = 1.5;
/* Up, metres a second: what is thrown, and what comes down last. */
const UP = [3.2, 6];
const UP_LATE = [10, 11.5];
export const ROLL_SPEED = 11;
export const SETTLES = 0.9;
/* From the first touch until it is done with bouncing, about. */
const BOUNCING = 0.4;
/* He is there so long before it has stopped rolling. */
const SEEN_COMING = 1.8;
/* What was on a vehicle has some of its speed. */
const CARRIED = 0.8;
/* Whatever it rolls past, metres of room. */
const ROLL_ROOM = 0.6;
const ROLL_STEP = 2;
const GRAVITY = 9.81;
/* Leaning further than that it has fallen. */
const STANDS = 0.3;

/* What is built round a vehicle covers its hull this far beyond its own edge,
 * metres. */
const COVERS = 0.45;
/* But what comes from straight behind meets only the edge of the walls beside
 * it: whoever flies in at the back is in, also close to the door post. */
const COVERS_REAR = 0.05;
/* One soft thing after the other, seconds; and how fast a fright goes, m/s. */
const KNOCK_SECONDS = [0.45, 0.8];
const FRIGHT = 14;
/* Whatever the spotter looks at last has this much room to itself, metres. */
const STAGE = 1.6;
/* Whatever comes down on something soft does not go further for it. */
const SQUASH_REACH = 10;

const plan = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v, [least, most]) => Math.min(most, Math.max(least, v));

export function createProps(terrain, hunt, seed, { scale = 1 } = {}) {
  const nav = navFor(terrain);
  const poseOf = (slot) => {
    const v = hunt.vehicles[slot];
    return { ...routePose(terrain.roads[v.road], v.startDistance), speed: v.speed };
  };

  const list = (hunt.props ?? []).map((given, id) => {
    const type = PROP_TYPES[given.type];
    if (!type) throw new Error(`props: nobody has registered a "${given.type}"`);
    const carried = given.vehicle !== undefined && given.vehicle !== null;
    const prop = {
      x: 0, y: 0, heading: 0, vehicle: null, man: null, at: null, tint: null, counts: true, size: type.size, mass: type.mass,
      ...given, id, speed: 0, way: given.heading ?? 0, state: 'whole',
      solid: !carried && (given.solid ?? type.solid ?? false),
    };
    if (carried) put(prop, poseOf(prop.vehicle));
    else prop.z = given.z ?? floorAt(terrain, prop.x, prop.y);
    return prop;
  });
  const boxes = hunt.vehicles.length + hunt.people.length + (hunt.target ? 1 : 0) + list.filter((p) => p.solid).length;
  if (boxes > MOST_BOXES) throw new Error(`props: ${boxes} solid boxes, and the physics has ${MOST_BOXES}`);
  /* What is built round each vehicle, struck or not. */
  const built = hunt.vehicles.map((_, slot) => list.filter((p) => p.vehicle === slot && PROP_TYPES[p.type].shields));
  const stood = hunt.vehicles.map((_, slot) => poseOf(slot));
  /* Thrown off a vehicle by wreck: the blast of the same bird is done with it. */
  const spared = new Set();

  function put(prop, pose) {
    const { along, across, up, turn = 0 } = prop.at;
    prop.x = pose.x + along * pose.hx - across * pose.hy;
    prop.y = pose.y + along * pose.hy + across * pose.hx;
    prop.z = pose.z + up;
    prop.way = Math.atan2(pose.hy, pose.hx);
    prop.heading = prop.way + turn;
    prop.speed = pose.speed ?? 0;
  }

  /* In the hand of whoever carries it, or on the ground where he works with it. */
  function carry(prop, man) {
    const { along, across, up } = man.pose === 'pump' || man.health === 'dead' ? prop.at : prop.held ?? prop.at;
    const [c, s] = [Math.cos(man.heading), Math.sin(man.heading)];
    Object.assign(prop, { x: man.x + along * c - across * s, y: man.y + along * s + across * c, z: man.z + up, heading: man.heading });
  }

  /* From the charge to the nearest part of it. */
  function toHull(prop, pos) {
    const [along, across, up] = prop.size;
    const c = Math.cos(prop.heading);
    const s = Math.sin(prop.heading);
    const dx = pos.x - prop.x;
    const dy = pos.y - prop.y;
    return Math.hypot(
      Math.max(0, Math.abs(dx * c + dy * s) - along / 2),
      Math.max(0, Math.abs(dy * c - dx * s) - across / 2),
      Math.max(0, prop.z - pos.z, pos.z - prop.z - up),
    );
  }

  /* As far along the way as there is room. */
  function rollFrom(at, heading, length) {
    let end = at;
    for (let d = ROLL_STEP; d <= length; d += ROLL_STEP) {
      const next = { x: at.x + d * Math.cos(heading), y: at.y + d * Math.sin(heading) };
      if (!nav.lineOpen(end.x, end.y, next.x, next.y, ROLL_ROOM) || nav.hole(next.x, next.y) > 0) break;
      end = next;
    }
    return end === at ? null : end;
  }

  /* near: 1 with the charge right beside it, 0 at the end of its reach. */
  function fly(prop, pos, near) {
    const type = PROP_TYPES[prop.type];
    const rng = createRng(seed, `prop ${prop.id}`);
    const from = { x: prop.x, y: prop.y, z: prop.z };
    const was = prop.heading;
    const up = rng.range(...(type.up ?? (type.late ? UP_LATE : UP))) * (0.6 + 0.4 * near);
    const away = plan(prop, pos) > 0.05 ? Math.atan2(prop.y - pos.y, prop.x - pos.x) : prop.way;
    /* Off a vehicle over its side, or it would come down on it again. */
    const side = Math.sign(prop.at?.across || 0) || rng.sign();
    const heading = prop.vehicle === null ? away + rng.range(-0.5, 0.5) : prop.way + side * rng.range(1, 2);
    const far = clamp(THROWN * Math.sqrt(THROWN_MASS / prop.mass) * (0.3 + 0.7 * near) * rng.range(0.75, 1.25) * (type.late ? 0.4 : type.up ? HIGH_FAR : 1), prop.vehicle === null ? THROWN_LIMITS : THROWN_OFF);
    /* In the air it goes on the way the vehicle went. */
    const airtime = (up + Math.sqrt(up * up + 2 * GRAVITY * Math.max(0, from.z - floorAt(terrain, from.x, from.y)))) / GRAVITY;
    const carried = CARRIED * prop.speed * airtime;
    const to = {
      x: from.x + far * Math.cos(heading) + carried * Math.cos(prop.way),
      y: from.y + far * Math.sin(heading) + carried * Math.sin(prop.way),
    };
    /* And not on top of what is looked at last. */
    const star = type.encore ? null : list.find((p) => p.state === 'thrown' && PROP_TYPES[p.type].encore);
    const room = STAGE + Math.max(...type.size) / 2;
    if (star && plan(to, star) < room) {
      const out = plan(to, star) > 0.05 ? Math.atan2(to.y - star.y, to.x - star.x) : heading;
      to.x = star.x + room * Math.cos(out);
      to.y = star.y + room * Math.sin(out);
    }
    nav.settle(to);
    to.z = floorAt(terrain, to.x, to.y);
    let roll = null;
    let lies = Math.atan2(to.y - from.y, to.x - from.x);
    if (type.rolls) {
      /* The way it was going, or the nearest to it with some room. */
      const length = rng.range(...type.rolls);
      for (const turn of [0, 0.4, 0.8, -0.8, 1.4, -1.4, 2.2, -2.2]) {
        /* Clear of the vehicle, which rolls on too. */
        const way = (prop.speed > 1 ? prop.way : lies) + side * (turn + 0.3);
        const end = rollFrom(to, way, length);
        if (end && (!roll || plan(to, end) > plan(to, roll))) {
          roll = end;
          lies = way;
        }
        if (roll && plan(to, roll) >= type.rolls[0]) break;
      }
    }
    const end = roll ?? to;
    if (roll) roll.z = floorAt(terrain, roll.x, roll.y);
    Object.assign(prop, { x: end.x, y: end.y, z: floorAt(terrain, end.x, end.y), heading: lies, way: lies, speed: 0, vehicle: null });
    return { from, to, up, late: type.late === true, roll, heading: lies, was, seed: `${seed} ${prop.id}` };
  }

  /* The air is out of it: off over the field, the way there is room. */
  function letGo(prop, pos, ahead) {
    const { flies: { metres, seconds } } = PROP_TYPES[prop.type];
    const rng = createRng(seed, `prop ${prop.id}`);
    const from = { x: prop.x, y: prop.y, z: prop.z };
    const off = plan(prop, pos) > 0.05 ? Math.atan2(prop.y - pos.y, prop.x - pos.x) : prop.heading;
    /* In a fright more or less the way it looks, or they would all go in a row. */
    const away = ahead ? Math.atan2(Math.sin(off) + 1.3 * Math.sin(prop.heading), Math.cos(off) + 1.3 * Math.cos(prop.heading)) : off;
    const side = rng.sign();
    let to = null;
    for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 2, -2, 3]) {
      const far = rng.range(...metres);
      const a = away + side * (turn + rng.range(0, 0.4));
      const spot = { x: from.x + far * Math.cos(a), y: from.y + far * Math.sin(a) };
      if (!nav.open(spot.x, spot.y, 3) || list.some((p) => p !== prop && plan(p, spot) < 8)) continue;
      to = spot;
      break;
    }
    to ??= nav.settle({ x: from.x + 20 * Math.cos(away), y: from.y + 20 * Math.sin(away) });
    to.z = floorAt(terrain, to.x, to.y);
    const lies = Math.atan2(to.y - from.y, to.x - from.x) + rng.range(-1, 1);
    Object.assign(prop, { x: to.x, y: to.y, z: to.z, heading: lies, way: lies });
    return { from, to, up: 0, late: false, roll: null, heading: lies, seed: `${seed} ${prop.id}`, seconds };
  }

  /* first: everybody is looking at this one. */
  function release(prop, pos, distance, { first = false, delay = 0, ahead = false } = {}) {
    const { flies } = PROP_TYPES[prop.type];
    const before = prop.state;
    const sags = !first && createRng(seed, `sag ${prop.id}`).chance(flies.sags ?? 0);
    const flight = sags ? null : letGo(prop, pos, ahead);
    Object.assign(prop, { state: sags ? 'broken' : 'thrown', solid: false, speed: 0 });
    props.version += 1;
    return { id: prop.id, type: prop.type, before, after: prop.state, distance, flight, delay };
  }

  const softOnes = () => list.filter((p) => p.state === 'whole' && PROP_TYPES[p.type].soft);

  /* What goes because something else has gone. */
  function after(changes, pos) {
    const more = [];
    for (const { id, type, after: state } of [...changes]) {
      const { throws = null } = PROP_TYPES[type];
      if (throws === null || state !== 'broken') continue;
      const off = list.filter((p) => p.type === throws && p.state === 'whole').sort((a, b) => plan(a, list[id]) - plan(b, list[id]))[0];
      if (off) changes.push(strike(off, pos, 0));
    }
    for (const { id, type, flight } of changes) {
      if (!PROP_TYPES[type].squashes || !flight) continue;
      const { from, to } = flight;
      const under = softOnes().reduce((a, b) => (!a || plan(b, from) < plan(a, from) ? b : a), null);
      if (!under || plan(under, from) > SQUASH_REACH) continue;
      Object.assign(to, { x: under.x, y: under.y, z: under.z });
      Object.assign(list[id], to);
      more.push(release(under, from, 0, { first: true, delay: airtime(flight) }));
    }
    for (const { id, type, flight } of changes) {
      const { startles = 0 } = PROP_TYPES[type];
      if (startles === 0) continue;
      const from = flight?.from ?? list[id];
      const once = Math.max(0, ...more.map((c) => c.delay));
      for (const prop of softOnes().sort((a, b) => plan(a, from) - plan(b, from))) {
        const far = plan(prop, from);
        if (far < startles) more.push(release(prop, pos, far, { delay: once + 0.3 + far / FRIGHT, ahead: true }));
      }
    }
    return [...changes, ...more];
  }

  function strike(prop, pos, distance, { direct = false, off = false } = {}) {
    const type = PROP_TYPES[prop.type];
    if (type.soft) return release(prop, pos, distance, { first: direct });
    prop.man = null;
    const before = prop.state;
    const breaks = !type.tough && (direct || distance <= (type.breaks ?? BREAKS) * scale) && !off;
    const reach = (type.reach ?? REACH) * scale;
    const flight = breaks ? null : fly(prop, pos, reach > 0 ? clamp(1 - distance / reach, [0, 1]) : 1);
    prop.state = breaks || (type.fragile && !type.tough) ? 'broken' : 'thrown';
    prop.solid = false;
    prop.speed = 0;
    props.version += 1;
    return { id: prop.id, type: prop.type, before, after: prop.state, distance, flight };
  }

  /* What goes off itself, and what that sets off, one after another. */
  function setOff(changes) {
    for (let i = 0; i < changes.length; i += 1) {
      const { bursts } = PROP_TYPES[changes[i].type];
      if (!bursts) continue;
      const { x, y, z, size, id } = list[changes[i].id];
      const by = { x, y, z: z + size[2] / 2 };
      const delay = (changes[i].delay ?? 0) + createRng(seed, `burst ${id}`).range(...bursts.after);
      Object.assign(changes[i], { delay, by });
      for (const prop of list) {
        if (prop.state !== 'whole' || prop.vehicle !== null) continue;
        const distance = toHull(prop, by);
        if (distance > bursts.reach) continue;
        /* As if it stood so much further from a warhead. */
        const type = PROP_TYPES[prop.type];
        const near = distance <= bursts.breaks ? 0 : (type.breaks ?? BREAKS) * scale + 0.01 + distance - bursts.breaks;
        changes.push({ ...strike(prop, by, near), distance, delay, by });
      }
    }
  }

  const props = {
    list,
    version: 0,

    follow(people) {
      for (const prop of list) {
        if (prop.holder === undefined || prop.state !== 'whole') continue;
        const stands = people[prop.holder].lean < STANDS;
        if (stands === prop.solid) continue;
        prop.solid = stands;
        props.version += 1;
      }
    },

    ride(poses, men = null) {
      stood.forEach((pose, slot) => {
        const { x, y, z, hx, hy } = poses[slot];
        Object.assign(pose, { x, y, z, hx, hy });
      });
      for (const prop of list) {
        if (prop.state !== 'whole') continue;
        if (prop.vehicle !== null) put(prop, poses[prop.vehicle]);
        else if (prop.man !== null && men) carry(prop, men[prop.man]);
      }
    },

    shelter(slot, pos, given = null) {
      if (!built[slot] || built[slot].length === 0) return null;
      const { length, width, height, clearance } = hunt.vehicles[slot];
      const { x, y, z, hx, hy } = stood[slot];
      const within = (v, half) => clamp(v, [-half, half]);
      const [dx, dy] = [pos.x - x, pos.y - y];
      const local = given ?? {
        along: within(dx * hx + dy * hy, length / 2), across: within(dy * hx - dx * hy, width / 2), up: clamp(pos.z - z, [clearance, clearance + height]),
      };
      const off = Math.hypot(dx * hx + dy * hy - local.along, dy * hx - dx * hy - local.across, pos.z - z - local.up);
      let thing = null;
      let least = local.along < 0.1 - length / 2 ? COVERS_REAR : COVERS;
      for (const { id, state, at, size: [along, across, up] } of built[slot]) {
        if (state !== 'whole') continue;
        const d = Math.hypot(
          Math.max(0, Math.abs(local.along - at.along) - along / 2), Math.max(0, Math.abs(local.across - at.across) - across / 2),
          Math.max(0, at.up - local.up, local.up - at.up - up),
        );
        if (d < least) {
          least = d;
          thing = id;
        }
      }
      return { thing, local, near: given !== null || off <= PROP_TYPES[built[slot][0].type].shields * scale };
    },

    bump(id, pos) {
      const prop = list[id];
      const { type } = prop;
      const changes = [release(prop, pos, 0, { first: true })];
      const rng = createRng(seed, `knock ${id}`);
      let from = changes[0].flight.from;
      let delay = 0;
      for (let n = rng.int(...PROP_TYPES[type].knocks ?? [0, 0]); n > 0; n -= 1) {
        const next = softOnes().filter((p) => p.type === type).reduce((a, b) => (!a || plan(b, from) < plan(a, from) ? b : a), null);
        if (!next || plan(next, from) > SQUASH_REACH) break;
        delay += rng.range(...KNOCK_SECONDS);
        const at = { x: next.x, y: next.y };
        changes.push(release(next, from, plan(next, from), { delay }));
        from = at;
      }
      return changes;
    },

    wreck(slot, verdict, pos) {
      const out = [];
      for (const prop of list) {
        if (prop.vehicle !== slot || prop.state !== 'whole') continue;
        if (verdict !== 'destroyed' && !(verdict === 'disabled' && PROP_TYPES[prop.type].loose)) continue;
        /* All of it leaves in one piece, whatever it is when it comes down. */
        out.push(strike(prop, pos, toHull(prop, pos), { off: true }));
        spared.add(prop.id);
      }
      return after(out, pos);
    },

    blast(pos, { direct = null } = {}) {
      const out = [];
      for (const prop of list) {
        if (prop.state !== 'whole' || spared.has(prop.id)) continue;
        const distance = prop.id === direct ? 0 : toHull(prop, pos);
        const limit = reachOf(prop.type, scale);
        /* With neither it goes with what it is on, and not before. */
        if (prop.id === direct || (limit > 0 && distance <= limit)) {
          out.push(strike(prop, pos, distance, { direct: prop.id === direct, off: prop.vehicle !== null }));
        }
      }
      spared.clear();
      setOff(out);
      return after(out, pos);
    },
  };
  return props;
}

/* How near its hull a charge does something to it, metres. */
export const reachOf = (type, scale = 1) => Math.max(PROP_TYPES[type].breaks ?? BREAKS, PROP_TYPES[type].reach ?? REACH) * scale;

export function encoreOf(changes) {
  const worth = changes.filter((c) => PROP_TYPES[c.type].encore && c.flight);
  const change = worth.find((c) => PROP_TYPES[c.type].scene) ?? worth[0];
  if (!change) return null;
  const { to, roll, was } = change.flight;
  const { size, scene = null, settles = SETTLES } = PROP_TYPES[change.type];
  const down = airtime(change.flight) + (change.delay ?? 0);
  const long = Math.max(...size);
  if (!roll) return { ...to, after: down, long, ...(scene && { ...scene, look: was }) };
  return { x: roll.x, y: roll.y, z: roll.z, after: down + BOUNCING + rollSeconds(change.flight) + settles, early: settles + SEEN_COMING, long };
}

export const rollSeconds = ({ to, roll }) => (roll ? (2 * plan(to, roll)) / ROLL_SPEED : 0);

export const rainsUntil = (changes) => Math.max(0, ...changes.filter(({ type, flight, delay = 0 }) => PROP_TYPES[type].up && flight && delay === 0).map(({ flight }) => airtime(flight)));

export const quietAfter = (changes) => Math.max(0, ...changes.map(({ delay = 0, flight }) => delay + (flight ? airtime(flight) + BOUNCING : 0)));

/* Until it first touches the ground, seconds. */
export const airtime = ({ from, to, up, seconds = null }) => seconds ?? (up + Math.sqrt(Math.max(0, up * up + 2 * GRAVITY * (from.z - to.z)))) / GRAVITY;

/* The upright box, square to the axes, round one of them: for setMover. */
export function propBox({ x, y, z, heading, type, size: [along, across, up] }, out = {}) {
  const hits = PROP_TYPES[type]?.hits;
  if (hits) {
    const cos = Math.cos(heading);
    const sin = Math.sin(heading);
    const xs = hits.along.flatMap((a) => hits.across.map((b) => x + a * cos - b * sin));
    const ys = hits.along.flatMap((a) => hits.across.map((b) => y + a * sin + b * cos));
    return Object.assign(out, { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), z0: z + hits.up[0], z1: z + hits.up[1] });
  }
  const c = Math.abs(Math.cos(heading));
  const s = Math.abs(Math.sin(heading));
  const hx = (along * c + across * s) / 2;
  const hy = (along * s + across * c) / 2;
  out.x0 = x - hx; out.x1 = x + hx;
  out.y0 = y - hy; out.y1 = y + hy;
  out.z0 = z; out.z1 = z + up;
  return out;
}
