/*
 * huntscene.js: everything one hunt puts into the picture that moves: the
 * men, their vehicle, the tracks, and what a strike leaves. Decides which
 * effect belongs to which event, so that src/main.js does not have to.
 *
 *   createHuntScene({ terrain, hunt, people, props, thermal, target, limbs, onFuel, onThings }) -> {
 *     groups,                     for view.setWorld
 *     update({ time, dt, camera, poses }),
 *                                 every frame the world goes on, and every
 *                                 frame of a replay, once the camera is posed.
 *                                 time is world seconds, poses
 *                                 flight.vehiclePoses
 *     shot(event, drone),         a person event of type 'shot', fired at
 *                                 drone { x, y, z }
 *     newBird(),                  one has been put out
 *     record(flight, contact?),   every frame it flies, after flight.advance
 *                                 and before the shots of that frame;
 *                                 and with the contact event before the
 *                                 mission hears of it, while the men are still
 *                                 as they were
 *     strike(contact, strike),    a bird has ended: the contact event and
 *                                 mission.lastStrike
 *     setThermal(on),             flames show as hot
 *     setLimbs(on),               off: nobody loses any, and whoever has is
 *                                 whole again. limbs above is where it starts
 *
 *     holding,                    a strike with a replay has come in and its
 *                                 outcome has not been shown: nothing may tell
 *     deathFrame(camera, tilt),   the strike held back has killed or hurt somebody
 *                                 near the lens and in the picture: the men and the
 *                                 vehicle are put as they were a moment before
 *                                 it, the camera where the bird was then, and
 *                                 { casualty, face } returned, face being where
 *                                 his is. Where the bird did something else, or to
 *                                 somebody who cannot be seen, what it saw a step
 *                                 before, and both are null. Else null and nothing
 *                                 has moved. It
 *                                 all stays so until the replay begins. tilt is
 *                                 the camera's, radians
 *     startReplay(aspect),        the spotter's view begins. Returns what
 *                                 spotterAim.begin wants, { camera, done }, or
 *                                 null: this bird has no replay. aspect is the
 *                                 picture's, width by height
 *     replaying,                  the replay runs, and the world must not
 *     play(dt) -> bool,           once a frame while it does, before the camera
 *                                 is posed; true in the one frame that gets to
 *                                 the contact, which shows the strike
 *     hulk,                       where the wreck is that this bird left rolling:
 *                                 its entry in vehiclePoses, live; or null
 *     endReplay(),                the spotter's view is over, whether or not it
 *                                 had got there: the strike is in the picture
 *   }
 *
 * A strike that has a replay is held back until the replay reaches it. A bird
 * nothing was recorded of has none: its strike shows at once.
 *
 * A VEHICLE THAT WAS HIT burns where the wreck is by then, and it rolls on;
 * what was in its tank goes off a moment later, and onFuel(slot) is called for
 * that, for the sound. Whoever got out of it alight smokes as he runs.
 *
 * THINGS go with the vehicle they are on, in a replay too, and are struck when
 * the strike is shown. onThings(changes) is called then, for the sound.
 * Where the bird struck something full of air (strike.dud) there is no blast, and
 * hulk is that thing for as long as it is in the air: the spotter goes after it.
 *
 * Positions are in the physics frame. props is createProps's, or null. thermal is createThermal's; the men
 * and the vehicle are marked hot on it here. target is mission.target, the
 * washing machine, or null: it is as cold as the field.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { simPosToThree, threePosToSim } from './frame.js';
import { ST } from '../sim/sim.js';
import { createPeopleMeshes, FLIGHT_SECONDS } from './peoplemesh.js';
import { createVehicleMeshes } from './vehicles.js';
import { createEffects } from './effects.js';
import { createTracks } from './tracks.js';
import { createLitter } from './littermesh.js';
import { createWasherMesh } from './washermesh.js';
import { createDroneMesh } from './dronemesh.js';
import { createReplay, MARKS } from './replay.js';
import { createReplayCamera } from './replaycam.js';
import { createLimbs } from './limbs.js';
import { createPropMeshes } from './props.js';
import { pickMoment, stepBack, axisOf } from './deathframe.js';
import { poseFpvCameraAt } from './camera.js';
import { VEHICLE_LAYOUT } from '../targets/layout.js';

/* How large a fire each vehicle makes. */
const FIRE_SIZE = { moto: 0.8, van: 1.2, truck: 1.4, apc: 1.5, tank: 1.6, oldtank: 0.9, shed: 1.8 };
/* Its fuel goes this long after the hit, seconds. */
const FUEL_AFTER = [0.4, 0.9];
/* Puffs a second off a coat that smokes. */
const PUFFS = 9;
/* An engine that runs, and what is left of its warmth after minutes in the
 * snow; a burning one is as hot as the picture goes. */
