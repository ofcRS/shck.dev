/*
 * dronemesh.js: the bird itself, as the second drone sees it come in: a
 * carbon cross with four motors, a battery strapped on top and a warhead
 * slung under it, longer than the frame is.
 *
 *   createDroneMesh(terrain?) -> {
 *     group,             THREE.Group, for the scene; hidden until it is posed
 *     body,              the part that is warm, for thermal.js markHot; each mesh
 *                        has its userData.heat
 *     pose(bird, camera, dt),   bird: { x, y, z, qw, qx, qy, qz } in the
 *                        physics frame. dt: seconds since the last pose; null for
 *                        the first of a flight, which starts the streak anew
 *     hide(),
 *   }
 *
 * It is as large as such a bird is, 0.75 m over the propellers, but never
 * smaller than LEAST of the picture's height, so that it can be followed from
 * the edge of the picture on. Behind it hangs a thin dark streak where it has
 * been, which an eye finds sooner than the thing at the end of it, and under it
 * the ground is a little darker: that says how high it still is. In the dark it
 * carries a small lamp, or nobody would find it over bare earth.
 *
 * Nothing here is solid; the bird that hits is src/sim/flight.js's.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { simPosToThree, simQuatToThree } from './frame.js';
import { createKit, overGroundMaterial } from './meshkit.js';
import { dimUnlit, lightLevel } from './sky.js';
import { floorAt } from '../world/deck.js';

/* Metres from propeller tip to propeller tip, about. */
const ACROSS = 0.75;
/* It is drawn up to so many times its size to stay this share of the height. */
const LEAST = 0.11;
const MOST = 3.1;
const ARM = 0.2;
const PROPELLER = 0.165;
/* The streak: this many places, seconds apart, and its width as a share of the
 * picture's height. */
const PLACES = 26;
const PLACE_SECONDS = 0.014;
const STREAK = 0.012;
/* It is gone this high over the ground, metres. */
const SHADE_REACH = 14;

/* The lamp is lit with less light about than this (sky.js lightLevel). */
const DARK = 0.5;
const LAMP = 0.034;

const CARBON = 0x17181a;
const PLATE = 0x26282b;
const STEEL = 0x55585c;
const BATTERY = 0xd9701a;
const TAPE = 0xb9a35a;
const SHELL = 0x3f4629;
const CONE = 0x6a5a33;

function buildFrame() {
  const kit = createKit();
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    kit.tube([0, 0, 0], [x * ARM, 0, z * ARM], 0.016, CARBON, { sides: 4 });
    kit.add(new THREE.CylinderGeometry(0.026, 0.026, 0.05, 10), STEEL, { at: [x * ARM, 0.03, z * ARM] });
  }
  kit.box([0.09, 0.012, 0.24], PLATE, { at: [0, 0.018, 0] });
  kit.box([0.09, 0.012, 0.24], PLATE, { at: [0, 0.052, 0] });
  /* The camera looks up from the nose; the aerial stands at the tail. */
  kit.box([0.045, 0.05, 0.04], CARBON, { at: [0, 0.045, -0.135], turn: [0.35, 0, 0] });
  kit.tube([0, 0.05, 0.12], [0, 0.17, 0.2], 0.006, CARBON, { sides: 5 });
  return kit.build();
}

function buildLoad() {
  const kit = createKit();
  /* The charge along the belly, nose first, and the tape that holds it. */
  const lying = (geometry) => geometry.rotateX(-Math.PI / 2);
  kit.add(lying(new THREE.CylinderGeometry(0.052, 0.052, 0.27, 14)), SHELL, { at: [0, -0.075, 0.03] });
  kit.add(lying(new THREE.CylinderGeometry(0.012, 0.052, 0.17, 14)), CONE, { at: [0, -0.075, -0.19] });
  kit.add(lying(new THREE.CylinderGeometry(0.03, 0.022, 0.16, 10)), SHELL, { at: [0, -0.075, 0.245] });
  for (const z of [-0.05, 0.1]) kit.add(lying(new THREE.CylinderGeometry(0.056, 0.056, 0.025, 14)), TAPE, { at: [0, -0.075, z] });
  return kit.build();
}

function buildBattery() {
  const kit = createKit();
  kit.box([0.08, 0.07, 0.19], BATTERY, { at: [0, 0.095, 0.01] });
  kit.box([0.086, 0.076, 0.03], TAPE, { at: [0, 0.095, 0.01] });
  return kit.build();
}

/* A propeller at full speed: a dark disc with pale tips, so that it stands out
 * from snow and from bare earth both. */
function buildBlur() {
  const positions = [];
  const colours = [];
  const n = 28;
  for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2;
      const b = ((i + 1) / n) * Math.PI * 2;
      const corner = (angle, r, shade, alpha) => {
        positions.push(cx * ARM + Math.sin(angle) * r * PROPELLER, 0.062, cz * ARM + Math.cos(angle) * r * PROPELLER);
        colours.push(shade, shade, shade * 1.05, alpha);
      };
      const band = (r0, r1, shade, in0, out1) => {
        for (const [angle, r, alpha] of [[a, r0, in0], [b, r1, out1], [a, r1, out1], [a, r0, in0], [b, r0, in0], [b, r1, out1]]) corner(angle, r, shade, alpha);
      };
      band(0, 0.8, 0.02, 0.45, 0.8);
      band(0.8, 1, 0.9, 0.85, 0.85);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 4));
  return g;
}

