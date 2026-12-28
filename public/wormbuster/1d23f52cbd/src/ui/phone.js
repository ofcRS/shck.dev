/*
 * phone.js: what a page has to know about the phone it is on: whether there is
 * glass to fly on, which way up it is, and how it gets the whole screen.
 *
 *   onGlass() -> bool    the finger is what this is worked with: no keyboard to
 *                        speak of. The same question as (pointer: coarse) in
 *                        touch.css. A computer whose screen can be touched as
 *                        well says no, and its sticks come with the first touch
 *   createPhone(container, settings, { onLost, storage, env }) -> {
 *     glass,             onGlass(), once
 *     upright,           a phone held upright: the picture that asks to turn it
 *                        lies over everything, and nothing flies
 *     fullscreen(),      from a click: takes the whole screen, where a page may,
 *                        and holds it sideways
 *     buzz(ms),          where there is something to shake, and it may
 *     homeLine,          whether the line about the home screen is to be shown
 *     homeRead(),        and that was once
 *   }
 *   pressBeside(container)   a button of a sheet does what it says also while
 *                        another finger lies on the glass, a thumb that has stayed
 *                        from the flight. No browser calls that a click
 * container is where that picture goes. onLost(): the page went to the
 * background, the phone was turned upright, or the whole screen was given up.
 *
 * An iPhone lets no page have the whole screen, unless it is started from the
 * home screen: homeLine says so, in the first visit and never again. An iPad
 * would let it, and drops it again at a push from the top to the bottom, which
 * is how a thumb flies. So there it stays as it is.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { el, said } from './dom.js';
import { mark } from '../i18n/index.js';

const KEY = 'fpvstrike.home.v1';
/* A tablet may be held as one likes. */
const UPRIGHT = '(pointer: coarse) and (orientation: portrait) and (max-width: 600px)';

const matches = (query, env = globalThis) => env.matchMedia?.(query).matches ?? false;
export const onGlass = (env = globalThis) => matches('(pointer: coarse)', env);

/* 'iphone', 'ipad' or '': an iPad says it is a Mac, but no Mac has glass. */
export function appleGlass({ userAgent = '', maxTouchPoints = 0 } = {}) {
  if (/iPhone|iPod/.test(userAgent)) return 'iphone';
  return /iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1) ? 'ipad' : '';
}

function browserStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/* A finger that has gone this far, CSS pixels, was pushing the paper. */
const PUSHED = 10;

export function pressBeside(container) {
  /* Touch -> { button, x, y }, of those that have landed beside another. */
  const pressing = new Map();
  container.addEventListener('touchstart', (ev) => {
    /* On the sticks somebody else has taken it: touchsticks.js. */
    if (ev.defaultPrevented) return;
    if (ev.touches.length === 1) pressing.clear();
    if (ev.touches.length === ev.changedTouches.length) return;
    for (const { identifier, target, clientX: x, clientY: y } of ev.changedTouches) {
      const button = target.closest?.('button, summary, a');
      if (button) pressing.set(identifier, { button, x, y });
    }
  }, { passive: true });
  container.addEventListener('touchend', (ev) => {
    for (const { identifier, clientX, clientY } of ev.changedTouches) {
      const press = pressing.get(identifier);
      pressing.delete(identifier);
      if (!press || Math.hypot(clientX - press.x, clientY - press.y) > PUSHED) continue;
      /* Or a browser that does call it one presses it twice. */
      if (ev.cancelable) ev.preventDefault();
      press.button.click();
    }
  }, { passive: false });
  container.addEventListener('touchcancel', () => pressing.clear());
}

const TURN = `<svg viewBox="0 0 120 120" aria-hidden="true"><g class="held"><rect x="38" y="18" width="44" height="84" rx="7"/><path d="M55 25h10"/></g>
<path class="round" d="M12 78A50 50 0 0 0 54 115M43 119 54 115 48 106"/></svg>`;

export function createPhone(container, settings, { onLost, storage = browserStorage(), env = globalThis } = {}) {
  const { document, navigator } = env;
  const glass = onGlass(env);
  const apple = appleGlass(navigator);
  const alone = navigator.standalone === true || matches('(display-mode: standalone)', env) || matches('(display-mode: fullscreen)', env);

  const picture = el('div', { className: 'turn', onclick: () => fullscreen() });
  picture.innerHTML = TURN;
  /* Where a page may hold the screen sideways a tap does it, whatever the phone's
   * own lock says; elsewhere that lock is why nothing happens. */
  const holds = glass && apple === '' && document.fullscreenEnabled && Boolean(env.screen.orientation?.lock);
  picture.append(
    el('p', {}, said(mark('Turn your phone.'))),
    el('p', { className: `stuck${holds ? '' : ' later'}` }, said(holds ? mark('Or tap here.') : mark('Nothing turns? Its rotation is locked.'))),
  );
  container.append(picture);
  pressBeside(container);

  let read = !glass || alone || apple !== 'iphone';
  try {
    read ||= storage?.getItem(KEY) !== null;
  } catch { /* Then it is said once more. */ }

  function fullscreen() {
    if (!glass || apple === 'ipad' || !document.fullscreenEnabled || document.fullscreenElement) return;
    document.documentElement.requestFullscreen({ navigationUI: 'hide' })
      .then(() => env.screen.orientation?.lock?.('landscape'))
      /* Some will not have it, and it flies all the same. */
      .catch(() => {});
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden) onLost(); });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) onLost(); });
  /* Asked in every frame. */
  const upright = env.matchMedia?.(UPRIGHT);
  upright?.addEventListener?.('change', (ev) => { if (ev.matches) onLost(); });

  return {
    glass,
    fullscreen,
    get upright() { return upright?.matches ?? false; },
    buzz(ms) {
      if (settings.values.vibration) navigator.vibrate?.(ms);
    },
    get homeLine() { return !read; },
    homeRead() {
      if (read) return;
      read = true;
      try {
        storage?.setItem(KEY, '1');
      } catch { /* The same. */ }
    },
  };
}
