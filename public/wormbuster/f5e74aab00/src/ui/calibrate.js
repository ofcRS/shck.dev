/*
 * calibrate.js: the stick calibration screen. Draws the procedure in
 * src/input/calibration.js and hands back the finished mapping.
 *
 *   createCalibrateScreen(container, { onDone(mapping), onForget, onCancel })
 *     -> { show(deviceName), update(rawAxes, dt), hide() }
 * update runs every frame while shown; rawAxes is null with no device.
 * deviceName: input.device, or null, or words already.
 *
 *   createSticksLine({ onOpen }) -> { node, update(device) }
 *     what an order and the pause sheet say while the radio's sticks are not
 *     calibrated, with the button that does it; hidden otherwise
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { el, makeScreen, said } from './dom.js';
import { deviceWords } from './words.js';
import { createCalibration, CAL_STEPS } from '../input/calibration.js';
import { say, mark, onLang } from '../i18n/index.js';

export function createSticksLine({ onOpen }) {
  const node = el('p', { className: 'sticks-line', hidden: true },
    el('button', { type: 'button', className: 'option', onclick: () => onOpen() }, said('Calibrate sticks')),
    el('span', { className: 'note' }, said('Half a minute. The radio flies better for it.')));
  return {
    node,
    update(device) { node.hidden = !device || device.calibrated; },
  };
}

export function createCalibrateScreen(container, actions, { glass = false } = {}) {
  const device = el('p', { className: 'dim' });
  const stepLine = el('p', { className: 'dim' });
  const prompt = el('p');
  const fill = el('i');
  const axes = el('div', { className: 'axes dim' });
  const done = el('button', { onclick: () => cal && cal.confirm() }, said('Done'));
  /* The way back, for whoever flew better without. */
  const forget = el('button', { onclick: () => actions.onForget() }, said('Forget the calibration'));
  const screen = makeScreen(
    container, mark('Calibrate sticks'),
    device, stepLine, prompt, el('div', { className: 'bar' }, fill), axes, done, forget,
    el('button', { onclick: () => actions.onCancel() }, said(glass ? mark('Cancel') : mark('Cancel  [Esc]'))),
  );
  let radio = null;
  let cal = null;
  let finished = false;
  /* Whoever has thumbs flies with them, and needs to hear it only once. */
  const showDevice = () => { device.textContent = radio || !glass ? deviceWords(radio) : ''; };
  onLang(() => { if (cal) showDevice(); });

  return {
    show(deviceName) {
      cal = createCalibration();
      finished = false;
      radio = deviceName;
      forget.style.display = radio?.calibrated ? '' : 'none';
      showDevice();
      screen.show();
    },
    update(rawAxes, dt) {
      if (!cal || finished) return;
      if (!rawAxes) {
        prompt.textContent = say('No radio or gamepad seen. Connect it in USB joystick mode and move a stick.');
        stepLine.textContent = '';
        axes.textContent = '';
        done.style.display = 'none';
        return;
      }
      const step = cal.update(rawAxes, dt);
      const n = CAL_STEPS.indexOf(step) + 1;
      stepLine.textContent = say('Step {n} of {total}', { n: Math.min(n, CAL_STEPS.length - 1), total: CAL_STEPS.length - 1 });
      prompt.textContent = say(cal.prompt);
      fill.style.width = `${Math.round(cal.hold * 100)}%`;
      done.style.display = step === 'sweep' ? '' : 'none';
      axes.textContent = Array.from(rawAxes, (v, i) => `a${i} ${v >= 0 ? '+' : ''}${v.toFixed(2)}`).join('   ');
      if (step === 'done') {
        finished = true;
        actions.onDone(cal.result());
      }
    },
    hide() {
      cal = null;
      screen.hide();
    },
  };
}
