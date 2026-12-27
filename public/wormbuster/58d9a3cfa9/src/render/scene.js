/*
 * scene.js: the renderer, the scene and its sky and light. Holds the
 * replaceable groups (terrain, vehicles, people) that a new mission swaps.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { CAMERA_FOV_DEG } from '../config/flight.js';
import { SKIES, skyFor, lightLevel, createSky } from './sky.js';

/*
 * SKY, HAZE AND LIGHT: December. The sky is one of a few presets in sky.js,
 * picked by the map's seed: flat white cloud, darker lead, or a low yellow
 * evening; or the night, when the sortie asks for it. SKY and SKY_ZENITH are
 * the plain white day, which is also what the scene shows before any map is
 * loaded.
 *
 * The haze is exponential-squared fog in the colour of the sky where it
 * meets the ground, so the land melts into it: clear close by, thick far
 * off, as real haze is. Fraction of an object's own colour left at distance
 * d: exp(-(FOG_DENSITY * d)^2). FOG_NEAR and FOG_FAR are the distances
 * where 5 % and 99 % of it is gone, for anyone who needs the range as
 * numbers: about 230 m and 2150 m. A man at 150 m is all but untouched; the
 * far side of the 4 km map is never seen.
 *
 * Light under cloud comes from the whole sky: a strong sky-and-ground fill
 * and a weak sun, enough for a roof or a hull to show which side is which.
 * No shadows are cast.
 */
export const SKY = SKIES.white.low;
export const SKY_ZENITH = SKIES.white.high;
export const FOG_DENSITY = 0.001;
export const FOG_NEAR = Math.sqrt(-Math.log(0.95)) / FOG_DENSITY;
export const FOG_FAR = Math.sqrt(-Math.log(0.01)) / FOG_DENSITY;

/* What the land fades to on the thermal picture, which inverts it: a cold
 * grey, not the black of the open sky. */
const THERMAL_FOG = 0xd8d8d8;
/* Heat needs no light: at night the thermal picture is drawn as on this day,
 * or the pass, which reads dark as warm, would find the whole land warm. */
const THERMAL_NIGHT = SKIES.white;

function dispose(group) {
  group.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    /* A hot object holds its own material aside while the thermal picture
     * is on (thermal.js). */
    for (const m of [o.material, o.userData.coldMaterial].flat()) {
      if (!m) continue;
      if (m.map) m.map.dispose();
      m.dispose();
    }
  });
}

/*
 * createView(container, { plain }) -> {      plain: no smoothing of the canvas
 *                                          itself. The video look has its own,
 *                                          and a phone pays for both
 *   renderer, scene, camera,
 *   setWorld(terrainGroup, movers, { seed, light }?)
 *                                          swap in a new mission's meshes.
 *                                          movers: a group or an array of
 *                                          groups (vehicles, people, ...).
 *                                          seed picks the sky; without it
 *                                          the terrain group's own is used.
 *                                          light, a key of SKIES, is the
 *                                          sortie's own (level.light) and
 *                                          goes before the map's; 'night' is
 *                                          only ever had this way
 *                                          A group that is in the old world
 *                                          and the new one stays as it is
 *   tidy()                                 free what the last setWorld took
 *                                          out. Call it once the new world
 *                                          has been drawn: shaders both use
 *                                          are then kept, not compiled anew
 *   resize()                               returns { width, height } in px
 * }
 */
export function createView(container, { plain = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: !plain });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.FogExp2(SKY, FOG_DENSITY);
  /* The dome and the lights are the scene's own furniture, not part of the
   * world groups that setWorld swaps. */
  const sky = createSky();
  const fill = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  scene.add(sky.dome, fill, sun);
  let today = SKIES.white;
  let thermal = false;

  function applySky() {
    const lit = thermal && today.level < 1 ? THERMAL_NIGHT : today;
    sky.set(lit);
    sky.setThermal(thermal);
    lightLevel.value = lit.level;
    fill.color.set(lit.light);
    fill.groundColor.set(lit.bounce);
    fill.intensity = lit.fill;
    sun.color.set(lit.sun);
    sun.intensity = lit.sunStrength;
    sun.position.set(...lit.sunAt);
    scene.background.set(lit.low);
    scene.fog.color.set(thermal ? THERMAL_FOG : lit.low);
  }
  /* thermal.js calls this: the sky and the haze go cold with the picture. */
  scene.userData.setThermalSky = (on) => {
    thermal = Boolean(on);
    applySky();
  };
  applySky();

  /* Near plane under the parked camera height, far past the map diagonal. */
  const camera = new THREE.PerspectiveCamera(CAMERA_FOV_DEG, 1, 0.03, 7000);
  scene.add(camera);

  let world = [];
  let gone = [];

  const view = {
    renderer, scene, camera,
    setWorld(terrainGroup, movers, { seed = terrainGroup.userData.seed, light = null } = {}) {
      const next = [terrainGroup, ...(Array.isArray(movers) ? movers : [movers])].filter(Boolean);
      for (const old of world) {
        if (next.includes(old)) continue;
        scene.remove(old);
        gone.push(old);
      }
      scene.add(...next.filter((group) => !world.includes(group)));
      world = next;
      today = seed === undefined ? SKIES[light] ?? SKIES.white : skyFor(seed, light);
      applySky();
    },
    tidy() {
      for (const old of gone) dispose(old);
      gone = [];
    },
    resize() {
      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || window.innerHeight;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      return { width, height };
    },
  };
  return view;
}
