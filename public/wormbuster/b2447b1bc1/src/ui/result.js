/*
 * result.js: the report: one personnel file per man, the account, the last
 * line, and the way on.
 *
 * INTERFACE (docs/interfaces.md, "Briefing and result screens")
 *
 *   createResult(container) -> {
 *     show({ result, seed, level, next, offerSkip, done, again, heat,
 *            onNext, onRetry, onSkip }),
 *     press(code) -> bool,    Enter, KeyR or KeyN: the button with that key
 *     hide(),
 *   }
 *
 * Shown while mission.state is 'result'. result is mission.result (see
 * buildResult in src/mission/mission.js). level is the sortie just flown;
 * next is the one NEXT leads to, both with an id, and next may be null;
 * offerSkip is progress.offersSkip(level.id); done, that it was cleared
 * before or now; again, how often this report has been read before; heat is { before, after },
 * after an open hunt only. onNext() goes on, onRetry() flies the same again,
 * onSkip() gives the sortie up for good. main.js hands Enter, R and N to
 * press, so a key does what the button with its name on it says.
 * container is the #screens element.
 *
 *   reportChoices({ outcome, open, offerSkip, done }) -> [{ id, label, codes, key }]
 * is the pure part: which buttons, the first of them the big one. label is
 * English, marked for translation.
 *
 * LANGUAGE. The mission has written the files, the account and the last line
 * into its result in the language of that moment. Here they are written once
 * more from the same seed (dossier.js), so that a change of language changes
 * the whole report.
 *
 * WHAT A FILE SHOWS depends on how it ended. Dead: everything, and what came
 * after. Captured: everything, and how he is getting on. Dead with his hands
 * up: everything, then HANDS_UP and nothing after it. Wounded: what fell out
 * of his pocket. Escaped: an empty form, because he still has the rest.
 *
 * Every size in the report is in units of --u, a share of the window, so
 * two files fit without scrolling at any 16:9 size.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { el, makeScreen, said } from './dom.js';
import { HANDS_UP, makeFile, closing, lostNote, washerFile, levelWords, heatLine } from '../mission/dossier.js';
import { washerMugshot } from './mugshot.js';
import { fateStamp, washerStamp, kindWord, headline, howWords, strikeWords, clock, pad } from './words.js';
import { say, count, mark, onLang } from '../i18n/index.js';

const POCKETS = new URL('../../assets/pockets/', import.meta.url);

/* A cleared sortie goes on, a failed one is flown again; the open hunt
 * always goes on, there being nothing to finish. One that was cleared some
 * other day may be left as it is. */
export function reportChoices({ outcome, open = false, offerSkip = false, done = false }) {
  if (outcome === 'cleared' || open) {
    return [{ id: 'next', label: mark('NEXT'), codes: ['Enter'], key: 'ENTER' }, { id: 'retry', label: mark('RETRY'), codes: ['KeyR'], key: 'R' }];
  }
  const out = [{ id: 'retry', label: mark('RETRY'), codes: ['Enter', 'KeyR'], key: 'ENTER' }];
  if (done) out.push({ id: 'next', label: mark('NEXT'), codes: ['KeyN'], key: 'N' });
  else if (offerSkip) out.push({ id: 'skip', label: mark('SKIP'), codes: ['KeyN'], key: 'N' });
  return out;
}

function rows(pairs) {
  return pairs.flatMap(([k, v, className]) => [el('dt', {}, k), el('dd', { className: className ?? '' }, v)]);
}

/* The photograph, or the space for one. */
function photograph(name, note) {
  const frame = el('div', { className: name ? 'photo' : 'photo none' });
  const blank = () => { frame.className = 'photo none'; frame.replaceChildren(el('span', {}, note)); };
  if (name) frame.append(el('img', { src: new URL(`${name}.jpg`, POCKETS).href, alt: note, onerror: blank }));
  else blank();
  return frame;
}

/* The questions of the form, and what is known. */
const particulars = ({ region = '', family = '', before = '', reason = '', service = '' }) => [
  [say('From'), region], [say('Family'), family], [say('Before'), before], [say('Signed for'), reason], [say('Service'), service],
];

