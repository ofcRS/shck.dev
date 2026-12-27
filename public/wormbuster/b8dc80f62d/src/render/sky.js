/*
 * sky.js: the winter sky and the light that belongs to it, chosen by seed.
 *
 *   pickSky(seed) -> one of SKIES, never the night: that is the sortie's to
 *                       ask for, not the map's
 *   skyFor(seed, light) -> the sky a sortie asks for by name (level.light),
 *                       or else the map's own
 *   lightLevel          { value }, how much light there is beside a white
 *                       day: 1, or a few hundredths at night. One object, so
 *                       that it can be the uniform of every material that is
 *                       drawn without lights and has to go dark by itself
 *   dimUnlit(material) -> the same MeshBasicMaterial, made to do that. A
 *                       ShaderMaterial takes lightLevel among its uniforms
 *   createSky() -> {
 *     dome,               the mesh; it travels with the camera
 *     set(sky),           take a preset's colours
 *     setThermal(on),     a cold sky for the thermal picture (thermal.js)
 *   }
 *
 * Of seven days three are flat white cloud, two are darker lead and two a
 * low yellow evening under a grey lid. The dome meets the ground in exactly the haze
 * colour (`low`), so the land melts into it with no horizon edge; the
 * evening glow starts just above that.
 *
 * The night is cloud too: no moon, no stars, only what the snow gives back.
 * Its numbers are honest linear light, so little of it that the day camera
 * sees next to nothing and the intensifier has something to do.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { createRng } from '../util/rng.js';

/*
 * low, high   the sky at the horizon (also the fog) and overhead
 * glow        colour and strength of the light patch round the sun
 * cloud       how strongly the cloud streaks show
 * light, bounce, fill    the sky-and-ground fill light
 * sun, sunStrength, sunAt   the weak directional light, and where it is
 * level       lightLevel; every day is 1
 */
export const SKIES = {
  white: {
    low: 0xced2d4, high: 0xe9ecee, glow: 0xffffff, glowStrength: 0.15, cloud: 0.05,
    light: 0xe6ecf2, bounce: 0x9c9a94, fill: 2.25,
    sun: 0xfff6ea, sunStrength: 0.6, sunAt: [-300, 260, 420], level: 1,
  },
  lead: {
    low: 0xb3b8bd, high: 0xc3c8cd, glow: 0xdfe3e6, glowStrength: 0.3, cloud: 0.13,
    light: 0xdbe2ec, bounce: 0x8a8883, fill: 2.0,
    sun: 0xfff4e6, sunStrength: 0.45, sunAt: [300, 240, 420], level: 1,
  },
  evening: {
    low: 0xb9b1a4, high: 0x8f97a3, glow: 0xffc65e, glowStrength: 1.0, cloud: 0.2,
    light: 0xc3cbe0, bounce: 0x85807c, fill: 1.75,
    sun: 0xffc98a, sunStrength: 1.5, sunAt: [-520, 120, 210], level: 1,
  },
  night: {
    low: 0x23272d, high: 0x1b1e24, glow: 0x2c3036, glowStrength: 0.3, cloud: 0.16,
    light: 0xc8d4ea, bounce: 0x9298a2, fill: 0.075,
    sun: 0xd6e0f2, sunStrength: 0.022, sunAt: [260, 300, -380], level: 0.028,
  },
};

export function pickSky(seed) {
  return SKIES[createRng(seed, 'sky').pick(['white', 'white', 'white', 'lead', 'lead', 'evening', 'evening'])];
}

export const skyFor = (seed, light = null) => (Object.hasOwn(SKIES, light ?? '') ? SKIES[light] : pickSky(seed));

export const lightLevel = { value: 1 };

export function dimUnlit(material) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.uLight = lightLevel;
    /* Before the haze, which is as dark as the night already. */
    shader.fragmentShader = `uniform float uLight;\n${shader.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb *= uLight;')}`;
  };
  /* Two that differ only in what was there before are two programs. */
  material.customProgramCacheKey = () => `${before}${material.onBeforeCompile}`;
  return material;
}

/* Sky dome radius, metres: inside the camera's 7000 m far plane. */
const DOME_RADIUS = 6000;

const VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uLow, uHigh, uGlow, uSunAt;
uniform float uGlowStrength, uCloud, uCold;
varying vec3 vDir;
float cell(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), t = fract(p);
  t = t * t * (3.0 - 2.0 * t);
  return mix(mix(cell(i), cell(i + vec2(1, 0)), t.x), mix(cell(i + vec2(0, 1)), cell(i + vec2(1, 1)), t.x), t.y);
}
void main() {
  vec3 dir = normalize(vDir);
  float up = max(dir.y, 0.0);
  vec3 col = mix(uLow, uHigh, pow(up, 0.6));
  /* Cloud streaks on a flat lid overhead, dissolving in the haze. */
  vec2 lid = dir.xz / (up + 0.1);
  float streaks = noise(lid * vec2(0.7, 2.1)) * 0.6 + noise(lid * vec2(1.9, 5.0) + 7.0) * 0.4;
  col *= 1.0 + uCloud * (streaks - 0.5) * 2.0 * smoothstep(0.02, 0.25, up);
  /* The bright gap under the cloud, on the sun's side only. */
  float side = max(dot(normalize(dir.xz + 1e-5), normalize(uSunAt.xz)), 0.0);
  float band = smoothstep(0.0, 0.07, up) * exp(-up * 5.5);
  col = mix(col, uGlow, clamp(uGlowStrength * band * (0.25 + 0.75 * side * side) * (0.75 + 0.5 * streaks) * 1.3, 0.0, 0.95));
  /* White-hot thermal inverts what is not hot (videoshader.js): the empty
   * sky must be the coldest thing, a little less so in the haze. */
  col = mix(col, vec3(1.0 - 0.5 * exp(-up * 22.0)), uCold);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

export function createSky() {
  const uniforms = {
    uLow: { value: new THREE.Color() }, uHigh: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() },
    uSunAt: { value: new THREE.Vector3(0, 0, 1) },
    uGlowStrength: { value: 0 }, uCloud: { value: 0 }, uCold: { value: 0 },
  };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(DOME_RADIUS, 48, 32), new THREE.ShaderMaterial({
    uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.BackSide, fog: false, depthWrite: false,
  }));
  dome.renderOrder = -1;
  dome.frustumCulled = false;
  /* Centred on the camera at draw time, so it can never be flown out of. */
  dome.matrixAutoUpdate = false;
  dome.matrixWorldAutoUpdate = false;
  dome.onBeforeRender = (renderer, scene, camera) => {
    const e = camera.matrixWorld.elements;
    dome.matrixWorld.makeTranslation(e[12], e[13], e[14]);
  };
  return {
    dome,
    set(sky) {
      uniforms.uLow.value.set(sky.low);
      uniforms.uHigh.value.set(sky.high);
      uniforms.uGlow.value.set(sky.glow);
      uniforms.uGlowStrength.value = sky.glowStrength;
      uniforms.uCloud.value = sky.cloud;
      uniforms.uSunAt.value.set(...sky.sunAt);
    },
    setThermal(on) {
      uniforms.uCold.value = on ? 1 : 0;
    },
  };
}
