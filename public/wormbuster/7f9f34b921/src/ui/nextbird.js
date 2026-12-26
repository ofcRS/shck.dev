/*
 * nextbird.js: the wait between two birds. One breath: who is left, one
 * line, one button. The picture stays visible behind it.
 *
 *   createNextBird(container) -> {
 *     show({ mission, people, seed, onLaunch, onAbandon }),
 *     hide(),
 *   }
 *
 * Shown while mission.state is 'next'. people is the list of createPeople
 * (or the object that holds it). onLaunch() sends the next bird
 * ({ type: 'launch' }), onAbandon() leaves them there ({ type: 'abandon' });
 * main.js also binds them to Enter and R. container is the #screens element.
 * A change of language writes it again.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { el, makeScreen } from './dom.js';
import { nextLine, washerFile } from '../mission/dossier.js';
import { say, mark, onLang } from '../i18n/index.js';

/* What has become of them: [one, two]. Each is a sentence. */
const COUNTED = {
  dead: [mark('One dead.'), mark('Two dead.')],
  taken: [mark('One taken.'), mark('Two taken.')],
  crawling: [mark('One crawling.'), mark('Two crawling.')],
  left: [mark('One left.'), mark('Two left.')],
};

/* 'One dead. One crawling.' */
export function countWords(people) {
  /* The washing machine, at real pace. */
  if (people.length === 0) return say('It is still there.');
  const n = { dead: 0, taken: 0, crawling: 0, left: 0 };
  for (const p of people) n[p.health === 'dead' ? 'dead' : p.captured ? 'taken' : p.health === 'wounded' ? 'crawling' : 'left'] += 1;
  if (n.left === people.length) return people.length === 1 ? say('He is still there.') : say('Both still there.');
  return Object.keys(COUNTED).filter((what) => n[what] > 0).map((what) => say(COUNTED[what][n[what] === 1 ? 0 : 1])).join(' ');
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
    const { mission, people, seed } = shown;
    const list = Array.isArray(people) ? people : people.list;
    const { used, total } = mission.birds;
    count.textContent = countWords(list);
    line.textContent = list.length > 0 ? nextLine(mission.lastStrike, list, seed) : washerFile(seed).lost;
    label.textContent = total === Infinity ? say('BIRD {n}##button', { n: used + 1 }) : say('BIRD {n} OF {total}', { n: used + 1, total });
    who.textContent = list.length === 0 ? say('LEAVE IT') : list.filter((p) => p.health !== 'dead' && !p.captured).length > 1 ? say('LEAVE THEM') : say('LEAVE HIM');
  }
  onLang(() => shown && write());

  return {
    show({ mission, people, seed, onLaunch, onAbandon }) {
      shown = { mission, people, seed };
      write();
      launch.onclick = () => onLaunch();
      leave.onclick = () => onAbandon();
      screen.show();
      launch.focus();
    },
    hide() {
      shown = null;
      screen.hide();
    },
  };
}
