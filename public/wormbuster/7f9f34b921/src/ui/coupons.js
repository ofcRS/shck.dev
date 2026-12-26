/*
 * coupons.js: the strip along the top of the start screen: ten sorties and
 * the open hunt as a strip of tear-off coupons. One that has been flown and
 * cleared is punched, the way a conductor does it; the one in hand has a red
 * pencil ring round its number. Any of them can be picked at any time.
 *
 *   createCoupons() -> { el, show({ levels, current, progress, onPick }) }
 * A click moves the ring at once; the paper follows when its sortie is drawn up.
 * A change of language writes the strip again.
 * levels is LEVELS and progress createProgress's (src/mission/ladder.js);
 * current is the id in hand; onPick(id) is called with an id or 'open'.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { el } from './dom.js';
import { levelWords, HEAT_MAX } from '../mission/dossier.js';
import { say, onLang } from '../i18n/index.js';

export function createCoupons() {
  const strip = el('nav', { className: 'paper coupons' });
  let shown = null;

  function take(button) {
    for (const each of strip.querySelectorAll('.coupon')) {
      each.classList.toggle('in-hand', each === button);
      each.removeAttribute('aria-current');
    }
    button.setAttribute('aria-current', 'step');
  }

  function coupon(id, number, words, { current, done, onPick, extra }) {
    const button = el(
      'button', { type: 'button', className: 'coupon', title: words.order, onclick: (ev) => { shown.current = id; take(ev.currentTarget); onPick(id); } },
      el('b', {}, number), el('span', {}, words.title), ...(extra ? [extra] : []),
    );
    button.classList.toggle('punched', done);
    if (id === current) {
      button.classList.add('in-hand');
      button.setAttribute('aria-current', 'step');
    }
    if (done) button.append(el('span', { className: 'unseen' }, say('cleared##a sortie that has been done')));
    return button;
  }

  function draw({ levels, current, progress, onPick }) {
    const heat = progress?.heat ?? 0;
    const degrees = say('Heat {n} of {max}', { n: heat, max: HEAT_MAX });
    const warm = el('span', { className: 'heat', title: degrees },
      ...Array.from({ length: HEAT_MAX }, (_, i) => el('i', { className: i < heat ? 'lit' : '' })));
    warm.append(el('span', { className: 'unseen' }, degrees));
    strip.setAttribute('aria-label', say('Sorties'));
    strip.replaceChildren(
      el('p', { className: 'cover' }, el('b', {}, 'Wormbusters'), el('span', {}, say('Ten coupons. Not transferable.'))),
      ...levels.map((level, i) => coupon(level.id, String(i + 1), levelWords(level.id), {
        current, onPick, done: progress?.done(level.id) ?? false,
      })),
      coupon('open', say('Open hunt'), { title: say('No end to it'), order: levelWords('open').order }, {
        current, onPick, done: false, extra: warm,
      }),
    );
    strip.lastElementChild.classList.add('open-hunt');
  }
  onLang(() => shown && draw(shown));

  return {
    el: strip,
    show(options) {
      shown = { ...options };
      draw(shown);
    },
  };
}
