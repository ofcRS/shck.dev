/*
 * soldiermodel.js: one jointed man. The shapes are in soldierparts.js and
 * the poses in soldierpose.js; this file hangs the one on the other, bends
 * elbows and knees to reach the hands' and feet's places, blends from pose
 * to pose, and turns his head and eyes to what he is looking at.
 *
 *   createSoldier({ kit, headgear, face, cloak, armed, variant, parts }) -> {
 *     parts: buildSoldierParts' for this kit, headgear, face and cloak, when
 *     several men are to share them; without it he has his own
 *     group,          THREE.Group; its origin is the ground he stands on.
 *                     The caller turns it (he faces -z) and places it, and
 *                     does so before calling pose
 *     bones,          { name: THREE.Mesh }, one draw call each, at most 19
 *     spare,          the meshes that are not in the group now: the other pair
 *                     of hands, and a head with nothing on it
 *     pose(person, extra),   once a frame.
 *                     person: { pose, phase, poseTime, speed, armed, health }
 *                     extra:  { time, dt, sat, look, near }
 *                       look  a THREE.Vector3 in the group's own frame that
 *                             he watches, or null
 *                       near  metres to the camera: far off, the eyes and
 *                             the lids are not drawn
 *     restart(),      the next pose is taken at once instead of moved into; call
 *                     it with dt 0 then. A rifle he had let go of stays where
 *                     it lies, if he has let go of it in that pose too
 *     mouth(out),     where his breath comes from, in the group's frame
 *     muzzle(out),    the rifle's muzzle, in the group's frame
 *     sever(name),    take it off: a name of src/targets/limbs.js. Returns it
 *                     as a THREE.Group of its own, where it was, in the frame
 *                     the figure's group is placed in; its origin is its
 *                     middle and it lies along its y. null if it has gone
 *                     already. It stays off through every later pose, and
 *                     whoever has it draws it
 *     mend(),         everything is back on him
 *   }
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { createClothMaterial } from './meshkit.js';
import { buildSoldierParts, stump, SIZE } from './soldierparts.js';
import { createStance, setStance, blendStance, BLEND_SECONDS, FALL_SECONDS } from './soldierpose.js';

/* Where the two hands hold the rifle, in its own frame. */
const GRIP_RIGHT = new THREE.Vector3(0, -0.035, 0.032);
const GRIP_LEFT = new THREE.Vector3(0, 0.0, -0.27);
const MUZZLE = new THREE.Vector3(0, 0.055, -0.68);
/* Beyond this many metres the eyes are a pixel nobody will miss. */
const EYES_SEEN = 14;

/* How warm each part looks beside a bare face (thermal.js, userData.heat). */
const WARMTH = { head: 1, gaze: 1, lids: 1, hips: 0.78, chest: 0.72, thighL: 0.74, thighR: 0.74, armL: 0.7, armR: 0.7, foreL: 0.74, foreR: 0.74, shinL: 0.62, shinR: 0.62, footL: 0.42, footR: 0.42, cloak: 0.6, rifle: 0.06 };

/* Shapes that take another one's place on its bone. */
const SPARE = new Map([['openL', 'foreL'], ['openR', 'foreR'], ['bare', 'head']]);

/* What goes with each part, how long each of its bones is, and where it was
 * joined: to which bone, where on that, and how thick it is there. */
function partsOf(side, s) {
  return {
    [`arm${side}`]: { bones: { [`arm${side}`]: SIZE.arm, [`fore${side}`]: SIZE.fore }, on: 'chest', at: [s * (SIZE.shoulder - 0.025), SIZE.shoulderUp, 0.008], thick: 0.13 },
    [`fore${side}`]: { bones: { [`fore${side}`]: SIZE.fore }, on: `arm${side}`, at: [0, -SIZE.arm, 0], thick: 0.115 },
    [`leg${side}`]: { bones: { [`thigh${side}`]: SIZE.thigh, [`shin${side}`]: SIZE.shin, [`foot${side}`]: 0 }, on: 'hips', at: [s * SIZE.hipJoint, -SIZE.hipDrop - 0.09, 0], thick: 0.18 },
    [`shin${side}`]: { bones: { [`shin${side}`]: SIZE.shin, [`foot${side}`]: 0 }, on: `thigh${side}`, at: [0, -SIZE.thigh, 0], thick: 0.14 },
    [`boot${side}`]: { bones: { [`foot${side}`]: 0 }, on: `shin${side}`, at: [0, -SIZE.shin, 0], thick: 0.09 },
  };
}
const PARTS = { ...partsOf('L', -1), ...partsOf('R', 1) };
/* The middle of what he wears on his head, over the head's joint. */
const CROWN = 0.17;
/* One shape for all of them; it is not worth a second. */
let cut = null;

