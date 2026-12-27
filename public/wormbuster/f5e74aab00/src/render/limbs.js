/*
 * limbs.js: arms, legs, helmets and boots on their way from a man, and where
 * they lie afterwards. Drawing only: which of them come off is decided with
 * the hunt (src/targets/limbs.js), and soldiermodel.js takes them off him.
 *
 *   createLimbs(terrain, { onDown }?) -> {
 *     group,              THREE.Group, for the scene
 *     room,               how many more there is room for, of MOST_PARTS.
 *                         Those that lie there stay: when it is full nobody
 *                         loses anything any more
 *     toss(part, { dir, late, seed, name, person }),
 *                         part: what soldier.sever gave, still where it was.
 *                         dir { x, y }: away from the charge, physics frame.
 *                         late: it goes up high and nearly straight, and comes
 *                         down about a second after the rest. name: whose lie
 *                         it takes (LIE below). Everything in it gets
 *                         userData.person, for thermal.js
 *     update(dt),
 *     settle(),           whatever is in the air is down, now
 *     clear(),            there never were any
 *   }
 *   onDown(pos, late)     it has touched the ground there, once a part
 *
 * The same seed flies the same way at any frame rate: the way there is taken
 * in steps of a fixed length.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { simDirToThree, threePosToSim } from './frame.js';
import { createRng } from '../util/rng.js';
import { floorAt } from '../world/deck.js';

/* A truck full of men, two each and something loose for some of them. */
export const MOST_PARTS = 40;

const STEP = 1 / 120;
const GRAVITY = 9.81;
/* Along the ground and up, metres a second, and how far to either side of
 * `dir`, radians. */
const THROWN = { along: [1.4, 4.2], up: [2.2, 4], aside: 1.1 };
const LATE = { along: [0.5, 1.4], up: [8.6, 9.3], aside: 0.6 };
/* What is left of its speed after it has touched the ground, up and along. */
const BOUNCE = [0.32, 0.42];
/* How high over the ground the middle of it lies, a little of it in the snow. */
const LIE = { arm: 0.05, fore: 0.045, leg: 0.08, shin: 0.06, boot: 0.04, helmet: 0.09 };
const TURNS = [4, 11];

const at = {};
const normal = new THREE.Vector3();
const ax = new THREE.Vector3();
const ay = new THREE.Vector3();
const az = new THREE.Vector3();
const turn = new THREE.Quaternion();
const basis = new THREE.Matrix4();

export function createLimbs(terrain, { onDown = () => {} } = {}) {
  const group = new THREE.Group();
  const parts = [];

  const floorUnder = (o) => {
    threePosToSim(o.position.x, o.position.y, o.position.z, at);
    return floorAt(terrain, at.x, at.y);
  };

  /* How it will lie: a limb flat, its bend in the plane of the ground; a
   * helmet on its crown, like a bowl. */
  function lying(part) {
    const { object, name } = part;
    floorUnder(object);
    const e = 0.4;
    simDirToThree(
      -(terrain.heightAt(at.x + e, at.y) - terrain.heightAt(at.x - e, at.y)) / (2 * e),
      -(terrain.heightAt(at.x, at.y + e) - terrain.heightAt(at.x, at.y - e)) / (2 * e), 1, normal,
    ).normalize();
    const bowl = name === 'helmet';
    /* The axis that will stand up, and the one that stays as level as it is. */
    const up = bowl ? ay : ax;
    const level = bowl ? az : ay;
    up.set(bowl ? 0 : 1, bowl ? 1 : 0, 0).applyQuaternion(object.quaternion);
    const side = bowl || up.dot(normal) < 0 ? -1 : 1;
    level.set(0, bowl ? 0 : 1, bowl ? 1 : 0).applyQuaternion(object.quaternion).addScaledVector(normal, -level.dot(normal));
    if (level.lengthSq() < 0.01) level.copy(up).addScaledVector(normal, -up.dot(normal));
    level.normalize();
    up.copy(normal).multiplyScalar(side);
    if (bowl) ax.crossVectors(ay, az);
    else az.crossVectors(ax, ay);
    return new THREE.Quaternion().setFromRotationMatrix(basis.makeBasis(ax, ay, az));
  }

  function step(part) {
    const { object, speed } = part;
    speed.y -= GRAVITY * STEP;
    object.position.addScaledVector(speed, STEP);
    if (part.lie) {
      part.turned = Math.min(1, part.turned + STEP / part.last);
      object.quaternion.slerpQuaternions(part.from, part.lie, part.turned);
    } else {
      object.quaternion.premultiply(turn.setFromAxisAngle(part.axis, part.spin * STEP));
    }
    const floor = floorUnder(object) + part.high;
    if (object.position.y > floor || speed.y > 0) return;
    object.position.y = floor;
    if (part.lie) {
      object.quaternion.copy(part.lie);
      part.rests = true;
      return;
    }
    threePosToSim(object.position.x, object.position.y - part.high, object.position.z, at);
    onDown({ ...at }, part.late);
    speed.set(speed.x * BOUNCE[1], -speed.y * BOUNCE[0], speed.z * BOUNCE[1]);
    part.from = object.quaternion.clone();
    part.lie = lying(part);
    /* The bounce lasts so long on level ground, and it lies a little sooner. */
    part.last = Math.max(0.05, (1.7 * speed.y) / GRAVITY);
  }

  return {
    group,
    get room() { return MOST_PARTS - parts.length; },
    toss(object, { dir, late = false, seed, name, person = null }) {
      if (parts.length >= MOST_PARTS) return;
      const rng = createRng(seed, name);
      const how = late ? LATE : THROWN;
      const way = Math.atan2(dir.y, dir.x) + rng.range(-how.aside, how.aside);
      const along = rng.range(...how.along);
      const speed = simDirToThree(Math.cos(way) * along, Math.sin(way) * along, rng.range(...how.up), new THREE.Vector3());
      const axis = new THREE.Vector3(rng.range(-1, 1), rng.range(-0.5, 0.5), rng.range(-1, 1));
      if (axis.lengthSq() < 0.05) axis.set(1, 0, 0);
      const kind = name.replace(/[LR]$/, '');
      if (person !== null) object.traverse((o) => { o.userData.person = person; });
      group.add(object);
      parts.push({ object, name: kind, late, speed, axis: axis.normalize(), spin: rng.range(...TURNS) * rng.sign(), high: LIE[kind], owed: 0, lie: null, from: null, turned: 0, last: 0, rests: false });
    },
    update(dt) {
      for (const part of parts) {
        if (part.rests) continue;
        part.owed += dt;
        while (part.owed >= STEP && !part.rests) {
          part.owed -= STEP;
          step(part);
        }
      }
    },
    settle() {
      for (const part of parts) while (!part.rests) step(part);
    },
    clear() {
      for (const { object } of parts) group.remove(object);
      parts.length = 0;
    },
  };
}
