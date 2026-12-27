/*
 * peoplemesh.js: draw the men where people.js says they are, doing what it
 * says they do.
 *
 * INTERFACE (docs/superpowers/specs/2026-12-24-hunt-design.md, "src/render")
 *
 *   createPeopleMeshes(list, { terrain, vehicles }?) -> {
 *     group,           THREE.Group, for the scene
 *     figures,         [THREE.Group], one a person, in list order; each has
 *                      userData.person = id (for thermal.js markHot)
 *     crowd,           [THREE.InstancedMesh], what those are drawn with who are
 *                      not near, when there are more than CROWD of them
 *                      (crowdmesh.js): to be marked hot too
 *     update(list, time, camera?, vehiclePoses?),
 *                      every frame. time: unpaused seconds. camera: a
 *                      THREE.Camera or a THREE.Vector3, the drone he looks
 *                      at; without it nobody looks round and nobody's breath
 *                      shows. vehiclePoses: flight.vehiclePoses, so that a
 *                      rider moves with his seat and not one tick behind it
 *     setThermal(on),  the crowd is drawn by how warm each is, not by his colours
 *     restart(),       the next update shows another moment, not the one after
 *                      the last: everybody is where and how he is then, and
 *                      nobody gets there from where he was
 *     place(id, out),  where he is drawn now, physics frame: thrown, that is
 *                      somewhere on the way to where people.js has him
 *     sever(id, name), take that off him, a name of src/targets/limbs.js:
 *                      what soldiermodel.js gives for it, or null
 *     mend(),          everybody is whole again
 *     muzzle(id, out), the end of his rifle, { x, y, z } in the physics
 *                      frame, for effects.shot
 *   }
 *
 * terrain lets a man lying down follow the slope he lies on; vehicles is
 * hunt.vehicles and tells how the men aboard sit. Both may be left out.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { simPosToThree, simDirToThree, simHeadingToThree, threePosToSim } from './frame.js';
import { overGroundMaterial } from './meshkit.js';
import { createSoldier } from './soldiermodel.js';
import { buildSoldierParts } from './soldierparts.js';
import { createCrowd } from './crowdmesh.js';
import { createParticles } from './particles.js';
import { fallYaw } from './soldierpose.js';
import { VEHICLE_LAYOUT } from '../targets/layout.js';
import { deckAt } from '../world/deck.js';

/* He looks at a drone inside this many metres; walking and not yet alarmed,
 * only when it is nearly on him. */
const LOOK_DISTANCE = 50;
const LOOK_WALKING = 18;
/* Whoever is driven has nothing else to do. */
const LOOK_RIDING = 85;
/* More than so many and they share their shapes. */
const CROWD = 6;
/* Breath shows this near. */
const BREATH_DISTANCE = 16;
const BREATH_EVERY = 2.6;
/* How long he is in the air, and how high, when he is thrown or jumps. */
export const FLIGHT_SECONDS = 0.5;
const FLIGHT_HEIGHT = 0.55;
/* The seat height each sitting pose is drawn for (soldierpose.js). */
const SEAT_DRAWN = { moto: 0.72, moto2: 0.78, chair: 0.6, deck: 0 };
const LYING = { prone: 1, crawl: 1, dead: 1 };

const here = new THREE.Vector3();
const watch = new THREE.Vector3();
const normal = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const UPRIGHT = new THREE.Quaternion();
const tilt = new THREE.Quaternion();
const turn = new THREE.Quaternion();

/* A soft dark oval: there are no shadows in this light, and without some
 * dark under him a man floats. */
function shadeMesh() {
  const g = new THREE.CircleGeometry(1, 24);
  g.rotateX(-Math.PI / 2);
  const colours = new Float32Array(g.attributes.position.count * 4);
  colours[3] = 0.6;
  g.setAttribute('color', new THREE.BufferAttribute(colours, 4));
  const mesh = new THREE.Mesh(g, overGroundMaterial(5));
  mesh.renderOrder = 5;
  return mesh;
}

/* A small number that belongs to this man and does not change. */
function markOf(p) {
  const n = Math.sin((p.x * 12.9898 + p.y * 78.233 + p.id * 37.7)) * 43758.5453;
  return n - Math.floor(n);
}

