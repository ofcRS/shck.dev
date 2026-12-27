/*
 * props.js: draw the things of src/targets/props.js, whole, on their way
 * through the air, and in pieces. Drawing only: what is broken and where it
 * comes down has been decided there.
 *
 *   createPropMeshes(list, { terrain, onBurst }) -> {
 *     group,                THREE.Group, for the scene
 *     hot,                  [{ mesh, heat }] for thermal.js markHot
 *     update(dt, poses, people, time),
 *                           every frame. What is on a vehicle goes by poses, and
 *                           what a man holds or carries by people, people.list,
 *                           whichever moment they are of: a replay's too. time is
 *                           what peoplemesh.js is told
 *     pumpUp(id, dt),       somebody has pumped at it for so long
 *     chimneys() -> [{ x, y, z }]     where smoke comes out now
 *     follow(id) -> { x, y, speed, view }   where that one is drawn, live
 *     runaway,              the first one of a strike without a bang is in the air
 *     strike(changes, pos) -> [{ x, y, z, size }]
 *                           what the blast at pos did, props.js [change]. Only
 *                           now does it show. Returns what burns from here on
 *                           onBurst({ x, y, z }): one of them has gone off by
 *                           itself, some time after that
 *     settle(),             whatever is in the air is down, now
 *     setThermal(on),       the colours of single things do not count
 *   }
 *   PROP_LOOKS              all that the files in src/render/props bring along
 *   touches(change) -> [seconds]    after the bang, each time that it comes down
 *
 * A LOOK, { type: { ... } }, one file a special, for each type of PROP_TYPES:
 *     build() -> geometry   the whole thing: meshkit.js, position, normal and
 *                           color. Three's frame, nose along -z, its left along
 *                           -x, up +y, the middle of its underside at 0
 *     glow() -> geometry    what shines on it: unlit, vertex colours above 1
 *     heat                  0..1 on the thermal picture; 0 without it
 *     shade: false          no dark patch under it (what flies, or lies flat)
 *     leans: true           it stands square to the slope, not upright
 *     idle(t, prop, pose, holder, air) -> pose
 *                           what it does all the time, or nothing: a flag, an
 *                           accordion. t is seconds, the same for all; pose that
 *                           of its vehicle, or the man who carries it; holder the
 *                           man of prop.holder; air: how full it is, 0..1: it
 *                           leaks, unless it is pumped up
 *     leaks                 { full, seconds }: how full it is to begin with, and in
 *                           how long all of that is gone
 *     smokes                [along, across, up]: the end of a pipe, while whole
 *     motion(t, about) -> pose | null
 *                           struck, it goes its own way and not the way of
 *                           change.flight, t seconds long; null once it is gone.
 *                           about = { change, prop, from: {x, y, z}, away (the
 *                           heading away from the charge), heightAt, chance: four
 *                           numbers 0..1, its own, air as above }. A pose with
 *                           rests: true is the last: there it stays
 *     rides: true           it stands on wheels: what `rolls` ends as upright as
 *                           it came down, and nothing of it is turned
 *     pieces: [{ build, count, drag }]
 *                           what it breaks into: count of each, drag 0 for a
 *                           brick, 3 for paper. [] for nothing. Without it a few shards of
 *     colour                this colour
 *     remains() -> geometry what stays where it stood when it broke there
 *     burns                 size of the fire it leaves (effects.burn)
 *     sound: { struck, down, roll, sags }   notes of audio.js 'thing', for the
 *                           moment it is hit, for when it touches the ground, softer
 *                           each time, roll(seconds) -> notes for the way it goes
 *                           on by itself, and in place of the first for one that
 *                           only sags; all optional. src/audio/clatter.js has some
 *                           ready, and decides which of many are heard
 *     bounce                share of its speed it keeps at the ground; 0.3
 *   pose = { x, y, z, heading, pitch, roll, scale }, physics frame. idle's is
 *   added to where the thing is, and all of it may be left out; pitch is nose
 *   up, roll is left side up, radians; scale a number or [along, across, up].
 *
 * One InstancedMesh a type, a glow and a kind of piece, whatever the number:
 * a hundred chairs are one draw call. PIECES at once in all; what is over that
 * breaks without them.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { simPosToThree, simDirToThree, simHeadingToThree } from './frame.js';
import { createClothMaterial, createKit, overGroundMaterial } from './meshkit.js';
import { createRng } from '../util/rng.js';
import outing from './props/outing.js';
import removal from './props/removal.js';
import shed from './props/shed.js';
import balloons from './props/balloons.js';
import roof from './props/roof.js';
import parade from './props/parade.js';
import { PROP_TYPES, ROLL_SPEED, SETTLES } from '../targets/props.js';
import { floorOf } from '../world/deck.js';

export const PROP_LOOKS = Object.freeze({ ...outing, ...removal, ...shed, ...balloons, ...roof, ...parade });
export const PIECES = 150;

const GRAVITY = 9.81;
/* How much of the way it has made when it first touches the ground, and at the
 * second time. */
