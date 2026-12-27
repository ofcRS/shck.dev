/*
 * roof.js: the things of 'roof' that can be broken: { type: ... } of
 * ../props.js.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { mark } from '../../i18n/index.js';

export default {
  /* A pole in a bucket of concrete, the cloth on it to the left. The cloth is
   * what a bird is flown at, so that is what it hits; whoever stands under it
   * is in nobody's way. */
  flag: {
    name: mark('flag##thing'), size: [0.4, 0.4, 4.5], mass: 24, solid: true, breaks: 3.2, reach: 6,
    hits: { along: [-0.16, 0.16], across: [-0.12, 2.75], up: [2.3, 4.5] },
  },
  /* Three legs and what stands on them. */
  camera: { name: mark('camera##thing'), size: [0.7, 0.7, 1.45], mass: 4, breaks: 2, reach: 6, fragile: true },
  megaphone: { name: mark('megaphone##thing'), size: [0.35, 0.22, 0.22], mass: 1, tough: true, reach: 6 },
  folding: { name: mark('folding chair##thing'), size: [0.5, 0.55, 0.85], mass: 3, breaks: 1.5, reach: 6 },
};
