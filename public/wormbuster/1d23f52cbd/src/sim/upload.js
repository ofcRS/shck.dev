/*
 * upload.js: hand a generated map and its vehicles to the physics module.
 * The men on foot move every tick, so src/sim/flight.js puts them in the
 * slots after the vehicles itself.
 * The one place that decides which collision shape each map object becomes.
 * Pure: no Three.js, runs under Bun.
 *
 *   uploadWorld(sim, terrain, vehicles) -> {
 *     shapes,     shape index -> { kind: 'tree' | 'house', index } where
 *                 index is the position in terrain.trees / terrain.houses
 *     roads,      number of roads uploaded (road i is terrain.roads[i])
 *     vehicles,   number of vehicles (vehicle i is in slot i)
 *   }
 *   seatVehicle(sim, slot, vehicle, distance, speed)   put one vehicle at a
 *                 distance along its route at vehicle clock 0
 *
 * Throws if the module refuses anything: a world the physics does not have
 * is one the drone flies through.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { clearWorld, addBox, addCapsule, buildWorld, addRoad, addVehicle, setVehicleClock, MAX_ROADS, VEHICLE_SLOTS } from './world.js';

/* How far a house box reaches below its ground height, so a house on a
 * slope leaves no gap under its downhill wall. One with a base hangs over the
 * ground instead (src/world/town.js): a bird passes below it. */
const HOUSE_FOOTING = 1.5;

export function seatVehicle(sim, slot, v, distance = v.startDistance, speed = v.speed) {
  addVehicle(sim, slot, v.road, {
    offset: distance, speed, length: v.length, width: v.width, height: v.height, clearance: v.clearance,
  });
}

export function uploadWorld(sim, terrain, vehicles = []) {
  if (terrain.roads.length > MAX_ROADS) throw new Error(`terrain has ${terrain.roads.length} roads, the module holds ${MAX_ROADS}`);
  if (vehicles.length > VEHICLE_SLOTS) throw new Error(`${vehicles.length} vehicles, the module holds ${VEHICLE_SLOTS}`);
  clearWorld(sim);
  const shapes = [];
  terrain.trees.forEach((t, index) => {
    /* An upright capsule standing on the ground; a short one is a sphere. */
    const r = t.radius;
    const top = Math.max(t.z + r, t.z + t.height - r);
    addCapsule(sim, t.x, t.y, t.z + r, t.x, t.y, top, r, 0.1, 0.8);
    shapes.push({ kind: 'tree', index });
  });
  terrain.houses.forEach((h, index) => {
    addBox(sim, h.x - h.sx / 2, h.y - h.sy / 2, h.z + (h.base ?? -HOUSE_FOOTING), h.x + h.sx / 2, h.y + h.sy / 2, h.z + h.height, 0.2, 0.7);
    shapes.push({ kind: 'house', index });
  });
  buildWorld(sim);
  terrain.roads.forEach((road) => addRoad(sim, road.points, Boolean(road.closed)));
  vehicles.forEach((v, slot) => seatVehicle(sim, slot, v));
  setVehicleClock(sim, 0);
  return { shapes, roads: terrain.roads.length, vehicles: vehicles.length };
}
