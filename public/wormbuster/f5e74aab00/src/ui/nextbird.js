/*
 * nextbird.js: the wait between two birds. One breath: who is left, one
 * line, one button. The picture stays visible behind it.
 *
 *   createNextBird(container) -> {
 *     show({ mission, people, seed, page, onLaunch, onAbandon, onRead }),
 *     hide(),
 *   }
 *
 * Shown while mission.state is 'next'. people is the list of createPeople
 * (or the object that holds it). onLaunch() sends the next bird
 * ({ type: 'launch' }), onAbandon() leaves them there ({ type: 'abandon' });
 * main.js also binds them to Enter and R. page and onRead(lines), both optional:
 * what the player has read already, and that he has read this now (deck.js). container is the #screens element.
 * A change of language writes it again.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { el, makeScreen, ready } from './dom.js';
import { nextKey, washerFile } from '../mission/dossier.js';
import { say, count as counted, mark, onLang } from '../i18n/index.js';

/* What has become of them: [one, two, more]. Each is a sentence. */
const COUNTED = {
  dead: [mark('One dead.'), mark('Two dead.'), mark('{n} dead.')],
  taken: [mark('One taken.'), mark('Two taken.'), mark('{n} taken.')],
  crawling: [mark('One crawling.'), mark('Two crawling.'), mark('{n} crawling.')],
  left: [mark('One left.'), mark('Two left.'), mark('{n} left.')],
};

/* 'One dead. One crawling.' With things, mission.tally's of a hunt that asks for
 * those: 'Two of six broken.' */
export function countWords(people, things = null) {
  if (things) return things.out === 0 ? say('Nothing broken yet.') : say('{n} of {all} broken.', { n: things.out, all: things.enough });
  /* The washing machine, at real pace. */
  if (people.length === 0) return say('It is still there.');
  const n = { dead: 0, taken: 0, crawling: 0, left: 0 };
  for (const p of people) n[p.health === 'dead' ? 'dead' : p.captured ? 'taken' : p.health === 'wounded' ? 'crawling' : 'left'] += 1;
  if (n.left === people.length) return people.length === 1 ? say('He is still there.') : people.length === 2 ? say('Both still there.') : say('All still there.');
  const words = Object.keys(COUNTED).filter((what) => n[what] > 0).map((what) => (n[what] > 2 ? counted(n[what], null, COUNTED[what][2]) : say(COUNTED[what][n[what] - 1])));
  /* Another bird, and nobody left: it is for the tank, or the flag. */
  if (n.crawling + n.left === 0) words.push(say('It is still there.##a tank or a flag'));
  return words.join(' ');
}

export function createNextBird(container) {
  const count = el('p', { className: 'count' });
  const line = el('p', { className: 'remark' });
  const label = el('span');
  const launch = el('button', { className: 'go' }, label, el('kbd', {}, 'ENTER'));
  const who = el('span');
  const leave = el('button', { className: 'go quiet' }, who, el('kbd', {}, 'R'));
  const screen = makeScreen(container, '', count, line, el('div', { className: 'choices' }, launch, leave));
  screen.panel.classList.add('paper', 'slip');
  screen.panel.parentElement.classList.add('see-through');

  let shown = null;
  function write() {
    const { mission, people, seed, page } = shown;
    const list = Array.isArray(people) ? people : people.list;
    const { used, total } = mission.birds;
    const things = mission.asksForThings ? mission.tally : null;
    count.textContent = countWords(list, things);
    const key = things ? null : list.length > 0 ? nextKey(mission.lastStrike, list, seed, page) : washerFile(seed, 0, page).keys.lost;
    line.textContent = key ? say(key) : '';
    label.textContent = total === Infinity ? say('BIRD {n}##button', { n: used + 1 }) : say('BIRD {n} OF {total}', { n: used + 1, total });
    const alive = list.filter((p) => p.health !== 'dead' && !p.captured).length;
    if (list.length === 0 && !things) who.textContent = say('LEAVE IT');
    else who.textContent = things || alive === 0 ? say('LEAVE IT##a tank, a flag or a load') : alive > 1 ? say('LEAVE THEM') : say('LEAVE HIM');
    return key;
  }
  onLang(() => shown && write());

  return {
    show({ mission, people, seed, page = null, onLaunch, onAbandon, onRead }) {
      shown = { mission, people, seed, page };
      const read = write();
      onRead?.(read ? [read] : []);
      launch.onclick = () => onLaunch();
      leave.onclick = () => onAbandon();
      screen.show();
      ready(launch);
    },
    hide() {
      shown = null;
      screen.hide();
    },
  };
}
