/*
 * flags.js: the three languages, each with its own name and a flag, in one
 * row: on the start sheet, the order and the pause sheet.
 *
 *   createFlags(settings) -> element      a click sets settings.lang
 *
 * The names are never translated: whoever cannot read the page has to find
 * his own. Russian has the flag of the Russian Volunteer Corps, a white
 * emblem on dark blue (see NOTICE), and not the state's.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { el } from './dom.js';

/* The Corps' emblem, 192 by 343. What is dark in it is the field. */
const CORPS = '#003366';
const EMBLEM = `<path d="m96 0-26 22v28h-19v20h-51v109a105 105 0 0 0 67 98l29 66 29-66a105 105 0 0 0 67-98v-109h-51v-20h-19v-28" fill="#f8fcfc"/>
<path d="m96 14-15 13v34h-19v20h-51v98a94 94 0 0 0 67 90v6l18 41 18-41v-6a94 94 0 0 0 67-90v-98h-51v-20h-19v-34z" fill="none" stroke="${CORPS}" stroke-width="10"/>
<path d="m66 85v19h-32v26l48 35v-80zm44 0v80l48-35v-26h-32v-19zm-76 69v22a74 74 0 0 0 48 69v-56zm124 0-48 35v56a74 74 0 0 0 48-69" fill="${CORPS}"/>`;

/* Each two high and three wide, but for the Union Jack, which is longer. */
const FLAGS = [
  { code: 'uk', name: 'Українська', box: '0 0 30 20', art: '<path d="M0 0h30v10H0z" fill="#0057b7"/><path d="M0 10h30v10H0z" fill="#ffd700"/>' },
  /* The emblem stands upright in the middle, seven eighths of the height. */
  { code: 'ru', name: 'Русский', box: '0 0 588 392', art: `<path d="M0 0h588v392H0z" fill="${CORPS}"/><g transform="translate(198 24.5)">${EMBLEM}</g>` },
  {
    code: 'en', name: 'English', box: '0 0 60 30',
    art: `<clipPath id="ID-quarters"><path d="M30 15h30v15zv15H0zH0V0zV0h30z"/></clipPath>
<path d="M0 0h60v30H0z" fill="#012169"/><path d="M0 0l60 30M60 0L0 30" stroke="#fff" stroke-width="6"/>
<path d="M0 0l60 30M60 0L0 30" stroke="#c8102e" stroke-width="4" clip-path="url(#ID-quarters)"/>
<path d="M30 0v30M0 15h60" stroke="#fff" stroke-width="10"/><path d="M30 0v30M0 15h60" stroke="#c8102e" stroke-width="6"/>`,
  },
];

/* A clip path is found by its id in the whole page. */
let copies = 0;

function flag({ box, art }) {
  copies += 1;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', box);
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = art.replaceAll('ID-', `flag${copies}-`);
  return svg;
}

export function createFlags(settings) {
  const buttons = FLAGS.map((f) => {
    const button = el('button', { type: 'button', lang: f.code, onclick: () => settings.set({ lang: f.code }) }, flag(f), el('span', {}, f.name));
    settings.subscribe((s) => {
      button.classList.toggle('ringed', s.lang === f.code);
      button.setAttribute('aria-pressed', String(s.lang === f.code));
    });
    return button;
  });
  return el('div', { className: 'options flags' }, ...buttons);
}
