/*
 * vehicles.js: draw the hunt's vehicle where the physics says it is, whole
 * or burnt out.
 *
 * INTERFACE (docs/interfaces.md, "Vehicle meshes")
 *
 *   createVehicleMeshes(vehicles) -> {
 *     group,                THREE.Group, for the scene; disposed with the
 *                           mission
 *     models,               [THREE.Group], one a vehicle, slot order, for
 *                           thermal.js markHot; userData.vehicle = slot
 *     update(poses, dt?),   every frame with flight.vehiclePoses: slot i is
 *                           vehicles[i]; see readVehiclePoses in
 *                           src/sim/world.js for the fields. dt seconds
 *     wreck(slot, verdict), 'damaged' scorches it, 'disabled' burns part of
 *                           it, 'destroyed' leaves a shell
 *     fuel(slot),           what was inside goes off: a tank, new or old, loses its
 *                           turret, which stays where it came down while
 *                           the hull rolls on
 *     fallen(slot),         0 upright, 1 lying down: how far a motorcycle has
 *                           toppled as it is drawn now
 *     restart(slot, fallen),   the next update shows it at another moment, in
 *                           which it had toppled so far
 *     firePoint(slot, out), where it burns, { x, y, z } in the physics
 *                           frame, for effects.burn
 *   }
 *
 * A vehicle's body box is length along its heading, width across, height
 * tall, its underside `clearance` above the pose point (the road under its
 * centre). What is drawn must match that box: it is the box the drone hits.
 * The models are in vehiclemodels.js. A motorcycle that has stopped lies
 * down: nobody puts the stand out. One that was hit goes down at a run and
 * slides the rest of the way.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { simPosToThree, simHeadingToThree, threePosToSim } from './frame.js';
import { overGroundMaterial } from './meshkit.js';
import { buildVehicleModel, createVehicleMaterial } from './vehiclemodels.js';
import { VEHICLE_LAYOUT } from '../targets/layout.js';

const BURNT = { damaged: 0.3, disabled: 0.62, destroyed: 1 };
/* How far over a motorcycle lies, and how long it takes to get there. */
const FALLEN = 1.32;
const TOPPLE_SECONDS = 0.55;
/* m/s: slower than that a sound one falls over, and one that was hit. */
const TOPPLES = { sound: 0.2, hit: 5 };
/* A wheel is never drawn turning by more than so many radians from one
 * picture to the next, nor a track by more than this share of a link: any
 * faster and they seem to run backwards. */
const MOST_TURN = 0.125;
const MOST_LINK = 0.38;
/* Where a destroyed tank's turret comes down, in the vehicle's frame. */
const TOSSED = { x: 3.6, y: 0.2, z: 0.4, turn: [0.16, 1.75, 0.3] };
const TOSS_SECONDS = 1.1;
/* Whose turret comes off, and how far it goes. */
const TOSSES = { tank: 1, shed: 1, oldtank: 0.62 };

/* A soft dark patch under it, since nothing here casts a shadow. */
function shadeMesh(v) {
  const g = new THREE.PlaneGeometry(v.width + 1.2, v.length + 1.2, 6, 10);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  const colours = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i += 1) {
    const ex = Math.max(0, (Math.abs(pos.getX(i)) - v.width / 2 + 0.25) / 0.85);
    const ez = Math.max(0, (Math.abs(pos.getZ(i)) - v.length / 2 + 0.25) / 0.85);
    colours[i * 4 + 3] = 0.6 * Math.max(0, 1 - Math.hypot(ex, ez));
  }
  g.setAttribute('color', new THREE.BufferAttribute(colours, 4));
  const mesh = new THREE.Mesh(g, overGroundMaterial(5));
  mesh.position.y = 0.03;
  mesh.renderOrder = 5;
  return mesh;
}

const back = new THREE.Vector3();
const home = new THREE.Quaternion();

