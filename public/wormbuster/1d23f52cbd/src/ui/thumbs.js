/*
 * thumbs.js: what the keys are on a sheet (briefing.js, pause.js), for whoever has
 * none: the two thumbs and the pictures on the buttons, with what they do.
 *
 *   thumbRows() -> [dt, dd, ...]     for a .form list, in the player's language
 *                                    and again after a change of it
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { el, said } from './dom.js';
import { THUMB, iconSvg } from './touchicons.js';
import { mark } from '../i18n/index.js';

const ROWS = [
  [THUMB.left.all, mark('up, down, turn##thumb')],
  [THUMB.right.all, mark('forward, back, sideways##thumb')],
  ['detonate', mark('set it off##key')],
  ['prisoner', mark('take him##key')],
  ['thermal', mark('thermal camera##key')],
  ['night', mark('night vision##key')],
  ['mode', mark('flight mode##key')],
  ['giveup', mark('give it up##key')],
];

export const thumbRows = () => ROWS.flatMap(([icon, does]) => {
  const key = el('dt');
  key.innerHTML = iconSvg(icon);
  return [key, el('dd', {}, said(does))];
});
