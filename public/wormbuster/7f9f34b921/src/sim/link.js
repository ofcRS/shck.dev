/*
 * link.js: how good the radio link is, from where the drone is. Pure
 * numbers, for the picture, the sound and the display; it never touches the
 * sticks.
 *
 *   linkQuality({ distance, altitude, outside }) -> 0..1
 *
 * distance is metres over the ground from the launch point, altitude metres
 * above the ground, outside metres beyond the map edge (0 on the map).
 *
 * The link falls with distance, and falls more for a drone flying low far
 * out, because the ground gets in the way. On the map it never drops below
 * LINK_FLOOR: the men stay on the map, and the last seconds before one of
 * them have to be watchable. Past the edge it goes, which is all that tells
 * the player there is nothing out there.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export const LINK_FLOOR = 0.45;
/* At this distance the loss from distance and from flying low is complete,
 * and together they come to LINK_FLOOR. */
const FAR = 1800;
const LOSS_FAR = 0.33;
const LOSS_LOW = 1 - LINK_FLOOR - LOSS_FAR;
/* Above this many metres the ground is no longer in the way. */
const CLEAR_ALTITUDE = 35;
/* Metres beyond the edge until almost nothing is left. */
const EDGE_FADE = 500;
const LEAST = 0.03;

const clamp = (v) => Math.min(1, Math.max(0, v));

export function linkQuality({ distance, altitude, outside = 0 }) {
  const far = clamp(distance / FAR);
  const low = 1 - clamp(altitude / CLEAR_ALTITUDE);
  const onMap = 1 - LOSS_FAR * far ** 1.4 - LOSS_LOW * far * low;
  return Math.max(LEAST, onMap * (1 - clamp(outside / EDGE_FADE)));
}
