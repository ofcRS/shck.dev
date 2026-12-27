/*
 * switches.js: what is on the radio's switches, on paper: the sheet where they
 * are set, the line about them on other sheets, and their names. What they do
 * is src/input/switches.js, `switches` below.
 *
 *   createSwitchSheet(container, switches, { onClose }) -> {
 *     show(), hide(),
 *     update(),     every frame while shown, after switches.sample
 *     escape(),     Esc: stop asking for a switch, or else onClose()
 *   }
 *   It is a screen of its own in main.js ('switches'), so that a switch flipped
 *   to try it out does nothing but light up its row.
 *
 *   createSwitchLine(switches, { onOpen }) -> { nodes, update() }
 *     nodes: a dt and a dd for a .form list (the `switches` of createStart and
 *     createPauseMenu wants a function that makes them), hidden without a
 *     device. Says how
 *     many are set, opens the sheet, and says so when nothing sets a bird off.
 *     update() every frame while its sheet is shown; it does nothing until
 *     something has changed
 *
 *   switchWords(binding, device) -> 'switch 5, up' | 'button 3'
 *   switchCap(switches, action) -> 'SWITCH 5 ↑' for a prompt on the picture,
 *                              null when the action is not set
 *   handsCaps(switches) -> { take, off }, what takes a man prisoner and what
 *                              sets it off, for notices.js: the names on the
 *                              radio, or the key where there is no switch; null
 *                              when both are keys
 *
 * A switch goes by the number of its channel, which is what the radio's own
 * mixes call it: axis 4 is channel 5. EdgeTX sends -100 for a switch that is up.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { el, makeScreen, ready } from './dom.js';
import { ACTIONS } from '../input/bindings.js';
import { mark, onLang, say } from '../i18n/index.js';

/* What each is called, and what is worth knowing about it. */
const NAMES = {
  detonate: { name: () => say('Set it off'), note: () => say('Once. There is no switch for the opposite.') },
  thermal: { name: () => say('Thermal picture'), note: () => say('A switch that stays put is followed. A button turns it on and off.') },
  night: { name: () => say('Night vision'), note: () => say('One switch with three positions can be day, thermal and night.') },
  prisoner: { name: () => say('Take him prisoner'), note: () => say('Once his hands are up. Not before.') },
  go: { name: () => say('Go on##fly, next, skip'), note: () => say('The big button on every sheet, and the end of the view from above.') },
  giveup: { name: () => say('Give the bird up'), note: () => say('It is written off. There is a form for that.') },
};
/* Seconds of nothing before the hint about the mixes is put in bold. */
const NOTHING_YET = 4;

/* The browser's `standard` layout, by the letters on the thing. A PlayStation's
 * cross is where the others have their A, and its X is not their X. */
const LETTERS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'BACK', 'START'];
const SHAPES = [() => say('CROSS'), () => say('CIRCLE'), () => say('SQUARE'), () => say('TRIANGLE'), () => 'L1', () => 'R1', () => 'L2', () => 'R2', () => 'SHARE', () => 'OPTIONS'];
const PLAYSTATION = /054c|dualshock|dualsense|playstation/i;

function buttonName({ index }, device) {
  if (!device?.standard) return index + 1;
  if (PLAYSTATION.test(device.id)) return SHAPES[index]?.() ?? index + 1;
  return LETTERS[index] ?? index + 1;
}

/* 'up', 'middle', 'down', or null for a place between. */
function place(at) {
  if (Math.abs(at) < 0.15) return 'middle';
  return at <= -0.75 ? 'up' : at >= 0.75 ? 'down' : null;
}

export function switchWords(binding, device) {
  const n = binding.index + 1;
  if (binding.input === 'button') {
    const values = { n: buttonName(binding, device) };
    return binding.at === 0 ? say('button {n}, off', values) : say('button {n}', values);
  }
  switch (place(binding.at)) {
    case 'up': return say('switch {n}, up', { n });
    case 'middle': return say('switch {n}, middle', { n });
    case 'down': return say('switch {n}, down', { n });
    default: return say('switch {n}, at {percent}', { n, percent: Math.round(binding.at * 100) });
  }
}

export function switchCap(switches, action) {
  const binding = switches.bindings[action];
  if (!binding) return null;
  if (binding.input === 'button') return say('BUTTON {n}', { n: buttonName(binding, switches.device) });
  const n = binding.index + 1;
  const where = place(binding.at);
  /* As the radio's own screen writes it: SB with an arrow, or SB-. */
  if (where === 'middle') return say('SWITCH {n} -', { n });
  return where === 'up' ? say('SWITCH {n} ↑', { n }) : where === 'down' ? say('SWITCH {n} ↓', { n }) : say('SWITCH {n}', { n });
}

export function handsCaps(switches) {
  const { prisoner, detonate } = switches.bindings;
  return prisoner || detonate ? { take: switchCap(switches, 'prisoner') ?? 'E', off: switchCap(switches, 'detonate') ?? 'F' } : null;
}

export function createSwitchLine(switches, { onOpen }) {
  const label = el('dt');
  const open = el('button', { type: 'button', className: 'option', onclick: () => onOpen() });
  const note = el('span', { className: 'note' });
  const nodes = [label, el('dd', { className: 'switch-line' }, el('div', { className: 'options' }, open), note)];
  let drawn = null;

  function draw() {
    const { device, count, bindings } = switches;
    for (const node of nodes) node.hidden = !device;
    label.textContent = say('Switches');
    open.textContent = count === 0 ? say('none set yet') : say('{n} of {total} set', { n: count, total: ACTIONS.length });
    note.textContent = bindings.detonate ? '' : switches.silent ? say('The radio sends only its sticks. See how to add a switch.') : say('Nothing on the radio sets it off. A switch can.');
    note.hidden = Boolean(bindings.detonate);
  }
  draw();
  onLang(draw);

  return {
    nodes,
    update() {
      if (drawn === switches.revision) return;
      drawn = switches.revision;
      draw();
    },
  };
}

