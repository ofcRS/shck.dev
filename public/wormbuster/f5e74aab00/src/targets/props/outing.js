/*
 * outing.js: what eighteen men take along on a day out: a cake, an accordion,
 * paper hats, balloons, bunting, and a spare wheel that has plans of its own.
 * The shape of it is in ../props.js.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { mark } from '../../i18n/index.js';

export default {
  /* It goes higher than anything else and comes down last, and nothing is the
   * matter with it. */
  cake: { name: mark('birthday cake##thing'), size: [0.46, 0.46, 0.4], mass: 4, tough: true, late: true, lands: 'upright', encore: true },
  accordion: { name: mark('accordion##thing'), size: [0.22, 0.44, 0.36], mass: 9, tough: true },
  sparewheel: { name: mark('spare wheel##thing'), size: [1.1, 0.27, 1.1], mass: 90, tough: true, rolls: [22, 32] },
  partyhat: { name: mark('paper hat##thing'), size: [0.19, 0.19, 0.26], mass: 0.6, tough: true, loose: true },
  /* Up is the only way it knows. */
  balloon: { name: mark('balloon##thing'), size: [0.32, 0.32, 1.2], mass: 0.5, tough: true, loose: true },
  bunting: { name: mark('bunting##thing'), size: [5.1, 0.1, 0.4], mass: 1, fragile: true },
};
