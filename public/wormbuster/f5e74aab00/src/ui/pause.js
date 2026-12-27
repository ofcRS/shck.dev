/*
 * pause.js: the pause menu: the same paper as every other sheet, with the
 * settings on it as they stand on the start screen, and under them how the
 * picture looks and what the sticks do.
 *
 * What it is for whoever has stopped to breathe: RESUME and how things stand.
 * The rest is folded away: the picture and the sticks, the keys, and at the
 * bottom what the game is and whose.
 *
 *   createPauseMenu(container, { onResume, onCalibrate, onReset, onOrders }, settings)
 *     -> { show(info), hide(), update(device) }
 * info: { device, pace, lost }: input.device or null for the status line (or
 * words already), the pace of the
 * sortie in the air, which a change does not touch, and whether the game has
 * stopped by itself, because the radio that was flying is gone. update tells
 * it what is plugged in now, as often as one likes. The fourth argument is
 * { switches, sticks, glass }: see start.js; glass, that it is flown with two thumbs
 * (phone.js). onReset() gives this bird
 * up; onOrders() goes back to the start screen, and without it that button
 * is left out.
 * settings: from src/ui/settings.js (createSettings). The form
 * changes it directly and whoever subscribed to it applies the change, so
 * the menu needs no callbacks for them.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { el, makeScreen, ready, said, live, fold } from './dom.js';
import { createChoices, createForm } from './choices.js';
import { deviceWords } from './words.js';
import { thumbRows } from './thumbs.js';
import { TILT_MIN_DEG, TILT_MAX_DEG, TILT_STEP_DEG } from './settings.js';
import { say, count, mark } from '../i18n/index.js';

/* Which keys the pause menu reminds of, by what flies the drone. */
const REST = mark('F sets it off, T thermal, N night vision, E takes a man who has his hands up.');
const REMINDER = {
  assisted: mark('Arrows fly, W/S up and down, A/D turn. Let go and it stops. Brackets round him: hold Space.'),
  angle: mark('Arrows tilt it, let go and it levels. Tap W or S for height, A/D turn.'),
  other: mark('Radio: throttle down, then raise it to launch. Keyboard: W/S throttle, A/D yaw, arrows pitch and roll, X cut throttle, Space arm or disarm.'),
};

const PICTURE = [
  { key: 'videoLook', label: mark('Video look'), values: [true, false], words: { true: mark('analog##video look'), false: mark('clean##video look') } },
  /* The shape only applies to the analog picture. */
  { key: 'letterbox', label: mark('Picture##its shape'), values: [true, false], words: { true: mark('4:3'), false: mark('whole window') }, off: (s) => !s.videoLook },
  { key: 'deathFrame', label: mark('Last picture of him'), values: [true, false], words: { true: mark('held##last picture'), false: mark('cut##last picture') } },
  { key: 'limbs', label: mark('Limbs'), values: [true, false], words: { true: mark('come off##limbs'), false: mark('stay on##limbs') } },
  { key: 'sound', label: mark('Sound'), values: [true, false], words: { true: mark('on##sound'), false: mark('off##sound') } },
];

/* Only where there is something to shake. */
const VIBRATION = { key: 'vibration', label: mark('Vibration'), values: [true, false], words: { true: mark('on##vibration'), false: mark('off##vibration') } };

const option = (text, onclick) => el('button', { type: 'button', className: 'option', onclick }, said(text));

/* The camera's tilt goes up and down in steps. */
function tiltRow(settings) {
  const step = (by) => () => settings.set({ cameraTiltDeg: settings.values.cameraTiltDeg + by });
  const less = option(mark('less##camera tilt'), step(-TILT_STEP_DEG));
  const more = option(mark('more##camera tilt'), step(TILT_STEP_DEG));
  const degrees = el('span', { className: 'degrees' });
  /* The subscribers hear of a new language too. */
  settings.subscribe((s) => {
    less.title = say('Less camera tilt');
    more.title = say('More camera tilt');
    degrees.textContent = count(s.cameraTiltDeg, null, '{n} degrees');
    less.disabled = s.cameraTiltDeg <= TILT_MIN_DEG;
    more.disabled = s.cameraTiltDeg >= TILT_MAX_DEG;
  });
  return [el('dt', {}, said('Camera tilt')), el('dd', {}, el('div', { className: 'options' }, less, degrees, more))];
}