export function createVehicleMeshes(vehicles) {
  const group = new THREE.Group();
  const cars = vehicles.map((v, slot) => {
    const { material, burnt } = createVehicleMaterial({ polished: v.type === 'oldtank' });
    const holder = new THREE.Group();
    /* Everything but the shade: the shade must not glow. */
    const skin = new THREE.Group();
    skin.userData.vehicle = slot;
    holder.visible = false;
    const model = buildVehicleModel(v, material);
    skin.add(model);
    holder.add(skin, shadeMesh(v));
    group.add(holder);
    return { v, material, burnt, holder, skin, model, moved: false, fall: 0, toss: -1, tossedAt: new THREE.Vector3(), rolled: 0 };
  });

  function animate(car, pose, dt) {
    const { model, v } = car;
    const speed = Math.abs(pose.speed || 0);
    if (speed > 1) car.moved = true;
    const metres = speed * dt;
    for (const w of model.userData.wheels) w.rotation.x -= Math.min(MOST_TURN, metres / w.userData.radius);
    if (model.userData.track) {
      car.rolled = (car.rolled + Math.min(MOST_LINK, metres / model.userData.track.pitch)) % 1;
      car.material.userData.track.value = car.rolled;
    }
    if (v.type === 'moto') {
      const down = car.moved && speed < (car.burnt.value > 0 ? TOPPLES.hit : TOPPLES.sound);
      car.fall = Math.min(1, Math.max(0, car.fall + (down ? dt : -dt) / TOPPLE_SECONDS));
      const t = car.fall * car.fall;
      model.rotation.z = -FALLEN * t;
      model.position.set(0.1 * t, 0.14 * t, 0);
    }
    if (car.toss >= 0 && model.userData.turret) {
      car.toss = Math.min(1, car.toss + dt / TOSS_SECONDS);
      const t = car.toss;
      const lay = VEHICLE_LAYOUT[v.type];
      const turret = model.userData.turret;
      const far = TOSSES[v.type];
      turret.position.set(TOSSED.x * far * t, lay.deck + (TOSSED.y - lay.deck) * t + 4 * 3.6 * t * (1 - t), -lay.turretAlong + (TOSSED.z + lay.turretAlong) * t);
      turret.rotation.set(TOSSED.turn[0] * t, TOSSED.turn[1] * t, TOSSED.turn[2] * t);
      /* The hull has gone on from under it. */
      back.copy(car.tossedAt).sub(car.holder.position).applyQuaternion(home.copy(car.holder.quaternion).invert());
      turret.position.add(back);
    }
  }

  return {
    group,
    models: cars.map((c) => c.skin),
    update(poses, dt = 1 / 60) {
      cars.forEach((car, i) => {
        const pose = poses[i];
        car.holder.visible = Boolean(pose && pose.on);
        if (!car.holder.visible) return;
        simPosToThree(pose.x, pose.y, pose.z, car.holder.position);
        simHeadingToThree(pose.hx, pose.hy, car.holder.quaternion);
        animate(car, pose, dt);
      });
    },
    wreck(slot, verdict) {
      const car = cars[slot];
      if (!car) return;
      const level = BURNT[verdict] ?? BURNT.damaged;
      if (level <= car.burnt.value) return;
      car.burnt.value = level;
      if (verdict !== 'destroyed') return;
      /* A shell, down on its rims. */
      const old = car.model;
      const shell = buildVehicleModel(car.v, car.material, { wrecked: true });
      shell.position.copy(old.position);
      shell.rotation.copy(old.rotation);
      if (car.v.type !== 'moto') {
        shell.rotation.z = 0.035;
        shell.position.y = TOSSES[car.v.type] ? -0.04 : -(shell.userData.drop ?? 0.16);
      }
      car.skin.remove(old);
      old.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      car.skin.add(shell);
      car.model = shell;
    },
    fuel(slot) {
      const car = cars[slot];
      if (!car || !TOSSES[car.v.type] || car.toss >= 0) return;
      car.toss = 0;
      car.tossedAt.copy(car.holder.position);
    },
    fallen: (slot) => cars[slot].fall,
    restart(slot, fallen) {
      cars[slot].fall = fallen;
    },
    firePoint(slot, out = {}) {
      const { v, holder } = cars[slot];
      const lay = VEHICLE_LAYOUT[v.type];
      const at = new THREE.Vector3(0, v.type === 'moto' ? 0.35 : lay.deck ?? v.clearance + v.height * 0.55, -(lay.turretAlong ?? 0));
      at.applyQuaternion(holder.quaternion).add(holder.position);
      return threePosToSim(at.x, at.y, at.z, out);
    },
  };
}
