/*
 * choices.js: flight, help and pace as three lines of a printed form: every
 * answer is on it and the one that holds has a red pencil ring round it.
 * Used by the start screen, the order and the pause menu.
 *
 *   createChoices(settings, { notes, remark }) -> element
 *   createForm(settings, lines, { notes, remark }) -> element
 *                 the same for other settings; a line is an entry of CHOICES,
 *                 notes left out, off(values) true when it does not apply.
 *                 The words of a line are English, marked for translation
 *   choiceWords(values) -> 'assisted, as needed, quick'   how things stand
 * settings is createSettings'. A click changes it directly; whoever
 * subscribed applies it. notes: true puts what the answer means under it;
 * remark(key, value), also without notes, may return something else to say there, in the player's
 * language, or null. After its answer has changed, element.redraw() asks it
 * again; a change of language does so by itself.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { el } from './dom.js';
import { FLIGHTS, HELPS, PACES } from './settings.js';
import { say, mark, onLang } from '../i18n/index.js';

/* What each answer means, for somebody who has never flown. */
export const CHOICES = Object.freeze([
  {
    key: 'flight', label: mark('Flight'), values: FLIGHTS,
    words: { assisted: mark('assisted##flight mode'), angle: mark('angle##flight mode'), acro: mark('acro##flight mode') },
    notes: {
      assisted: mark('Let go of the keys and it stops and hangs there.'),
      angle: mark('It levels itself. Height is your business.'),
      acro: mark('It does what the sticks say, and nothing else.'),
    },
  },
  {
    key: 'help', label: mark('Help'), values: HELPS, words: { auto: mark('as needed##help'), always: mark('always##help'), off: mark('none##help') },
    notes: {
      auto: mark('Until you can do without.'),
      always: mark('An arrow to him, the whole way.'),
      off: mark('Nobody says anything.'),
    },
  },
  {
    key: 'pace', label: mark('Pace'), values: PACES, words: { quick: mark('quick##pace'), real: mark('real##pace') },
    notes: {
      quick: mark('You start in the air, close by.'),
      real: mark('You start on the ground, a kilometre away.'),
    },
  },
]);

export const choiceWords = (values) => CHOICES.map(({ key, words }) => say(words[values[key]])).join(', ');

export const createChoices = (settings, options) => createForm(settings, CHOICES, options);

export function createForm(settings, lines, { notes = false, remark = null } = {}) {
  const list = el('dl', { className: `form choices-form${notes ? ' noted' : ''}` });
  const marks = [];
  for (const { key, label, values, words, notes: meaning = {}, off = () => false } of lines) {
    const buttons = values.map((value) => {
      const button = el('button', { type: 'button', className: 'option', onclick: () => settings.set({ [key]: value }) });
      marks.push((s) => {
        button.textContent = say(words[value]);
        button.title = say(meaning[value] ?? '');
        button.classList.toggle('ringed', s[key] === value);
        button.setAttribute('aria-pressed', String(s[key] === value));
        button.disabled = off(s);
      });
      return button;
    });
    const answer = el('dd', {}, el('div', { className: 'options' }, ...buttons));
    if (notes || remark) {
      const note = el('span', { className: 'note' });
      marks.push((s) => { note.textContent = remark?.(key, s[key]) ?? (notes ? say(meaning[s[key]]) : ''); });
      answer.append(note);
    }
    const question = el('dt');
    marks.push(() => { question.textContent = say(label); });
    list.append(question, answer);
  }
  list.redraw = (s = settings.values) => marks.forEach((mark) => mark(s));
  settings.subscribe(list.redraw);
  onLang(() => list.redraw());
  return list;
}
