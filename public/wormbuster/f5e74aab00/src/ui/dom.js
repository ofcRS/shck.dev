/*
 * dom.js: the few helpers every menu screen shares.
 *
 *   el('button', { className: 'x', onclick }, 'text', child, ...)
 *   makeScreen(container, title, ...children) -> { panel, show, hide }
 *                    a hidden full-window screen holding one panel; .open
 *                    shows it. title is English, '' for no heading. Paper
 *                    (.desk) that is too high for the window, in a language
 *                    with longer words or with one more line on it, is drawn
 *                    a little smaller until it fits
 *   ready(button)    this is the one Enter presses. It has the focus, and on glass
 *                    the paper stays at its head
 *   said(key, values) -> a Text node that says it in the player's language
 *                    and says it again after a change of language
 *   live(fn)         fn() now and after every change of language
 *   fold(label, ...children) -> <details>, closed: what is there for whoever
 *                    asks. label is an element or what said() gives. A finger that
 *                    opens it gets to see it: the paper comes up as far as it takes
 *
 * said and live are for what is made once and kept: they are never let go.
 * What a show() makes anew is made with say(), and the screen draws itself
 * again when the language changes.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { say, onLang } from '../i18n/index.js';

export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

export function live(fn) {
  fn();
  onLang(fn);
}

export function said(key, values) {
  const node = document.createTextNode('');
  live(() => { node.data = say(key, values); });
  return node;
}

export function fold(label, ...children) {
  /* Opened by hand, and not by a sheet that is written once more. */
  let asked = false;
  const head = el('summary', { onclick: () => { asked = true; } }, label);
  const node = el('details', { className: 'fold' }, head, ...children);
  node.addEventListener('toggle', (ev) => {
    if (ev.target !== node) return;
    if (asked && node.open && window.matchMedia('(pointer: coarse)').matches) {
      node.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    asked = false;
  });
  return node;
}

export function ready(button) {
  button.focus({ preventScroll: window.matchMedia('(pointer: coarse)').matches });
}

/* No smaller than this, or nobody can read it; then it scrolls. */
const SMALLEST = 0.78;
const STEP = 0.02;
/* A tall window has one column that may scroll: styles.css. So may a sheet on a
 * phone, where nothing gets smaller than a thumb: touch.css. */
const PHONE = '(pointer: coarse) and (max-height: 500px)';
const SCROLLS = `(max-aspect-ratio: 5/4), ${PHONE}`;

function fit(panel) {
  panel.style.removeProperty('--fit');
  if (window.matchMedia(SCROLLS).matches) return;
  for (let k = 1; panel.scrollHeight * k > window.innerHeight + 1 && k > SMALLEST;) {
    k -= STEP;
    panel.style.setProperty('--fit', k.toFixed(2));
  }
}

export function makeScreen(container, title, ...children) {
  const heading = title === '' ? [] : [el('h1', {}, said(title))];
  const panel = el('div', { className: 'panel' }, ...heading, ...children);
  const screen = el('div', { className: 'screen' }, panel);
  container.appendChild(screen);
  const refit = () => { if (screen.matches('.open') && panel.matches('.desk')) fit(panel); };
  /* Whatever is written on it later; it is told before the next picture. */
  new MutationObserver(refit).observe(panel, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'open'] });
  window.addEventListener('resize', refit);
  /* What is fixed over it, the flag, makes room: touch.css. */
  panel.addEventListener('scroll', () => container.classList.toggle('pushed-up', panel.scrollTop > 8), { passive: true });
  return {
    panel,
    show() {
      screen.classList.add('open');
      panel.scrollTop = 0;
      container.classList.remove('pushed-up');
      refit();
    },
    hide() { screen.classList.remove('open'); },
  };
}
