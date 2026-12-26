/*
 * start.js: what is on the screen before a sortie. One key from here to
 * flying.
 *
 *   createStart(container, settings, { switches, radio }) -> {
 *     show({ mission, terrain, seed, level, levels, progress, onLaunch, onPick }),
 *     hide(),
 *     update(),     every frame while shown: the names of the switches
 *   }
 *
 * Shown while mission.state is 'briefing'. level is the sortie in hand
 * (LEVELS or openLevel of src/mission/ladder.js), levels is LEVELS, progress
 * createProgress's, settings createSettings'. switches, optional, makes rows
 * for the form, [dt, dd, ...]: one line about the radio's switches, once for
 * the slip and once for the order; it keeps them up to date and hidden when
 * there is no radio. radio, optional, is createSwitches' (src/input/switches.js):
 * the list of keys on the order names the switches that are set. onLaunch() is FLY, also Enter
 * in main.js; onPick(id) wants another sortie, or 'open'.
 *
 * A sortie of the ladder in quick pace gets a slip of paper beside the live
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

import { el, makeScreen, said } from './dom.js';
import { createBriefing } from './briefing.js';
import { createChoices } from './choices.js';
import { createCoupons } from './coupons.js';
import { createFlags } from './flags.js';
import { washerMugshot } from './mugshot.js';
import { numberWord, bestWords, whereWords } from './words.js';
import { levelWords } from '../mission/dossier.js';
import { say, mark, onLang } from '../i18n/index.js';

function createSlip(container, settings, { switches }) {
  const coupons = createCoupons();
  const number = el('p', { className: 'form-no' });
  const title = el('h2', { className: 'sortie' });
  const order = el('p', { className: 'intel' });
  const facts = el('dl', { className: 'form' });
  const fly = el('button', { className: 'go' }, said('FLY##the big button'), el('kbd', {}, 'ENTER'));
  /* A phone can open the page and press the button, and that is all it can do. */
  const touch = globalThis.matchMedia?.('(hover: none) and (pointer: coarse)').matches ?? false;
  const needs = el('p', { className: 'why', hidden: !touch }, said('This needs a keyboard or a USB radio. Open it on a computer.'));
  const mugshot = el('div', { className: 'photo mugshot' });
  const choices = createChoices(settings, { notes: true });
  choices.append(...(switches?.() ?? []));
  const screen = makeScreen(
    container, mark('Sortie'),
    coupons.el,
    el('div', { className: 'paper start-sheet' }, mugshot, createFlags(settings), number, title, order, facts, choices, needs, fly),
  );
  screen.panel.classList.add('desk', 'start');
  screen.panel.parentElement.classList.add('beside');

  /* Whoever wants nobody to say anything gets it in writing. */
  const whereRow = [el('dt', {}, said('Where')), el('dd')];
  const showWhere = (s) => { for (const e of whereRow) e.hidden = s.help !== 'off'; };
  settings.subscribe(showWhere);

  let shown = null;
  function write() {
    const { mission, level, levels, progress } = shown;
    const words = levelWords(level.id);
    const at = levels.findIndex((l) => l.id === level.id);
    const best = progress?.best(level.id);
    number.textContent = say('Sortie {n} of {total}', { n: at + 1, total: levels.length });
    title.textContent = words.title;
    order.textContent = words.order;
    mugshot.hidden = level.target !== 'washer';
    mugshot.replaceChildren(...(mugshot.hidden ? [] : [washerMugshot()]));
    order.classList.toggle('beside-photo', !mugshot.hidden);
    facts.replaceChildren(...[
      [say('New'), words.adds],
      [say('Birds'), numberWord(mission.birds.total)],
      ...(best ? [[say('Best'), bestWords(best)]] : []),
    ].flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)]), ...whereRow);
    whereRow[1].textContent = whereWords(mission.brief);
    showWhere(settings.values);
  }
  onLang(() => shown && write());

  return {
    show(options) {
      const { level, levels, progress, onLaunch, onPick } = options;
      shown = options;
      write();
      coupons.show({ levels, current: level.id, progress, onPick });
      fly.onclick = () => onLaunch();
      screen.show();
      fly.focus();
    },
    hide() {
      shown = null;
      screen.hide();
    },
  };
}

export function createStart(container, settings, extras = {}) {
  const slip = createSlip(container, settings, extras);
  const order = createBriefing(container, settings, extras);
  return {
    show(options) {
      const ladder = options.levels.some((l) => l.id === options.level.id);
      const use = ladder && settings.values.pace === 'quick' ? slip : order;
      (use === slip ? order : slip).hide();
      use.show(options);
    },
    hide() {
      slip.hide();
      order.hide();
    },
    update: order.update,
  };
}
