/*
 * tuning.js: how dangerous the men are, as a few numbers. The ladder
 * (src/mission/ladder.js) turns them down for the first sorties and up for
 * the last ones. Data only.
 *
 *   MEN_TUNING            the men as they are with nothing turned
 *   tuningFor(partial)    a complete one: whatever is not given is as above
 *
 *   hearRadius     metres at which he hears a drone; he has lost it again a
 *                  quarter further out
 *   reactSeconds   [least, most] he stands and stares before he does
 *                  anything about it
 *   shotChance     [shaky, steady]: the chance that one shot brings a
 *                  hovering drone down, at nerve 0 and at nerve 1. Speed
 *                  lowers it (mind.js)
 *   runScale       times his running speed
 *   blastScale     times the warhead's radii against men on foot
 *                  (src/mission/blast.js). Above 1 forgives a near miss
 *   meek           [metres, m/s, seconds]: a man of little nerve puts his
 *                  hands up once a drone this near and slower than this has
 *                  looked at him for this long
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export const MEN_TUNING = Object.freeze({
  hearRadius: 130,
  reactSeconds: Object.freeze([0.3, 1.3]),
  shotChance: Object.freeze([0.02, 0.04]),
  runScale: 1,
  blastScale: 1,
  meek: Object.freeze([30, 5, 3]),
});

export function tuningFor(partial) {
  return partial ? { ...MEN_TUNING, ...partial } : MEN_TUNING;
}
