/*
 * terrainmesh.js: the map as Three.js meshes. Puts the parts together; each
 * part is its own module.
 *
 * INTERFACE (docs/interfaces.md, "Terrain meshes")
 *
 *   buildTerrainMeshes(terrain) -> THREE.Group      userData.seed is set
 *   terrainMeshSteps(terrain, { weeds })   weeds: the share of them there is
 *                                  (weedmesh.js), or 1. The same as a generator: it yields between
 *                                  parts, a few milliseconds of work each,
 *                                  and returns the group. What it yields is
 *                                  a texture worth sending to the graphics
 *                                  card ahead of time, or nothing
 *
 * terrain is generateTerrain's data (src/world/terrain.js), in the physics
 * frame; every position is converted through src/render/frame.js. The group
 * is added to the scene as is and disposed (geometries, materials,
 * material.map) when a new mission replaces it; textures and instance
 * buffers the scene does not know about are released along with the
 * material or geometry that uses them. Sky colour, fog and lights belong to
 * src/render/scene.js.
 *
 * Nothing has to call into it per frame. Trees swap between geometry and
 * cards, and weeds are planted round the camera, from a hook that runs when
 * the group is drawn, whatever camera draws it.
 *
 * What is in the group:
 *   ground   26 meshes sharing one material (groundmesh.js,
 *            groundmaterial.js): the map in 5 x 5 chunks plus the apron
 *   roads    1 mesh, a ribbon with ruts laid on the ground (roadmesh.js)
 *   trees    up to 12 instanced meshes (treemesh.js)
 *   weeds    3 instanced meshes (weedmesh.js)
 *   houses   up to 5 instanced meshes (housemesh.js)
 *   town     when the map has one: its ground, a mesh for each block and one
 *            for each kind of thing in the streets (townmesh.js)
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { groundSteps } from './groundmesh.js';
import { createGroundMaterial } from './groundmaterial.js';
import { paintCover } from './groundtexture.js';
import { buildRoadMesh } from './roadmesh.js';
import { buildTrees } from './treemesh.js';
import { buildWeeds } from './weedmesh.js';
import { buildHouseMeshes } from './housemesh.js';
import { townSteps } from './townmesh.js';

/* Something always in view and never seen, whose drawing tells the parts
 * that depend on it where the camera is. What they change reaches the
 * graphics card with the next frame. */
function createHook(onDraw) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  const hook = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  hook.frustumCulled = false;
  hook.onBeforeRender = (renderer, scene, camera) => onDraw(camera);
  return hook;
}

export function buildTerrainMeshes(terrain) {
  const steps = terrainMeshSteps(terrain);
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
  }
}

export function* terrainMeshSteps(terrain, { weeds: share = 1 } = {}) {
  const group = new THREE.Group();
  group.userData.seed = terrain.seed;
  const cover = paintCover(terrain);
  yield cover;
  const weeds = buildWeeds(terrain, cover.image, { share });
  yield;
  const ground = createGroundMaterial(terrain, cover);
  yield ground.map;
  for (const geometry of groundSteps(terrain)) {
    group.add(new THREE.Mesh(geometry, ground));
    yield;
  }
  const roads = buildRoadMesh(terrain);
  if (roads) group.add(roads);
  yield;
  const trees = buildTrees(terrain.trees, terrain.seed);
  yield;
  group.add(...trees.meshes, ...weeds.meshes, ...buildHouseMeshes(terrain.houses.filter((h) => !h.town), terrain.seed));
  if (terrain.town) group.add(...yield* townSteps(terrain));
  group.add(createHook((camera) => {
    trees.follow(camera);
    weeds.follow(camera);
  }));
  return group;
}
