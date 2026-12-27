/*
 * shed.js: a garden shed, in the parts it comes off in, and what somebody has
 * put into it to make it nice. The tank inside is the vehicle. Everything with
 * `shields` takes a hit for that; the back has never been there. The shape of it is
 * in ../props.js.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { mark } from '../../i18n/index.js';

/* A charge blows off what is this near it, metres, before blastScale, so that
 * one bird is about a third of the shed. A gap lets one in from as far as SHIELD. */
const REACH = 0.85;
const SHIELD = 1.3;
const panel = (name, size, mass, more = {}) => ({ name, size, mass, reach: REACH, breaks: 0, shields: SHIELD, ...more });
/* These stay until the tank goes. */
const inside = (name, size, mass, more = {}) => ({ name, size, mass, reach: 0, breaks: 0, ...more });

export default {
  tinwall: panel(mark('sheet of corrugated iron##thing'), [1.97, 0.1, 2.36], 24),
  plankwall: panel(mark('plank wall##thing'), [1.97, 0.12, 2.36], 38, { fragile: true }),
  toolwall: panel(mark('plank wall##thing'), [1.97, 0.4, 2.36], 42, { fragile: true }),
  shedwindow: panel(mark('window, with curtains##thing'), [1.97, 0.4, 2.36], 34, { fragile: true }),
  roofsheet: panel(mark('roof##thing'), [2, 2.42, 1.02], 26, { lands: 'upright' }),
  gable: panel(mark('front wall##thing'), [0.12, 2.12, 3.1], 36, { fragile: true }),
  /* So that the roof stays where it is in the wind. */
  rooftyre: { name: mark('tyre##thing'), size: [0.62, 0.62, 0.2], mass: 9, reach: 1, breaks: 0, lands: 'upright' },
  stovepipe: { name: mark('stovepipe##thing'), size: [0.3, 0.3, 1.35], mass: 6, reach: 1, breaks: 0 },
  shedframe: inside(mark('what held it up##thing'), [7.9, 4.2, 3.3], 160, { fragile: true }),
  shedlamp: inside(mark('standard lamp##thing'), [0.5, 0.5, 1.45], 4, { fragile: true }),
  kitchenchair: inside(mark('kitchen chair##thing'), [0.44, 0.42, 0.92], 5),
  teatable: inside(mark('tea for two##thing'), [0.5, 0.42, 0.75], 6, { fragile: true }),
  /* He was here before the war and means to stay. */
  shedgnome: inside(mark('garden gnome##thing'), [0.4, 0.4, 0.78], 6, { tough: true, late: true, lands: 'upright', encore: true }),
};
