/*
 * coupons.js: the strip along the top of the start screen: ten sorties and
 * the open hunt as a strip of tear-off coupons, numbers only: the name of one
 * is on the sheet when it is in hand, and under the pointer. One that has been flown and
 * cleared is punched, the way a conductor does it; the one in hand has a red
 * pencil ring round its number. Any of them can be picked at any time.
 *
 * Under it a second, smaller strip for the specials, which have no number and no
 * place in the order: a picture each, like stamps. Theirs too is punched and
 * ringed, and their names, too, are under the pointer and on the sheet.
 *
 *   createCoupons() -> { el, show({ levels, specials, current, progress, onPick }) }
 * A click moves the ring at once; the paper follows when its sortie is drawn up.
 * A change of language writes the strip again.
 * levels is LEVELS, specials SPECIALS (without them there is one strip) and progress createProgress's (src/mission/ladder.js);
 * current is the id in hand; onPick(id) is called with an id or 'open'.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { el } from './dom.js';
import { levelWords, HEAT_MAX } from '../mission/dossier.js';
import { photograph } from './pictures.js';
import { say, onLang } from '../i18n/index.js';

export function createCoupons() {
  const strip = el('nav', { className: 'paper coupons' });
  const stamps = el('nav', { className: 'paper stamps' });
  const both = el('div', { className: 'strips' }, strip, stamps);
  let shown = null;

  function take(button) {
    for (const each of [...strip.querySelectorAll('.coupon'), ...stamps.querySelectorAll('.stamp')]) {
      each.classList.toggle('in-hand', each === button);
      each.removeAttribute('aria-current');
    }
    button.setAttribute('aria-current', 'step');
  }

  /* face: what is printed on it; name: what is read out. */
  function ticket(className, id, name, words, face, { current, done, onPick }) {
    const button = el(
      'button', { type: 'button', className, title: words.title, onclick: (ev) => { shown.current = id; take(ev.currentTarget); onPick(id); } }, ...face,
    );
    button.setAttribute('aria-label', name);
    button.classList.toggle('punched', done);
    if (id === current) {
      button.classList.add('in-hand');
      button.setAttribute('aria-current', 'step');
    }
    if (done) button.title = `${words.title}, ${say('cleared##a sortie that has been done')}`;
    return button;
  }

  const coupon = (id, number, words, { extra, ...how }) => ticket('coupon', id, `${number}. ${words.title}`, words, [el('b', {}, number), ...(extra ? [extra] : [])], how);
  const stamp = ({ id, photo }, how) => {
    const { title } = levelWords(id);
    return ticket('stamp', id, title, { title }, [photograph(`orders/${photo}`) ?? el('b', {}, title)], how);
  };

  function draw({ levels, specials = [], current, progress, onPick }) {
    const heat = progress?.heat ?? 0;
    const degrees = say('Heat {n} of {max}', { n: heat, max: HEAT_MAX });
    const warm = el('span', { className: 'heat', title: degrees },
      ...Array.from({ length: HEAT_MAX }, (_, i) => el('i', { className: i < heat ? 'lit' : '' })));
    warm.append(el('span', { className: 'unseen' }, degrees));
    strip.setAttribute('aria-label', say('Sorties'));
    strip.replaceChildren(
      el('p', { className: 'cover' }, el('b', {}, 'Wormbusters')),
      ...levels.map((level, i) => coupon(level.id, String(i + 1), levelWords(level.id), {
        current, onPick, done: progress?.done(level.id) ?? false,
      })),
      coupon('open', say('Open hunt'), { title: say('No end to it') }, {
        current, onPick, done: false, extra: warm,
      }),
    );
    strip.lastElementChild.classList.add('open-hunt');
    stamps.hidden = specials.length === 0;
    stamps.setAttribute('aria-label', say('Special sorties'));
    stamps.replaceChildren(...specials.map((level) => stamp(level, { current, onPick, done: progress?.done(level.id) ?? false })));
  }
  onLang(() => shown && draw(shown));

  return {
    el: both,
    show(options) {
      shown = { ...options };
      draw(shown);
    },
  };
}
