/*
 * parade.js: the things of 'parade' that can be broken: { type: ... } of
 * ../props.js.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { mark } from '../../i18n/index.js';

export default {
  /* Four carpenters could not throw it: it breaks, or it stands. Its floor is
   * one of terrain.decks. */
  stand: { name: mark('stand, wooden##thing'), size: [2.4, 7.4, 0.6], mass: 700, solid: true, breaks: 1.6, reach: 1.6 },
  redcarpet: { name: mark('red carpet##thing'), size: [2.7, 12, 0.03], mass: 60, breaks: 1.4, reach: 1.4 },
  microphone: { name: mark('microphone##thing'), size: [0.35, 0.35, 1.45], mass: 3, breaks: 1.2, reach: 6 },
  horn: { name: mark('loudspeaker##thing'), size: [0.5, 0.5, 3.5], mass: 25, solid: true, breaks: 2.2, reach: 5, fragile: true },
};