const ENGINE_HEAT = 0.75;
const COLD_ENGINE = 0.25;
const COOLING_SECONDS = 150;
/* A bullet that misses the drone passes this near, metres. */
const MISS = 1.6;
/* A replay is framed from this many moments of it. */
const MOMENTS = 49;
/* Whoever is this near the contact belongs into its picture, metres. */
const CONCERNED = 9;
/* How large a man, a washing machine and a vehicle are in it: a radius, and
 * a share of the length. */
const MAN_ROOM = 1.05;
const WASHER_ROOM = 0.9;
const VEHICLE_ROOM = 0.46;
const THING_ROOM = 3;
/* The shots of the last seconds that are shown again. */
const SHOTS_KEPT = 6;
/* The camera nearer to it than that, metres, and it must not hide it all. */
const NEAR_FUEL = 26;
/* Longer than a flash, a fall and flying earth take: when the player does not
 * wait for the end of the replay. */
const SETTLE_SECONDS = 1.2;
/* The last picture of a vehicle or a thing is taken from so far before it. */
const STEP_BACK = 2.4;
/* The blood of a limb beside a man's, where it leaves him and where it lands. */
const LIMB_BLOOD = 0.35;
/* A gas bottle, beside a truck's tank. */
const BURST_SIZE = 0.55;

