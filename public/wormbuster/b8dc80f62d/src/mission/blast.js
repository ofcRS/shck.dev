/*
 * blast.js: what the warhead does to a man at a distance. Pure rules and
 * numbers; src/targets/people.js applies them, src/mission/mission.js
 * decides when.
 *
 *   judgeBlast({ distance, direct, covered, wounded, scale, rng })
 *     -> 'dead' | 'wounded' | 'shaken' | null
 *
 * distance is metres from the charge to the nearest part of him. direct:
 * the drone struck him bodily. covered: he was lying down, or in a hole
 * with the charge outside it. wounded: he already was. scale: times every
 * radius, above 1 in the first sorties only (src/targets/tuning.js). null
 * means it was too far away to matter to him.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/* Metres. The washing machine of the first sortie is a large and trusting
 * target: any charge this near it is the end of it. As far as the warhead
 * reaches a man, so that the F key means the same thing both times. */
export const WASHER_RADIUS = 6;
export const KILL_RADIUS = 2.5;
export const WOUND_RADIUS = 6;
export const SHAKE_RADIUS = 12;
/* What is left of the radii for a man with cover. */
export const COVER_FACTOR = 2 / 3;
/* Between the two radii he may die anyway: this likely at the inner one,
 * falling evenly to nothing at the outer. */
export const DEATH_CHANCE = 0.65;

export function judgeBlast({ distance, direct = false, covered = false, wounded = false, scale = 1, rng }) {
  /* One draw every time, so what happens to one man does not depend on how
   * far away the other was. */
  const roll = rng.float();
  if (direct) return 'dead';
  const k = (covered ? COVER_FACTOR : 1) * scale;
  if (distance <= KILL_RADIUS * k) return 'dead';
  if (distance <= WOUND_RADIUS * k) {
    if (wounded) return 'dead';
    const out = (distance / k - KILL_RADIUS) / (WOUND_RADIUS - KILL_RADIUS);
    return roll < DEATH_CHANCE * (1 - out) ? 'dead' : 'wounded';
  }
  return distance <= SHAKE_RADIUS * k ? 'shaken' : null;
}
