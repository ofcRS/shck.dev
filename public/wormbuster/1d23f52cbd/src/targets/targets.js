/*
 * targets.js: the vehicles a hunt can hold: sizes, speeds and names. Data
 * only. Which one drives where is src/targets/hunt.js; where its cab,
 * turret, engine and seats are is src/targets/layout.js.
 *
 *   VEHICLE_TYPES   { truck | apc | tank | moto | van | oldtank | shed: { length, width,
 *                     height, clearance, speed, name } }, metres and m/s
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/*
 * Body boxes and road speeds. `height` is the box, standing `clearance`
 * above the road, so the roof is at clearance + height: 2.85 m for the
 * truck's cab and for the heads in its open bed, 2.45 m to the carrier's turret roof, 2.25 m to the
 * tank's (its gun overhangs and is not solid), 1.5 m for a motorcycle with
 * two men on it, 2.1 m for the van, 1.6 m for the light tank of the thirties, which
 * a grown man looks down on. The shed is a tank with a garden shed round it: the
 * box is the shed's, to half way up its roof. Speeds are the most each does on a
 * snowed-over dirt road.
 */
export const VEHICLE_TYPES = Object.freeze({
  truck: Object.freeze({ length: 7.6, width: 2.5, height: 2.35, clearance: 0.5, speed: 11, name: 'Ural-4320' }),
  apc: Object.freeze({ length: 7.6, width: 2.9, height: 2.0, clearance: 0.45, speed: 11, name: 'BTR-82A' }),
  tank: Object.freeze({ length: 6.9, width: 3.5, height: 1.8, clearance: 0.45, speed: 8.5, name: 'T-72B3' }),
  shed: Object.freeze({ length: 7.2, width: 4.3, height: 2.95, clearance: 0.35, speed: 8.5, name: 'T-72B3, listed building' }),
  moto: Object.freeze({ length: 2.1, width: 0.8, height: 1.3, clearance: 0.2, speed: 14, name: 'motorcycle' }),
  van: Object.freeze({ length: 4.4, width: 2.0, height: 1.8, clearance: 0.3, speed: 13, name: 'UAZ-452' }),
  oldtank: Object.freeze({ length: 3.5, width: 1.75, height: 1.3, clearance: 0.32, speed: 4, name: 'light tank, 1931' }),
});
