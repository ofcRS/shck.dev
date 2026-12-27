/*
 * hitlocation.js: name the place a drone struck a vehicle. The physics
 * reports the contact point in the vehicle's own frame; the body is one
 * upright box, so the point lies on one of its faces. Find the face, then
 * let the rule table (damage.js) name the spot and judge the damage.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { DAMAGE_RULES, FALLBACK_RULE } from './damage.js';

/*
 * Which face of the body box the point is on: the one it is nearest to.
 * local: { along, across, up }; box: { length, width, height, clearance }.
 * Ties go to the top, then the ends, because a dive that clips an edge is
 * better described by where it was aimed.
 */
export function hitFace(local, box) {
  const top = box.clearance + box.height;
  const gaps = [
    ['top', Math.abs(top - local.up)],
    ['front', Math.abs(box.length / 2 - local.along)],
    ['rear', Math.abs(local.along + box.length / 2)],
    ['side', Math.abs(box.width / 2 - Math.abs(local.across))],
    ['bottom', Math.abs(local.up - box.clearance)],
  ];
  let best = gaps[0];
  for (const gap of gaps) if (gap[1] < best[1] - 1e-9) best = gap;
  return best[0];
}

function inside(range, value) {
  return !range || (value >= range[0] && value <= range[1]);
}

/*
 * describeHit(vehicle, local) -> { where, verdict, face }
 * vehicle: an entry of placeHunt's `vehicles` (type and body box).
 */
export function describeHit(vehicle, local) {
  const face = hitFace(local, vehicle);
  const rules = DAMAGE_RULES[vehicle.type] ?? [];
  let rule = FALLBACK_RULE;
  for (const r of rules) {
    if (r.face !== face) continue;
    if (!inside(r.along, local.along) || !inside(r.up, local.up) || !inside(r.reach, Math.abs(local.across))) continue;
    rule = r;
    break;
  }
  const side = local.across >= 0 ? 'left' : 'right';
  return { where: rule.where.replace('{side}', side), verdict: rule.verdict, face };
}