function fileSheet(man, seed) {
  const f = makeFile(seed, man.id);
  const flat = man.fate === 'dead' && man.surrendered;
  const known = man.fate === 'dead' || man.fate === 'captured';
  /* The family's kitchen table is only for the family of a dead man. */
  const photo = man.fate === 'dead' && !flat ? f.pocketImage : f.pocketPhoto;
  const sheet = el('article', { className: `paper file ${man.fate}` });
  const stamp = flat ? [] : [el('span', { className: 'rubber' }, fateStamp(man.fate))];

  const left = el('div', { className: 'evidence' });
  if (known) {
    left.append(
      photograph(photo, say('No photograph')),
      el('h3', {}, photo === 'gift' ? say('Received by the family') : say('Pockets')),
      el('ul', {}, ...(photo === 'gift' ? [f.paid] : f.pocket).map((t) => el('li', {}, t))),
    );
    if (photo === 'gift') left.append(el('h3', {}, say('Pockets')), el('ul', {}, ...f.pocket.slice(2).map((t) => el('li', {}, t))));
  } else if (man.fate === 'wounded') {
    left.append(photograph(f.pocketPhoto, say('No photograph')), el('h3', {}, say('Dropped')), el('ul', {}, el('li', {}, f.pocket[0])));
  } else {
    left.append(photograph(null, say('No photograph')), el('h3', {}, say('Pockets')), el('ul', {}, el('li', {}, say('With him.'))));
  }

  const right = el('div', { className: 'particulars' });
  if (known) {
    right.append(
      el('p', { className: 'who' }, el('b', {}, f.name), ' ', count(f.age, null, '{n}##his age, after his name')),
      el('dl', { className: 'form' }, ...rows([
        ...particulars(f),
        [man.fate === 'dead' ? say('Cause') : say('Taken##how he was captured'), howWords(man)],
      ])),
      el('blockquote', {}, el('cite', {}, f.messageTo), f.message),
    );
    if (flat) right.append(el('p', { className: 'hands-up' }, say(HANDS_UP)));
    else if (man.fate === 'captured') right.append(el('p', { className: 'after' }, el('i', {}, say('Remarks')), f.prisoner));
    else if (photo !== 'gift') right.append(el('p', { className: 'after' }, el('i', {}, say('Paid')), f.paid));
  } else {
    right.append(
      el('p', { className: 'who unknown' }, el('b', {}, say('Not known'))),
      el('dl', { className: 'form blank' }, ...rows([...particulars({}), [say('Cause'), howWords(man)]])),
      el('p', { className: 'after' }, el('i', {}, say('Remarks')), lostNote(man.fate, seed, man.id)),
    );
    if (man.surrendered && man.fate === 'wounded') right.append(el('p', { className: 'hands-up' }, say(HANDS_UP)));
  }
  sheet.append(el('header', {}, el('span', {}, say('Personal file')), el('span', {}, say('Form 9, sheet {n}', { n: man.id + 1 }))), ...stamp, left, right);
  return sheet;
}

/* The washing machine has one too. Somebody filled it in to the end. */
function washerSheet(result, seed, again) {
  const f = washerFile(seed, again);
  const done = result.outcome === 'cleared';
  const sheet = el('article', { className: `paper file washer ${done ? 'dead' : 'escaped'}` });
  const bird = result.birdsUsed === 1 ? say('Bird 1. It did not move.') : say('Bird {n}. It had not moved for any of them.', { n: result.birdsUsed });
  sheet.append(
    el('header', {}, el('span', {}, say('Personal file')), el('span', {}, say('Form 9, sheet 1. No form exists for appliances'))),
    el('span', { className: 'rubber' }, washerStamp(done ? 'dead' : 'escaped')),
    el('div', { className: 'evidence' },
      el('div', { className: 'photo mugshot' }, washerMugshot()),
      el('h3', {}, done ? say('In the drum') : say('Believed to be in the drum')),
      el('ul', {}, ...f.pocket.map((t) => el('li', {}, t)))),
    el('div', { className: 'particulars' },
      el('p', { className: 'who' }, el('b', {}, f.name), count(f.age, null, ', {n}##its age, after its name')),
      el('dl', { className: 'form' }, ...rows([
        ...particulars(f),
        [say('Cause'), done ? bird : say('None.')],
      ])),
      el('blockquote', {}, el('cite', {}, f.messageTo), f.message),
      el('p', { className: 'after' }, el('i', {}, done ? say('Paid') : say('Remarks')), done ? f.paid : f.lost)),
  );
  return sheet;
}

