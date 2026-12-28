/*
 * result.js: the report: one personnel file per man, the account, the last
 * line, and the way on.
 *
 * INTERFACE (docs/interfaces.md, "Briefing and result screens")
 *
 *   createResult(container) -> {
 *     show({ result, seed, level, next, offerSkip, done, heat,
 *            onNext, onRetry, onSkip, onRead }),
 *     press(code) -> bool,    Enter, KeyR or KeyN: the button with that key;
 *                             KeyO opens the files, or closes them
 *     hide(),
 *   }
 *
 * Shown while mission.state is 'result'. result is mission.result (see
 * buildResult in src/mission/mission.js). level is the sortie just flown;
 * next is the one NEXT leads to, both with an id, and next may be null;
 * offerSkip is progress.offersSkip(level.id); done, that it was cleared
 * before or now; heat is { before, after },
 * after an open hunt only. onNext() goes on, onRetry() flies the same again,
 * onSkip() gives the sortie up for good. onRead(lines), optional, hears the
 * English of the lines, and the paths of the pictures, that can be seen now:
 * once for what lies on the table and once for each file that is opened. That,
 * and nothing before it, is when a line counts as told (src/mission/deck.js).
 * main.js hands Enter, R, N and O to
 * press, so a key does what the button with its name on it says.
 * container is the #screens element.
 *
 *   reportChoices({ outcome, open, offerSkip, done }) -> [{ id, label, codes, key }]
 * is the pure part: which buttons, the first of them the big one. label is
 * English, marked for translation.
 *
 * LANGUAGE. The mission has written the files, the account and the last line
 * into its result in the language of that moment. Here they are written once
 * more from the same seed and the same result.page (dossier.js), so that a
 * change of language changes the whole report and not one of its lines.
 *
 * A SHEET, on the table: the last picture there is of him, or else a thing out of
 * his pocket; his portrait, name and age, one line about him and one on how it
 * ended (remarks.js). No more than sixty words, which tests/words.test.js counts.
 * Everything else is behind OPEN FILE. Dead with his hands up: HANDS_UP is the
 * line, and there is no joke behind it. Wounded: what fell out of his pocket.
 * Escaped: nobody knows who he is.
 * THE LAST PICTURE: a man's entry in result.strikes[].casualties[] may have
 * still, { url }, and that is all this knows of it.
 * There are two files at most, however many they were: a truck has eighteen men
 * and one clerk.
 * THINGS, where the hunt asked for some: a sheet of the inventory, what of each
 * kind is broken; at most one file, if anybody has come into it, and where the
 * inventory is short a line for each of the others who have.
 * The same for a vehicle that was asked for and is gone.
 * MORE THAN TWO of them: the others share a sheet with a line for each, his name
 * if that is known and his stamp (filed below says who is who).
 *
 * Every size in the report is in units of --u, a share of the window, so
 * two files fit without scrolling at any 16:9 size.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { el, makeScreen, ready, said, fold } from './dom.js';
import { HANDS_UP, makeFile, closing, lostNote, lostKey, washerFile, levelWords, vehicleName, heatLine, heatKey } from '../mission/dossier.js';
import { manRemarks } from '../mission/remarks.js';
import { PROP_TYPES } from '../targets/props.js';
import { washerMugshot } from './mugshot.js';
import { stillOf } from './still.js';
import { photograph } from './pictures.js';
import { fateStamp, washerStamp, kindWord, headline, howWords, strikeWords, clock, pad } from './words.js';
import { say, count, mark, onLang } from '../i18n/index.js';

const SHEETS = 2;
/* An inventory of so many lines leaves room for a roll beside it. */
const SHORT = 3;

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

const LABELS = { before: mark('Before'), reason: mark('Signed for'), service: mark('Service') };
const labelled = (what, text, className = 'about') => el('p', { className }, el('i', {}, say(what)), text);
const captioned = (photo, text) => el('figure', {}, ...(photo ? [photo] : []), el('figcaption', {}, text));

/* Whose file is put on the table, and who gets a line: { files, others }. There
 * is room for those there is most to say about. A truck has more men than there
 * are portraits: not the same face twice on one table. */