const TOUCHES = [0.84, 0.96, 1];
const BOUNCE = 0.3;
/* Radians a second, roughly: it comes out at whole turns. */
const TUMBLE = [5, 9];
const TUMBLE_LATE = 3.2;
/* A wheel that has touched down swings this far off its line, a share of the way. */
const ROLL_SWING = 0.05;
/* What takes its time to lie down goes round on its edge like a coin: how far it
 * falls at once, in what share of the time, and how often it goes round. */
const COIN = { from: 1.2, lean: 0.62, share: 0.2, rounds: 3.2 };
/* motion is not asked for longer than this. */
const LONGEST = 30;
const STEP = 1 / 60;
const PIECE_SPEED = { along: [1.5, 6], up: [2, 6] };
const PIECE_BOUNCE = [0.35, 0.5];
const PIECE_BOUNCES = 2;
const SHARDS = 5;
const SHADE_ROOM = 0.35;
/* So many metres of ground round one that flies off: it does not keep to a line. */
const RUNAWAY_VIEW = 32;
/* Of its air a second for whoever stands there and pumps, and the least that is in
 * it at any time. */
const PUMPED = 0.13;
const LEAST_AIR = 0.45;

const UP = new THREE.Vector3(0, 1, 0);
const SIDE = new THREE.Vector3(1, 0, 0);
const NOSE = new THREE.Vector3(0, 0, -1);
const at = new THREE.Vector3();
const middle = new THREE.Vector3();
const normal = new THREE.Vector3();
const size = new THREE.Vector3();
const turned = new THREE.Quaternion();
const extra = new THREE.Quaternion();
const slope = new THREE.Quaternion();
const matrix = new THREE.Matrix4();
const GONE = new THREE.Matrix4().makeScale(0, 0, 0);
const mix = (a, b, k) => a + (b - a) * k;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/* A dark patch, one metre across, for want of a shadow. */
function shadeGeometry() {
  const g = new THREE.PlaneGeometry(1, 1, 6, 6).rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  const colours = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i += 1) colours[i * 4 + 3] = 0.55 * Math.min(1, Math.max(0, (0.5 - Math.max(Math.abs(pos.getX(i)), Math.abs(pos.getZ(i)))) * 5));
  g.setAttribute('color', new THREE.BufferAttribute(colours, 4));
  return g;
}

const shard = (colour, [along, across, up]) => () => createKit().box([Math.max(0.05, across * 0.4), Math.max(0.03, up * 0.12), Math.max(0.05, along * 0.35)], colour).build();

/* Where it first touches the ground, and each time after that: { x0, y0, z0, x1, y1, z1, v, T, t0 }. */
function hopsOf({ from, to, up }, bounce, heightAt) {
  const hops = [];
  let v = up;
  let t0 = 0;
  let was = { ...from };
  for (const share of TOUCHES) {
    const x = mix(from.x, to.x, share);
    const y = mix(from.y, to.y, share);
    const z = heightAt(x, y);
    const T = (v + Math.sqrt(Math.max(0, v * v + 2 * GRAVITY * (was.z - z)))) / GRAVITY;
    hops.push({ x0: was.x, y0: was.y, z0: was.z, x1: x, y1: y, z1: z, v, T, t0, drop: was.z + v * T - (GRAVITY / 2) * T * T - z });
    t0 += T;
    v = Math.min(3.4, Math.abs(v - GRAVITY * T)) * bounce;
    was = { x, y, z };
  }
  return hops;
}

