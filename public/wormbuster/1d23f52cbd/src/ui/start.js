/*
 * start.js: what is on the screen before a sortie. One key from here to
 * flying.
 *
 *   createStart(container, settings, { switches, sticks, radio, phone }) -> {
 *     show({ mission, terrain, seed, level, levels, specials, progress, onLaunch,
 *            onPick, onRead }),
 *     hide(),
 *     update(),     every frame while shown: the names of the switches
 *   }
 *
 * Shown while mission.state is 'briefing'. level is the sortie in hand
 * (LEVELS, SPECIALS or openLevel of src/mission/ladder.js), levels is LEVELS,
 * specials SPECIALS, progress createProgress's, settings createSettings'. switches, optional, makes rows
 * for the form, [dt, dd, ...]: one line about the radio's switches, once for
 * the slip and once for the order; it keeps them up to date and hidden when
 * there is no radio. sticks, optional, makes the line about sticks that are not
 * calibrated (createSticksLine), kept up to date by its maker too. radio, optional, is createSwitches' (src/input/switches.js):
 * the list of keys on the order names the switches that are set. phone, optional,
 * is createPhone's (phone.js): the list is of thumbs then, and one line says once how
 * the game gets the whole screen of an iPhone. onLaunch() is FLY, also Enter
 * in main.js; onPick(id) wants another sortie, or 'open'; onRead(lines), optional,
 * hears the English of what is now on the sheet (deck.js).
 *
 * FEW WORDS. The slip says which sortie, its name, one sentence and FLY, beside
 * a photograph of the target. Everything there is to choose or to know besides
 * is folded into one line that says how things stand; tests/words.test.js counts
 * what is left.
 *
 * A sortie of the ladder, or a special, in quick pace gets a slip of paper beside the live
 * picture: the drone hangs in the air already, so the picture has to be
 * drawn behind this, with the display off and no static. The left two fifths
 * and a strip along the top are covered; what the camera looks at stays
 * free. The open hunt, and any sortie in real pace, gets the whole order
 * with its map (briefing.js). show decides, so whoever changes the pace in
 * between has to call it again, with the mission for that pace. A change of
 * language writes it again by itself.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { el, makeScreen, ready, said, fold } from './dom.js';
import { createBriefing } from './briefing.js';
import { createChoices, choiceWords } from './choices.js';
import { createCoupons } from './coupons.js';
import { washerMugshot } from './mugshot.js';
import { orderPicture, photograph } from './pictures.js';
import { numberWord, bestWords, whereWords } from './words.js';
import { levelWords } from '../mission/dossier.js';
import { say, mark, onLang } from '../i18n/index.js';

/* 'Flight, help, pace: assisted, as needed, quick', and under it the form. */
export function foldedChoices(settings, options, ...before) {
  const how = el('span', { className: 'how' });
  const form = createChoices(settings, options);
  /* The subscribers hear of a new language too. */
  settings.subscribe(() => { how.textContent = choiceWords(settings.values); });
  const label = el('span', {}, said('Flight, help, pace'), ' ', how);
  return { form, el: fold(label, ...before, form) };
}

function createSlip(container, settings, { switches, sticks, phone }) {
  const coupons = createCoupons();
  const number = el('p', { className: 'form-no' });
  const title = el('h2', { className: 'sortie' });
  const order = el('p', { className: 'intel' });
  const facts = el('dl', { className: 'form' });
  const where = el('dd');
  const whereabouts = el('dl', { className: 'form' }, el('dt', {}, said('Where')), where);
  const fly = el('button', { className: 'go' }, said('FLY##the big button'), el('kbd', {}, 'ENTER'));
  const home = el('p', { className: 'home', hidden: true }, said('For the whole screen: Share, Add to Home Screen.'));
  const target = el('div', { className: 'target' });
  const choices = foldedChoices(settings, { notes: true }, facts);
  choices.form.append(...(switches?.() ?? []));
  const screen = makeScreen(
    container, mark('Sortie'),
    coupons.el,
    el('div', { className: 'paper start-sheet' }, target, number, title, order, whereabouts, choices.el, home, ...(sticks ? [sticks()] : []), fly),
  );
  screen.panel.classList.add('desk', 'start');
  screen.panel.parentElement.classList.add('beside');

  /* Whoever wants nobody to say anything gets it in writing. */
  const showWhere = (s) => { whereabouts.hidden = s.help !== 'off'; };
  settings.subscribe(showWhere);

  let shown = null;
  function write() {
    const { mission, level, levels, specials = [], progress } = shown;
    const words = levelWords(level.id);
    const at = levels.findIndex((l) => l.id === level.id);
    const best = progress?.best(level.id);
    number.textContent = at >= 0 ? say('Sortie {n} of {total}', { n: at + 1, total: levels.length })
      : say('Special {n} of {total}', { n: specials.findIndex((l) => l.id === level.id) + 1, total: specials.length });
    title.textContent = words.title;
    order.textContent = words.order;
    const photo = level.target === 'washer' ? el('div', { className: 'photo mugshot' }, washerMugshot()) : photograph(orderPicture(level) ?? '', '', 'mugshot');
    target.replaceChildren(...(photo ? [photo] : []));
    order.classList.toggle('beside-photo', photo !== null);
    facts.replaceChildren(...[
      [say('New'), words.adds],
      [say('Birds'), numberWord(mission.birds.total)],
      ...(best ? [[say('Best'), bestWords(best)]] : []),
    ].flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)]));
    where.textContent = whereWords(mission.brief);
    showWhere(settings.values);
  }
  onLang(() => shown && write());

  return {
    fold: choices.el,
    show(options) {
      const { level, levels, specials, progress, onLaunch, onPick } = options;
      shown = options;
      write();
      coupons.show({ levels, specials, current: level.id, progress, onPick });
      home.hidden = !phone?.homeLine;
      fly.onclick = () => {
        phone?.homeRead();
        onLaunch();
      };
      screen.show();
      ready(fly);
    },
    hide() {
      shown = null;
      screen.hide();
    },
  };
}

export function createStart(container, settings, extras = {}) {
  const slip = createSlip(container, settings, extras);
  const order = createBriefing(container, settings, { ...extras, glass: extras.phone?.glass, folded: foldedChoices });
  /* Whoever has the form open and asks for the other pace gets the other sheet,
   * and the form still open. */
  for (const [one, other] of [[slip, order], [order, slip]]) one.fold.addEventListener('toggle', () => { other.fold.open = one.fold.open; });
  return {
    show(options) {
      const listed = [...options.levels, ...(options.specials ?? [])].some((l) => l.id === options.level.id);
      const use = listed && settings.values.pace === 'quick' ? slip : order;
      (use === slip ? order : slip).hide();
      use.show(options);
      options.onRead?.([use === slip ? null : options.mission.brief.intel]);
    },
    hide() {
      slip.hide();
      order.hide();
    },
    update: order.update,
  };
}
