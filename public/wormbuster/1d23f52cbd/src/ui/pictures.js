/*
 * pictures.js: the photographs on the paper screens. Loaded when they are
 * shown and not before, nor while they are folded away; one that is missing
 * leaves no hole and no error.
 *
 *   photograph(path, alt, className) -> element or null
 *                    'pockets/phone' is assets/pockets/phone.jpg. null when
 *                    there is no such picture (picturelist.js), and the sheet
 *                    then does without; one that is listed and will not load
 *                    takes itself away
 *   orderPicture({ id, photo, kind, count }) -> path or null    for a sortie, or in
 *                    the open hunt for the kind of hunt and how many they are;
 *                    photo: a special brings its own
 *   hasPicture(path) -> bool
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { el } from './dom.js';
import { PICTURES } from './picturelist.js';

const ASSETS = new URL('../../assets/', import.meta.url);
const there = new Set(PICTURES);

export const hasPicture = (path) => there.has(path);

export function photograph(path, alt = '', className = '') {
  if (!hasPicture(path)) return null;
  const frame = el('div', { className: `photo ${className}`.trim() });
  frame.append(el('img', { loading: 'lazy', src: new URL(`${path}.jpg`, ASSETS).href, alt, onerror: () => frame.remove() }));
  return frame;
}

/* The target, photographed like a man who has been arrested. A sortie that is
 * not here is looked for under its own name. */
const OF_SORTIE = {
  standing: 'man', footprints: 'boot', warm: 'heat', hands: 'hands', two: 'two', shooter: 'glasses', moto: 'moto', van: 'van', armour: 'tank',
};
const OF_KIND = { field: 'man', treeline: 'heat', trench: 'boot', street: 'boot', moto: 'moto', van: 'van', armour: 'tank', lorry: 'truck' };

export function orderPicture({ id, photo = null, kind = null, count = 1 }) {
  const name = photo ?? (id === 'open' ? (count === 2 && ['field', 'treeline', 'trench', 'street'].includes(kind) ? 'two' : OF_KIND[kind]) : OF_SORTIE[id] ?? id);
  return hasPicture(`orders/${name}`) ? `orders/${name}` : null;
}