/* A drone this near has his whole attention, metres: he turns his shoulders
 * for it, and does not blink. */
const STARTLED = [7, 3.5];
const SHOULDERS = 1.1;

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const axisX = new THREE.Vector3();
const axisY = new THREE.Vector3();
const axisZ = new THREE.Vector3();
const root = new THREE.Vector3();
const goal = new THREE.Vector3();
const pole = new THREE.Vector3();
const joint = new THREE.Vector3();
const basis = new THREE.Matrix4();
const euler = new THREE.Euler();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const q3 = new THREE.Quaternion();

const lean = (out, pitch, yaw, roll) => out.setFromEuler(euler.set(-pitch, yaw, roll, 'YXZ'));

/* A bone lies from `from` to `to` along its -y, its -z turned toward the
 * side the joint bends to. */
function lay(mesh, from, to, side) {
  mesh.position.copy(from);
  axisY.copy(from).sub(to).normalize();
  axisX.copy(side);
  axisZ.crossVectors(axisX, axisY).normalize();
  axisX.crossVectors(axisY, axisZ);
  mesh.quaternion.setFromRotationMatrix(basis.makeBasis(axisX, axisY, axisZ));
}

/* Two bones from `root` reaching for `goal`, bending toward `pole`. A goal
 * out of reach is reached for. Leaves the end point in `goal`. */
function reach(upper, lower, a, b) {
  v1.copy(goal).sub(root);
  let far = v1.length();
  if (far < 1e-4) { v1.set(0, -1, 0); far = 1e-4; }
  v1.divideScalar(far);
  const d = Math.min(Math.max(far, Math.abs(a - b) + 0.03), (a + b) * 0.998);
  axisX.crossVectors(v1, pole);
  if (axisX.lengthSq() < 1e-6) axisX.set(1, 0, 0);
  axisX.normalize();
  v2.crossVectors(axisX, v1).normalize();
  const along = (a * a - b * b + d * d) / (2 * d);
  const out = Math.sqrt(Math.max(0, a * a - along * along));
  joint.copy(root).addScaledVector(v1, along).addScaledVector(v2, out);
  goal.copy(root).addScaledVector(v1, d);
  v3.copy(axisX);
  lay(upper, root, joint, v3);
  lay(lower, joint, goal, v3);
}

