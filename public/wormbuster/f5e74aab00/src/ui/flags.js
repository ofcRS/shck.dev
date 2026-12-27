/*
 * flags.js: the language: one flag in the top right corner of the window, on
 * the paper screens only. A click opens the three, each with its flag and its
 * own name; a choice, Escape or a click anywhere else closes them again.
 *
 *   createLanguageMenu(container, settings) -> {
 *     el,
 *     setVisible(on),     in the air and in the spotter's picture it is away
 *   }
 * container is the #screens element. A choice sets settings.lang. While the menu
 * is open the keys belong to it: the window's own (Enter, Escape) are main.js's.
 * Afterwards the focus is back where it was, so Enter is the big button again.
 *
 * The names are never translated: whoever cannot read the page has to find
 * his own. Russian has the flag of the Russian Volunteer Corps, a white
 * emblem on dark blue (see NOTICE), and not the state's.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { el } from './dom.js';
import { say } from '../i18n/index.js';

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

export function createLanguageMenu(container, settings) {
  const face = el('button', { type: 'button', className: 'language', onclick: () => (open ? close() : show()) });
  const list = el('div', { className: 'languages', hidden: true });
  const root = el('div', { className: 'corner', hidden: true }, face, list);
  let open = false;
  /* What had the focus before the menu took it. */
  let before = null;

  const rows = FLAGS.map((f) => {
    const row = el('button', { type: 'button', lang: f.code, onclick: () => { settings.set({ lang: f.code }); close(); } }, flag(f), el('span', {}, f.name));
    row.setAttribute('role', 'menuitemradio');
    return row;
  });
  list.append(...rows);
  list.setAttribute('role', 'menu');
  face.setAttribute('aria-haspopup', 'menu');
  /* The subscribers hear of a new language too. */
  settings.subscribe((s) => {
    const now = FLAGS.find((f) => f.code === s.lang) ?? FLAGS.at(-1);
    face.replaceChildren(flag(now));
    face.setAttribute('aria-label', `${say('Language')}: ${now.name}`);
    rows.forEach((row, i) => {
      row.classList.toggle('chosen', FLAGS[i] === now);
      row.setAttribute('aria-checked', String(FLAGS[i] === now));
    });
  });

  function set(on) {
    open = on;
    list.hidden = !on;
    face.setAttribute('aria-expanded', String(on));
  }
  function show() {
    if (!root.contains(document.activeElement)) before = document.activeElement;
    set(true);
    rows.find((row) => row.classList.contains('chosen'))?.focus();
  }
  function close() {
    if (!open) return;
    set(false);
    before?.focus?.();
    before = null;
  }
  set(false);

  /* An event of the window itself has no place in the page. */
  const mine = (ev) => ev.target !== window && root.contains(ev.target);
  /* A press on the flag takes the focus before the click says why. */
  face.addEventListener('pointerdown', () => { if (!open) before = document.activeElement; });
  window.addEventListener('pointerdown', (ev) => { if (!mine(ev)) close(); }, true);
  window.addEventListener('keydown', (ev) => {
    if (open && ev.code === 'Escape') {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      close();
    } else if (mine(ev) && ['Enter', 'NumpadEnter', 'Space'].includes(ev.code)) {
      /* The browser presses the button; nobody else is to hear of it. */
      ev.stopPropagation();
    } else if (open) {
      /* R on the report would otherwise fly it again behind the menu. */
      ev.stopPropagation();
      if (ev.code !== 'ArrowDown' && ev.code !== 'ArrowUp') return;
      ev.preventDefault();
      const at = rows.indexOf(document.activeElement);
      rows[(at + (ev.code === 'ArrowDown' ? 1 : rows.length - 1) + rows.length) % rows.length].focus();
    }
  }, true);
  container.append(root);

  return {
    el: root,
    setVisible(on) {
      /* Another sheet, too, is no place for a menu opened on the last one. */
      close();
      root.hidden = !on;
    },
  };
}
