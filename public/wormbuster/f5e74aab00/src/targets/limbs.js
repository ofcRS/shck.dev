/*
 * limbs.js: what a hit takes off a man, decided from the seed. Pure;
 * people.js asks once, when the warhead has killed him, and keeps the answer
 * as person.severed. Who shows it is src/render/huntscene.js.
 *
 *   severLimbs({ rng, how, distance, left, low }) -> [name] or null
 *       rng       his own stream, used for nothing else, so that nothing else
 *                 about the hunt depends on it
 *       how       'direct' | 'blast' | 'vehicle', as people.js has it
 *       distance  metres from the charge to the nearest part of him
 *       left, low the charge was on his left, and no higher than his knees or,
 *                 when he lies, at that end of him
 *       names     one to three of armL foreL legL shinL and the same with R,
 *                 the one the charge was next to first; an arm takes its
 *                 forearm along, a leg its shin. Then one loose thing: helmet
 *                 (whatever he wore on his head), or bootL or bootR of a leg
 *                 that has gone. Never the head
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/* A blast this near takes something off, metres. A vehicle's fuel and steel
 * do the same to those who sit in it, some way further from the hole. */
export const LIMB_REACH = 1.2;
export const ABOARD_REACH = 2.5;

/* How likely it is no more than one limb, and no more than two. */
const FEW = { direct: [0.25, 0.7], blast: [0.6, 0.95] };
/* The whole arm or leg, and not just the lower half of it. */
const WHOLE = { direct: 0.5, blast: 0.3 };
const BOOT = 0.5;

export function severLimbs({ rng, how, distance, left = false, low = false }) {
  const reach = { direct: Infinity, blast: LIMB_REACH, vehicle: ABOARD_REACH }[how];
  if (reach === undefined || distance > reach) return null;
  const kind = how === 'direct' || (how === 'vehicle' && distance <= LIMB_REACH) ? 'direct' : 'blast';
  const roll = rng.float();
  const count = roll < FEW[kind][0] ? 1 : roll < FEW[kind][1] ? 2 : 3;

  const places = [{ leg: low, left }];
  const others = [{ leg: low, left: !left }, { leg: !low, left }, { leg: !low, left: !left }];
  while (places.length < count) places.push(...others.splice(rng.int(0, others.length - 1), 1));

  const out = places.map(({ leg, left: side }) => {
    const whole = rng.chance(WHOLE[kind]);
    return `${leg ? (whole ? 'leg' : 'shin') : (whole ? 'arm' : 'fore')}${side ? 'L' : 'R'}`;
  });
  const legs = places.filter((p) => p.leg);
  const boot = rng.chance(BOOT);
  out.push(boot && legs.length > 0 ? `boot${legs[0].left ? 'L' : 'R'}` : 'helmet');
  return out;
}