const RANK = { dead: 0, captured: 0, wounded: 1, escaped: 2 };
function filed(result) {
  if (result.things) {
    const [first = null, ...rest] = result.people.filter((p) => p.fate !== 'escaped').sort((a, b) => RANK[a.fate] - RANK[b.fate]);
    return { files: first ? [first] : [], others: result.things.kinds.length > SHORT ? [] : rest };
  }
  if (result.machines) {
    const files = result.people.filter((p) => p.fate !== 'escaped').sort((a, b) => RANK[a.fate] - RANK[b.fate]).slice(0, 1);
    return { files, others: result.people.filter((p) => !files.includes(p)) };
  }
  if (result.people.length <= SHEETS) return { files: result.people, others: [] };
  const [first, ...rest] = [...result.people].sort((a, b) => (stillOf(result, b.id) ? 1 : 0) - (stillOf(result, a.id) ? 1 : 0) || RANK[a.fate] - RANK[b.fate]);
  const same = rest.filter((p) => RANK[p.fate] === RANK[rest[0].fate]);
  const files = [first, same.find((p) => p.file.portrait !== first.file.portrait) ?? rest[0]];
  return { files, others: result.people.filter((p) => !files.includes(p)) };
}

/* A sheet as { sheet, file, front, behind }: file what can be opened, or null;
 * front and behind what onRead is told when it lies there and when it is
 * opened. */
function sheetOf({ className, stamp, evidence, particulars, inside, front, behind }) {
  const sheet = el('article', { className: `paper file ${className}` });
  if (stamp) sheet.append(el('span', { className: 'rubber' }, stamp));
  sheet.append(
    el('div', { className: 'evidence' }, ...evidence.filter(Boolean)),
    el('div', { className: 'particulars' }, ...particulars.filter(Boolean)),
  );
  const file = inside ? fold(el('span', {}, say('OPEN FILE'), el('kbd', {}, 'O')), el('div', { className: 'inside' }, ...inside.filter(Boolean))) : null;
  if (file) sheet.append(file);
  return { sheet, file, front, behind };
}

function fileSheet(man, result, seed, remark) {
  const { page } = result;
  const f = makeFile(seed, man.id, page);
  const flat = man.fate === 'dead' && man.surrendered;
  const known = man.fate === 'dead' || man.fate === 'captured';
  const still = stillOf(result, man.id);
  const pocket = photograph(`pockets/${f.pocketImage}`, f.pocket[0]);
  const last = still && el('div', { className: 'photo still' }, el('img', { src: still.url, alt: say('The last picture of him') }));

  if (!known) {
    const hurt = man.fate === 'wounded';
    const shamed = hurt && man.surrendered;
    return sheetOf({
      className: man.fate, stamp: fateStamp(man.fate),
      evidence: [last, !last && hurt && captioned(pocket, f.pocket[0])],
      particulars: [
        el('p', { className: 'who unknown' }, el('b', {}, say('Not known'))),
        el('p', { className: 'ending' }, shamed ? say(HANDS_UP) : remark?.text ?? lostNote(man.fate, seed, man.id, page)),
      ],
      front: [
        shamed ? null : remark?.key ?? lostKey(man.fate, seed, man.id, page),
        ...(hurt && !last ? [f.keys.pocket[0], `pockets/${f.pocketImage}`] : []),
      ],
    });
  }
  const object = [f.keys.pocket[0], `pockets/${f.pocketImage}`];
  const rest = Object.keys(LABELS).filter((what) => what !== f.about);
  const paid = man.fate === 'dead' && !flat;
  const gift = paid && f.paidImage ? photograph(f.paidImage === 'gift' ? 'pockets/gift' : `paid/${f.paidImage}`, f.paid) : null;
  return sheetOf({
    className: man.fate, stamp: flat ? null : fateStamp(man.fate),
    evidence: [last ?? captioned(pocket, f.pocket[0])],
    particulars: [
      photograph(`portraits/${f.portrait}`, f.name, 'portrait'),
      el('p', { className: 'who' }, el('b', {}, f.name), ' ', count(f.age, null, '{n}##his age, after his name')),
      labelled(LABELS[f.about], f[f.about]),
      el('p', { className: 'ending' }, flat ? say(HANDS_UP) : remark?.text ?? howWords(man)),
    ],
    inside: [
      el('div', { className: 'things' }, ...[
        last && captioned(pocket, f.pocket[0]),
        gift && captioned(gift, f.paid),
        el('blockquote', {}, el('cite', {}, f.messageTo), f.message)].filter(Boolean)),
      el('dl', { className: 'form' }, ...rows([
        [say('From'), f.region], [say('Family'), f.family],
        ...rest.map((what) => [say(LABELS[what]), f[what]]),
        [say('Pockets'), f.pocket[1]],
        ...(remark || flat ? [[man.fate === 'dead' ? say('Cause') : say('Taken##how he was captured'), howWords(man)]] : []),
        ...(paid && !gift ? [[say('Paid'), f.paid]] : []),
        ...(man.fate === 'captured' ? [[say('Remarks'), f.prisoner]] : []),
      ])),
    ],
    front: [f.keys[f.about], `portraits/${f.portrait}`, remark?.key, ...(last ? [] : object)],
    behind: [...rest.map((what) => f.keys[what]), f.keys.pocket[1], f.keys.message, ...(last ? object : []),
      paid ? f.keys.paid : null, man.fate === 'captured' ? f.keys.prisoner : null],
  });
}

