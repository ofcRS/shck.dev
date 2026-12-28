/*
 * groundmaterial.js: the one material all ground is drawn with. A Lambert
 * material (so the scene's lights and fog apply as to everything else)
 * whose colour comes from the painted map, with detail added in the shader:
 * grain, furrows in the worked fields, and the snow on top of it all.
 *
 *   createGroundMaterial(terrain, cover) -> THREE.MeshLambertMaterial
 *
 * cover is paintCover's texture (groundtexture.js), disposed with the
 * material.
 *
 * SNOW. The cover texture says how much of a place is white. Noise at four
 * sizes, drawn out along the wind, decides which bits: where cover plus
 * noise passes a half there is snow, with a ragged edge a hand wide. It
 * fills the furrows and leaves their crests, slides off trench walls and
 * lies deeper on slopes that face away from the wind. Far away one pixel
 * holds many patches, so the edge is widened there and the ground goes to
 * the honest average instead of shimmering.
 *
 * The grain is a mipmapped texture, which fades to flat grey by itself. The
 * furrows are computed, so they are faded by hand as soon as one furrow is
 * narrower than about three pixels.
 *
 * The extra textures are not `material.map`, which is all the scene knows
 * to dispose; they are disposed when the material is.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { paintGroundMap, paintGroundMask, paintDetail, WIND } from './groundtexture.js';
import { SNOW } from './palette.js';

const VERTEX_HEAD = 'varying vec2 vGroundXZ;\nvarying vec3 vGroundNormal;\n';
const VERTEX_BODY = '\nvGroundXZ = position.xz;\nvGroundNormal = normal;\n';

const FRAGMENT_HEAD = `
uniform sampler2D uDetail;
uniform sampler2D uMask;
uniform sampler2D uCover;
uniform vec3 uSnow;
uniform vec2 uWind;
varying vec2 vGroundXZ;
varying vec3 vGroundNormal;
/* A row pattern across coordinate c, gone before it can alias. */
float groundRows(float c, float period) {
  float pixels = fwidth(c) / period;
  return sin(c * 6.2831853 / period) * (1.0 - smoothstep(0.07, 0.24, pixels));
}
`;

const FRAGMENT_BODY = `
{
  vec3 mask = texture2D(uMask, vMapUv).rgb;
  vec3 cover = texture2D(uCover, vMapUv).rgb;
  float pixel = length(fwidth(vGroundXZ));
  vec4 near = texture2D(uDetail, vGroundXZ / 7.0);
  vec4 mid = texture2D(uDetail, vGroundXZ / 23.0 + 0.57);
  float fine = near.r - 0.5;
  float blotch = texture2D(uDetail, vGroundXZ / 61.0 + 0.31).g - 0.5;
  float clods = near.b + 0.6 * mid.b;
  float rows = mask.r * groundRows(vGroundXZ.x, 0.8) + mask.g * groundRows(vGroundXZ.y, 0.8);
  /* Seen from high overhead, as the second drone sees it, the furrows have no
   * sides and the snow no sparkle; stripes and specks as large as a man hide
   * the man lying on them. */
  float over = dot(normalize(vViewPosition), (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float calm = smoothstep(0.8, 0.95, over) * smoothstep(20.0, 36.0, length(vViewPosition));
  rows *= 1.0 - 0.85 * calm;
  vec3 bare = diffuseColor.rgb * (1.0 + mask.b * (0.7 * fine + 0.35 * blotch - 0.3 * clods) + 0.2 * rows);

  /* Along the wind and across it, metres. */
  vec2 w = vec2(dot(vGroundXZ, uWind), dot(vGroundXZ, vec2(-uWind.y, uWind.x)));
  float drift = texture2D(uDetail, w / vec2(150.0, 47.0)).g - 0.5;
  float ripple = texture2D(uDetail, w / vec2(34.0, 13.0) + 0.23).g - 0.5;
  float speck = texture2D(uDetail, vGroundXZ / 2.9 + 0.41).r - 0.5;
  float lie = (cover.r - 0.5) * 1.5
    + 0.5 * drift + 0.3 * ripple + 0.55 * (mid.r - 0.5) + (0.5 * fine + 0.45 * speck) * (1.0 - 0.6 * calm)
    - 0.32 * rows - 0.25 * near.b * mask.b
    /* Steep walls stay bare; lee slopes collect. */
    - 1.6 * smoothstep(0.1, 0.45, 1.0 - vGroundNormal.y)
    + 0.9 * dot(vGroundNormal.xz, uWind);
  /* Dead stalks stand out of the snow: from a distance, dark flecks; close
   * by they are really there (weedmesh.js). */
  float flecks = smoothstep(0.56, 0.86, near.a + 0.35 * (mid.a - 0.5)) * cover.g * smoothstep(0.012, 0.07, pixel);
  float edge = 0.17 + 0.5 * smoothstep(0.03, 1.0, pixel);
  float snow = smoothstep(-edge, edge, lie) * (1.0 - 0.6 * flecks);
  vec3 white = uSnow * (0.93 + 0.16 * fine + 0.1 * ripple + 0.06 * rows);
  /* Thin snow lets the ground through; packed drifts are whiter. */
  white *= mix(0.86, 1.03, smoothstep(0.0, 0.9, lie));
  /* Hardly anywhere is quite bare: a dusting lies between the patches. */
  bare = mix(bare, uSnow, clamp(0.3 * cover.r + 0.6 * speck + 0.5 * fine, 0.0, 0.45) * smoothstep(-1.0, 0.0, lie));
  diffuseColor.rgb = mix(bare, white, snow);
}
`;

export function createGroundMaterial(terrain, cover) {
  const detail = paintDetail(terrain.seed);
  const mask = paintGroundMask(terrain);
  const material = new THREE.MeshLambertMaterial({ map: paintGroundMap(terrain) });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDetail = { value: detail };
    shader.uniforms.uMask = { value: mask };
    shader.uniforms.uCover = { value: cover };
    shader.uniforms.uSnow = { value: new THREE.Color(SNOW) };
    shader.uniforms.uWind = { value: new THREE.Vector2(WIND.x, WIND.z) };
    shader.vertexShader = VERTEX_HEAD + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>${VERTEX_BODY}`);
    shader.fragmentShader = FRAGMENT_HEAD + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>${FRAGMENT_BODY}`);
  };
  material.customProgramCacheKey = () => 'winter-ground';
  material.addEventListener('dispose', () => {
    detail.dispose();
    mask.dispose();
    cover.dispose();
  });
  return material;
}
