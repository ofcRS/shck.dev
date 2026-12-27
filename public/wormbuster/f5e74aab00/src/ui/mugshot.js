/*
 * mugshot.js: the police photograph of the washing machine: against the
 * height lines, flash on, looking straight at the camera. Drawn here, since
 * nobody was willing to pose.
 *
 *   washerMugshot() -> SVG element, 3:2, sized by whoever holds it. Its name
 *                      for whoever cannot see it is in the language of the
 *                      moment
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { say } from '../i18n/index.js';

const LINES = [22, 42, 62, 82, 102, 122].map((y, i) => (
  `<path d="M0 ${y}H180" stroke="#5f5a50" stroke-width="${i % 2 ? 0.5 : 1}"/>`
  + (i % 2 ? '' : `<text x="5" y="${y - 2}">${(6 - i) * 20}</text><text x="175" y="${y - 2}" text-anchor="end">${(6 - i) * 20}</text>`))).join('');

const PICTURE = `
<defs>
  <radialGradient id="ID-wall" cx=".46" cy=".42" r=".75"><stop offset="0" stop-color="#c9c2b0"/><stop offset=".55" stop-color="#8f8878"/><stop offset="1" stop-color="#3a372f"/></radialGradient>
  <linearGradient id="ID-body" x1="0" y1="0" x2="1" y2=".3"><stop offset="0" stop-color="#fdfdf8"/><stop offset=".7" stop-color="#e4e3da"/><stop offset="1" stop-color="#b9b8ae"/></linearGradient>
  <radialGradient id="ID-glass" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#8d979b"/><stop offset=".35" stop-color="#39424a"/><stop offset="1" stop-color="#0c1013"/></radialGradient>
  <filter id="ID-grain" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="5"/><feColorMatrix values="0 0 0 0 .1 0 0 0 0 .09 0 0 0 0 .07 0 0 0 1.1 -.5"/></filter>
</defs>
<rect width="180" height="120" fill="url(#ID-wall)"/>
<g font-family="Helvetica Neue, Arial, sans-serif" font-size="7" fill="#4a463d">${LINES}</g>
<path d="M62 30h62l7 6v82H69z" fill="#1d1b17" opacity=".55"/>
<g transform="rotate(-1.4 90 70)">
  <rect x="58" y="26" width="62" height="86" rx="2.5" fill="url(#ID-body)"/>
  <path d="M58.6 42.500h61" stroke="#a9a89d" stroke-width=".9"/>
  <rect x="62" y="30" width="17" height="8.500" rx="1" fill="#cfcec4" stroke="#a3a297" stroke-width=".6"/>
  <circle cx="92" cy="34.300" r="4.200" fill="#d6d5cb" stroke="#8d8c82" stroke-width=".8"/><path d="M92 34.300l2.500-2.800" stroke="#55544c" stroke-width="1"/>
  <rect x="101" y="31" width="14" height="6" fill="#23282a"/><path d="M103.500 34h2m1.500 0h2m1.500 0h2" stroke="#c9543f" stroke-width="1.300"/>
  <circle cx="89" cy="71" r="21.500" fill="#c8c7bd" stroke="#8b8a80" stroke-width="1"/>
  <circle cx="89" cy="71" r="15.500" fill="url(#ID-glass)" stroke="#6d6c64" stroke-width="1.200"/>
  <path d="M79 63a13 13 0 0 1 9-5" fill="none" stroke="#f4f6f4" stroke-width="2.200" stroke-linecap="round" opacity=".85"/>
  <path d="M78 79c5 4 15 5 22 0-2 6-17 8-22 0z" fill="#8a8172" opacity=".8"/>
  <path d="M110 66v10" stroke="#77766d" stroke-width="2.400" stroke-linecap="round"/>
  <path d="M61 98l9-4 4 5 7-3M108 48l6 5-3 4 6 3" fill="none" stroke="#8f8b7e" stroke-width=".9"/>
  <path d="M58.500 104c10 3 14-2 24 1s22-2 37 1v6H58.500z" fill="#6b5c45" opacity=".7"/>
</g>
<path d="M118 100c12 3 10 13 24 12s13-7 21-3" fill="none" stroke="#55534b" stroke-width="3.200" stroke-linecap="round"/>
<rect width="180" height="120" filter="url(#ID-grain)"/>`;

/* A gradient is found by its id in the whole page, and one inside a hidden
 * screen draws nothing: every copy needs its own. */
let copies = 0;

export function washerMugshot() {
  copies += 1;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 180 120');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', say('Police photograph of a washing machine'));
  svg.innerHTML = PICTURE.replaceAll('ID-', `mug${copies}-`);
  return svg;
}