/* The ground is taken to be level where it comes down. */
export function touches({ type, flight, delay = 0 }) {
  if (!flight) return [];
  /* What flies off by itself comes down once, when it said it would. */
  if (PROP_LOOKS[type].motion) return flight.seconds ? [delay + flight.seconds] : [];
  return hopsOf(flight, PROP_LOOKS[type].bounce ?? BOUNCE, () => flight.to.z).map(({ t0, T }) => delay + t0 + T);
}

export function createPropMeshes(list, { terrain, onBurst = null }) {
  const group = new THREE.Group();
  const { material } = createClothMaterial({ side: THREE.DoubleSide });
  const bright = new THREE.MeshBasicMaterial({ vertexColors: true });
  const hot = [];
  const { heightAt } = terrain;
  /* What a thing comes down on; the slope is the ground's all the same. */
  const floor = floorOf(terrain);

  function instances(geometry, count, stuff = material) {
    const mesh = new THREE.InstancedMesh(geometry, stuff, count);
    /* It is all over the place, and its box is not worth keeping up. */
    mesh.frustumCulled = false;
    for (let i = 0; i < count; i += 1) mesh.setMatrixAt(i, GONE);
    group.add(mesh);
    return mesh;
  }

  /* What there is of each type. */
  const kinds = new Map();
  for (const prop of list) {
    if (!PROP_LOOKS[prop.type]) throw new Error(`props: nobody has drawn a "${prop.type}"`);
    if (!kinds.has(prop.type)) kinds.set(prop.type, { look: PROP_LOOKS[prop.type], type: PROP_TYPES[prop.type], props: [], remains: null, pieces: null });
    kinds.get(prop.type).props.push(prop);
  }
  for (const kind of kinds.values()) {
    const { look, props } = kind;
    kind.mesh = instances(look.build(), props.length);
    kind.glow = look.glow ? instances(look.glow(), props.length, bright) : null;
    if (look.heat) hot.push({ mesh: kind.mesh, heat: look.heat });
    kind.tinted = props.some((p) => p.tint !== null);
    if (kind.tinted) props.forEach((p, i) => kind.mesh.setColorAt(i, new THREE.Color(p.tint ?? 0xffffff)));
  }
  const shade = list.length > 0 ? instances(shadeGeometry(), list.length, overGroundMaterial(4)) : null;
  if (shade) shade.renderOrder = 4;

  /* Where each is, for the drawing: 'aboard' | 'still' | 'carried' |
   * 'flying' | 'done' | 'gone'. */
  const states = list.map((prop) => {
    const kind = kinds.get(prop.type);
    const { x, y, z, heading } = prop;
    return {
      prop, kind, index: kind.props.indexOf(prop), size: prop.size, vehicle: prop.vehicle, at: prop.at,
      where: prop.vehicle !== null ? 'aboard' : prop.man !== null ? 'carried' : 'still', man: prop.man, wait: 0, air: kind.look.leaks?.full ?? 1, drawn: false, t: 0, way: null, lies: 0,
      x, y, z, heading, leans: kind.look.leans === true,
    };
  });
  let clock = 0;
  /* Of the last strike: who it is about, when nothing went off. */
  let first = null;
  let followed = null;
  const seen = {
    view: RUNAWAY_VIEW,
    get x() { return followed.x; },
    get y() { return followed.y; },
    /* On its way, or about to be. */
    get speed() { return followed.where === 'done' || followed.where === 'gone' ? 0 : Math.max(1, followed.goes ?? 1); },
  };

  /* From upright to square to the ground there. */
  function slopeAt(x, y, out) {
    const e = 0.5;
    simDirToThree(-(heightAt(x + e, y) - heightAt(x - e, y)) / (2 * e), -(heightAt(x, y + e) - heightAt(x, y - e)) / (2 * e), 1, normal);
    return out.setFromUnitVectors(UP, normal.normalize());
  }

  function scaled(scale) {
    if (typeof scale === 'number') size.setScalar(scale);
    else size.set(scale[1], scale[2], scale[0]);
    return size;
  }

  /* Its bottom at x, y, z, turned about its middle, where `lies` goes from
   * standing (0) to lying on its side (1). */
  function write(state, { x, y, z, heading, pitch = 0, roll = 0, scale = 1, spin = null, lies = 0, lean = 0 }) {
    const [, across, up] = state.size;
    simHeadingToThree(Math.cos(heading), Math.sin(heading), turned);
    if (lean > 0) turned.premultiply(slopeAt(x, y, slope).slerp(extra.identity(), 1 - lean));
    if (pitch) turned.multiply(extra.setFromAxisAngle(SIDE, pitch));
    if (roll) turned.multiply(extra.setFromAxisAngle(NOSE, roll));
    if (lies > 0) turned.multiply(extra.setFromAxisAngle(NOSE, (lies * Math.PI) / 2));
    if (spin) turned.multiply(spin);
    simPosToThree(x, y, z, at);
    if (spin || lies > 0) {
      at.y += mix(up / 2, across / 2, Math.sin((lies * Math.PI) / 2));
      at.sub(middle.set(0, up / 2, 0).applyQuaternion(turned));
    }
    matrix.compose(at, turned, scaled(scale));
    state.kind.mesh.setMatrixAt(state.index, matrix);
    state.kind.mesh.instanceMatrix.needsUpdate = true;
    if (state.kind.glow) {
      state.kind.glow.setMatrixAt(state.index, matrix);
      state.kind.glow.instanceMatrix.needsUpdate = true;
    }
  }

  function hide(state) {
    state.where = 'gone';
    state.kind.mesh.setMatrixAt(state.index, GONE);
    state.kind.mesh.instanceMatrix.needsUpdate = true;
    state.kind.glow?.setMatrixAt(state.index, GONE);
    if (state.kind.glow) state.kind.glow.instanceMatrix.needsUpdate = true;
    shadow(state, false);
  }

  function shadow(state, on) {
    const { kind, size: [along, across, up], lies } = state;
    const wide = mix(across, up, lies);
    if (on && kind.look.shade !== false) {
      simHeadingToThree(Math.cos(state.heading), Math.sin(state.heading), turned).premultiply(slopeAt(state.x, state.y, slope));
      simPosToThree(state.x, state.y, state.z + 0.02, at);
      matrix.compose(at, turned, size.set(wide + 2 * SHADE_ROOM, 1, along + 2 * SHADE_ROOM));
    } else matrix.copy(GONE);
    shade.setMatrixAt(state.prop.id, matrix);
    shade.instanceMatrix.needsUpdate = true;
  }

  /* Where it stands or lies. */
  function rest(state, people = null) {
    const idle = state.where === 'still' && !state.struck ? state.kind.look.idle?.(clock, state.prop, null, people?.[state.prop.holder], state.air) : null;
    write(state, { x: state.x + (idle?.x ?? 0), y: state.y + (idle?.y ?? 0), z: state.z + (idle?.z ?? 0), heading: state.heading + (idle?.heading ?? 0),
      pitch: idle?.pitch, roll: idle?.roll, scale: idle?.scale, lies: state.lies, lean: state.leans ? 1 : 0 });
  }

  /* ---- Through the air. ---- */

  /* The way as hops: { x0, y0, z0, x1, y1, z1, v, T, t0 }. */
  function wayOf(state, change) {
    const { to, late, roll, heading, seed } = change.flight;
    const { type, look } = state.kind;
    const rng = createRng(seed, 'fly');
    const hops = hopsOf(change.flight, look.bounce ?? BOUNCE, floor);
    const down = hops.at(-1).t0 + hops.at(-1).T;
    const topples = look.rides ? 0 : type.settles ?? SETTLES;
    const upright = type.lands === 'upright' || Boolean(type.rolls);
    const turns = Math.max(1, Math.round(((late ? TUMBLE_LATE : rng.range(...TUMBLE)) * hops[0].T) / (2 * Math.PI)));
    const axis = new THREE.Vector3(rng.range(-1, 1), rng.range(-0.3, 0.3), rng.range(-1, 1));
    if (axis.lengthSq() < 0.1) axis.set(1, 0, 0);
    const length = roll ? Math.hypot(roll.x - to.x, roll.y - to.y) : 0;
    return {
      hops, turns, axis: axis.normalize(), side: upright ? 0 : rng.sign(), first: state.heading, heading, radius: state.size[2] / 2,
      down, topples, rides: look.rides === true, roll: roll && { ...roll, x0: to.x, y0: to.y, length, T: (2 * length) / ROLL_SPEED, swing: ROLL_SWING * length * rng.sign() },
      seconds: down + (roll ? (2 * length) / ROLL_SPEED + topples : 0), breaks: change.after === 'broken',
    };
  }

  const spin = new THREE.Quaternion();
  /* t seconds after the blast. */
  function flyTo(state) {
    const { way } = state;
    const t = Math.min(state.t, way.seconds);
    if (way.roll && t > way.down) {
      rollOn(state, way, t - way.down);
      return;
    }
    let hop = way.hops[0];
    for (const next of way.hops) if (t >= next.t0) hop = next;
    const s = Math.min(hop.T, t - hop.t0);
    const k = hop.T > 0 ? s / hop.T : 1;
    const x = mix(hop.x0, hop.x1, k);
    const y = mix(hop.y0, hop.y1, k);
    const z = hop.z0 + hop.v * s - (GRAVITY / 2) * s * s - hop.drop * k;
    const done = Math.min(1, t / Math.max(1e-6, way.hops[0].T));
    const all = Math.min(1, t / Math.max(1e-6, way.down));
    if (way.rides) spin.setFromAxisAngle(SIDE, -2 * Math.PI * done);
    else if (way.roll) spin.setFromAxisAngle(SIDE, -(Math.hypot(x - way.hops[0].x0, y - way.hops[0].y0) / way.radius + 6 * done));
    else spin.setFromAxisAngle(way.axis, 2 * Math.PI * way.turns * (1 - (1 - done) ** 1.15));
    write(state, { x, y, z, heading: way.first + wrap(way.heading - way.first) * done, spin, lies: way.side === 0 ? 0 : all, lean: way.roll ? 0 : all });
  }

  /* Slower and slower, a little off its line, then round itself and down. */
  function rollOn(state, way, s) {
    const { roll, radius } = way;
    const k = Math.min(1, s / roll.T);
    const gone = 1 - (1 - k) ** 2;
    const over = way.topples > 0 ? Math.max(0, s - roll.T) / way.topples : 0;
    const ux = (roll.x - roll.x0) / (roll.length || 1);
    const uy = (roll.y - roll.y0) / (roll.length || 1);
    const off = roll.swing * Math.sin(Math.PI * gone);
    const x = mix(roll.x0, roll.x, gone) - uy * off;
    const y = mix(roll.y0, roll.y, gone) + ux * off;
    const bend = Math.atan2(roll.swing * Math.PI * Math.cos(Math.PI * gone), roll.length || 1);
    if (way.rides) {
      write(state, { x, y, z: floor(x, y), heading: way.heading + bend, lean: 1 });
      return;
    }
    if (way.topples > COIN.from) {
      coin(state, way, { x, y, heading: way.heading + bend, k, over });
      return;
    }
    const flat = over * over;
    spin.setFromAxisAngle(SIDE, -((gone * roll.length) / radius + 6 + Math.hypot(way.hops[2].x1 - way.hops[0].x0, way.hops[2].y1 - way.hops[0].y0) / radius));
    write(state, { x, y, z: floor(x, y), heading: way.heading + bend + 1.4 * flat * Math.sign(roll.swing), roll: 0.12 * k * k * Math.sin(k * 14) * (1 - flat), spin, lies: flat, lean: flat });
  }

  /* Round and round on its edge, lower and faster, and then not at all. */
  function coin(state, way, { x, y, heading, k, over }) {
    const { roll, radius } = way;
    const first = Math.min(1, over / COIN.share);
    const then = Math.max(0, over - COIN.share) / (1 - COIN.share);
    const lies = over >= 1 ? 1 : COIN.lean * first * first + (1 - COIN.lean) * (1 - (1 - then) ** 0.8);
    const round = Math.sign(roll.swing) * 2 * Math.PI * COIN.rounds * (1 - Math.sqrt(1 - Math.min(1, over)));
    spin.setFromAxisAngle(SIDE, -(((1 - (1 - k) ** 2) * roll.length) / radius) + round);
    write(state, { x, y, z: floor(x, y), heading: heading + round, roll: over > 0 ? 0 : 0.1 * k * k * Math.sin(k * 15), spin, lies, lean: over });
  }

  /* As it lies from here on. */
  function land(state) {
    const { way } = state;
    const last = way.hops.at(-1);
    const end = way.roll ?? { x: last.x1, y: last.y1 };
    Object.assign(state, { where: 'still', x: end.x, y: end.y, z: floor(end.x, end.y), heading: way.heading, lies: way.side !== 0 || (way.roll && !way.rides) ? 1 : 0, leans: true });
    state.t = way.seconds;
    flyTo(state);
    shadow(state, true);
  }

  /* What there is to be seen of it from now on, over there. */
  function leave({ kind, index, leans }, { x, y, z }, heading) {
    kind.remains ??= instances(kind.look.remains(), kind.props.length);
    simHeadingToThree(Math.cos(heading), Math.sin(heading), turned);
    if (leans) turned.premultiply(slopeAt(x, y, slope));
    kind.remains.setMatrixAt(index, matrix.compose(simPosToThree(x, y, z, at), turned, size.setScalar(1)));
    kind.remains.instanceMatrix.needsUpdate = true;
  }

  function fly(state, dt) {
    if (state.wait > 0) {
      state.wait -= dt;
      rest(state, null);
      if (state.wait > 0) return;
      shadow(state, false);
    }
    state.t += dt;
    if (state.motion) {
      const pose = state.t > LONGEST && !state.kind.look.leaks ? null : state.kind.look.motion(state.t, state.motion);
      if (pose) {
        const { x = state.motion.from.x, y = state.motion.from.y } = pose;
        state.goes = dt > 0 ? Math.hypot(x - state.x, y - state.y) / dt : 0;
        state.x = x;
        state.y = y;
        if (pose.rests) {
          state.where = 'done';
          if (state.kind.look.remains) {
            leave(state, { x, y, z: floor(x, y) }, pose.heading ?? state.heading);
            hide(state);
            state.where = 'done';
            return;
          }
        }
      }
      if (pose) write(state, { ...state.motion.from, heading: state.heading, ...pose });
      else hide(state);
      return;
    }
    const { way } = state;
    if (way.breaks && state.t >= way.hops[0].T) {
      const { x1: x, y1: y, z1: z } = way.hops[0];
      hide(state);
      shatter(state, { x, y, z }, way.heading);
    } else if (state.t >= way.seconds) land(state);
    else flyTo(state);
  }

  /* ---- In pieces. ---- */

  const loose = [];
  function piecesOf(kind) {
    if (kind.pieces) return kind.pieces;
    const { look, type, props } = kind;
    const parts = look.pieces ?? [{ build: shard(look.colour ?? 0x6d6a62, type.size), count: SHARDS }];
    kind.pieces = parts.map(({ build, count, drag = 0 }) => {
      const mesh = instances(build(), Math.min(PIECES, count * props.length));
      mesh.geometry.computeBoundingBox();
      return { mesh, count, drag, used: 0, high: -Math.min(0, mesh.geometry.boundingBox.min.y) };
    });
    return kind.pieces;
  }

  function shatter(state, from, away) {
    const rng = createRng(`${terrain.seed} ${state.prop.id}`, 'pieces');
    const [along, across, up] = state.size;
    for (const part of piecesOf(state.kind)) {
      for (let i = 0; i < part.count && loose.length < PIECES && part.used < part.mesh.count; i += 1) {
        const a = away + rng.range(-1.3, 1.3);
        const v = rng.range(...PIECE_SPEED.along);
        const c = Math.cos(state.heading);
        const s = Math.sin(state.heading);
        const l = rng.range(-0.5, 0.5) * along;
        const w = rng.range(-0.5, 0.5) * across;
        const axis = new THREE.Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1));
        loose.push({
          part, index: part.used, x: from.x + l * c - w * s, y: from.y + l * s + w * c, z: from.z + rng.range(0.1, 0.9) * up,
          vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rng.range(...PIECE_SPEED.up), spin: rng.range(4, 14), angle: rng.range(0, 6),
          axis: axis.normalize(), bounces: 0, rests: false, turn: rng.range(-3, 3),
        });
        part.used += 1;
      }
    }
  }

  function stepPiece(p) {
    const slow = Math.exp(-p.part.drag * STEP);
    p.vx *= slow; p.vy *= slow; p.vz = p.vz * slow - GRAVITY * STEP;
    p.x += p.vx * STEP; p.y += p.vy * STEP; p.z += p.vz * STEP;
    p.angle += p.spin * STEP;
    const bed = floor(p.x, p.y) + p.part.high;
    if (p.z > bed || p.vz > 0) return;
    p.z = bed;
    p.bounces += 1;
    p.vz *= -PIECE_BOUNCE[0]; p.vx *= PIECE_BOUNCE[1]; p.vy *= PIECE_BOUNCE[1]; p.spin *= 0.5;
    p.rests = p.bounces > PIECE_BOUNCES || p.part.drag > 1;
  }

  function writePiece(p) {
    if (p.rests) slopeAt(p.x, p.y, turned).multiply(extra.setFromAxisAngle(UP, p.turn));
    else turned.setFromAxisAngle(p.axis, p.angle);
    simPosToThree(p.x, p.y, p.z, at);
    p.part.mesh.setMatrixAt(p.index, matrix.compose(at, turned, size.setScalar(1)));
    p.part.mesh.instanceMatrix.needsUpdate = true;
  }

  let owed = 0;
  function stepPieces(dt) {
    owed += dt;
    const steps = Math.floor(owed / STEP);
    owed -= steps * STEP;
    for (const p of loose) {
      if (p.rests && p.drawn) continue;
      for (let i = 0; i < steps && !p.rests; i += 1) stepPiece(p);
      writePiece(p);
      p.drawn = p.rests;
    }
  }

  /* What a second bang has still to do: [{ left, by, changes }], the soonest first. */
  let later = [];
  function countDown(dt) {
    if (later.length === 0) return;
    for (const bang of later) bang.left -= dt;
    const now = later.filter(({ left }) => left <= 0);
    later = later.filter(({ left }) => left > 0);
    for (const { by, changes } of now) {
      onBurst?.(by);
      meshes.strike(changes, by);
    }
  }
  function putOff(changes) {
    for (const { delay, by, ...change } of changes) {
      let bang = later.find((b) => b.by === by);
      if (!bang) later.push(bang = { left: delay, by, changes: [] });
      bang.changes.push(change);
    }
    later.sort((a, b) => a.left - b.left);
  }

  const meshes = {
    group,
    hot,

    update(dt, poses = null, people = null, time = clock) {
      clock += dt;
      countDown(dt);
      for (const state of states) {
        const { leaks } = state.kind.look;
        if (leaks && state.where === 'still') state.air = Math.max(LEAST_AIR, state.air - (dt * leaks.full) / leaks.seconds);
        if (state.where === 'carried') {
          const man = people?.[state.man];
          if (!man) continue;
          const { along, across, up } = man.pose === 'pump' || man.health === 'dead' ? state.at : state.prop.held ?? state.at;
          const [c, s] = [Math.cos(man.heading), Math.sin(man.heading)];
          Object.assign(state, { x: man.x + along * c - across * s, y: man.y + along * s + across * c, z: man.z + up, heading: man.heading });
          /* His foot and it go by one clock (peoplemesh.js). */
          const idle = state.kind.look.idle?.(time + state.man * 1.7, state.prop, man) ?? {};
          write(state, { x: state.x, y: state.y, z: state.z, heading: state.heading, ...idle });
          continue;
        }
        if (state.where === 'aboard') {
          const pose = poses?.[state.vehicle];
          if (!pose) continue;
          const { along, across, up, turn = 0 } = state.at;
          state.x = pose.x + along * pose.hx - across * pose.hy;
          state.y = pose.y + along * pose.hy + across * pose.hx;
          state.z = pose.z + up;
          state.heading = Math.atan2(pose.hy, pose.hx) + turn;
          const idle = state.kind.look.idle?.(clock, state.prop, pose, people?.[state.prop.holder]) ?? {};
          write(state, { x: state.x + (idle.x ?? 0), y: state.y + (idle.y ?? 0), z: state.z + (idle.z ?? 0), heading: state.heading + (idle.heading ?? 0), pitch: idle.pitch, roll: idle.roll, scale: idle.scale });
        } else if (state.where === 'flying') fly(state, dt);
        else if (state.where === 'still' && (!state.drawn || (state.kind.look.idle && !state.struck))) {
          rest(state, people);
          if (!state.drawn) shadow(state, true);
          state.drawn = true;
        }
      }
      if (loose.length > 0) stepPieces(dt);
    },

    pumpUp(id, dt) {
      const state = states[id];
      if (state.where === 'still' && !state.struck) state.air = Math.min(1, state.air + PUMPED * dt);
    },

    chimneys() {
      return states.filter((s) => s.kind.look.smokes && !s.struck).map(({ x, y, z, heading, kind }) => {
        const [along, across, up] = kind.look.smokes;
        return { x: x + along * Math.cos(heading) - across * Math.sin(heading), y: y + along * Math.sin(heading) + across * Math.cos(heading), z: z + up };
      });
    },

    get runaway() { return first !== null && first.where === 'flying'; },
    follow(id) {
      followed = id === null ? first : states[id];
      return seen;
    },

    strike(changes, pos) {
      const fires = [];
      /* What goes off a moment later by itself does that with a bang of its own;
       * the rest only waits. */
      putOff(changes.filter((change) => change.by));
      first = changes.length > 0 && PROP_TYPES[changes[0].type].soft ? states[changes[0].id] : null;
      for (const change of changes) {
        if (change.by) continue;
        const state = states[change.id];
        const { look } = state.kind;
        const from = change.flight?.from ?? { x: state.x, y: state.y, z: state.z };
        const away = Math.atan2(from.y - pos.y, from.x - pos.x);
        const rng = createRng(`${terrain.seed} ${change.id}`, 'motion');
        Object.assign(state, { ...from, struck: true, t: 0, drawn: true, wait: change.delay ?? 0 });
        if (state.wait === 0) shadow(state, false);
        if (look.burns) fires.push({ ...from, size: look.burns });
        if (look.motion) {
          state.where = 'flying';
          state.motion = { change, prop: state.prop, from, away, heightAt: floor, air: state.air, chance: Array.from({ length: 4 }, () => rng.float()) };
        } else if (change.flight) {
          state.where = 'flying';
          state.way = wayOf(state, change);
        } else hide(state);
        if (change.after === 'broken' && !change.flight) {
          if (!look.motion || look.pieces) shatter(state, from, away);
          if (look.remains && !look.motion) leave(state, from, state.heading);
        }
      }
      return fires;
    },

    settle() {
      countDown(LONGEST);
      for (const state of states) {
        /* Whatever goes its own way is worth waiting for. */
        if (state.where !== 'flying' || (state.motion && state.kind.look.leaks)) continue;
        fly(state, state.motion ? LONGEST - state.t : LONGEST);
      }
      for (const p of loose) {
        while (!p.rests) stepPiece(p);
        writePiece(p);
      }
    },

    setThermal(on) {
      const white = new THREE.Color(0xffffff);
      for (const { mesh, props, tinted } of kinds.values()) {
        if (!tinted) continue;
        props.forEach((p, i) => mesh.setColorAt(i, on ? white : new THREE.Color(p.tint ?? 0xffffff)));
        mesh.instanceColor.needsUpdate = true;
      }
    },
  };
  return meshes;
}