function createRow(action, switches) {
  const name = el('b');
  const note = el('span', { className: 'note' });
  const setting = el('span', { className: 'setting' });
  const set = el('button', { type: 'button', className: 'option set', onclick: () => switches.learn(switches.learning === action ? null : action) });
  const clear = el('button', { type: 'button', className: 'option', onclick: () => switches.clear(action) });
  const row = el('li', {},
    el('div', {}, name, note),
    el('div', { className: 'where' }, setting),
    el('div', { className: 'options' }, set, clear));
  let live = null;

  return {
    row,
    draw() {
      const { bindings, device, learning, found, displaced } = switches;
      const binding = bindings[action];
      const asking = learning === action;
      const lost = displaced?.action === action;
      name.textContent = NAMES[action].name();
      note.textContent = lost ? say('Its switch now does something else: {action}.', { action: NAMES[displaced.by].name() }) : NAMES[action].note();
      note.classList.toggle('lost', lost);
      setting.textContent = asking ? (found ? switchWords(found, device) : say('Flip it now.')) : binding ? switchWords(binding, device) : say('not set');
      setting.classList.toggle('unset', !binding && !asking);
      row.classList.toggle('asking', asking);
      set.textContent = asking ? say('STOP##no longer waiting for a switch') : say('SET##choose a switch for it');
      set.disabled = !device;
      clear.textContent = say('CLEAR##no switch for it any more');
      clear.disabled = !binding || asking;
      for (const button of [set, clear]) button.setAttribute('aria-label', `${button.textContent}: ${name.textContent}`);
    },
    light() {
      const now = switches.live(action);
      if (now === live) return;
      live = now;
      setting.classList.toggle('live', now);
    },
  };
}

export function createSwitchSheet(container, switches, { onClose }) {
  const title = el('h2', { className: 'sortie' });
  const device = el('p', { className: 'form-no' });
  const rows = ACTIONS.map((action) => createRow(action, switches));
  const safety = el('p', { className: 'small' });
  const mixes = el('p', { className: 'small mixes' });
  /* What arrives, channel by channel: flip a switch and see whether it does. */
  const meters = el('span', { className: 'meters' });
  const sends = el('span');
  const channels = el('p', { className: 'small channels' }, sends, meters);
  let bars = [];

  function drawChannels() {
    channels.hidden = !switches.device || switches.device.standard;
    if (channels.hidden) return;
    const { axes, buttons } = switches.channels;
    if (bars.length !== axes.length + 1) {
      bars = [...axes.map(({ n }) => el('span', { className: 'meter', title: `CH${n}` }, `CH${n}`, el('i'))), el('span')];
      meters.replaceChildren(...bars);
    }
    axes.forEach(({ value }, i) => bars[i].style.setProperty('--at', value.toFixed(2)));
    const down = buttons.map((n) => say('BUTTON {n}', { n })).join(' ');
    if (bars.at(-1).textContent !== down) bars.at(-1).textContent = down;
  }
  const label = el('span');
  const back = el('button', { className: 'go first', onclick: () => onClose() }, label, el('kbd', {}, 'ESC'));
  const screen = makeScreen(
    container, mark('Switches'),
    el('div', { className: 'paper switch-sheet' },
      device, title, el('ul', {}, ...rows.map((r) => r.row)), channels, mixes, safety, back),
  );
  screen.panel.classList.add('desk', 'pause');
  let shown = false;
  let drawn = null;
  let askingSince = 0;
  let asked = null;

  function draw() {
    title.textContent = say('Switches');
    device.textContent = switches.device?.name ?? say('No radio or gamepad seen. Connect it in USB joystick mode and move a stick.');
    label.textContent = say('BACK##to the sheet before');
    safety.textContent = say('Click SET, then flip the switch or press the button. It is ringed while it is where it does something. A switch that is already there when a bird goes up does nothing until it has been back.');
    sends.textContent = say('What the radio sends:');
    mixes.textContent = switches.silent ? say('This radio sends its four sticks and nothing else, so no switch can arrive. On the radio: MDL, then the MIXES page, then CH5 and press the wheel for a new line. Stand on Source and flip the switch: it writes itself in. Do CH6, CH7 and CH8 the same way.') : say('Nothing moves? Then the radio does not send that switch. On the radio: MODEL, MIXES, a new line, for example CH5 with source SA.');
    /* A gamepad has no mixes. */
    mixes.hidden = Boolean(switches.device?.standard);
    for (const row of rows) row.draw();
  }
  onLang(draw);

  return {
    show() {
      shown = true;
      draw();
      screen.show();
      ready(back);
    },
    update() {
      if (!shown) return;
      if (drawn !== switches.revision) {
        drawn = switches.revision;
        draw();
      }
      for (const row of rows) row.light();
      drawChannels();
      const now = performance.now() / 1000;
      if (asked !== switches.learning) {
        asked = switches.learning;
        askingSince = now;
      }
      mixes.classList.toggle('loud', switches.silent || asked !== null && switches.found === null && now - askingSince > NOTHING_YET);
    },
    escape() {
      if (switches.learning) switches.learn(null);
      else onClose();
    },
    hide() {
      if (switches.learning) switches.learn(null);
      shown = false;
      screen.hide();
    },
  };
}
