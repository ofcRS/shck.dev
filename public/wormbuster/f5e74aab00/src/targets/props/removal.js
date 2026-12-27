/*
 * removal.js: what a village had at home: white goods, a piano, somebody's
 * tricycle, garden gnomes, and a drum that has plans of its own. The shape of it
 * is in ../props.js.
 *
 * A bird clears about half of the yard and not all of it: `breaks` and `reach`
 * are smaller than usual, and the gas bottles do the rest. On the truck nothing
 * is tied to anything (`loose`): whatever stops it, all of it goes.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { mark } from '../../i18n/index.js';

const NEAR = { breaks: 1.6, reach: 3.8, loose: true };

export default {
  washingmachine: { name: mark('washing machine##thing'), size: [0.58, 0.6, 0.85], mass: 32, solid: true, up: [10.5, 15.5], ...NEAR },
  fridge: { name: mark('fridge##thing'), size: [0.62, 0.6, 1.65], mass: 60, solid: true, up: [8, 11], ...NEAR },
  cooker: { name: mark('cooker##thing'), size: [0.6, 0.5, 0.85], mass: 45, solid: true, up: [8.5, 12], ...NEAR },
  television: { name: mark('television##thing'), size: [0.44, 0.66, 0.52], mass: 18, solid: true, fragile: true, up: [8, 12], ...NEAR },
  toilet: { name: mark('toilet##thing'), size: [0.66, 0.4, 0.8], mass: 24, solid: true, fragile: true, up: [9.5, 14], ...NEAR },
  /* Cast iron. Nothing has ever been the matter with one. */
  bathtub: { name: mark('bathtub##thing'), size: [1.6, 0.74, 0.62], mass: 95, solid: true, tough: true, up: [6.5, 8.5], ...NEAR },
  sofa: { name: mark('sofa##thing'), size: [0.86, 1.9, 0.84], mass: 60, solid: true, up: [5, 7], ...NEAR },
  piano: { name: mark('piano##thing'), size: [0.62, 1.46, 1.24], mass: 210, solid: true, fragile: true, up: [5.5, 6.5], ...NEAR },
  floorlamp: { name: mark('floor lamp##thing'), size: [0.44, 0.44, 1.62], mass: 6, fragile: true, up: [7, 10], ...NEAR },
  /* This one works. Nobody has asked what with. */
  readinglamp: { name: mark('floor lamp##thing'), size: [0.44, 0.44, 1.62], mass: 6, fragile: true, up: [7, 10], ...NEAR },
  /* It lands on its feet, and it goes on smiling. */
  gnome: { name: mark('garden gnome##thing'), size: [0.3, 0.32, 0.72], mass: 9, solid: true, tough: true, lands: 'upright', up: [8, 13], ...NEAR },
  /* And this one leaves. */
  tricycle: { name: mark('tricycle##thing'), size: [0.78, 0.52, 0.66], mass: 8, tough: true, lands: 'upright', rolls: [9, 15], up: [5, 7], ...NEAR },
  carpet: { name: mark('carpet##thing'), size: [2.1, 1.3, 0.04], mass: 20, tough: true, breaks: 1.3, reach: 3.6, loose: true },
  carpetroll: { name: mark('carpet##thing'), size: [2.3, 0.3, 0.3], mass: 24, tough: true, up: [4, 7], ...NEAR },
  gasbottle: { name: mark('gas bottle##thing'), size: [0.32, 0.32, 0.98], mass: 30, solid: true, breaks: 3.4, reach: 3.4, bursts: { reach: 4.6, breaks: 1.8, after: [0.3, 0.75] } },
  rope: { name: mark('rope##thing'), size: [0.1, 2.5, 1.9], mass: 3, fragile: true, loose: true },
  stall: { name: mark('stall##thing'), size: [1.1, 1.4, 2.3], mass: 25, breaks: 2, reach: 3.1 },
  /* Out of one of the washing machines. */
  drum: { name: mark('drum##thing'), size: [0.5, 0.34, 0.5], mass: 9, tough: true, lands: 'upright', up: [7, 7.6], rolls: [27, 33], settles: 1.7, encore: true, loose: true },
};
