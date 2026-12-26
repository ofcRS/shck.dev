/*
 * huntscene.js: everything one hunt puts into the picture that moves: the
 * men, their vehicle, the tracks, and what a strike leaves. Decides which
 * effect belongs to which event, so that src/main.js does not have to.
 *
 *   createHuntScene({ terrain, hunt, people, thermal, target }) -> {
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
 *
 *     holding,                    a strike with a replay has come in and its
 *                                 outcome has not been shown: nothing may tell
 *     startReplay(aspect),        the spotter's view begins. Returns what
 *                                 spotterAim.begin wants, { camera, done }, or
 *                                 null: this bird has no replay. aspect is the
 *                                 picture's, width by height
 *     replaying,                  the replay runs, and the world must not
 *     play(dt) -> bool,           once a frame while it does, before the camera
 *                                 is posed; true in the one frame that gets to
 *                                 the contact, which shows the strike
 *     endReplay(),                the spotter's view is over, whether or not it
 *                                 had got there: the strike is in the picture
 *   }
 *
 * A strike that has a replay is held back until the replay reaches it. A bird
 * nothing was recorded of has none: its strike shows at once.
 *
 * Positions are in the physics frame. thermal is createThermal's; the men
 * and the vehicle are marked hot on it here. target is mission.target, the
 * washing machine, or null: it is as cold as the field.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { simPosToThree } from './frame.js';
import { ST } from '../sim/sim.js';
import { createPeopleMeshes, FLIGHT_SECONDS } from './peoplemesh.js';
import { createVehicleMeshes } from './vehicles.js';
import { createEffects } from './effects.js';
import { createTracks } from './tracks.js';
import { createLitter } from './littermesh.js';
import { createWasherMesh } from './washermesh.js';
import { createDroneMesh } from './dronemesh.js';
import { createReplay } from './replay.js';
import { createReplayCamera } from './replaycam.js';

/* How large a fire each vehicle makes. */
const FIRE_SIZE = { moto: 0.8, van: 1.2, truck: 1.4, apc: 1.5, tank: 1.6 };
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
/* The shots of the last seconds that are shown again. */
const SHOTS_KEPT = 6;
/* Longer than a flash, a fall and flying earth take: when the player does not
 * wait for the end of the replay. */
const SETTLE_SECONDS = 1.2;

export function createHuntScene({ terrain, hunt, people, thermal, target = null }) {
  const men = createPeopleMeshes(people.list, { terrain, vehicles: hunt.vehicles });
  const vehicles = createVehicleMeshes(hunt.vehicles);
  const effects = createEffects(terrain);
  const tracks = createTracks(terrain, hunt);
  const litter = createLitter(terrain, hunt);
  const washer = target ? createWasherMesh(target, { terrain }) : null;
  let washerGone = false;
  const engines = hunt.vehicles.map(() => ({ heat: ENGINE_HEAT, burning: false }));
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
  const marks = [0, 0, 0];
  const shots = Array.from({ length: SHOTS_KEPT }, () => ({ left: 0, time: -1, id: 0, x: 0, y: 0, z: 0 }));
  let shotCount = 0;
  let recorded = 0;
  let replayDt = 0;
  let replayStarts = false;
  /* The latest update, for endReplay. */
  const latest = { time: 0, camera: null, poses: null };
  const eye = new THREE.Vector3();

  thermal.clear();
  men.figures.forEach((figure, i) => thermal.markHot(figure, () => people.list[i].heat));
  vehicles.models.forEach((model, slot) => thermal.markHot(model, () => engines[slot].heat));
  thermal.markHot(drone.body, 1);

  function wreck(slot, verdict) {
    vehicles.wreck(slot, verdict);
    if (verdict === 'damaged' || engines[slot].burning) return;
    engines[slot].burning = true;
    engines[slot].heat = 1;
    effects.burn(vehicles.firePoint(slot), { size: FIRE_SIZE[hunt.vehicles[slot].type] ?? 1 });
  }

  /* near: the second drone is right beside it. */
  function show(contact, strike, near = false) {
    const washed = target?.destroyed && !washerGone;
    effects.blast(contact.pos, { clears: washed, near });
    if (contact.kind === 'vehicle') wreck(contact.vehicle, strike.verdict);
    if (washed) {
      washerGone = true;
      washer.wreck();
    }
    for (const c of strike.casualties) {
      if (c.after === 'ok' || c.after === c.before) continue;
      const p = people.list[c.id];
      effects.blood(p, p.thrown, { from: men.place(c.id), after: FLIGHT_SECONDS * 0.9 });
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
    men.update(people.list, time, camera, poses);
    tracks.update(people.list, poses);
    effects.update(dt, camera);
    engines.forEach((engine, slot) => {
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
      hunt.vehicles.forEach((_, slot) => vehicles.restart(slot, frame.marks[2]));
      /* What hung in the air when the picture went. */
      effects.update(0.3, camera);
    }
    simPosToThree(frame.bird.x, frame.bird.y, frame.bird.z, eye);
    vehicles.update(frame.poses, replayDt);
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
      return type === 'moto' ? null : { x, y, z, hx, hy, length, width, height: clearance + height * (type === 'tank' ? 0.75 : 1) };
    }).filter(Boolean);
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
      return { bird: { ...frame.bird }, subjects };
    });
    const smoke = engines.map((engine, slot) => (engine.burning ? { x: frame.poses[slot].x, y: frame.poses[slot].y } : null)).filter(Boolean);
    return { track, contact: { ...pos }, hulls, smoke, aspect };
  }

  const scene = {
    groups: [vehicles.group, men.group, tracks.group, effects.group, litter.group, drone.group, ...(washer ? [washer.group] : [])],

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
      shotCount = 0;
      for (const shot of shots) shot.time = -1;
    },

    record(flight, contact = null) {
      if (held) return;
      marks[0] = ruts.geometry.drawRange.count;
      marks[1] = prints.count;
      marks[2] = hunt.vehicles.length > 0 ? vehicles.fallen(0) : 0;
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

    get holding() { return held !== null; },
    get replaying() { return replay.playing; },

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
      for (let t = 0; t < SETTLE_SECONDS; t += 0.1) updateWorld({ time: latest.time + t, dt: 0.1, camera: latest.camera, poses: latest.poses });
    },

    setThermal(on) {
      effects.setThermal(on);
    },
  };
  return scene;
}
