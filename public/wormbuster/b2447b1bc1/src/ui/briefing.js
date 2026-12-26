/*
 * briefing.js: the full order before launch: the map, the order, the
 * controls. For the open hunt and for any sortie flown at real pace;
 * start.js shows it, or its own slip of paper.
 *
 * INTERFACE (docs/interfaces.md, "Briefing and result screens")
 *
 *   createBriefing(container, settings?, { switches, radio }) -> {
 *     show({ mission, terrain, seed, onLaunch, level, levels, progress, onPick }),
 *     hide(),
 *     update(),     every frame while shown; it does nothing until a switch has
 *                   been set or the radio has come or gone
 *   }
 * With settings the order has the three choices and the flags of the languages
 * on it, and with levels the strip of sorties lies above; without them neither
 * is there. switches, radio: see start.js. A change of language writes it all again.
 *
 * Shown while mission.state is 'briefing'. Calls onLaunch() when the player
 * accepts; main.js then sends the mission { type: 'launch' }. main.js also
 * calls onLaunch on Enter. container is the #screens element.
 *
 * Everything shown comes from mission.launch, mission.targetArea,
 * mission.brief, mission.birds and the level's number, title and light. The hunt itself is never read, so the
 * screen cannot give anyone's position away.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { el, makeScreen, said, live } from './dom.js';
import { drawBriefingMap } from './briefingmap.js';
import { createChoices } from './choices.js';
import { createCoupons } from './coupons.js';
import { createFlags } from './flags.js';
import { whoWords, numberWord, placeWords, pad } from './words.js';
import { levelWords } from '../mission/dossier.js';
import { switchCap } from './switches.js';
import { say, mark, onLang } from '../i18n/index.js';

const ARROWS = mark('ARROWS');
const SPACE = mark('SPACE');
/* key, what it does, and the action (src/input/bindings.js) of the switch that
 * does the same. */
const REST = [
  ['F', mark('set it off##key'), 'detonate'],
  ['T', mark('thermal camera##key'), 'thermal'],
  ['N', mark('night vision##key'), 'night'],
  ['E', mark('take him##key'), 'prisoner'],
  ['M', mark('flight mode##key')],
  ['R', mark('give it up##key'), 'giveup'],
  ['ESC', mark('pause, radio##key')],
];
const CONTROLS = [['W S', mark('throttle##key')], ['A D', mark('yaw##key')], [ARROWS, mark('pitch, roll##key')], [SPACE, mark('arm, disarm##key')], ...REST];
const ASSISTED = [['W S', mark('up, down##key')], ['A D', mark('turn##key')], [ARROWS, mark('fly##key')], [SPACE, mark('fly at him##key')], ...REST];
const keyRows = (list, radio) => list.map(([key, does, action]) => [
  (action && radio && switchCap(radio, action)) || (key === ARROWS || key === SPACE ? say(key) : key), say(does)]);

function rows(list, pairs) {
  list.replaceChildren(...pairs.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)]));
}

export function createBriefing(container, settings = null, { switches, radio = null } = {}) {
  const coupons = createCoupons();
  const canvas = el('canvas', { className: 'brief-map' });
  const number = el('p', { className: 'form-no' });
  const intel = el('p', { className: 'intel' });
  const order = el('dl', { className: 'form' });
  const controls = el('dl', { className: 'form keys' });
  /* A bird that starts in the air is armed, and stays so. */
  let inAir = false;
  /* The state of the switches the list was written with. */
  let named = null;
  const showKeys = (flight) => {
    named = radio?.revision;
    rows(controls, keyRows(flight === 'assisted' ? ASSISTED : CONTROLS.filter(([key]) => !(inAir && key === SPACE)), radio));
  };
  live(() => showKeys(settings?.values.flight));
  settings?.subscribe((s) => showKeys(s.flight));
  const choices = settings ? createChoices(settings) : null;
  choices?.append(...(switches?.() ?? []));
  const launch = el('button', { className: 'go' }, said('LAUNCH'), el('kbd', {}, 'ENTER'));
  const screen = makeScreen(
    container, mark('Order'),
    coupons.el,
    el('div', { className: 'paper map-sheet' }, canvas),
    el('div', { className: 'paper order-sheet' },
      ...(settings ? [createFlags(settings)] : []),
      number, intel, order,
      ...(settings ? [choices] : []),
      el('h2', {}, said('If nobody showed you')), controls,
      launch),
  );
  screen.panel.classList.add('desk', 'briefing');
  screen.panel.parentElement.classList.add('opaque');

  let shown = null;
  function draw() {
    if (!shown) return;
    const side = Math.max(64, Math.round(canvas.clientWidth * Math.min(window.devicePixelRatio || 1, 2)));
    canvas.width = side;
    canvas.height = side;
    drawBriefingMap(canvas, shown);
  }
  window.addEventListener('resize', draw);

  const place = ({ level = null, levels = null }) => (levels ? levels.findIndex((l) => l.id === level?.id) : -1);
  function write() {
    const { mission, seed, level = null, levels = null } = shown;
    const { brief, targetArea, birds } = mission;
    const at = place(shown);
    number.textContent = at >= 0 ? say('Sortie {n} of {total}, {title}', { n: at + 1, total: levels.length, title: levelWords(level.id).title }) : say('Hunt {number}', { number: pad(seed, 6) });
    /* The mission has its line of intelligence in English. */
    intel.textContent = at >= 0 ? levelWords(level.id).order : say(brief.intel);
    rows(order, [
      [say('Who'), whoWords(brief.kind, brief.count)],
      [say('Where'), placeWords(brief)],
      [say('Circle'), say('{radius} m, drawn by hand', { radius: targetArea.radius })],
      ...(level?.light === 'night' ? [[say('Light'), say('None until seven.')]] : []),
      [say('Birds'), numberWord(birds?.total ?? 3)],
    ]);
    draw();
  }
  onLang(() => shown && write());

  return {
    show(options) {
      const { mission, onLaunch, level = null, levels = null, progress = null, onPick } = options;
      const at = place(options);
      coupons.el.hidden = !levels;
      if (levels) coupons.show({ levels, current: at >= 0 ? level.id : 'open', progress, onPick });
      inAir = Boolean(mission.launch.air);
      showKeys(settings?.values.flight);
      launch.onclick = () => onLaunch();
      screen.show();
      shown = options;
      write();
      launch.focus();
    },
    hide() {
      shown = null;
      screen.hide();
    },
    update() {
      if (shown && radio && radio.revision !== named) showKeys(settings?.values.flight);
    },
  };
}