export function createSoldier({ kit = 'olive', headgear = 'helmet', face = 0.5, cloak = false, armed = true, variant = 0, parts = buildSoldierParts({ kit, headgear, face, cloaked: cloak }) } = {}) {
  const { material, stain } = createClothMaterial(cloak ? { side: THREE.DoubleSide } : {});
  const group = new THREE.Group();
  const bones = {};
  for (const name of Object.keys(parts)) {
    if (SPARE.has(name) || name === 'worn') continue;
    bones[name] = new THREE.Mesh(parts[name], material);
    bones[name].name = name;
    bones[name].userData.heat = WARMTH[name];
    group.add(bones[name]);
  }
  bones.rifle.visible = armed;
  /* Two pairs of hands share two bones, so one pair is never in the scene
   * for its owner to dispose; the material takes them all along. */
  material.addEventListener('dispose', () => { for (const g of Object.values(parts)) g.dispose(); });

  const from = createStance();
  const target = createStance();
  const now = createStance();
  let current = null;
  let sat = null;
  let since = 1;
  let span = BLEND_SECONDS;
  let twist = 0;
  let headYaw = 0;
  let headPitch = 0;
  let blink = 2;
  let blood = 0;
  let torn = 0;
  /* Where the rifle lies once he has let go of it: a place on the map, not
   * on him, so that a man who crawls away leaves it behind. */
  const fallen = { is: false, at: new THREE.Vector3(), turn: new THREE.Quaternion() };
  function letGo() {
    fallen.is = true;
    fallen.at.set(0.95, 0.045, -0.3 + 0.12 * variant).applyQuaternion(group.quaternion).add(group.position);
    fallen.turn.setFromEuler(euler.set(0, 0.5 + variant, Math.PI / 2, 'YXZ')).premultiply(group.quaternion);
  }

  const spare = [...SPARE].map(([name, bone]) => {
    const mesh = new THREE.Mesh(parts[name], material);
    mesh.name = name;
    mesh.userData.heat = WARMTH[bone];
    return mesh;
  });
  /* What has come off: bone name -> the mesh. Something without a shape
   * takes its place among the bones, for pose to go on moving. */
  const off = new Map();
  const cuts = [];
  function addCut(mesh, at, thick) {
    cut ??= stump();
    const end = new THREE.Mesh(cut, material);
    end.position.set(...at);
    end.scale.setScalar(thick);
    end.userData.heat = 1;
    mesh.add(end);
    cuts.push(end);
  }
  function takeHelmet() {
    const { head } = bones;
    if (head.geometry === parts.bare) return null;
    head.geometry = parts.bare;
    const mesh = new THREE.Mesh(parts.worn, material);
    mesh.position.set(0, -CROWN, 0);
    mesh.userData.heat = 0.4;
    const part = new THREE.Group();
    part.position.set(0, CROWN, 0).applyQuaternion(head.quaternion).add(head.position).applyQuaternion(group.quaternion).add(group.position);
    part.quaternion.copy(group.quaternion).multiply(head.quaternion);
    part.add(mesh);
    return part;
  }

  const soldier = {
    group,
    bones,
    spare,

    pose(person, extra) {
      const { time = 0, dt = 0, look = null, near = 0 } = extra;
      const elevation = look ? Math.atan2(look.y - 1.5, Math.hypot(look.x, look.z)) : 0;
      if (person.pose !== current || (extra.sat ?? null) !== sat) {
        /* The first pose is simply taken; later ones are moved into. */
        since = current === null ? 1 : 0;
        blendStance(from, now, now, 0);
        span = person.pose === 'dead' ? FALL_SECONDS : person.pose === 'prone' || current === 'prone' ? 0.42 : BLEND_SECONDS;
        current = person.pose;
        sat = extra.sat ?? null;
      }
      since += dt;
      setStance(target, person, { time, variant, elevation, sat });
      const t = Math.min(1, since / span);
      blendStance(now, from, target, t * t * (3 - 2 * t));
      const s = now;

      /* Trunk. */
      const { hips, chest, head, rifle } = bones;
      const breath = current === 'dead' ? 0 : Math.sin(time * (current === 'walk' ? 2.4 : 5) + variant);
      hips.position.set(s.hipX, s.hipUp, s.hipZ);
      lean(hips.quaternion, s.hipP, s.hipY, s.hipR);
      chest.position.set(0, SIZE.waist, 0).applyQuaternion(hips.quaternion).add(hips.position);
      chest.quaternion.copy(hips.quaternion).multiply(lean(q1, s.spP + breath * 0.008, s.spY, s.spR));
      const follow = dt > 0 ? 1 - Math.exp(-dt * 9) : 1;
      /* With his back to it he looks round as far as a man can, and one who
       * lies on his face as far as he can roll. */
      const startled = look && current !== 'dead' ? Math.min(1, Math.max(0, (STARTLED[0] - near) / (STARTLED[0] - STARTLED[1]))) : 0;
      let wantTwist = 0;
      if (startled > 0) {
        v1.copy(look).sub(chest.position).applyQuaternion(q2.copy(chest.quaternion).invert());
        const yaw = Math.atan2(-v1.x, -v1.z);
        /* Right behind him either side will do: the one he has begun with. */
        const round = Math.abs(yaw) > 2.6 && twist !== 0 ? Math.sign(twist) : Math.sign(yaw);
        wantTwist = round * startled * Math.min(SHOULDERS, Math.max(0, Math.abs(yaw) - 0.9));
      }
      twist += (wantTwist - twist) * follow;
      if (Math.abs(twist) > 1e-3) chest.quaternion.multiply(q1.setFromAxisAngle(Y, twist));

      /* Head: his own way of holding it, then toward what he watches. */
      head.position.set(0, SIZE.neck, 0.004).applyQuaternion(chest.quaternion).add(chest.position);
      let wantYaw = 0;
      let wantPitch = 0;
      const attention = Math.max(s.look, startled);
      if (look && attention > 0.02) {
        v1.copy(look).sub(head.position).applyQuaternion(q2.copy(chest.quaternion).invert());
        const yaw = Math.atan2(-v1.x, -v1.z);
        const pitch = Math.atan2(v1.y - 0.12, Math.hypot(v1.x, v1.z));
        const seen = Math.abs(yaw) < 2.3 || startled > 0 ? 1 : 0;
        wantYaw = Math.max(-1.25, Math.min(1.25, yaw)) * seen;
        wantPitch = Math.max(-0.5, Math.min(1.0, pitch)) * seen;
      }
      headYaw += (wantYaw - headYaw) * follow;
      headPitch += (wantPitch - headPitch) * follow;
      const free = look ? 1 - attention : 1;
      lean(q1, s.hdP * free - headPitch * attention, s.hdY * free + headYaw * attention, s.hdR);
      head.quaternion.copy(chest.quaternion).multiply(q1);

      /* Eyes: what the neck could not finish, and now and then a blink. */
      const close = near < EYES_SEEN;
      bones.gaze.visible = close;
      blink -= dt;
      if (blink < -0.11) blink = 1.2 + 3 * Math.abs(Math.sin(time * 7.7 + variant));
      const shut = current === 'dead' ? variant % 2 === 0 : blink < 0 && startled < 0.5;
      bones.lids.visible = close && shut;
      for (const b of [bones.gaze, bones.lids]) {
        b.position.copy(head.position);
        b.quaternion.copy(head.quaternion);
      }
      if (close && look && current !== 'dead') {
        v1.copy(look).sub(head.position).applyQuaternion(q2.copy(head.quaternion).invert());
        v1.y -= 0.125;
        const f = 1 / Math.max(0.2, v1.length());
        v2.set(Math.max(-0.0055, Math.min(0.0055, v1.x * f * 0.0125)), Math.max(-0.003, Math.min(0.003, v1.y * f * 0.0125)), 0);
        bones.gaze.position.add(v2.applyQuaternion(head.quaternion));
      }

      /* Rifle: in his hands, sliding to the ground, or slung on his back. */
      if (armed) {
        const { slung, drop: down } = s;
        v1.set(s.gunX, s.gunUp, s.gunZ);
        lean(q1, s.gunP, s.gunY, s.gunR);
        if (slung > 0) {
          v1.lerp(v2.set(-0.1, 0.2, 0.4), slung);
          q1.slerp(q2.setFromEuler(euler.set(-1.25, 0.2, 0.5, 'YXZ')), slung);
        }
        rifle.position.copy(v1).applyQuaternion(chest.quaternion).add(chest.position);
        rifle.quaternion.copy(chest.quaternion).multiply(q1);
        if (down > 0.001) {
          if (!fallen.is) letGo();
          q2.copy(group.quaternion).invert();
          rifle.position.lerp(v1.copy(fallen.at).sub(group.position).applyQuaternion(q2), down);
          rifle.quaternion.slerp(q2.multiply(fallen.turn), down);
        } else {
          fallen.is = false;
        }
      }

      /* Limbs. */
      for (const side of [-1, 1]) {
        const left = side < 0;
        const hold = armed ? (left ? s.gripL : s.gripR) : 0;
        root.set(side * SIZE.shoulder, SIZE.shoulderUp, 0.008).applyQuaternion(chest.quaternion).add(chest.position);
        goal.set(left ? s.alX : s.arX, left ? s.alY : s.arY, left ? s.alZ : s.arZ).applyQuaternion(chest.quaternion).add(chest.position);
        if (hold > 0) {
          /* The wrist stops a fist short of what the fist holds. */
          v1.copy(left ? GRIP_LEFT : GRIP_RIGHT).applyQuaternion(rifle.quaternion).add(rifle.position);
          v2.copy(v1).sub(root).normalize();
          v1.addScaledVector(v2, -0.05);
          goal.lerp(v1, hold);
        }
        pole.set(left ? s.elX : s.erX, left ? s.elY : s.erY, left ? s.elZ : s.erZ).applyQuaternion(chest.quaternion);
        reach(left ? bones.armL : bones.armR, left ? bones.foreL : bones.foreR, SIZE.arm, SIZE.fore);
        const fore = left ? bones.foreL : bones.foreR;
        const open = s.open > 0.5 || hold < 0.2 && current === 'dead';
        if (fore.isMesh) fore.geometry = open ? (left ? parts.openL : parts.openR) : (left ? parts.foreL : parts.foreR);

        root.set(side * SIZE.hipJoint, -SIZE.hipDrop, 0).applyQuaternion(hips.quaternion).add(hips.position);
        goal.set(left ? s.flX : s.frX, left ? s.flY : s.frY, left ? s.flZ : s.frZ);
        pole.set(left ? s.klX : s.krX, left ? s.klY : s.krY, left ? s.klZ : s.krZ);
        const lower = left ? bones.shinL : bones.shinR;
        const foot = left ? bones.footL : bones.footR;
        reach(left ? bones.thighL : bones.thighR, lower, SIZE.thigh, SIZE.shin);
        foot.position.copy(goal);
        /* Flat on the ground, facing the way the knee does, or loose. */
        const hinge = Math.atan2(-pole.x, Math.max(0.3, -pole.z));
        q1.copy(lower.quaternion).multiply(q2.setFromAxisAngle(X, -0.45));
        q3.setFromEuler(euler.set(left ? s.flP : s.frP, hinge * 0.6, 0, 'YXZ'));
        foot.quaternion.copy(q1).slerp(q3, left ? s.flW : s.frW);
      }

      if (bones.cloak) {
        bones.cloak.position.copy(chest.position);
        bones.cloak.quaternion.copy(chest.quaternion);
        /* Lying down it settles over him; sitting it bunches up. */
        const lying = Math.min(1, Math.abs(s.hipP) / 1.4);
        const tall = sat ? 0.72 : 1 + 0.2 * lying;
        bones.cloak.scale.set(1 + 0.15 * lying, tall + (0.5 - tall) * torn, 1 - 0.25 * lying);
        /* Hit, it is rucked up round his shoulders and hides nothing. */
        torn += ((person.health && person.health !== 'ok' ? 1 : 0) - torn) * (dt > 0 ? Math.min(1, dt * 5) : 1);
        bones.cloak.position.add(v1.set(0, -0.02 * torn, 0.06 * torn).applyQuaternion(chest.quaternion));
      }

      /* Bleeding shows over a second or so. */
      const hurt = person.health === 'dead' ? 0.34 : person.health === 'wounded' ? 0.24 : 0;
      blood += (hurt - blood) * (dt > 0 ? 1 - Math.exp(-dt * 2) : 1);
      stain.value.set(blood, person.health === 'dead' ? 0.25 : 0);
    },

    restart() {
      current = null;
    },

    sever(name) {
      if (name === 'helmet') return takeHelmet();
      const { bones: lengths, on, at, thick } = PARTS[name];
      const names = Object.keys(lengths).filter((bone) => !off.has(bone));
      if (names[0] !== Object.keys(lengths)[0]) return null;
      const part = new THREE.Group();
      /* A hand that lets go of everything. */
      const [first] = names;
      for (const s of ['L', 'R']) if (names.includes(`fore${s}`)) bones[`fore${s}`].geometry = parts[`open${s}`];
      /* Its middle, in the figure's frame. */
      for (const bone of names) part.position.add(v1.set(0, -lengths[bone] / 2, 0).applyQuaternion(bones[bone].quaternion).add(bones[bone].position));
      part.position.divideScalar(names.length);
      part.quaternion.copy(bones[first].quaternion);
      q1.copy(part.quaternion).invert();
      for (const bone of names) {
        const mesh = bones[bone];
        const place = new THREE.Object3D();
        place.position.copy(mesh.position);
        place.quaternion.copy(mesh.quaternion);
        off.set(bone, mesh);
        bones[bone] = place;
        group.remove(mesh);
        mesh.position.sub(part.position).applyQuaternion(q1);
        mesh.quaternion.premultiply(q1);
        part.add(mesh);
      }
      part.position.applyQuaternion(group.quaternion).add(group.position);
      part.quaternion.premultiply(group.quaternion);
      addCut(off.get(first), [0, name.startsWith('boot') ? 0.045 : 0, 0], thick);
      addCut(bones[on], at, thick);
      return part;
    },

    mend() {
      for (const [bone, mesh] of off) {
        /* Where it belongs already: behind the pause menu nobody poses him. */
        mesh.position.copy(bones[bone].position);
        mesh.quaternion.copy(bones[bone].quaternion);
        bones[bone] = mesh;
        group.add(mesh);
      }
      off.clear();
      for (const end of cuts) end.removeFromParent();
      cuts.length = 0;
      bones.head.geometry = parts.head;
    },

    mouth(out) {
      return out.set(0, 0.06, -0.12).applyQuaternion(bones.head.quaternion).add(bones.head.position);
    },

    muzzle(out) {
      return out.copy(MUZZLE).applyQuaternion(bones.rifle.quaternion).add(bones.rifle.position);
    },
  };
  return soldier;
}