export function createPeopleMeshes(list, { terrain = null, vehicles = [] } = {}) {
  const group = new THREE.Group();
  const breath = createParticles(48);
  group.add(breath.mesh);
  const first = list.length ? markOf({ ...list[0], id: 0 }) : 0;

  const many = list.length > CROWD;
  const shared = new Map();
  /* The clothes of a man in a crowd: a few sorts, each made once. */
  function partsFor(kit, headgear, cloaked) {
    const sort = `${kit} ${headgear} ${cloaked}`;
    if (!shared.has(sort)) shared.set(sort, buildSoldierParts({ kit, headgear, face: shared.size / 5, cloaked }));
    return shared.get(sort);
  }

  const men = list.map((p) => {
    const mark = markOf(p);
    /* The two never dress alike. */
    const headgear = p.kit === 'dress' ? 'cap' : (first < 0.5) === (many ? p.id % 3 === 0 : p.id === 0) ? 'helmet' : 'hat';
    const soldier = createSoldier({
      kit: p.kit, headgear, ...(many && { parts: partsFor(p.kit, headgear, Boolean(p.cloak)) }),
      face: mark, cloak: p.cloak, armed: p.armed, variant: (Math.floor(first * 4) + p.id) % 4,
    });
    soldier.group.userData.person = p.id;
    const shade = shadeMesh();
    group.add(soldier.group, shade);
    return {
      soldier, shade, variant: (Math.floor(first * 4) + p.id) % 4,
      at: new THREE.Vector3(), from: new THREE.Vector3(), flight: 1, hop: 0, air: FLIGHT_SECONDS, drop: 0, yaw: 0, fresh: true, thrown: null, aboard: p.vehicle, lying: 0, sigh: p.id * 1.1,
    };
  });
  const crowd = many ? createCrowd(men.map((m) => m.soldier)) : null;
  if (crowd) group.add(crowd.group);
  let last = null;

  /* Where he sits, from the vehicle's own pose. */
  function seat(p, pose, out) {
    const at = VEHICLE_LAYOUT[vehicles[p.vehicle].type].seats[p.seat];
    simPosToThree(pose.x + at.along * pose.hx - at.across * pose.hy, pose.y + at.along * pose.hy + at.across * pose.hx, pose.z, out);
    return Math.atan2(pose.hy, pose.hx) + (at.turn ?? 0);
  }

  function howHeSits(p) {
    const type = p.vehicle !== null && vehicles[p.vehicle] ? vehicles[p.vehicle].type : null;
    if (p.pose !== 'ride' && p.pose !== 'sit') return null;
    if (type === 'moto' || (type === null && p.pose === 'ride')) return p.seat === 1 ? 'moto2' : 'moto';
    if (type === 'van' || type === 'truck' || type === 'shed') return 'chair';
    return type === null ? 'ground' : 'deck';
  }

  function draw(p, man, time, dt, eye, poses) {
    const { soldier, shade, at } = man;
    const { group: figure } = soldier;
    const sat = howHeSits(p);

    /* Place and heading now. */
    let heading = p.heading;
    simPosToThree(p.x, p.y, p.z, here);
    const type = p.vehicle !== null && vehicles[p.vehicle] ? vehicles[p.vehicle].type : null;
    if (type) {
      const layout = VEHICLE_LAYOUT[type];
      const up = layout.seats[p.seat].up;
      const pose = poses && poses[p.vehicle];
      if (pose && pose.on) heading = seat(p, pose, here);
      else if (layout.open) here.y -= up;
      here.y += up - (SEAT_DRAWN[sat] ?? 0);
      /* On a deck they sit half turned, each to his own side. */
      if (sat === 'deck') heading += layout.seats[p.seat].across > 0 ? 0.7 : -0.9;
    }
    if (p.pose === 'dead' && p.thrown) heading = fallYaw(man.variant, p.thrown.x, p.thrown.y);

    /* Thrown, or jumping off: an arc from where he was last drawn. */
    const blown = p.thrown !== null && p.thrown !== man.thrown;
    if (!man.fresh && (blown || p.vehicle !== man.aboard)) {
      man.from.copy(at);
      man.flight = 0;
      man.hop = blown ? FLIGHT_HEIGHT : 0.2;
      /* Off a roof it takes him as long as it takes. */
      const drop = at.y - here.y;
      man.air = drop > 1.5 ? Math.sqrt((2 * drop) / 9.81) + 0.25 : FLIGHT_SECONDS;
      man.drop = drop > 1.5 ? drop : 0;
    }
    man.thrown = p.thrown;
    man.aboard = p.vehicle;
    if (man.fresh) man.flight = 1;
    if (man.fresh || (type && man.flight >= 1)) {
      at.copy(here);
    } else if (man.flight < 1) {
      man.flight = Math.min(1, man.flight + dt / man.air);
      const t = man.flight;
      at.lerpVectors(man.from, here, t);
      at.y += (4 * man.hop + man.drop) * t * (1 - t);
    } else {
      /* The men move in 20 ms ticks; this takes the steps out. */
      at.lerp(here, 1 - Math.exp(-dt * 28));
    }
    let off = heading - man.yaw;
    off -= Math.round(off / (2 * Math.PI)) * 2 * Math.PI;
    man.yaw += man.fresh || type ? off : off * (1 - Math.exp(-dt * (p.pose === 'dead' ? 7 : 9)));

    figure.position.copy(at);
    simHeadingToThree(Math.cos(man.yaw), Math.sin(man.yaw), turn);
    /* Lying down he takes the slope of the ground. */
    man.lying += ((LYING[p.pose] ?? 0) - man.lying) * (man.fresh ? 1 : Math.min(1, dt * 7));
    man.fresh = false;
    tilt.identity();
    if (terrain && !type && !deckAt(terrain, p.x, p.y)) {
      const e = 0.7;
      const gx = (terrain.heightAt(p.x + e, p.y) - terrain.heightAt(p.x - e, p.y)) / (2 * e);
      const gy = (terrain.heightAt(p.x, p.y + e) - terrain.heightAt(p.x, p.y - e)) / (2 * e);
      simDirToThree(-gx, -gy, 1, normal).normalize();
      tilt.setFromUnitVectors(UP, normal);
    }
    shade.quaternion.copy(tilt).multiply(turn);
    figure.quaternion.copy(tilt.slerp(UPRIGHT, 1 - man.lying)).multiply(turn);

    /* What he watches, in his own frame. */
    const near = eye ? eye.distanceTo(at) : Infinity;
    const limit = type ? LOOK_RIDING : p.pose === 'walk' && p.speed > 0.5 ? LOOK_WALKING : LOOK_DISTANCE;
    const sees = near < limit && p.health !== 'dead';
    if (sees) watch.copy(eye).sub(at).applyQuaternion(tilt.copy(figure.quaternion).invert());
    soldier.pose(p, { time: time + p.id * 1.7, dt, sat, look: sees ? watch : null, near });

    /* The dark under him. */
    const l = man.lying;
    shade.visible = !type;
    shade.position.set(at.x, here.y + 0.03, at.z);
    shade.scale.set(0.5 + 0.12 * l, 1, 0.5 + 0.65 * l);

    /* Breath, by the cloud. */
    if (near < BREATH_DISTANCE && p.health !== 'dead' && dt > 0) {
      man.sigh -= dt * (p.speed > 2 || p.pose === 'flail' ? 2 : p.pose === 'handsup' ? 1.6 : 1);
      if (man.sigh <= 0) {
        man.sigh = BREATH_EVERY;
        soldier.mouth(here).applyQuaternion(figure.quaternion).add(at);
        normal.set(0, 0, -0.55).applyQuaternion(soldier.bones.head.quaternion).applyQuaternion(figure.quaternion);
        for (let i = 0; i < 4; i += 1) {
          breath.emit({ x: here.x, y: here.y, z: here.z, vx: normal.x, vy: normal.y + 0.12, vz: normal.z, drag: 1.6, life: 1.3 + 0.25 * i, size: 0.07, grow: 0.26 + 0.07 * i, colour: [0.62, 0.64, 0.68], alpha: 0.075, delay: i * 0.13, spin: 0.4 });
        }
      }
    }
  }

  return {
    group,
    figures: men.map((m) => m.soldier.group),
    crowd: crowd ? crowd.meshes : [],
    update(people, time, camera = null, vehiclePoses = null) {
      const dt = last === null ? 0 : Math.min(0.1, Math.max(0, time - last));
      last = time;
      const eye = camera ? (camera.isCamera ? camera.position : camera) : null;
      people.forEach((p, i) => { if (men[i]) draw(p, men[i], time, dt, eye, vehiclePoses); });
      crowd?.update(eye, people);
      breath.update(dt, camera && camera.isCamera ? camera : eye ? { position: eye } : null);
    },
    setThermal(on) { crowd?.setThermal(on); },
    restart() {
      last = null;
      for (const man of men) {
        man.fresh = true;
        man.soldier.restart();
      }
    },
    place(id, out = {}) {
      const { x, y, z } = men[id].at;
      return threePosToSim(x, y, z, out);
    },
    sever: (id, name) => men[id].soldier.sever(name),
    mend() {
      for (const { soldier } of men) soldier.mend();
    },
    muzzle(id, out = {}) {
      const { soldier } = men[id];
      soldier.muzzle(here).applyQuaternion(soldier.group.quaternion).add(soldier.group.position);
      return threePosToSim(here.x, here.y, here.z, out);
    },
  };
}
