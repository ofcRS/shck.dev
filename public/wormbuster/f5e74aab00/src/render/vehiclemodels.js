/*
 * vehiclemodels.js: the vehicles a hunt can hold: Ural-4320, BTR-82A,
 * T-72B3, UAZ-452, a two-up enduro motorcycle, and a light tank of the thirties
 * (oldtank.js). The shed is the T-72B3 without the cage over its turret: what is
 * round it are things of src/render/props/shed.js. No text, no markings and
 * no plates on any of them.
 *
 * All but the truck and the old tank are modelled in Blender (branding/models/<name>.py,
 * assets/models/<name>.glb) and read by models.js. The shapes built here
 * from primitives are the truck, and what stands in for a file that did not
 * load. The rules below hold for both.
 *
 * Each model stands on y = 0 with its nose along -z, as docs/interfaces.md
 * asks, and fills the vehicle's collision box: `length` along, `width`
 * across, from `clearance` up to `clearance + height`. Only wheels and
 * tracks reach below the box. Guns, the cage welded over the tank's turret,
 * aerials and the men aboard reach out of it and are not solid (the physics
 * has one box a vehicle).
 *
 * Parts are written in the VEHICLE frame used by the hit naming
 * (src/targets/layout.js): along (+ nose), across (+ left), up (from the
 * road). The helpers below are the only place that frame becomes Three.js
 * axes: x = -across, y = up, z = -along.
 *
 *   createVehicleMaterial({ polished }) -> { material, burnt }
 *         one material for one whole vehicle: mud from below, snow on what
 *         faces the open sky, dark where little light gets in (shadeOf);
 *         burnt.value 0..1 turns it to scale and ash. polished: neither mud nor
 *         snow, but the sky in it: somebody rubs it down every day
 *   buildVehicleModel(vehicle, material, { wrecked }?) -> THREE.Group
 *         vehicle: an entry of hunt.vehicles. An unknown type is drawn as
 *         its plain collision box. userData.turret is the turret's mesh if
 *         it has one (origin on its ring), userData.wheels the meshes that
 *         turn, each with userData.radius, userData.track { pitch } if it runs
 *         on tracks, which material.userData.track moves: 0..1, from each
 *         link to the place of the next. wrecked: the shape after a fire:
 *         no canvas, no glass, no tyres; userData.drop is then how far it
 *         comes down on its rims, if the model says so. The material must
 *         be this vehicle's own: the shade it shows is this model's.
 *         caged false: a tank without the cage over its turret
 *
 *   tankGeometry({ turret, wrecked }) -> THREE.BufferGeometry
 *         one that will not go anywhere, for meshkit.js's material: the hull and
 *         what it runs on, or with turret: true that, its origin on the ring
 *
 * NODES of a file, by the first word of the name. 'body' stays; 'wheel_x'
 * turns about its own origin and 'tyre_x' with it; a name with 'turret' in
 * it goes where the turret goes. 'links' is both tracks, link after link, all
 * of them alike (LINKS). A fire takes away 'tyre', 'glass',
 * 'canvas' and 'loose' (armour bricks, hatch lids, plastic). A 'cage' is
 * cold on the thermal picture.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { VEHICLE_LAYOUT } from '../targets/layout.js';
import { VEHICLE_TYPES } from '../targets/targets.js';
import { createKit, noise3, NOISE_GLSL } from './meshkit.js';
import { joinPieces, model } from './models.js';
import { buildOldTank } from './oldtank.js';

const PAINT = 0x4d4f3d;
const PAINT_DARK = 0x3f4135;
const LOAF = 0x616556;
const RUBBER = 0x1a1b1a;
const METAL = 0x2b2d29;
const BARE = 0x6b5140;
const DARK = 0x0f1110;
const GLASS = 0x20292c;
const CANVAS = 0x6c6a52;
const WOOD = 0x584734;
const LAMP = 0xb9bdb4;
const MUD = new THREE.Color(0x5a4c3a);

/* The part of a surface the open sky does not reach, from the vehicle's own
 * shape: a coarse grid of what is solid, blurred twice (see shadeOf). */
const OPEN = new THREE.Data3DTexture(new Uint8Array([0, 0, 255, 0]), 1, 1, 1);
OPEN.needsUpdate = true;