/* A line each: his name, if that is known, and what became of him. */
function rollSheet(men, seed, page) {
  return el('article', { className: 'paper file roll' },
    el('h2', {}, say('The others')),
    el('ol', {}, ...men.map(({ id, fate }) => el('li', { className: fate },
      el('b', {}, fate === 'dead' || fate === 'captured' ? makeFile(seed, id, page).name : say('Not known')), el('i', {}, fateStamp(fate))))),
  );
}

/* What of each kind there was, and what of that is written off. */
function inventorySheet({ kinds }) {
  return el('article', { className: 'paper file roll inventory' },
    el('h2', {}, say('Inventory')),
    el('ol', {}, ...kinds.map(({ type, out, all }) => el('li', { className: out > 0 ? 'dead' : 'escaped' },
      el('b', {}, PROP_TYPES[type] ? say(PROP_TYPES[type].name) : vehicleName(type)), el('i', {}, all === 1 ? (out === 1 ? say('WRITTEN OFF') : say('INTACT')) : say('{n} of {all}##how many of the men are dead, hurt or taken', { n: out, all }))))),
  );
}

/* The washing machine has one too. Somebody filled it in to the end. */
function washerSheet(result, seed) {
  const f = washerFile(seed, result.page?.turn ?? 0, result.page);
  const done = result.outcome === 'cleared';
  const bird = result.birdsUsed === 1 ? say('Bird 1. It did not move.') : say('Bird {n}. It had not moved for any of them.', { n: result.birdsUsed });
  return sheetOf({
    className: `washer ${done ? 'dead' : 'escaped'}`, stamp: washerStamp(done ? 'dead' : 'escaped'),
    evidence: [el('div', { className: 'photo mugshot' }, washerMugshot())],
    particulars: [
      el('p', { className: 'who' }, el('b', {}, f.name), count(f.age, null, ', {n}##its age, after its name')),
      labelled(LABELS.reason, f.reason),
      el('p', { className: 'ending' }, done ? bird : f.lost),
    ],
    inside: [
      el('blockquote', {}, el('cite', {}, f.messageTo), f.message),
      el('dl', { className: 'form' }, ...rows([
        [say('From'), f.region], [say('Family'), f.family], [say('Before'), f.before], [say('Service'), f.service],
        [done ? say('In the drum') : say('Believed to be in the drum'), f.pocket.join(' ')],
        ...(done ? [[say('Paid'), f.paid]] : []),
      ])),
    ],
    front: [f.keys.reason, done ? null : f.keys.lost],
    behind: [f.keys.before, f.keys.service, ...f.keys.pocket, f.keys.message, done ? f.keys.paid : null],
  });
}