export function createResult(container) {
  const title = el('h1', { className: 'outcome' });
  const where = el('p', { className: 'form-no' });
  const sheets = el('div', { className: 'files' });
  const ledger = el('dl');
  const log = el('ol', { className: 'log' });
  const line = el('p', { className: 'closing' });
  const warmth = el('p', { className: 'warmth' });
  const onward = el('p', { className: 'onward' });
  const choices = el('div', { className: 'choices' });
  const screen = makeScreen(
    container, '',
    el('header', { className: 'report-head' }, title, where),
    sheets,
    el('section', { className: 'paper ledger' }, el('h2', {}, said('Account')), ledger),
    el('section', { className: 'end' }, line, warmth, log, onward, choices),
  );
  screen.panel.classList.add('desk', 'report');
  screen.panel.parentElement.classList.add('opaque');

  let shown = null;
  function write() {
    const { result, seed, level = null, next = null, again = 0, heat = null } = shown;
    const men = result.people;
    const account = closing(result, seed);
    const flown = { kind: kindWord(result.kind), time: clock(result.flightTime) };
    title.textContent = headline(result);
    where.textContent = level && level.id !== 'open'
      ? say('{title}, {kind}, {time} in the air', { title: levelWords(level.id).title, ...flown })
      : say('Hunt {number}, {kind}, {time} in the air', { number: pad(seed, 6), ...flown });
    sheets.replaceChildren(...(result.kind === 'washer' ? [washerSheet(result, seed, again)] : men.map((m) => fileSheet(m, seed))));
    ledger.replaceChildren(...rows(account.ledger));
    /* With no limit of birds only the last few are worth the paper. */
    log.replaceChildren(...result.strikes.slice(-5).map((s) => el('li', {}, say('Bird {n}: {what}', { n: s.bird, what: strikeWords(s) }))));
    warmth.textContent = heat ? heatLine(heat.before, heat.after, seed) : '';
    line.textContent = account.line;
    const goesOn = buttons[0]?.id === 'next' && next && next.id !== level?.id;
    onward.replaceChildren(...(goesOn ? [el('b', {}, `${levelWords(next.id).title}. `), levelWords(next.id).order] : []));
    buttons.forEach(({ label, face }) => { face.textContent = say(label); });
  }
  onLang(() => shown && write());

  /* What there is to press: reportChoices', each with its text node. */
  let buttons = [];
  /* code of a key -> what it does now. */
  let keys = new Map();

  return {
    show(options) {
      const { result, level = null, offerSkip = false, done = false, onNext, onRetry, onSkip } = options;
      const does = { next: onNext, retry: onRetry, skip: onSkip };
      shown = options;
      screen.panel.classList.toggle('single', result.people.length < 2);
      buttons = reportChoices({ outcome: result.outcome, open: level?.id === 'open', offerSkip, done })
        .map((choice) => ({ ...choice, face: document.createTextNode('') }));
      keys = new Map();
      choices.replaceChildren(...buttons.map(({ id, face, codes, key }, i) => {
        for (const code of codes) keys.set(code, does[id]);
        return el('button', { className: i === 0 ? 'go first' : 'go', onclick: () => does[id]() }, face, el('kbd', {}, key));
      }));
      write();
      screen.show();
      choices.firstElementChild.focus();
    },
    press(code) {
      const act = keys.get(code);
      act?.();
      return Boolean(act);
    },
    hide() {
      shown = null;
      keys = new Map();
      screen.hide();
    },
  };
}