/* Whose it is. The published page (scripts/build-site.js) has the source beside
 * it and says where, in <link id="source">, and has the texts as .txt, which a
 * server shows and does not offer to save. */
function smallPrint() {
  const link = (href, text) => el('a', { href, target: '_blank', rel: 'noopener' }, said(text));
  const source = document.getElementById('source');
  const ending = source ? '.txt' : '';
  return el('p', { className: 'reminder legal' },
    said('Fan project, not affiliated with Magyar\'s Birds or WebFPV. Free software, no warranty:'), ' ',
    link(`./LICENSE${ending}`, mark('GPL-3.0-or-later')), ', ', link(`./NOTICE${ending}`, mark('credits')),
    ...(source ? [', ', link(source.href, mark('source code'))] : []), '.');
}

export function createPauseMenu(container, actions, settings, { switches, sticks: line, glass = false } = {}) {
  /* The pace of the sortie in the air, and what is plugged in. */
  let pace = null;
  let radio = null;
  const choices = createChoices(settings, {
    remark: (key, value) => (key === 'pace' && pace !== null && pace !== value ? say('From the next sortie on.') : null),
  });
  const picture = createForm(settings, glass && navigator.vibrate ? [...PICTURE, VIBRATION] : PICTURE);
  const device = el('dd');
  const sticks = [el('dt', {}, said('Sticks')), el('dd', {}, el('div', { className: 'options' }, option(mark('Calibrate sticks'), () => actions.onCalibrate())))];
  picture.append(
    ...tiltRow(settings),
    ...sticks,
    el('dt', {}, said('Radio')), device,
    ...(switches?.() ?? []),
  );
  /* Why the game has stopped, when nobody asked it to. */
  const why = el('p', { className: 'why', hidden: true }, said('The radio does not answer. The bird waits.'));
  const showDevice = () => {
    device.textContent = radio || !glass ? deviceWords(radio) : say('No radio or gamepad seen.');
    /* A phone without a radio has none to calibrate. */
    for (const node of sticks) node.hidden = glass && !radio;
  };
  const reminder = el('p', { className: 'reminder' });
  settings.subscribe((s) => { reminder.textContent = `${say(REMINDER[s.flight] ?? REMINDER.other)} ${say(REST)}`; });
  live(showDevice);
  const go = (label, key, className, onclick) => el('button', { className: `go ${className}`, onclick }, said(label), ...(key ? [el('kbd', {}, key)] : []));
  const resume = go(mark('RESUME'), 'ESC', 'first', () => actions.onResume());
  const screen = makeScreen(
    container, mark('Paused'),
    el('div', { className: 'paper pause-sheet' },
      el('h2', { className: 'sortie' }, said('Paused')),
      why,
      resume,
      ...(line ? [line()] : []),
      choices,
      el('div', { className: 'choices' },
        go(mark('GIVE THIS BIRD UP'), 'R', 'quiet', () => actions.onReset()),
        ...(actions.onOrders ? [go(mark('ANOTHER SORTIE'), '', 'quiet', () => actions.onOrders())] : [])),
      fold(said('Picture and sticks'), picture),
      glass ? fold(said('Thumbs'), el('dl', { className: 'form thumbs' }, ...thumbRows())) : fold(said('Keys'), reminder),
      fold(said('About'), el('p', { className: 'reminder' }, said('A free game about FPV strike drones, and against the war. It runs in the browser, with real Betaflight flight physics. You fly with the keyboard, a USB radio such as a RadioMaster Pocket, or two thumbs on a phone. Ten short sorties show you how. Then comes the open hunt, on a new map every time.')), smallPrint())),
  );
  screen.panel.classList.add('desk', 'pause');
  return {
    show(info) {
      radio = info.device;
      showDevice();
      pace = info.pace ?? null;
      why.hidden = !info.lost;
      choices.redraw();
      screen.show();
      ready(resume);
    },
    update(now) {
      if (now?.id === radio?.id && now?.calibrated === radio?.calibrated) return;
      radio = now;
      if (now) why.hidden = true;
      showDevice();
    },
    hide: screen.hide,
  };
}