export function createResult(container) {
  const title = el('h1', { className: 'outcome' });
  const where = el('p', { className: 'form-no' });
  const sheets = el('div', { className: 'files' });
  const ledger = el('dl');
  const log = el('ol', { className: 'log' });
  const line = el('p', { className: 'closing' });
  const account = fold(said('Account'), ledger, log);
  const warmth = el('p', { className: 'warmth' });
  const onward = el('p', { className: 'onward' });
  const choices = el('div', { className: 'choices' });
  const screen = makeScreen(
    container, '',
    el('header', { className: 'report-head' }, title, where),
    sheets,
    el('section', { className: 'end' }, line, warmth, onward, choices, el('div', { className: 'paper ledger' }, account)),
  );
  screen.panel.classList.add('desk', 'report');
  screen.panel.parentElement.classList.add('opaque');

  let shown = null;
  /* What lies there: sheetOf's. */
  let papers = [];
  function write() {
    const { result, seed, level = null, next = null, heat = null } = shown;
    const end = closing(result, seed, result.page);
    const remarks = manRemarks(result, seed);
    /* A file that is open stays open in another language. */
    const open = papers.map(({ file }) => file?.open ?? false);
    const own = level?.words;
    const kind = kindWord(result.kind, own);
    /* A hunt that asks for a number of them says how many it was. */
    const flown = {
      kind: result.enough === undefined && !result.things ? kind
        : `${kind}, ${say('{n} of {all}##how many of the men are dead, hurt or taken', { n: result.things?.out ?? result.out, all: result.things?.all ?? result.people.length })}`,
      time: clock(result.flightTime),
    };
    title.textContent = headline(result, own);
    where.textContent = level && level.id !== 'open'
      ? say('{title}, {kind}, {time} in the air', { title: levelWords(level.id).title, ...flown })
      : say('Hunt {number}, {kind}, {time} in the air', { number: pad(seed, 6), ...flown });
    const { files, others } = filed(result);
    papers = result.kind === 'washer' ? [washerSheet(result, seed)] : files.map((m) => fileSheet(m, result, seed, remarks.get(m.id)));
    papers.forEach(({ file, behind }, i) => {
      if (!file) return;
      file.open = open[i] ?? false;
      let told = file.open;
      file.addEventListener('toggle', () => {
        if (file.open && !told) shown?.onRead?.(behind);
        told ||= file.open;
      });
    });
    const inventory = result.things ?? result.machines;
    sheets.replaceChildren(...papers.map(({ sheet }) => sheet), ...(others.length > 0 ? [rollSheet(others, seed, result.page)] : []), ...(inventory ? [inventorySheet(inventory)] : []));
    sheets.classList.toggle('crowd', others.length > 0);
    ledger.replaceChildren(...rows(end.ledger));
    /* With no limit of birds only the last few are worth the paper. */
    log.replaceChildren(...result.strikes.slice(-5).map((s) => el('li', {}, say('Bird {n}: {what}', { n: s.bird, what: strikeWords(s) }))));
    warmth.textContent = heat ? heatLine(heat.before, heat.after, seed, result.page) : '';
    line.textContent = end.line;
    const goesOn = buttons[0]?.id === 'next' && next && next.id !== level?.id;
    onward.replaceChildren(...(goesOn ? [say('Next: {title}', { title: levelWords(next.id).title })] : []));
    buttons.forEach(({ label, face }) => { face.textContent = say(label); });
    return [end.key, heat && heatKey(heat.before, heat.after, seed, result.page), ...papers.flatMap(({ front }) => front)];
  }
  /* All of them open, or none. */
  function openFiles() {
    const files = papers.map(({ file }) => file).filter(Boolean);
    const open = files.some((file) => !file.open);
    for (const file of files) file.open = open;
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
      papers = [];
      account.open = false;
      screen.panel.classList.toggle('single', result.things ? filed(result).files.length === 0 : result.people.length < 2);
      buttons = reportChoices({ outcome: result.outcome, open: level?.id === 'open', offerSkip, done })
        .map((choice) => ({ ...choice, face: document.createTextNode('') }));
      keys = new Map([['KeyO', openFiles]]);
      choices.replaceChildren(...buttons.map(({ id, face, codes, key }, i) => {
        for (const code of codes) keys.set(code, does[id]);
        return el('button', { className: i === 0 ? 'go first' : 'go', onclick: () => does[id]() }, face, el('kbd', {}, key));
      }));
      const lines = write();
      options.onRead?.(lines.filter(Boolean));
      screen.show();
      ready(choices.firstElementChild);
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
