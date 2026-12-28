/*
 * balloons.js: a tank company that came by post: rubber tanks, one that will not
 * stand up, one that is a tank, the foot pump and the boxes. The shape of it is
 * in ../props.js.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { mark } from '../../i18n/index.js';

const TANK = [6.9, 3.5, 2.25];
const RUBBER = {
  size: TANK, mass: 90, solid: true, soft: true, breaks: 1.4, reach: 1.4,
  flies: { metres: [42, 68], seconds: 4.4, sags: 0.3 }, encore: true,
};

export default {
  rubbertank: { name: mark('rubber tank##thing'), ...RUBBER, knocks: [0, 2] },
  /* The gun has never been up. */
  limptank: { name: mark('rubber tank, tired##thing'), ...RUBBER },
  /* Anything within three metres of it goes through the roof: a charge that costs
   * four hundred dollars is made for this one. */
  realtank: { name: mark('tank, a real one##thing'), size: TANK, mass: 46000, solid: true, breaks: 1.9, reach: 0, throws: 'tankturret', startles: 70 },
  tankturret: { name: mark('turret##thing'), size: [3.4, 2.6, 0.9], mass: 9000, reach: 0, breaks: 0, tough: true, late: true, lands: 'upright', squashes: true, encore: true, scene: { long: 18, stays: 5.2 } },
  footpump: { name: mark('foot pump##thing'), size: [0.46, 0.26, 0.28], mass: 3, tough: true },
  parcel: { name: mark('cardboard box, empty##thing'), size: [1.3, 1, 0.9], mass: 4, fragile: true },
};