function buildShade() {
  const g = new THREE.CircleGeometry(1, 20);
  g.rotateX(-Math.PI / 2);
  const colours = new Float32Array(g.attributes.position.count * 4);
  colours[3] = 1;
  g.setAttribute('color', new THREE.BufferAttribute(colours, 4));
  return g;
}

/* It has no lights of its own to be seen by: at night it is as dark as the rest. */
const seeThrough = () => dimUnlit(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));

export function createDroneMesh(terrain = null) {
  const group = new THREE.Group();
  const body = new THREE.Group();
  const lit = new THREE.MeshLambertMaterial({ vertexColors: true });
  for (const [geometry, heat] of [[buildFrame(), 0.55], [buildLoad(), 0.12], [buildBattery(), 0.8]]) {
    const mesh = new THREE.Mesh(geometry, lit);
    mesh.userData.heat = heat;
    body.add(mesh);
  }
  const blur = new THREE.Mesh(buildBlur(), seeThrough());
  blur.renderOrder = 12;
  body.add(blur);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(LAMP, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  lamp.position.set(0, 0.15, 0.06);
  lamp.userData.heat = 0.8;
  body.add(lamp);

  const shade = new THREE.Mesh(buildShade(), overGroundMaterial(6));
  shade.renderOrder = 6;

  const ribbon = new THREE.BufferGeometry();
  const corners = new THREE.BufferAttribute(new Float32Array(PLACES * 6), 3).setUsage(THREE.DynamicDrawUsage);
  const colours = new Float32Array(PLACES * 8);
  const index = [];
  for (let i = 0; i < PLACES; i += 1) {
    const alpha = 0.7 * (1 - i / (PLACES - 1)) ** 1.4;
    for (const k of [0, 1]) colours.set([0.03, 0.032, 0.036, alpha], (i * 2 + k) * 4);
    if (i > 0) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  }
  ribbon.setAttribute('position', corners);
  ribbon.setAttribute('color', new THREE.BufferAttribute(colours, 4));
  ribbon.setIndex(index);
  const streak = new THREE.Mesh(ribbon, seeThrough());
  streak.frustumCulled = false;
  streak.renderOrder = 11;

  group.add(body, shade, streak);
  group.visible = false;

  /* Where it was, the latest first, a fixed time apart. */
  const been = Array.from({ length: PLACES }, () => new THREE.Vector3());
  let owed = 0;
  const now = new THREE.Vector3();
  const before = new THREE.Vector3();
  const along = new THREE.Vector3();
  const across = new THREE.Vector3();

  function trail(camera, dt) {
    if (dt === null) {
      for (const place of been) place.copy(now);
      owed = 0;
    } else if (dt > 0) {
      owed += dt;
      for (const span = dt; owed >= PLACE_SECONDS;) {
        owed -= PLACE_SECONDS;
        const oldest = been.pop();
        been.unshift(oldest.lerpVectors(now, before, Math.min(1, owed / span)));
      }
    }
    before.copy(now);
    const tall = 2 * Math.tan((camera.fov * Math.PI) / 360) * STREAK / 2;
    for (let i = 0; i < PLACES; i += 1) {
      const here = i === 0 ? now : been[i];
      along.copy(i + 1 < PLACES ? been[i + 1] : been[i]).sub(i === 0 ? now : been[i - 1]);
      across.copy(here).sub(camera.position);
      const wide = across.length() * tall;
      across.cross(along);
      const long = across.length();
      across.multiplyScalar(long > 1e-6 ? wide / long : 0);
      corners.setXYZ(i * 2, here.x + across.x, here.y + across.y, here.z + across.z);
      corners.setXYZ(i * 2 + 1, here.x - across.x, here.y - across.y, here.z - across.z);
    }
    corners.needsUpdate = true;
  }

  return {
    group,
    body,
    pose(bird, camera, dt = null) {
      group.visible = true;
      lamp.visible = lightLevel.value < DARK;
      simPosToThree(bird.x, bird.y, bird.z, now);
      body.position.copy(now);
      simQuatToThree(bird.qw, bird.qx, bird.qy, bird.qz, body.quaternion);
      body.quaternion.normalize();
      const picture = 2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.distanceTo(now);
      const size = Math.min(MOST, Math.max(1, (LEAST * picture) / ACROSS));
      body.scale.setScalar(size);
      trail(camera, dt);
      const floor = terrain ? floorAt(terrain, bird.x, bird.y) : 0;
      const high = Math.max(0, bird.z - floor);
      const near = Math.max(0, 1 - high / SHADE_REACH);
      shade.visible = near > 0;
      shade.position.set(now.x, now.y - high + 0.04, now.z);
      shade.scale.setScalar(size * (0.42 + 0.3 * (1 - near)));
      shade.material.opacity = 0.62 * near;
    },
    hide() {
      group.visible = false;
    },
  };
}