export function createVehicleMaterial({ polished = false } = {}) {
  const burnt = { value: 0 };
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const shade = { map: { value: OPEN }, from: { value: new THREE.Vector3() }, size: { value: new THREE.Vector3(1, 1, 1) }, cell: { value: 1 } };
  material.userData.shade = shade;
  const track = { value: 0 };
  material.userData.track = track;
  material.addEventListener('dispose', () => { if (shade.map.value !== OPEN) shade.map.value.dispose(); });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uBurnt: burnt, uTrack: track, uShade: shade.map, uShadeFrom: shade.from, uShadeSize: shade.size, uShadeCell: shade.cell, uPolish: { value: polished ? 1 : 0 } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aOwn;\nattribute vec3 aNext;\nuniform float uTrack;\nvarying vec3 vOwn;\nvarying vec3 vFaces;\nvarying float vStill;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += aNext * uTrack; vOwn = position + aOwn.xyz; vFaces = normal; vStill = aOwn.w;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vOwn;
varying vec3 vFaces;
varying float vStill;
uniform float uBurnt;
uniform float uPolish;
uniform highp sampler3D uShade;
uniform vec3 uShadeFrom;
uniform vec3 uShadeSize;
uniform float uShadeCell;
${NOISE_GLSL}
/* How open to the light a point is, and whether the sky stands over it. */
vec2 ownOpen(vec3 p, vec3 n) {
  vec4 near = texture(uShade, (p + n * uShadeCell * 1.7 - uShadeFrom) / uShadeSize);
  float far = texture(uShade, (p + n * uShadeCell * 4.2 - uShadeFrom) / uShadeSize).g;
  return vec2(clamp(1.0 - 1.5 * near.r - 2.6 * far, 0.0, 1.0), near.b);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 faces = normalize(vFaces);
  float broad = ownNoise(vOwn * 2.6);
  float fine = ownNoise(vOwn * 15.0);
  vec2 open = ownOpen(vOwn, faces);
  float shine = uPolish * (1.0 - uBurnt);
  diffuseColor.rgb *= mix(0.78 + 0.36 * fine + 0.16 * broad, 0.94 + 0.08 * broad, shine);
  float low = smoothstep(1.35, 0.25, vOwn.y + (broad - 0.5) * 1.1);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.145, 0.112) * (0.7 + 0.6 * fine), low * 0.5 * (1.0 - shine));
  float grain = ownNoise(vOwn * 38.0);
  float lies = smoothstep(0.7, 0.94, faces.y) * smoothstep(0.5, 0.95, open.x) * smoothstep(0.55, 0.9, open.y) * vStill * (1.0 - uBurnt) * (1.0 - shine);
  float snow = smoothstep(0.52, 0.66, broad * 0.68 + fine * 0.2 + grain * 0.12);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.63, 0.67), lies * (0.1 * grain + 0.78 * snow));
  if (shine > 0.0) {
    /* The sky in the enamel, sharp where it is seen flat, and its edge. */
    vec3 view = normalize(vViewPosition);
    vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    float back = dot(reflect(-view, normalize(vNormal)), up);
    float flat_ = pow(1.0 - clamp(abs(dot(view, normalize(vNormal))), 0.0, 1.0), 3.0);
    float sky = smoothstep(0.0, 0.16, back + 0.05 * (broad - 0.5));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.65, 0.7), shine * open.x * sky * (0.1 + 0.6 * flat_ + 0.34 * smoothstep(0.62, 0.9, back)));
  }
  if (uBurnt > 0.0) {
    float hole = smoothstep(0.004, 0.03, dot(diffuseColor.rgb, vec3(0.33)));
    float flake = ownNoise(vOwn * 6.0) * 0.45 + fine * 0.3 + grain * 0.25;
    vec3 scale = mix(vec3(0.026, 0.024, 0.023), vec3(0.13, 0.058, 0.03), smoothstep(0.36, 0.7, broad * 0.45 + flake * 0.55) * 0.85);
    scale = mix(scale, vec3(0.21, 0.2, 0.19), smoothstep(0.5, 0.78, flake) * smoothstep(0.3, 0.9, faces.y) * open.x * 0.55);
    scale *= 0.25 + 0.75 * hole;
    diffuseColor.rgb = mix(diffuseColor.rgb, scale, smoothstep(1.0 - uBurnt, 1.25 - uBurnt, broad * 0.7 + 0.3) );
  }
  diffuseColor.rgb *= (0.4 + 0.75 * open.x) * (0.78 + 0.26 * open.y);
}`);
  };
  return { material, burnt };
}

/* ---- Solids in the vehicle frame ---- */

/* An upright box between two alongs, two acrosses and two heights. */
function box(k, paint, along, across, up, turn) {
  k.box([across[1] - across[0], up[1] - up[0], along[1] - along[0]], paint, {
    at: [-(across[0] + across[1]) / 2, (up[0] + up[1]) / 2, -(along[0] + along[1]) / 2], turn,
  });
}

/* The same on both sides of the centre line; across is of the left one. */
function pair(k, paint, along, across, up) {
  box(k, paint, along, across, up);
  box(k, paint, along, [-across[1], -across[0]], up);
}

/* A side profile, [[along, up], ...], extruded across the vehicle: sloped
 * noses, cabs, track runs. */
function profile(k, paint, points, across) {
  const shape = new THREE.Shape(points.map(([a, u]) => new THREE.Vector2(a, u)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: across[1] - across[0], bevelEnabled: false });
  /* Extruded along +z from 0; a quarter turn about y sends the profile's
   * along to -z and the extrusion to +x. */
  g.translate(0, 0, -across[1]);
  g.rotateY(Math.PI / 2);
  k.add(g, paint);
}

/* A cross-section, [[across, up], ...], extruded along the vehicle. Only
 * for sections that are the same left and right. */
function section(k, paint, points, along) {
  const shape = new THREE.Shape(points.map(([c, u]) => new THREE.Vector2(c, u)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: along[1] - along[0], bevelEnabled: false });
  g.translate(0, 0, -along[1]);
  k.add(g, paint);
}

/* A rod between two points [along, across, up]. */
const place = ([a, c, u]) => [-c, u, -a];
function rod(k, paint, from, to, radius, sides = 6, end) {
  k.tube(place(from), place(to), radius, paint, { sides, end });
}

/* A standing drum or cone, optionally stretched along the vehicle. */
function drum(k, paint, top, bottom, up, along, across = 0, sides = 12, stretch = 1) {
  k.add(new THREE.CylinderGeometry(top, bottom, up[1] - up[0], sides), paint, {
    at: [-across, (up[0] + up[1]) / 2, -along], scale: [1, 1, stretch],
  });
}

/* A road wheel: tyre with lugs, dished rim, hub. A burnt one has no tyre. */
/* up: its axle, from the k's own zero. */
function wheel(k, along, across, radius, width, wrecked, up = radius) {
  const out = Math.sign(across);
  const a = [along, across - out * width, up];
  const b = [along, across, up];
  if (!wrecked) {
    rod(k, RUBBER, a, b, radius * 0.97, 20);
    for (let i = 0; i < 18; i += 1) {
      const t = (i / 18) * Math.PI * 2;
      k.box([width * 1.01, 0.05, 0.055], RUBBER, { at: [-(across - (out * width) / 2), up + Math.sin(t) * radius * 0.965, -(along + Math.cos(t) * radius * 0.965)], turn: [t, 0, 0] });
    }
  }
  const rim = wrecked ? BARE : METAL;
  rod(k, rim, a, [along, across + out * 0.01, up], radius * 0.56, 16);
  rod(k, wrecked ? BARE : PAINT_DARK, [along, across, up], [along, across + out * 0.035, up], radius * 0.4, 12, radius * 0.26);
  /* The wheel nuts: what tells that it turns. */
  for (let i = 0; i < 6; i += 1) {
    const t = (i / 6) * Math.PI * 2;
    k.box([0.04, radius * 0.08, radius * 0.08], wrecked ? BARE : 0x83867c, { at: [-(across + out * 0.02), up + Math.sin(t) * radius * 0.47, -(along + Math.cos(t) * radius * 0.47)], turn: [t, 0, 0] });
  }
}

/* ---- Ural-4320: a long square bonnet, a flat-faced cab, an open bed ---- */

function truck(k, v, wrecked, wheels) {
  const lay = VEHICLE_LAYOUT.truck;
  const nose = v.length / 2;
  const tail = -v.length / 2;
  const half = v.width / 2;
  const cabFront = nose - 0.85;

  pair(k, METAL, [tail + 0.1, nose - 0.2], [0.32, 0.45], [0.78, 1.0]);
  for (const a of [nose - 1.05, tail + 2.45, tail + 1.05]) {
    rod(k, METAL, [a, -half + 0.4, 0.58], [a, half - 0.4, 0.58], 0.09, 8);
    const w = createKit();
    for (const s of [1, -1]) wheel(w, 0, s * (half - 0.03), 0.6, 0.4, wrecked, 0);
    wheels.push({ kit: w, along: a, radius: 0.6 });
  }
  /* Bonnet, tapering; flat wings that stand out from it; the grille. */
  profile(k, PAINT, [[cabFront, 1.0], [nose - 0.08, 1.0], [nose - 0.02, 1.72], [cabFront, 1.86]], [-0.55, 0.55]);
  pair(k, PAINT, [cabFront - 0.1, nose - 0.05], [0.6, half - 0.02], [1.3, 1.36]);
  pair(k, PAINT, [nose - 0.12, nose - 0.05], [0.55, half - 0.05], [1.02, 1.34]);
  for (let i = -4; i <= 4; i += 1) box(k, DARK, [nose - 0.03, nose], [i * 0.11 - 0.035, i * 0.11 + 0.035], [1.1, 1.64]);
  for (const s of [1, -1]) rod(k, LAMP, [nose - 0.08, s * 0.85, 1.18], [nose - 0.01, s * 0.85, 1.18], 0.095, 12);
  box(k, METAL, [nose - 0.12, nose], [-half, half], [0.62, 0.92]);
  /* Cab: two flat panes either side of a post, a flat roof. */
  profile(k, PAINT, [[lay.cabRear - 0.15, 1.0], [cabFront, 1.0], [cabFront, 1.95], [lay.cabRear - 0.15, 1.95]], [-half + 0.12, half - 0.12]);
  profile(k, wrecked ? DARK : GLASS, [[lay.cabRear - 0.1, 1.95], [cabFront - 0.02, 1.95], [cabFront - 0.17, lay.cabTop - 0.12], [lay.cabRear - 0.1, lay.cabTop - 0.12]], [-half + 0.17, half - 0.17]);
  box(k, PAINT, [lay.cabRear - 0.15, cabFront - 0.12], [-half + 0.12, half - 0.12], [lay.cabTop - 0.13, lay.cabTop]);
  for (const c of [-half + 0.15, 0, half - 0.15]) rod(k, PAINT, [cabFront, c, 1.93], [cabFront - 0.16, c, lay.cabTop - 0.08], 0.04, 4);
  for (const s of [1, -1]) {
    rod(k, PAINT, [cabFront - 0.72, s * (half - 0.15), 1.93], [cabFront - 0.72, s * (half - 0.15), lay.cabTop - 0.08], 0.05, 4);
    rod(k, METAL, [cabFront + 0.02, s * (half - 0.1), 2.5], [cabFront + 0.2, s * (half + 0.02), 2.35], 0.014, 4);
    box(k, METAL, [cabFront + 0.18, cabFront + 0.21], s > 0 ? [half - 0.08, half + 0.08] : [-half - 0.08, -half + 0.08], [2.1, 2.4]);
  }
  rod(k, METAL, [lay.cabRear - 0.35, -half + 0.2, 1.1], [lay.cabRear - 0.35, -half + 0.2, lay.cabTop], 0.05, 8);
  if (!v.bare) rod(k, RUBBER, [lay.cabRear - 0.55, 0.35, 1.75], [lay.cabRear - 0.3, 0.35, 1.75], 0.55, 16);
  rod(k, METAL, [-0.4, half - 0.36, 0.95], [0.9, half - 0.36, 0.95], 0.29, 12);
  box(k, METAL, [-0.4, 0.8], [-half + 0.08, -half + 0.6], [0.68, 1.1]);

  /* Bed: drop sides with ribs and a rail over them, and two benches. The
   * canvas and its hoops were needed elsewhere. */
  const bedFront = lay.cabRear - 0.65;
  box(k, METAL, [tail, bedFront], [-half + 0.02, half - 0.02], [1.14, lay.bedFloor]);
  pair(k, PAINT, [tail, bedFront], [half - 0.06, half], [lay.bedFloor, 1.95]);
  box(k, PAINT, [bedFront - 0.06, bedFront], [-half, half], [lay.bedFloor, 1.95]);
  box(k, PAINT, [tail, tail + 0.06], [-half, half], [lay.bedFloor, 1.95]);
  for (let i = 0; i <= 6; i += 1) {
    const a = tail + 0.1 + (i * (bedFront - tail - 0.2)) / 6;
    pair(k, PAINT_DARK, [a - 0.03, a + 0.03], [half, half + 0.02], [lay.bedFloor, 1.95]);
  }
  for (const s of [1, -1]) {
    const c = s * (half - 0.03);
    rod(k, wrecked ? BARE : WOOD, [tail + 0.03, c, 2.14], [bedFront - 0.03, c, 2.14], 0.035, 4);
    for (const a of [tail + 0.05, (tail + bedFront) / 2, bedFront - 0.05]) rod(k, PAINT_DARK, [a, c, 1.9], [a, c, 2.16], 0.025, 4);
    /* The fire takes the boards and leaves the brackets. */
    const seat = [lay.benchAcross - 0.17, lay.benchAcross + 0.2];
    if (!wrecked) for (const d of [0, 0.19]) pair(k, WOOD, [tail + 0.12, bedFront - 0.12], [seat[0] + d, seat[0] + d + 0.17], [lay.benchUp - 0.07, lay.benchUp - 0.03]);
    for (let n = 0; n < 5; n += 1) {
      const a = tail + 0.25 + (n * (bedFront - tail - 0.5)) / 4;
      rod(k, METAL, [a, s * (seat[0] + 0.05), lay.bedFloor], [a, s * (seat[0] + 0.05), lay.benchUp - 0.07], 0.02, 4);
    }
  }
  if (!wrecked) {
    /* One flask between the eighteen of them, on a crate. */
    box(k, WOOD, [bedFront - 0.55, bedFront - 0.12], [-0.22, 0.22], [lay.bedFloor, lay.bedFloor + 0.3]);
    if (v.bare) return;
    rod(k, 0x7c2a24, [bedFront - 0.3, 0.06, lay.bedFloor + 0.3], [bedFront - 0.3, 0.06, lay.bedFloor + 0.58], 0.05, 10);
    rod(k, LAMP, [bedFront - 0.3, 0.06, lay.bedFloor + 0.58], [bedFront - 0.3, 0.06, lay.bedFloor + 0.65], 0.04, 10);
  }
}

/* ---- BTR-82A: a boat on eight wheels, a small turret with a long gun ---- */

function apc(k, v, wrecked, turret) {
  const lay = VEHICLE_LAYOUT.apc;
  const nose = v.length / 2;
  const tail = -v.length / 2;
  const half = v.width / 2;

  for (const a of [2.6, 1.2, -0.85, -2.2]) for (const s of [1, -1]) wheel(k, a, s * (half - 0.03), 0.57, 0.36, wrecked);
  /* Belly, the belt over the wheels, the sloping top. */
  profile(k, PAINT, [[tail + 0.25, v.clearance], [nose - 1.0, v.clearance], [nose - 0.1, 1.1], [tail, lay.wheelTop]], [-half + 0.5, half - 0.5]);
  section(k, PAINT, [[-half, 1.18], [-half + 0.1, 1.1], [half - 0.1, 1.1], [half, 1.18], [half - 0.02, 1.4], [half - 0.42, lay.deck], [-half + 0.42, lay.deck], [-half + 0.02, 1.4]], [tail + 0.35, 2.35]);
  profile(k, PAINT, [[2.35, 1.1], [nose - 0.12, 1.1], [nose, 1.32], [nose - 0.12, 1.46], [2.35, lay.deck]], [-half + 0.42, half - 0.42]);
  /* The cheeks, narrowing to the bow. */
  for (const s of [1, -1]) {
    profile(k, PAINT, [[2.35, 1.1], [nose - 0.35, 1.12], [nose - 0.45, 1.4], [2.35, 1.72]], s > 0 ? [half - 0.44, half - 0.1] : [-half + 0.1, -half + 0.44]);
  }
  profile(k, PAINT, [[tail, 1.15], [tail + 0.36, 1.1], [tail + 0.36, lay.deck - 0.04], [tail + 0.1, 1.7]], [-half + 0.35, half - 0.35]);
  /* Wheel arches as dark gaps, the trim vane folded on the bow. */
  for (const a of [2.6, 1.2, -0.85, -2.2]) pair(k, DARK, [a - 0.62, a + 0.62], [half - 0.55, half - 0.42], [0.6, 1.1]);
  box(k, PAINT_DARK, [nose - 1.02, nose - 0.16], [-1.0, 1.0], [1.62, 1.66], [-0.36, 0, 0]);
  /* Two windscreens with their shutters up, hatches, periscopes. */
  for (const s of [1, -1]) {
    const c = s * 0.48;
    box(k, wrecked ? DARK : GLASS, [2.38, 2.42], [c - 0.27, c + 0.27], [1.72, 1.93]);
    box(k, PAINT_DARK, [2.36, 2.72], [c - 0.29, c + 0.29], [1.96, 1.99], [0.35, 0, 0]);
    drum(k, PAINT_DARK, 0.27, 0.29, [lay.deck, lay.deck + 0.05], 2.02, c, 14);
    for (const d of [-0.18, 0.18]) box(k, DARK, [2.22, 2.3], [c + d - 0.06, c + d + 0.06], [lay.deck, lay.deck + 0.1]);
    rod(k, LAMP, [nose - 0.62, s * 0.95, 1.58], [nose - 0.52, s * 0.95, 1.56], 0.085, 10);
    rod(k, METAL, [nose - 0.7, s * 0.95, 1.66], [nose - 0.45, s * 0.95, 1.66], 0.012, 4);
    /* The side door between the middle wheels, and firing ports. */
    box(k, PAINT_DARK, [-0.12, 0.52], s > 0 ? [half - 0.32, half - 0.18] : [-half + 0.18, -half + 0.32], [1.22, 1.78]);
    for (const a of [-1.0, -0.5, 1.0]) drum(k, METAL, 0.05, 0.07, [1.6, 1.68], a, s * (half - 0.24), 8);
    /* Exhausts along the tail. */
    rod(k, BARE, [tail + 0.2, s * (half - 0.32), 1.72], [tail + 1.5, s * (half - 0.32), 1.72], 0.13, 10);
    rod(k, METAL, [tail + 0.35, s * (half - 0.2), 1.45], [2.1, s * (half - 0.05), 1.45], 0.014, 4);
  }
  for (const a of [-0.35, -1.15]) pair(k, PAINT_DARK, [a - 0.32, a + 0.32], [0.18, 0.78], [lay.deck, lay.deck + 0.05]);
  box(k, METAL, [tail + 0.55, lay.engineFront - 0.1], [-0.72, 0.72], [lay.deck, lay.deck + 0.05]);
  for (let i = 0; i < 7; i += 1) box(k, DARK, [tail + 0.68 + i * 0.2, tail + 0.75 + i * 0.2], [-0.64, 0.64], [lay.deck + 0.05, lay.deck + 0.07]);

  /* Turret: a shallow cone, the 30 mm in a slab beside its sight. */
  const t = turret;
  const top = v.clearance + v.height - lay.deck;
  drum(t, PAINT, lay.turretRadius * 0.7, lay.turretRadius, [0, top - 0.08], 0, 0, 14);
  drum(t, PAINT, lay.turretRadius * 0.45, lay.turretRadius * 0.7, [top - 0.08, top], 0, 0, 14);
  box(t, PAINT, [0.2, 0.85], [-0.16, 0.2], [0.1, 0.38]);
  box(t, METAL, [0.1, 0.5], [0.3, 0.55], [0.22, 0.5]);
  rod(t, METAL, [0.8, 0.02, 0.26], [2.75, 0.02, 0.3], 0.038, 8);
  rod(t, METAL, [2.7, 0.02, 0.3], [2.95, 0.02, 0.305], 0.055, 8);
  rod(t, METAL, [0.8, -0.1, 0.2], [1.4, -0.1, 0.21], 0.02, 6);
  for (const s of [1, -1]) for (let i = 0; i < 3; i += 1) rod(t, METAL, [-0.2 - i * 0.14, s * 0.62, 0.2], [-0.05 - i * 0.14, s * 0.78, 0.32], 0.045, 6);
}

/* ---- T-72B3 ---- */

function tank(k, v, wrecked, turret) {
  const lay = VEHICLE_LAYOUT.tank;
  const nose = v.length / 2;
  const tail = -v.length / 2;
  const half = v.width / 2;

  /* Track runs with their links, six big road wheels a side. */
  const run = [[tail + 0.05, 0.72], [tail + 0.5, 0.03], [nose - 0.75, 0.03], [nose - 0.08, 0.66], [nose - 0.2, 0.98], [tail + 0.2, 1.0]];
  for (const s of [1, -1]) {
    if (!(wrecked && s > 0)) {
      profile(k, 0x24231f, run, s > 0 ? [half - 0.62, half - 0.04] : [-half + 0.04, -half + 0.62]);
      for (let a = tail + 0.5; a < nose - 0.75; a += 0.17) box(k, METAL, [a, a + 0.09], s > 0 ? [half - 0.64, half - 0.02] : [-half + 0.02, -half + 0.64], [0, 0.06]);
      for (let i = 0; i < 5; i += 1) {
        const f = i / 5;
        box(k, METAL, [nose - 0.75 + f * 0.67, nose - 0.66 + f * 0.67], s > 0 ? [half - 0.64, half - 0.02] : [-half + 0.02, -half + 0.64], [f * 0.63, f * 0.63 + 0.08]);
      }
    }
    for (let i = 0; i < 6; i += 1) {
      const a = tail + 1.05 + i * 0.86;
      rod(k, RUBBER, [a, s * (half - 0.5), 0.42], [a, s * (half - 0.015), 0.42], 0.37, 18);
      rod(k, PAINT_DARK, [a, s * (half - 0.05), 0.42], [a, s * half, 0.42], 0.29, 14, 0.2);
    }
    rod(k, PAINT_DARK, [nose - 0.45, s * (half - 0.05), 0.68], [nose - 0.45, s * half, 0.68], 0.25, 12);
    /* Fenders and skirts: armour boxes forward, slats by the engine. */
    const edge = s > 0 ? [half - 0.7, half] : [-half, -half + 0.7];
    box(k, PAINT, [tail + 0.05, nose - 0.3], edge, [1.02, 1.1]);
    const skirt = s > 0 ? [half - 0.05, half] : [-half, -half + 0.05];
    box(k, RUBBER, [tail + 1.5, nose - 0.55], skirt, [0.62, 1.04]);
    for (let i = 0; i < 6; i += 1) {
      const a = nose - 1.1 - i * 0.62;
      if (wrecked && i % 3 === 1) continue;
      box(k, PAINT, [a, a + 0.57], s > 0 ? [half - 0.09, half + 0.0] : [-half - 0.0, -half + 0.09], [0.66, 1.03]);
    }
    for (let i = 0; i < 4; i += 1) box(k, METAL, [tail + 0.15, tail + 1.4], skirt, [0.66 + i * 0.1, 0.69 + i * 0.1]);
    /* Stowage bins and flat fuel tanks on the fenders. */
    box(k, PAINT, [tail + 0.5, tail + 1.5], s > 0 ? [half - 0.68, half - 0.08] : [-half + 0.08, -half + 0.68], [1.1, 1.36]);
    box(k, PAINT_DARK, [-0.4, 1.3], s > 0 ? [half - 0.62, half - 0.1] : [-half + 0.1, -half + 0.62], [1.1, 1.32]);
  }

  /* Hull: undercut bow, long glacis paved with armour bricks, engine deck. */
  profile(k, PAINT, [[tail + 0.1, 0.55], [tail + 0.35, v.clearance], [nose - 0.8, v.clearance], [nose, 0.86], [nose - 1.55, lay.deck], [tail, lay.deck], [tail, 1.0]], [-half + 0.62, half - 0.62]);
  const slope = Math.atan2(lay.deck - 0.86, 1.55);
  for (let r = 0; r < 3; r += 1) {
    for (let c = -3; c < 3; c += 1) {
      if (wrecked && (r * 7 + c) % 4 === 0) continue;
      const a = nose - 0.42 - r * 0.38;
      const u = 0.86 + (nose - a) * Math.tan(slope) + 0.035;
      k.box([0.33, 0.07, 0.34], (r + c) % 2 ? PAINT : PAINT_DARK, { at: [(c + 0.5) * 0.36, u, -a], turn: [-slope, 0, 0] });
    }
  }
  for (const s of [1, -1]) {
    rod(k, LAMP, [nose - 0.38, s * 0.98, 1.08], [nose - 0.28, s * 0.98, 1.06], 0.08, 10);
    rod(k, METAL, [nose + 0.0, s * 0.7, 0.8], [nose + 0.06, s * 0.7, 0.72], 0.05, 6);
  }
  drum(k, PAINT_DARK, 0.26, 0.28, [lay.deck, lay.deck + 0.05], 1.72, 0, 12);
  box(k, METAL, [tail + 0.75, lay.engineFront - 0.1], [-1.0, 1.0], [lay.deck, lay.deck + 0.05]);
  for (let i = 0; i < 6; i += 1) box(k, DARK, [tail + 0.85 + i * 0.17, tail + 0.92 + i * 0.17], [-0.9, 0.9], [lay.deck + 0.05, lay.deck + 0.07]);
  for (const s of [1, -1]) rod(k, PAINT, [tail + 0.1, s * 0.08, lay.deck + 0.22], [tail + 0.1, s * 1.08, lay.deck + 0.22], 0.27, 14);
  rod(k, WOOD, [tail + 0.02, -1.35, 0.95], [tail + 0.02, 1.35, 0.95], 0.11, 8);
  box(k, BARE, [tail + 1.2, tail + 1.95], s1(half), [0.78, 0.98]);

  /* Turret, about its own ring. */
  const t = turret;
  const top = v.clearance + v.height - lay.deck;
  const hl = lay.turretHalfLength;
  const hw = lay.turretHalfWidth;
  t.loft([
    { y: 0, w: hw * 0.93, d: hl * 0.84, z: -0.05, sq: 2.3 },
    { y: 0.2, w: hw * 0.97, d: hl * 0.87, z: -0.05, sq: 2.3 },
    { y: 0.42, w: hw * 0.86, d: hl * 0.76, z: 0.02, sq: 2.2 },
    { y: top - 0.24, w: hw * 0.62, d: hl * 0.56, z: 0.06, sq: 2.1 },
    { y: top - 0.2, w: hw * 0.35, d: hl * 0.32, z: 0.06 },
  ], PAINT, { sides: 26 });
  /* The wedge of armour bricks either side of the gun. */
  for (const s of [1, -1]) {
    for (let i = 0; i < 4; i += 1) {
      if (wrecked && i === 2 && s > 0) continue;
      const turn = -s * (0.5 + i * 0.13);
      const along = 1.42 - i * 0.27;
      const across = s * (0.4 + i * 0.27);
      t.box([0.36, 0.3, 0.32], i % 2 ? PAINT_DARK : PAINT, { at: [-across, 0.26, -along], turn: [0.16, -turn, 0] });
      t.box([0.33, 0.07, 0.36], PAINT, { at: [-across * 0.86, 0.46, -(along - 0.18)], turn: [0.32, -turn, 0] });
    }
    for (let i = 0; i < 4; i += 1) rod(t, METAL, [0.35 - i * 0.16, s * (hw * 0.86), 0.36], [0.55 - i * 0.16, s * (hw * 1.0), 0.5], 0.045, 7);
  }
  /* Bins and rolled kit round the back, hatches, the machine gun, sights. */
  t.box([1.7, 0.34, 0.42], PAINT, { at: [0, 0.3, hl * 0.93] });
  for (const s of [1, -1]) t.box([0.36, 0.3, 0.9], PAINT_DARK, { at: [s * hw * 0.9, 0.28, 0.7], turn: [0, s * 0.3, 0] });
  rod(t, CANVAS, [-hl - 0.18, -0.6, 0.52], [-hl - 0.18, 0.5, 0.52], 0.12, 9);
  drum(t, PAINT, 0.3, 0.34, [top - 0.24, top - 0.02], -0.22, 0.5, 14);
  drum(t, PAINT_DARK, 0.26, 0.27, [top - 0.22, top - 0.13], -0.18, -0.48, 14);
  box(t, METAL, [0.2, 0.62], [0.3, 0.62], [top - 0.26, top]);
  rod(t, METAL, [-0.35, 0.5, top + 0.12], [0.85, 0.5, top + 0.2], 0.028, 6);
  box(t, METAL, [-0.55, -0.05], [0.44, 0.56], [top + 0.05, top + 0.18]);
  /* Gun: mantlet, sleeved barrel, fume extractor. Reaches past the box. */
  const up = 0.36;
  box(t, CANVAS, [1.05, 1.45], [-0.24, 0.24], [up - 0.2, up + 0.18]);
  rod(t, PAINT, [1.3, 0, up], [3.3, 0, up], 0.105, 12);
  rod(t, PAINT, [3.3, 0, up], [3.95, 0, up], 0.145, 12);
  rod(t, PAINT, [3.95, 0, up], [6.0, 0, up], 0.09, 12, 0.082);
  for (const a of [1.9, 2.6, 4.6, 5.3]) rod(t, METAL, [a, 0, up], [a + 0.04, 0, up], 0.115, 12);
  rod(t, METAL, [5.98, 0, up], [6.02, 0, up], 0.1, 12);
  rod(t, METAL, [-1.2, -0.8, 0.45], [-1.5, -0.95, 2.35], 0.009, 4);
  cage(t, top, wrecked);
}

const s1 = (half) => [-half + 0.1, -half + 0.6];

/* The cage welded over the turret against drones: posts, a sagging roof of
 * bars, a sheet of tin somebody found, chain hanging from the back. */
function cage(t, top, wrecked) {
  const h = top + 0.78;
  const front = 1.25;
  const back = -1.75;
  const side = 1.42;
  const rust = 0x5a4334;
  const sag = (a, c) => h - 0.09 * Math.cos((a / 1.6) * 1.2) * Math.cos((c / side) * 1.4) - (wrecked && a > 0 && c > 0 ? 0.5 * (a / front) * (c / side) : 0);
  for (const [a, c] of [[front, side], [front, -side], [back, side], [back, -side], [-0.25, side], [-0.25, -side]]) {
    rod(t, rust, [a * 0.72, c * 0.74, 0.2], [a, c, sag(a, c)], 0.03, 5);
  }
  const bars = 9;
  for (let i = 0; i <= bars; i += 1) {
    const a = back + ((front - back) * i) / bars;
    for (let j = 0; j < 4; j += 1) {
      const c0 = -side + (j * side) / 2;
      const c1 = c0 + side / 2;
      rod(t, i % 3 ? METAL : rust, [a, c0, sag(a, c0)], [a, c1, sag(a, c1)], i % 9 ? 0.013 : 0.03, 4);
    }
  }
  for (let j = 0; j <= 8; j += 1) {
    const c = -side + (j * side) / 4;
    for (let i = 0; i < 3; i += 1) {
      const a0 = back + ((front - back) * i) / 3;
      const a1 = back + ((front - back) * (i + 1)) / 3;
      rod(t, j % 4 ? METAL : rust, [a0, c, sag(a0, c)], [a1, c, sag(a1, c)], j % 8 ? 0.013 : 0.03, 4);
    }
  }
  t.box([1.15, 0.015, 1.3], 0x64574b, { at: [0.35, h - 0.035, 0.55], turn: [0.03, 0.12, 0.05] });
  t.box([0.8, 0.015, 0.85], CANVAS, { at: [-0.75, h - 0.03, -0.35], turn: [-0.03, -0.2, -0.04] });
  for (let i = 0; i <= 12; i += 1) {
    const c = -side + (i * side) / 6;
    const l = 0.42 + 0.12 * Math.sin(i * 5.1);
    rod(t, METAL, [back, c, sag(back, c)], [back - 0.04, c, sag(back, c) - l], 0.012, 4);
    if (i % 2 === 0) for (const s of [1, -1]) rod(t, METAL, [back + 0.25 * i, s * side, h - 0.05], [back + 0.25 * i, s * (side + 0.03), h - 0.05 - l], 0.012, 4);
  }
}

/* ---- UAZ-452: a loaf on wheels, hollow in front so that two men fit ---- */

function van(k, v, wrecked) {
  const lay = VEHICLE_LAYOUT.van;
  const nose = v.length / 2;
  const tail = -v.length / 2;
  const half = v.width / 2 - 0.03;
  const roof = v.clearance + v.height;
  const low = 0.52;
  const sill = 1.32;
  const wall = 0.06;

  for (const a of [nose - 0.95, tail + 1.0]) {
    rod(k, METAL, [a, -half + 0.3, 0.38], [a, half - 0.3, 0.38], 0.07, 8);
    for (const s of [1, -1]) wheel(k, a, s * (half - 0.02), 0.39, 0.23, wrecked);
  }
  pair(k, METAL, [tail + 0.2, nose - 0.2], [0.35, 0.45], [0.42, low]);
  /* The loaf: rounded shoulders, closed from the cab back. */
  const shoulder = [[half, low + 0.12], [half, roof - 0.34], [half - 0.07, roof - 0.17], [half - 0.2, roof - 0.06], [half - 0.45, roof - 0.01], [0, roof]];
  const loaf = [[-half + 0.08, low], [half - 0.08, low], ...shoulder, ...shoulder.slice(0, -1).reverse().map(([c, u]) => [-c, u])];
  section(k, LOAF, loaf, [tail + 0.12, lay.cabRear]);
  section(k, LOAF, loaf.map(([c, u]) => [c * 0.95, low + (u - low) * 0.965 + 0.02]), [tail, tail + 0.14]);
  /* The roof goes on over the cab, on thin posts. */
  const lid = [[half, roof - 0.34], ...shoulder.slice(2)];
  const over = [...lid, ...lid.slice(0, -1).reverse().map(([c, u]) => [-c, u]), [-half + wall, roof - 0.34], [-half + 0.2, roof - 0.14], [half - 0.2, roof - 0.14], [half - wall, roof - 0.34]];
  section(k, LOAF, over, [lay.cabRear, nose - 0.24]);
  /* Floor, front, doors to the sill, seats, wheel arches. */
  box(k, METAL, [lay.cabRear, nose - 0.1], [-half + 0.05, half - 0.05], [low, low + 0.08]);
  profile(k, LOAF, [[nose - 0.14, low], [nose - 0.02, low + 0.1], [nose, 0.95], [nose - 0.07, sill], [nose - 0.16, sill], [nose - 0.16, low]], [-half + 0.05, half - 0.05]);
  for (const s of [1, -1]) {
    const door = s > 0 ? [half - wall, half] : [-half, -half + wall];
    box(k, LOAF, [lay.cabRear, nose - 0.1], door, [low + 0.1, sill]);
    rod(k, LOAF, [nose - 0.09, s * (half - 0.06), sill - 0.02], [nose - 0.27, s * (half - 0.08), roof - 0.2], 0.045, 6);
    rod(k, LOAF, [lay.cabRear + 0.42, s * (half - 0.03), sill - 0.02], [lay.cabRear + 0.42, s * (half - 0.05), roof - 0.26], 0.03, 5);
    box(k, 0x2e2f2a, [0.95, 1.45], s > 0 ? [0.24, 0.8] : [-0.8, -0.24], [0.62, 0.78]);
    box(k, 0x2e2f2a, [0.8, 0.95], s > 0 ? [0.24, 0.8] : [-0.8, -0.24], [0.75, 1.4]);
    /* Round lamps, small windows in the side, a door's outline, a mirror. */
    rod(k, LAMP, [nose - 0.04, s * 0.62, 0.98], [nose + 0.02, s * 0.62, 0.98], 0.1, 16);
    rod(k, METAL, [nose - 0.04, s * 0.62, 0.98], [nose + 0.008, s * 0.62, 0.98], 0.12, 16);
    for (const a of [-0.1, -0.95, -1.7]) box(k, wrecked ? DARK : GLASS, [a - 0.28, a + 0.28], s > 0 ? [half - 0.01, half + 0.008] : [-half - 0.008, -half + 0.01], [sill + 0.03, roof - 0.4]);
    for (const a of [lay.cabRear, lay.cabRear + 0.9, -0.55, 0.32]) box(k, DARK, [a - 0.008, a + 0.008], s > 0 ? [half - 0.01, half + 0.006] : [-half - 0.006, -half + 0.01], [low + 0.15, sill]);
    for (const a of [nose - 0.95, tail + 1.0]) rod(k, DARK, [a, s * (half - 0.02), 0.44], [a, s * (half + 0.004), 0.44], 0.47, 18);
    rod(k, METAL, [nose - 0.14, s * half, 1.45], [nose + 0.0, s * (half + 0.12), 1.5], 0.012, 4);
    box(k, METAL, [nose - 0.02, nose + 0.01], s > 0 ? [half + 0.05, half + 0.17] : [-half - 0.17, -half - 0.05], [1.42, 1.62]);
  }
  /* Front: the post between two panes, the oval grille, a bumper. */
  rod(k, LOAF, [nose - 0.08, 0, sill - 0.02], [nose - 0.26, 0, roof - 0.12], 0.03, 5);
  box(k, LOAF, [nose - 0.27, nose - 0.22], [-half + 0.08, half - 0.08], [roof - 0.3, roof - 0.13]);
  for (let i = -3; i <= 3; i += 1) box(k, DARK, [nose - 0.02, nose + 0.008], [i * 0.1 - 0.03, i * 0.1 + 0.03], [0.78, 0.95]);
  box(k, METAL, [nose - 0.02, nose + 0.05], [-half + 0.05, half - 0.05], [0.46, 0.58]);
  box(k, METAL, [tail - 0.03, tail + 0.03], [-half + 0.1, half - 0.1], [0.46, 0.56]);
  /* Dashboard and wheel; the engine box between the seats. */
  box(k, 0x23251f, [nose - 0.38, nose - 0.16], [-half + 0.08, half - 0.08], [sill - 0.22, sill - 0.04]);
  box(k, 0x34362e, [0.8, nose - 0.4], [-0.22, 0.22], [low, 0.98]);
  k.add(new THREE.TorusGeometry(0.2, 0.014, 6, 20), DARK, { at: [-0.5, 1.28, -(nose - 0.5)], turn: [-0.9, 0, 0] });
  /* A roof rack with what they own on it. */
  for (const s of [1, -1]) rod(k, METAL, [tail + 0.5, s * 0.62, roof + 0.06], [0.6, s * 0.62, roof + 0.06], 0.016, 4);
  for (const a of [tail + 0.5, -0.6, 0.6]) rod(k, METAL, [a, -0.62, roof + 0.06], [a, 0.62, roof + 0.06], 0.016, 4);
  if (!wrecked) {
    rod(k, CANVAS, [-1.5, -0.3, roof + 0.17], [-0.6, -0.34, roof + 0.17], 0.12, 9);
    box(k, WOOD, [-1.5, -0.9], [0.08, 0.5], [roof + 0.07, roof + 0.3]);
  }
}

/* ---- The motorcycle: a cheap enduro, box and jerry can on the back ---- */

function moto(k, v, wrecked, wheels) {
  const R = 0.33;
  const front = 0.7;
  const rear = -0.7;
  const red = 0x6e2a22;
  for (const a of [front, rear]) {
    const w = createKit();
    const tyre = new THREE.TorusGeometry(R - 0.055, wrecked ? 0.018 : 0.055, 8, 26);
    tyre.rotateY(Math.PI / 2);
    w.add(tyre, wrecked ? BARE : RUBBER);
    if (!wrecked) for (let i = 0; i < 20; i += 1) {
      const t = (i / 20) * Math.PI * 2;
      w.box([0.085, 0.03, 0.035], RUBBER, { at: [0, Math.sin(t) * (R - 0.008), Math.cos(t) * (R - 0.008)], turn: [-t, 0, 0] });
    }
    const rim = new THREE.TorusGeometry(R - 0.1, 0.014, 6, 24);
    rim.rotateY(Math.PI / 2);
    w.add(rim, METAL);
    for (let i = 0; i < 9; i += 1) {
      const t = (i / 9) * Math.PI;
      const [y, z] = [Math.sin(t) * (R - 0.1), Math.cos(t) * (R - 0.1)];
      w.tube([0.02, y, z], [-0.02, -y, -z], 0.004, 0x7b7d7a, { sides: 3 });
    }
    w.tube([-0.07, 0, 0], [0.07, 0, 0], 0.035, METAL, { sides: 8 });
    wheels.push({ kit: w, along: a, radius: R });
  }
  /* Forks, bars with their brush guards, lamp, high front mudguard. */
  for (const s of [1, -1]) {
    rod(k, METAL, [front, s * 0.085, R], [0.36, s * 0.085, 0.98], 0.022, 7);
    rod(k, METAL, [rear, s * 0.09, R], [-0.12, s * 0.09, 0.42], 0.026, 6);
    rod(k, METAL, [rear + 0.12, s * 0.12, 0.42], [-0.42, s * 0.13, 0.76], 0.022, 6);
    rod(k, DARK, [0.36, s * 0.05, 0.98], [0.32, s * 0.24, 1.03], 0.013, 6);
    rod(k, DARK, [0.32, s * 0.24, 1.03], [0.27, s * 0.4, 1.02], 0.02, 6);
    rod(k, METAL, [0.33, s * 0.3, 1.04], [0.3, s * 0.34, 1.2], 0.006, 4);
    box(k, DARK, [0.26, 0.32], s > 0 ? [0.29, 0.41] : [-0.41, -0.29], [1.17, 1.24]);
    /* Foot pegs, the passenger's behind. */
    rod(k, METAL, [0.02, s * 0.05, 0.36], [0.02, s * 0.27, 0.36], 0.013, 5);
    rod(k, METAL, [-0.4, s * 0.05, 0.45], [-0.42, s * 0.29, 0.45], 0.013, 5);
  }
  rod(k, LAMP, [0.47, 0, 0.93], [0.53, 0, 0.93], 0.075, 12);
  rod(k, DARK, [0.38, 0, 0.94], [0.48, 0, 0.93], 0.06, 10, 0.08);
  profile(k, wrecked ? BARE : red, [[0.4, 0.76], [0.7, 0.78], [0.98, 0.62], [0.99, 0.64], [0.72, 0.81], [0.4, 0.8]], [-0.065, 0.065]);
  /* Frame, engine with its fins, tank, one long seat, tail. */
  rod(k, METAL, [0.34, 0, 0.92], [0.18, 0, 0.36], 0.026, 6);
  rod(k, METAL, [0.34, 0, 0.88], [-0.75, 0, 0.72], 0.028, 6);
  rod(k, METAL, [0.18, 0, 0.3], [-0.2, 0, 0.3], 0.028, 6);
  rod(k, METAL, [-0.2, 0, 0.3], [-0.24, 0, 0.78], 0.028, 6);
  box(k, 0x4b4d49, [-0.18, 0.16], [-0.12, 0.12], [0.28, 0.5]);
  for (let i = 0; i < 5; i += 1) box(k, 0x3a3c38, [-0.02, 0.16], [-0.1, 0.1], [0.5 + i * 0.036, 0.52 + i * 0.036]);
  rod(k, METAL, [-0.08, 0.1, 0.36], [-0.08, 0.15, 0.36], 0.1, 12);
  k.loft([
    { y: 0.7, w: 0.09, d: 0.2, z: -0.14, sq: 2.6 }, { y: 0.78, w: 0.13, d: 0.23, z: -0.14, sq: 2.6 },
    { y: 0.88, w: 0.12, d: 0.2, z: -0.15, sq: 2.5 }, { y: 0.92, w: 0.07, d: 0.12, z: -0.16 },
  ], wrecked ? BARE : red, { sides: 16 });
  if (!wrecked) profile(k, 0x17181a, [[0.04, 0.74], [0.04, 0.84], [-0.1, 0.8], [-0.38, 0.8], [-0.46, 0.85], [-0.86, 0.87], [-0.86, 0.79], [-0.3, 0.7]], [-0.13, 0.13]);
  profile(k, wrecked ? BARE : red, [[-0.55, 0.7], [-0.88, 0.76], [-1.02, 0.72], [-1.03, 0.69], [-0.86, 0.72], [-0.55, 0.66]], [-0.09, 0.09]);
  rod(k, BARE, [0.16, -0.08, 0.5], [0.2, -0.14, 0.32], 0.022, 6);
  rod(k, BARE, [0.2, -0.14, 0.32], [-0.3, -0.15, 0.4], 0.024, 6);
  rod(k, METAL, [-0.3, -0.16, 0.42], [-0.88, -0.18, 0.62], 0.042, 9);
  /* Everything they own, tied on. */
  if (!wrecked) {
    box(k, 0x3f4631, [-1.02, -0.84], [-0.2, 0.2], [0.88, 1.12]);
    box(k, CANVAS, [-0.78, -0.45], [0.16, 0.3], [0.45, 0.76]);
    rod(k, CANVAS, [-0.93, -0.28, 1.17], [-0.93, 0.28, 1.17], 0.07, 8);
  }
}

const BUILDERS = { truck, apc, tank, van, moto, oldtank: buildOldTank };

/* Mud, snow and shade go by the place on the whole vehicle, so a part says
 * where its own origin is. No snow stays on what turns: still 0. */
function placed(g, { x, y, z }, still = 1) {
  const own = new Float32Array(g.attributes.position.count * 4);
  for (let i = 0; i < own.length; i += 4) {
    own[i] = x;
    own[i + 1] = y;
    own[i + 2] = z;
    own[i + 3] = still;
  }
  g.setAttribute('aOwn', new THREE.BufferAttribute(own, 4));
  return g;
}

/* Nothing here casts a shadow, and without any a hull is a paper cut-out.
 * So the vehicle is put into a grid of cells, solid or not, with the ground
 * under it; one blur of that says what is close to a surface, a wider one
 * what stands round it, a third grid what has nothing above it, and the
 * material looks them up along the surface's normal. The cage is left out: its bars are far thinner than a cell. */
const REACH = 3;

/* A running mean over 2 r + 1 cells, along x, then y, then z. */
function blurred(cells, [nx, ny, nz], r) {
  let from = cells;
  let stride = 1;
  for (const n of [nx, ny, nz]) {
    const to = new Float32Array(from.length);
    const span = stride * n;
    for (let block = 0; block < from.length; block += span) {
      for (let i = block; i < block + stride; i += 1) {
        let sum = 0;
        for (let j = 0; j < Math.min(r, n); j += 1) sum += from[i + j * stride];
        for (let j = 0; j < n; j += 1) {
          if (j + r < n) sum += from[i + (j + r) * stride];
          if (j > r) sum -= from[i + (j - r - 1) * stride];
          to[i + j * stride] = sum / (2 * r + 1);
        }
      }
    }
    from = to;
    stride = span;
  }
  return from;
}

function shadeOf(meshes, cell) {
  const room = new THREE.Box3();
  const one = new THREE.Box3();
  for (const m of meshes) {
    m.geometry.computeBoundingBox();
    room.union(one.copy(m.geometry.boundingBox).translate(m.position));
  }
  room.expandByScalar(cell * (REACH + 2));
  const size = room.getSize(new THREE.Vector3());
  const n = [size.x, size.y, size.z].map((d) => Math.ceil(d / cell));
  const cells = new Float32Array(n[0] * n[1] * n[2]);
  const ground = Math.max(0, Math.floor(-room.min.y / cell));
  for (let z = 0; z < n[2]; z += 1) cells.fill(1, z * n[0] * n[1], z * n[0] * n[1] + ground * n[0]);
  const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
  for (const m of meshes) {
    const at = m.geometry.attributes.position;
    for (let i = 0; i < at.count; i += 3) {
      a.fromBufferAttribute(at, i).add(m.position).sub(room.min).divideScalar(cell);
      b.fromBufferAttribute(at, i + 1).add(m.position).sub(room.min).divideScalar(cell).sub(a);
      c.fromBufferAttribute(at, i + 2).add(m.position).sub(room.min).divideScalar(cell).sub(a);
      /* Points across the triangle, closer together than cells are wide. */
      const steps = Math.ceil(Math.max(b.length(), c.length(), b.distanceTo(c)) / 0.7) || 1;
      for (let u = 0; u <= steps; u += 1) {
        for (let v = 0; v <= steps - u; v += 1) {
          const f = u / steps;
          const g = v / steps;
          const x = Math.floor(a.x + b.x * f + c.x * g);
          const y = Math.floor(a.y + b.y * f + c.y * g);
          const z = Math.floor(a.z + b.z * f + c.z * g);
          cells[x + n[0] * (y + n[1] * z)] = 1;
        }
      }
    }
  }
  const sky = new Float32Array(cells.length).fill(1);
  for (let i = cells.length - 1; i >= 0; i -= 1) {
    if (Math.floor(i / n[0]) % n[1] < n[1] - 1) sky[i] = sky[i + n[0]] * (1 - cells[i + n[0]]);
  }
  const layers = [blurred(cells, n, 1), blurred(cells, n, REACH), blurred(sky, n, 1)];
  const data = new Uint8Array(cells.length * 4);
  layers.forEach((layer, k) => { for (let i = 0; i < layer.length; i += 1) data[i * 4 + k] = 255 * layer[i]; });
  const map = new THREE.Data3DTexture(data, ...n);
  map.minFilter = THREE.LinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return { map, from: room.min, size: new THREE.Vector3(...n).multiplyScalar(cell), cell };
}

function cast(material, meshes, cell) {
  const shade = material.userData.shade;
  if (!shade) return;
  if (shade.map.value !== OPEN) shade.map.value.dispose();
  const { map, from, size } = shadeOf(meshes, cell);
  shade.map.value = map;
  shade.from.value.copy(from);
  shade.size.value.copy(size);
  shade.cell.value = cell;
}

/* ---- The models made in Blender ---- */

const FILES = { apc: 'btr82a', tank: 't72b3', van: 'uaz452', moto: 'moto' };
/* What a fire takes away, by the first word of the node's name. */
const BURNS = new Set(['tyre', 'glass', 'canvas', 'loose']);
/* The grid the shade is worked out in, metres. */
const CELLS = { apc: 0.09, tank: 0.09, van: 0.07, moto: 0.04, truck: 0.1, oldtank: 0.05 };
/* What turns under a tank, metres to the rim, by the word in its name; any
 * other wheel stands on the road by it. */
const RIMS = { road: 0.39, roller: 0.118, idler: 0.286, sprocket: 0.278 };
/* So many links to a track. */
const LINKS = 78;
const HEAT = { turret: 0.55, cage: 0.2, wheel: 0.5 };

/* Which moving part a node belongs to: 'body', 'turret', 'cage' (it goes
 * where the turret goes, but no engine warms it), 'links' or a wheel by its
 * name. */
function partOf(name) {
  if (name.startsWith('cage')) return name === 'cage_turret' ? 'cage' : name;
  if (name.includes('turret')) return 'turret';
  if (name === 'links') return name;
  const wheel = /^(?:wheel|tyre)_(.+)$/.exec(name);
  return wheel ? `wheel_${wheel[1]}` : 'body';
}

/* Every corner of the two tracks learns the way to the same corner of the
 * link next to its own, the one it moves on to while the tank drives: along
 * the ground that is backwards. materials says where each paint's triangles
 * are; within them the links follow one another, one side after the other.
 * Returns the length of a link. */
function chain(g, materials) {
  const at = g.attributes.position;
  const next = new Float32Array(at.count * 3);
  const { start: first, count: painted } = materials[0];
  const corners = painted / LINKS / 2;
  /* Which way they are numbered: from the link that lies lowest. */
  const middle = (link) => {
    const m = new THREE.Vector3();
    for (let i = 0; i < corners; i += 1) m.add(new THREE.Vector3().fromBufferAttribute(at, first + link * corners + i));
    return m.divideScalar(corners);
  };
  const steps = [0, LINKS].map((side) => {
    let low = 0;
    for (let i = 1; i < LINKS; i += 1) if (middle(side + i).y < middle(side + low).y - 1e-4) low = i;
    return middle(side + ((low + 1) % LINKS)).z > middle(side + low).z ? 1 : LINKS - 1;
  });
  for (const { start, count } of materials) {
    const own = count / LINKS / 2;
    for (let i = 0; i < count; i += 1) {
      const link = Math.floor(i / own);
      const side = link < LINKS ? 0 : 1;
      const to = side * LINKS + ((link - side * LINKS + steps[side]) % LINKS);
      for (let k = 0; k < 3; k += 1) next[(start + i) * 3 + k] = at.array[(start + to * own + (i % own)) * 3 + k] - at.array[(start + i) * 3 + k];
    }
  }
  g.setAttribute('aNext', new THREE.BufferAttribute(next, 3));
  let pitch = 0;
  for (let i = 0; i < LINKS; i += 1) pitch += middle(i).distanceTo(middle((i + 1) % LINKS)) / LINKS;
  return pitch;
}

function fromFile({ nodes }, type, material, wrecked, caged) {
  const parts = new Map();
  for (const [name, { geometry, position }] of Object.entries(nodes)) {
    if (wrecked && BURNS.has(name.split('_')[0])) continue;
    const part = partOf(name);
    if (part === 'cage' && !caged) continue;
    if (!parts.has(part)) parts.set(part, { position, pieces: [] });
    parts.get(part).pieces.push({ geometry });
  }
  const group = new THREE.Group();
  group.userData.wheels = [];
  const meshes = {};
  for (const [part, { position, pieces }] of parts) {
    const mesh = new THREE.Mesh(placed(joinPieces(pieces), position, part.startsWith('wheel') ? 0 : 1), material);
    const heat = HEAT[part.split('_')[0]];
    if (heat !== undefined) mesh.userData.heat = heat;
    mesh.position.copy(position);
    meshes[part] = mesh;
    group.add(mesh);
    if (part.startsWith('wheel')) {
      mesh.userData.radius = RIMS[/^wheel_([a-z]+)\d*$/.exec(part)?.[1]] ?? position.y;
      group.userData.wheels.push(mesh);
    }
    if (part === 'links') group.userData.track = { pitch: chain(mesh.geometry, nodes.links.geometry.userData.materials) };
  }
  if (wrecked && group.userData.wheels.length) {
    group.userData.drop = Math.min(...group.userData.wheels.map((w) => {
      w.geometry.computeBoundingBox();
      return w.position.y + w.geometry.boundingBox.min.y;
    }));
  }
  cast(material, Object.values(meshes).filter((m) => m.userData.heat !== HEAT.cage), CELLS[type]);
  if (meshes.turret) group.userData.turret = meshes.turret;
  if (meshes.cage) {
    meshes.cage.position.set(0, 0, 0);
    meshes.turret.add(meshes.cage);
  }
  return group;
}

/* Mud from below, and what paint does out here. */
const standing = (x, y, z, nx, ny, nz, out) => {
  const mud = Math.max(0, 1 - y / 1.1) * (0.45 + 0.4 * noise3(x * 5, y * 5, z * 5));
  out.multiplyScalar(0.95 + 0.5 * noise3(x * 9, y * 9, z * 9) + 0.2 * ny).lerp(MUD, mud);
};
const charred = (x, y, z, nx, ny, nz, out) => out.setHex(noise3(x * 3, y * 3, z * 3) > 0.6 ? 0x4a3126 : 0x191817).multiplyScalar(0.7 + 0.5 * noise3(x * 12, y * 12, z * 12));

export function tankGeometry({ turret = false, wrecked = false } = {}) {
  const tint = wrecked ? charred : standing;
  const made = model(FILES.tank);
  if (!made) {
    const [body, top] = [createKit(), createKit()];
    tank(body, VEHICLE_TYPES.tank, wrecked, top);
    return joinPieces([{ geometry: (turret ? top : body).build(), tint }]);
  }
  const ring = Object.entries(made.nodes).find(([name]) => partOf(name) === 'turret')[1].position;
  return joinPieces(Object.entries(made.nodes)
    .filter(([name]) => partOf(name) !== 'cage' && (partOf(name) === 'turret') === turret && !(wrecked && BURNS.has(name.split('_')[0])))
    .map(([, { geometry, position }]) => ({ geometry, at: turret ? position.clone().sub(ring).toArray() : position.toArray(), tint })));
}

export function buildVehicleModel(vehicle, material, { wrecked = false, caged = true } = {}) {
  /* Its box is the shed's; the tank in it is as large as any. */
  if (vehicle.type === 'shed') return buildVehicleModel({ ...vehicle, ...VEHICLE_TYPES.tank, type: 'tank' }, material, { wrecked, caged: false });
  const made = model(FILES[vehicle.type]);
  if (made) return fromFile(made, vehicle.type, material, wrecked, caged);
  const group = new THREE.Group();
  const body = createKit();
  const turret = createKit();
  const wheels = [];
  const build = BUILDERS[vehicle.type];
  let links = null;
  if (build === tank || build === apc) build(body, vehicle, wrecked, turret);
  else if (build === buildOldTank) links = build(body, vehicle, wrecked, turret, wheels);
  else if (build === moto || build === truck) build(body, vehicle, wrecked, wheels);
  else if (build) build(body, vehicle, wrecked);
  else box(body, METAL, [-vehicle.length / 2, vehicle.length / 2], [-vehicle.width / 2, vehicle.width / 2], [vehicle.clearance, vehicle.clearance + vehicle.height]);
  group.add(new THREE.Mesh(placed(body.build(), group.position), material));
  if (links) {
    group.add(new THREE.Mesh(placed(links.geometry, group.position), material));
    group.userData.track = { pitch: links.pitch };
  }
  if (!turret.empty) {
    const lay = VEHICLE_LAYOUT[vehicle.type];
    const mesh = new THREE.Mesh(turret.build(), material);
    mesh.position.set(0, lay.deck, -lay.turretAlong);
    placed(mesh.geometry, mesh.position);
    group.add(mesh);
    mesh.userData.heat = 0.55;
    group.userData.turret = mesh;
  }
  group.userData.wheels = wheels.map(({ kit, along, radius }) => {
    const mesh = new THREE.Mesh(kit.build(), material);
    mesh.position.set(0, radius, -along);
    placed(mesh.geometry, mesh.position, 0);
    mesh.userData.radius = radius;
    mesh.userData.heat = 0.5;
    group.add(mesh);
    return mesh;
  });
  cast(material, group.children, CELLS[vehicle.type] ?? 0.1);
  return group;
}