export function createHuntScene({ terrain, hunt, people, props = null, thermal, target = null, limbs: shown = true, onFuel = null, onThings = null }) {
  const men = createPeopleMeshes(people.list, { terrain, vehicles: hunt.vehicles });
  const vehicles = createVehicleMeshes(hunt.vehicles);
  const effects = createEffects(terrain, { crowd: people.list.length });
  const tracks = createTracks(terrain, hunt);
  const litter = createLitter(terrain, hunt);
  const washer = target ? createWasherMesh(target, { terrain }) : null;
  let washerGone = false;
  const things = createPropMeshes(props?.list ?? [], { terrain, onBurst: (pos) => effects.fuel(pos, { size: BURST_SIZE, near: true }) });
  /* A helmet leaves no stain. */
  const limbs = createLimbs(terrain, { onDown: (pos, late) => { if (!late) effects.blood(pos, null, { size: LIMB_BLOOD }); } });
  let limbsOn = shown;
  const engines = hunt.vehicles.map(() => ({ heat: ENGINE_HEAT, burning: false, destroyed: false, fire: null, fuel: 0 }));
  const from = {};
  const at = {};
  const drone = createDroneMesh(terrain);
  const replay = createReplay(people.list, hunt.vehicles.length);
  const replayCamera = createReplayCamera(terrain);
  /* The strike that has not been shown yet: { contact, strike }, or null. */
  let held = null;
  /* For the spotter: the camera and how far the replay is, 0..1. */
  const watched = { camera: replayCamera, get done() { return replay.playing ? 1 - replay.left / held.strike.replay.lead : 1; } };
  /* What has been pressed into the snow so far, and how far over the vehicle
   * has fallen: neither may show before its time. Both kinds of track only
   * grow at the end. */
  const [ruts, prints] = tracks.group.children;
  const marks = new Array(MARKS).fill(0);
  /* The slot of the wreck the last bird left, or null. */
  let hulk = null;
  let puffs = 0;
  /* The things that burn: { x, y, z, size, left }, left until their fuel goes. */
  const ovens = [];
  const shots = Array.from({ length: SHOTS_KEPT }, () => ({ left: 0, time: -1, id: 0, x: 0, y: 0, z: 0 }));
  let shotCount = 0;
  let recorded = 0;
  let replayDt = 0;
  let replayStarts = false;
  /* The latest update, for endReplay. */
  const latest = { time: 0, camera: null, poses: null };
  const eye = new THREE.Vector3();
  const sight = new THREE.Raycaster();

  thermal.clear();
  men.figures.forEach((figure, i) => thermal.markHot(figure, () => people.list[i].heat));
  /* How warm each of them is, the crowd itself knows. */
  men.crowd.forEach((mesh) => thermal.markHot(mesh, 1));
  vehicles.models.forEach((model, slot) => thermal.markHot(model, () => engines[slot].heat));
  thermal.markHot(drone.body, 1);
  for (const { mesh, heat } of things.hot) thermal.markHot(mesh, heat);
  thermal.markHot(limbs.group, (mesh) => people.list[mesh.userData.person].heat);

  function wreck(slot, verdict) {
    vehicles.wreck(slot, verdict);
    if (verdict === 'damaged') return;
    const engine = engines[slot];
    if (!engine.burning) {
      engine.burning = true;
      engine.heat = 1;
      engine.fire = effects.burn(vehicles.firePoint(slot), { size: FIRE_SIZE[hunt.vehicles[slot].type] ?? 1 });
    }
    /* Once, also for one that an earlier bird had only set on fire. Drawing
     * only: nobody is hurt by it who was not hurt already. */
    if (verdict !== 'destroyed' || engine.destroyed) return;
    engine.destroyed = true;
    engine.fuel = FUEL_AFTER[0] + (FUEL_AFTER[1] - FUEL_AFTER[0]) * Math.random();
  }

  /* The fire goes where the wreck goes. */
  function burnOn(engine, slot, dt) {
    if (!engine.fire) return;
    engine.fire.move(vehicles.firePoint(slot, at));
    if (engine.fuel <= 0) return;
    engine.fuel -= dt;
    if (engine.fuel > 0) return;
    effects.fuel(at, { size: FIRE_SIZE[hunt.vehicles[slot].type] ?? 1, near: latest.camera !== null && latest.camera.position.distanceTo(simPosToThree(at.x, at.y, at.z, eye)) < NEAR_FUEL });
    vehicles.fuel(slot);
    onFuel?.(slot);
  }

  /* A thing that burns had something in its tank too. */
  function bakeOn(dt) {
    for (const oven of ovens) {
      if (oven.left <= 0) continue;
      oven.left -= dt;
      if (oven.left > 0) continue;
      effects.fuel({ x: oven.x, y: oven.y, z: oven.z + 1.4 }, { size: oven.size, near: latest.camera !== null && latest.camera.position.distanceTo(simPosToThree(oven.x, oven.y, oven.z, eye)) < NEAR_FUEL });
      onFuel?.(null);
    }
  }

  /* One puff each, turn about. */
  function smoulder(dt) {
    puffs += dt * PUFFS;
    if (puffs < 1) return;
    puffs %= 1;
    for (const place of things.chimneys()) effects.smoke(place);
    for (const p of people.list) {
      if (p.smoking > 0 && p.vehicle === null && p.health !== 'dead') effects.smoke({ x: p.x, y: p.y, z: p.z + 0.75 * p.height });
    }
  }

  /* What people.js has decided comes off, off those who have just died, the
   * nearest first. Many of them share what room there is. */
  function dismember(dead) {
    dead.forEach(({ id }, i) => {
      const p = people.list[id];
      const share = Math.max(1, Math.floor(limbs.room / (dead.length - i)));
      /* The loose thing is the last of them and goes first: a boot leaves its
       * leg before that leaves him. */
      [p.severed.at(-1), ...p.severed.slice(0, -1)].slice(0, Math.min(share, limbs.room)).forEach((name, k) => {
        const part = men.sever(id, name);
        if (!part) return;
        const dir = p.thrown ?? { x: 1, y: 0 };
        limbs.toss(part, { dir, late: k === 0, seed: `${terrain.seed} ${id}`, name, person: id });
        if (k > 0) effects.blood(threePosToSim(part.position.x, part.position.y - 0.6, part.position.z, at), dir, { size: LIMB_BLOOD, stain: false });
      });
    });
  }

  /* near: the second drone is right beside it. */
  function show(contact, strike, near = false) {
    const washed = target?.destroyed && !washerGone;
    /* Nobody wants to see a puff of smoke who can see a tank whistle. */
    if (!strike.dud) effects.blast(contact.pos, { clears: washed, near });
    const wrecks = strike.wrecks ?? (contact.kind === 'vehicle' ? [{ slot: contact.vehicle, verdict: strike.verdict }] : []);
    for (const { slot, verdict } of wrecks) {
      wreck(slot, verdict);
      if (verdict !== 'damaged') hulk = slot;
    }
    /* What drives on without its roof is worth a look too. */
    hulk ??= strike.spared ?? null;
    if (washed) {
      washerGone = true;
      washer.wreck();
    }
    if (strike.things?.length > 0) {
      for (const { size, ...place } of things.strike(strike.things, contact.pos)) {
        effects.burn(place, { size });
        ovens.push({ ...place, size, left: FUEL_AFTER[0] });
      }
      onThings?.(strike.things);
    }
    for (const c of strike.casualties) {
      if (c.after === 'ok' || c.after === c.before) continue;
      const p = people.list[c.id];
      effects.blood(p, p.thrown, { from: men.place(c.id), after: FLIGHT_SECONDS * 0.9 });
    }
    if (limbsOn) {
      dismember(strike.casualties
        .filter((c) => c.after === 'dead' && c.before !== 'dead' && people.list[c.id].severed)
        .sort((a, b) => a.distance - b.distance));
    }
  }

  /* The replay is where the bird was: from here on the world as it is. */
  function letGo() {
    const { contact, strike } = held;
    held = null;
    drone.hide();
    ruts.geometry.drawRange.count = marks[0];
    prints.count = marks[1];
    show(contact, strike, true);
  }

  function updateWorld({ time, dt, camera, poses }) {
    vehicles.update(poses, dt);
    for (const p of people.list) if (p.tends !== null && p.pose === 'pump') things.pumpUp(p.tends, dt);
    things.update(dt, poses, people.list, time);
    men.update(people.list, time, camera, poses);
    tracks.update(people.list, poses);
    limbs.update(dt);
    effects.update(dt, camera);
    smoulder(dt);
    bakeOn(dt);
    engines.forEach((engine, slot) => {
      burnOn(engine, slot, dt);
      if (people.vehicles[slot].stopped && !engine.burning) engine.heat += (COLD_ENGINE - engine.heat) * Math.min(1, dt / COOLING_SECONDS);
    });
  }

  function fire(id, aim) {
    men.muzzle(id, from);
    effects.shot(from, aim);
  }

  /* The men and the vehicle as they were. What he looks at is the bird. */
  function updateReplay({ time, camera }) {
    const { frame, left } = replay;
    if (replayStarts) {
      men.restart();
      hunt.vehicles.forEach((_, slot) => vehicles.restart(slot, frame.marks[2 + slot] ?? 0));
      /* What hung in the air when the picture went. */
      effects.update(0.3, camera);
    }
    simPosToThree(frame.bird.x, frame.bird.y, frame.bird.z, eye);
    vehicles.update(frame.poses, replayDt);
    things.update(replayDt, frame.poses, frame.people, time - left);
    men.update(frame.people, time - left, eye, frame.poses);
    ruts.geometry.drawRange.count = frame.marks[0];
    prints.count = frame.marks[1];
    drone.pose(frame.bird, camera, replayStarts ? null : replayDt);
    for (const shot of shots) {
      if (shot.time < 0 || shot.left < left) continue;
      if (!replayStarts) fire(shot.id, shot);
      shot.time = -1;
    }
    effects.update(replayDt, camera);
    replayStarts = false;
  }

  /* What the camera has to keep in the picture, moment by moment. */
  function sceneOf({ contact, strike }, aspect) {
    const { frame } = replay;
    const { lead } = strike.replay;
    const { pos } = contact;
    replay.seek(0);
    const concerned = frame.people.filter((p) => Math.hypot(p.x - pos.x, p.y - pos.y) < CONCERNED).map((p) => p.id);
    const near = hunt.vehicles.map((_, slot) => slot).filter((slot) => contact.vehicle === slot || Math.hypot(frame.poses[slot].x - pos.x, frame.poses[slot].y - pos.y) < CONCERNED);
    const hulls = near.map((slot) => {
      const { type, length, width, height, clearance } = hunt.vehicles[slot];
      const { x, y, z, hx, hy } = frame.poses[slot];
      /* One sees through a motorcycle, and over the turret. */
      return type === 'moto' ? null : { x, y, z, hx, hy, length, width, height: clearance + height * (type === 'tank' || type === 'oldtank' ? 0.75 : 1) };
    }).filter(Boolean);
    /* The things on a vehicle are in the picture with that. */
    const struck = (strike.things ?? []).filter((c) => props.list[c.id].at === null).slice(0, 4).map((c) => ({ ...props.list[c.id], ...c.flight?.from }));
    const track = Array.from({ length: MOMENTS }, (_, i) => {
      replay.seek(lead * (1 - i / (MOMENTS - 1)));
      const subjects = concerned.map((id) => {
        const p = frame.people[id];
        return { x: p.x, y: p.y, z: p.z + p.height / 2, r: MAN_ROOM };
      });
      for (const slot of near) {
        const { x, y, z } = frame.poses[slot];
        subjects.push({ x, y, z: z + hunt.vehicles[slot].height / 2, r: hunt.vehicles[slot].length * VEHICLE_ROOM, hull: true });
      }
      if (target && Math.hypot(target.x - pos.x, target.y - pos.y) < CONCERNED) subjects.push({ x: target.x, y: target.y, z: target.z + 0.45, r: WASHER_ROOM });
      for (const { x, y, z, size } of struck) subjects.push({ x, y, z: z + size[2] / 2, r: Math.min(THING_ROOM, 0.6 * Math.max(...size)) });
      return { bird: { ...frame.bird }, subjects };
    });
    const smoke = engines.map((engine, slot) => (engine.burning ? { x: frame.poses[slot].x, y: frame.poses[slot].y } : null)).filter(Boolean);
    return { track, contact: { ...pos }, hulls, smoke, aspect };
  }

  const scene = {
    groups: [vehicles.group, men.group, tracks.group, effects.group, litter.group, limbs.group, drone.group, things.group, ...(washer ? [washer.group] : [])],

    update(now) {
      latest.time = now.time;
      latest.camera = now.camera;
      latest.poses = now.poses;
      if (replay.playing) updateReplay(now);
      /* Between the contact and the replay nothing is to be seen. */
      else if (!held) updateWorld(now);
    },

    newBird() {
      scene.endReplay();
      replay.clear();
      recorded = 0;
      hulk = null;
      shotCount = 0;
      for (const shot of shots) shot.time = -1;
    },

    record(flight, contact = null) {
      if (held) return;
      marks[0] = ruts.geometry.drawRange.count;
      marks[1] = prints.count;
      hunt.vehicles.forEach((_, slot) => { marks[2 + slot] = vehicles.fallen(slot); });
      /* Only a contact with the vehicle itself reads where that is by then. */
      replay.record(flight.curr, flight.vehiclePoses, marks, contact !== null && contact.kind !== 'vehicle');
      recorded = flight.curr[ST.T];
    },

    shot(event, bird) {
      /* Drawing only: where a miss goes is not part of the hunt. */
      const off = event.hit ? 0 : MISS;
      at.x = bird.x + off * (2 * Math.random() - 1);
      at.y = bird.y + off * (2 * Math.random() - 1);
      at.z = bird.z + off * (2 * Math.random() - 1);
      fire(event.id, at);
      const kept = shots[shotCount % SHOTS_KEPT];
      shotCount += 1;
      Object.assign(kept, at, { time: recorded, id: event.id });
    },

    strike(contact, strike) {
      /* A bird that was shot down falls without going off. */
      if (contact.kind === 'shot') return;
      if (strike.replay && !replay.empty) held = { contact, strike };
      else show(contact, strike);
    },

    get hulk() {
      const { strike = null } = held ?? {};
      if (strike ? strike.dud : things.runaway) return things.follow(strike?.things[0].id ?? null);
      const slot = held ? held.strike.wrecks?.find((w) => w.verdict !== 'damaged')?.slot ?? held.strike.spared ?? null : hulk;
      return slot === null ? null : latest.poses?.[slot] ?? null;
    },
    get holding() { return held !== null; },
    get replaying() { return replay.playing; },

    deathFrame(camera, tilt) {
      if (!held || replay.empty) return null;
      const { frame } = replay;
      const seat = (p) => (p.vehicle === null || VEHICLE_LAYOUT[hunt.vehicles[p.vehicle].type].open ? 0 : VEHICLE_LAYOUT[hunt.vehicles[p.vehicle].type].seats[p.seat].up);
      const place = camera.position.clone();
      const turned = camera.quaternion.clone();
      const face = (p) => {
        const { x, y, z } = axisOf(p, seat(p))[1];
        return simPosToThree(x, y, z, eye);
      };
      const moment = pickMoment({
        replay, seat, casualties: held.strike.casualties,
        offset(point, bird) {
          poseFpvCameraAt(camera, bird, tilt);
          camera.updateMatrixWorld();
          simPosToThree(point.x, point.y, point.z, eye).applyMatrix4(camera.matrixWorldInverse);
          if (eye.z > -0.05) return Infinity;
          eye.applyMatrix4(camera.projectionMatrix);
          return Math.max(Math.abs(eye.x), Math.abs(eye.y));
        },
        /* One sees through a motorcycle, and not through a van. */
        hidden(p) {
          poseFpvCameraAt(camera, frame.bird, tilt);
          vehicles.update(frame.poses, 0);
          vehicles.group.updateMatrixWorld(true);
          const long = face(p).sub(camera.position).length();
          sight.set(camera.position, eye.divideScalar(long));
          sight.far = long - 0.15;
          return hunt.vehicles.some((v, slot) => v.type !== 'moto' && sight.intersectObject(vehicles.models[slot], true).length > 0);
        },
      });
      const { casualties, wrecks, things: broken } = held.strike;
      const struck = held.contact.kind === 'vehicle' || held.contact.kind === 'prop' || [casualties, wrecks, broken].some((c) => c?.length > 0);
      if (!moment && !struck) {
        camera.position.copy(place);
        camera.quaternion.copy(turned);
        /* hidden() has moved them. */
        vehicles.update(latest.poses, 0);
        return null;
      }
      const left = moment ? moment.left : stepBack(replay, STEP_BACK);
      replay.seek(left);
      poseFpvCameraAt(camera, frame.bird, tilt);
      men.restart();
      vehicles.update(frame.poses, 0);
      things.update(0, frame.poses, frame.people, latest.time - left);
      men.update(frame.people, latest.time - left, camera, frame.poses);
      if (!moment) return { casualty: null, face: null };
      const him = frame.people[moment.id];
      return { casualty: held.strike.casualties.find((c) => c.id === moment.id), face: axisOf(him, seat(him))[1] };
    },

    startReplay(aspect) {
      if (!held) return null;
      const { lead } = held.strike.replay;
      replay.begin(lead);
      /* Goes through the whole of it, and back to the beginning. */
      replayCamera.begin(sceneOf(held, aspect));
      replay.seek(lead);
      for (const shot of shots) shot.left = recorded - shot.time;
      replayStarts = true;
      replayDt = 0;
      return watched;
    },

    play(dt) {
      if (!replay.playing) return false;
      const { left } = replay;
      /* The first moment is shown before any time passes in it. */
      if (!replayStarts) replay.advance(dt);
      replayDt = left - replay.left;
      if (replay.playing) return false;
      letGo();
      return true;
    },

    endReplay() {
      if (!held) return;
      replay.clear();
      letGo();
      limbs.settle();
      things.settle();
      for (let t = 0; t < SETTLE_SECONDS; t += 0.1) updateWorld({ time: latest.time + t, dt: 0.1, camera: latest.camera, poses: latest.poses });
    },

    setThermal(on) {
      effects.setThermal(on);
      men.setThermal(on);
      things.setThermal(on);
    },

    setLimbs(on) {
      limbsOn = on;
      if (on) return;
      limbs.clear();
      men.mend();
    },
  };
  return scene;
}
