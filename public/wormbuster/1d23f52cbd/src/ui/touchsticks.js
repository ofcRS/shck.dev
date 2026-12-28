/*
 * touchsticks.js: two sticks and the buttons on the glass: hears the fingers,
 * hands the thumbs to src/input/touch.js, and draws both in the look of the
 * display. Where everything is, is touchplace.js.
 *
 *   createTouchSticks(container, touch, { onAction, onLost }) -> {
 *     update({ live, drawn, calls, shown, on, hint }),   every frame
 *                  live     the picture is on the screen, and nothing over it: a
 *                           finger that lands is a thumb on a stick
 *                  drawn    and thumbs fly it, so the sticks are there to be seen
 *                  calls    everything stands still until a thumb lands
 *                  shown    the buttons that do something now, names of
 *                           touchplace.js; none unless drawn
 *                  on       those that are on
 *                  hint     what the prompt shows on its cap (coach.icon), or
 *                           null: that button is lit, or that stick shows the way
 *     setPicture({ letterbox }),   whenever videoLook.picture changes
 *     side,        pixels the words of the display have to come in (osd.setSide)
 *   }
 * container is the #touch element, over the display and under the sheets.
 * onAction(name): a button. onLost(): the fingers are gone and nobody has lifted
 * them, a call or the system's own gesture; touch has let go already.
 *
 * WHAT SETS IT OFF, AND WHAT DOES NOT. What there is no time for, the charge and
 * the prisoner, acts when the finger lands. All the others act when it lifts from
 * where it landed, and a finger that slides instead, or rests there, was a thumb
 * looking for its stick: it gets one there. So does the charge, for a thumb that has
 * just lifted from over it (actsAtOnce, touchplace.js). A thumb that is on a stick
 * already may slide over any button. The mouse presses buttons and is nobody's thumb.
 *
 * A SHEET takes the thumbs off their sticks, and one of them may stay on the glass
 * while the other presses the button of it. As soon as that one moves afterwards it
 * has its stick again, where it is by then.
 *
 * DRAWN. The right ring lies where the thumb landed. The left one is as a
 * radio's: the dot stands in it as high as the throttle is, whether there is a
 * thumb on it or not, so the ring comes along with the thumb. Where a prompt asks
 * for a thumb that is not there, the dot of its stick goes the way it is to go.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { pictureRect } from '../render/lens.js';
import { pxPerMm } from '../input/touch.js';
import { pixelRatio } from './osdink.js';
import { HELD, actsAtOnce, touchPlaces } from './touchplace.js';
import { fillIcon, gestureOf, iconSize } from './touchicons.js';
import { el } from './dom.js';
import { say, mark, onLang } from '../i18n/index.js';

/* In the order of touchplace.js, with what is read out. */
const BUTTONS = [
  ['pause', mark('Pause##a button')], ['mode', mark('Flight')], ['giveup', mark('Give the bird up')],
  ['prisoner', mark('Take him prisoner')], ['thermal', mark('Thermal picture')], ['night', mark('Night vision')], ['detonate', mark('Set it off')],
];
const BIG = new Set(['detonate', 'prisoner']);
/* A finger that has gone this far, millimetres, was not pressing a button. */
const SLID = 2.5;
/* And this far, that it does not only tremble. */
const STIRS = 1;
/* Of a button, what the picture on it takes. */
const FACE = { small: 0.48, big: 0.56 };

const SVG = 'http://www.w3.org/2000/svg';
/* In tenths of a ring. The four small roofs in it show a way to go. */
const RING = `<circle class="edge" r="10"/><circle class="ink" r="10"/>
<path class="way up" d="M-2.2-5 0-7.2 2.2-5"/><path class="way down" d="M-2.2 5 0 7.2 2.2 5"/>
<path class="way left" d="M-5-2.2-7.2 0-5 2.2"/><path class="way right" d="M5-2.2 7.2 0 5 2.2"/>`;
const DOT = '<g class="dot"><path class="height" d="M-10 0H10"/><circle class="edge" r="2"/><circle class="full" r="1.7"/></g>';

function stick(side) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '-16 -16 32 32');
  svg.innerHTML = RING + DOT;
  const node = el('div', { className: `touch-stick ${side}` });
  node.append(svg);
  return { node, svg, dot: svg.querySelector('.dot'), x: NaN, y: NaN, dx: NaN, dy: NaN, way: null, held: null };
}

/* A button's face: black dots on white while it is on or lit, else white ones
 * with a black edge, as the letters of the display. */
function draw(canvas, name, size, lit) {
  const ratio = pixelRatio();
  const side = Math.round(size * ratio);
  canvas.width = side;
  canvas.height = side;
  const ctx = canvas.getContext('2d');
  const { w, h } = iconSize(name);
  const dot = Math.max(1, Math.round((side * (BIG.has(name) ? FACE.big : FACE.small)) / Math.max(w, h)));
  const x = Math.round((side - w * dot) / 2);
  const y = Math.round((side - h * dot) / 2);
  if (!lit) {
    ctx.fillStyle = '#000';
    fillIcon(ctx, name, x, y, dot, { grow: 0.6 });
  }
  ctx.fillStyle = lit ? '#000' : '#fff';
  fillIcon(ctx, name, x, y, dot);
}

export function createTouchSticks(container, touch, { onAction, onLost }) {
  const sticks = { left: stick('left'), right: stick('right') };
  const buttons = new Map(BUTTONS.map(([name, label]) => {
    const face = el('canvas');
    const node = el('button', { type: 'button', className: `touch-button${BIG.has(name) ? ' big' : ''}`, hidden: true, tabIndex: -1 }, face);
    node.dataset.action = name;
    return [name, { node, face, label, drawn: '' }];
  }));
  container.append(sticks.left.node, sticks.right.node, ...[...buttons.values()].map((b) => b.node));
  const read = () => { for (const { node, label } of buttons.values()) node.setAttribute('aria-label', say(label)); };
  read();
  onLang(read);
  /* What the phone keeps for itself: only CSS knows. */
  const corners = el('i', { className: 'touch-inset' });
  container.append(corners);

  let shape = { letterbox: true };
  let screen = null;
  let places = null;
  let placed = '';
  let live = false;
  let drawn = false;
  let calling = false;
  /* Finger -> { action, node, x, y, since } of a button that acts when it lifts. */
  const pressing = new Map();
  /* The last thumb that left a stick: { over, at }, the button under it. */
  let lifted = null;
  /* Finger -> { side, x, y } of the thumbs that have not left the glass, whether
   * they have a stick now or not, and where they were last. */
  const thumbs = new Map();

  function measure() {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    const css = getComputedStyle(corners);
    const px = (side) => parseFloat(css[`padding${side}`]) || 0;
    const scale = pxPerMm(width, height);
    screen = {
      width, height, scale, rect: pictureRect(width, height, shape.letterbox),
      inset: { left: px('Left'), right: px('Right'), top: px('Top'), bottom: px('Bottom') },
    };
    touch.setScale(scale);
    placed = '';
  }
  new ResizeObserver(measure).observe(container);

  function land(id, x, y) {
    const side = x < screen.width / 2 ? 'left' : 'right';
    if (touch.press(id, side, x, y)) thumbs.set(id, { side, x, y });
  }

  function moveThumb(id, x, y) {
    const thumb = thumbs.get(id);
    if (!thumb) return;
    if (holds(id)) touch.move(id, x, y);
    else if (live) {
      /* It has lost its stick: a sheet has been up. */
      if (Math.hypot(x - thumb.x, y - thumb.y) < STIRS * screen.scale) return;
      touch.press(id, thumb.side, x, y);
    }
    thumb.x = x;
    thumb.y = y;
  }

  function act(node, action) {
    node.classList.add('pressed');
    setTimeout(() => node.classList.remove('pressed'), 120);
    onAction(action);
  }

  container.addEventListener('pointerdown', (ev) => {
    if (!live || !screen || ev.pointerType === 'mouse') return;
    /* Or every finger after it would belong to the button it landed on. */
    try {
      container.setPointerCapture(ev.pointerId);
    } catch { /* It has lifted already. */ }
    const node = ev.target.closest?.('.touch-button');
    if (node && drawn) {
      const { action } = node.dataset;
      if (actsAtOnce(action, lifted && { over: lifted.over, ago: performance.now() - lifted.at })) act(node, action);
      else {
        node.classList.add('pressed');
        pressing.set(ev.pointerId, { action, node, x: ev.clientX, y: ev.clientY, since: performance.now() });
      }
      return;
    }
    land(ev.pointerId, ev.clientX, ev.clientY);
  });
  container.addEventListener('pointermove', (ev) => {
    const button = pressing.get(ev.pointerId);
    if (!button) {
      moveThumb(ev.pointerId, ev.clientX, ev.clientY);
      return;
    }
    if (Math.hypot(ev.clientX - button.x, ev.clientY - button.y) < SLID * screen.scale) return;
    takeStick(ev.pointerId, button);
    touch.move(ev.pointerId, ev.clientX, ev.clientY);
  });
  /* It was no button this finger was after. */
  function takeStick(id, { x, y }) {
    drop(id);
    land(id, x, y);
  }
  function under(x, y) {
    for (const [name, at] of Object.entries(places?.buttons ?? {})) if (Math.hypot(x - at.x, y - at.y) < at.size / 2) return name;
    return null;
  }
  function drop(id) {
    pressing.get(id)?.node.classList.remove('pressed');
    pressing.delete(id);
  }
  const holds = (id) => touch.thumbs.left?.id === id || touch.thumbs.right?.id === id;
  container.addEventListener('pointerup', (ev) => {
    const button = pressing.get(ev.pointerId);
    drop(ev.pointerId);
    if (holds(ev.pointerId)) lifted = { over: under(ev.clientX, ev.clientY), at: performance.now() };
    thumbs.delete(ev.pointerId);
    touch.lift(ev.pointerId);
    if (button && drawn && !button.node.hidden) act(button.node, button.action);
  });
  function lost(ev) {
    thumbs.delete(ev.pointerId);
    if (!pressing.has(ev.pointerId) && !holds(ev.pointerId)) return;
    for (const id of [...pressing.keys()]) drop(id);
    touch.letGo();
    onLost();
  }
  container.addEventListener('pointercancel', lost);
  /* After a pointerup this is about nobody. */
  container.addEventListener('lostpointercapture', lost);
  /* No click, no magnifying glass, no going back from the edge of the page. */
  container.addEventListener('touchstart', (ev) => { if (live && ev.cancelable) ev.preventDefault(); }, { passive: false });
  /* The mouse, and whoever has the page read to him. */
  container.addEventListener('click', (ev) => {
    const node = ev.target.closest?.('.touch-button');
    if (node && drawn) act(node, node.dataset.action);
  });
  container.addEventListener('contextmenu', (ev) => ev.preventDefault());

  function place(shown) {
    const key = shown.join();
    if (key === placed || !screen) return;
    placed = key;
    places = touchPlaces(screen, shown);
    for (const [name, { node }] of buttons) {
      const at = places.buttons[name];
      node.hidden = !at;
      if (!at) continue;
      Object.assign(node.style, { left: `${at.x - at.size / 2}px`, top: `${at.y - at.size / 2}px`, width: `${at.size}px`, height: `${at.size}px` });
    }
    container.style.setProperty('--ring', `${places.ring}px`);
    for (const s of Object.values(sticks)) s.dx = NaN;
  }

  function moveStick(side, x, y, dx, dy, held) {
    const s = sticks[side];
    if (x !== s.x || y !== s.y) {
      Object.assign(s, { x, y });
      s.node.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    }
    if (dx !== s.dx || dy !== s.dy) {
      Object.assign(s, { dx, dy });
      s.dot.style.transform = `translate(${((10 * dx) / places.ring).toFixed(2)}px,${((10 * dy) / places.ring).toFixed(2)}px)`;
    }
    if (held !== s.held) {
      s.held = held;
      s.node.classList.toggle('held', held);
    }
  }

  function drawSticks() {
    const { ring } = places;
    const { left, right } = touch.thumbs;
    /* Up in the ring, pixels: the throttle, as on a radio. */
    const up = (2 * touch.throttle - 1) * ring;
    if (left) moveStick('left', left.x0, left.y + up, left.x - left.x0, -up, true);
    else moveStick('left', places.left.x, places.left.y, 0, -up, false);
    if (right) moveStick('right', right.x0, right.y0, right.x - right.x0, right.y - right.y0, true);
    else moveStick('right', places.right.x, places.right.y, 0, 0, false);
  }

  return {
    get side() { return drawn && places ? places.side : 0; },
    setPicture(next) {
      shape = { letterbox: next.letterbox };
      measure();
    },
    update({ live: isLive, drawn: isDrawn, calls, shown, on, hint }) {
      if (isLive !== live) {
        live = isLive;
        container.classList.toggle('live', live);
      }
      if (isDrawn !== drawn) {
        drawn = isDrawn;
        /* What a finger still lies on was a button about a bird that is gone. */
        for (const id of [...pressing.keys()]) drop(id);
        container.classList.toggle('drawn', drawn);
        placed = '';
      }
      if (calls !== calling) {
        calling = calls;
        container.classList.toggle('calls', calling);
      }
      if (!drawn) return;
      if (!screen) measure();
      if (!screen) return;
      place(shown);
      const now = performance.now();
      /* No thumb rests up there: whoever holds that one down only means it. */
      for (const [id, button] of [...pressing]) if (button.action !== 'pause' && now - button.since > HELD) takeStick(id, button);
      drawSticks();
      const gesture = gestureOf(hint);
      for (const side of ['left', 'right']) {
        const way = gesture?.side === side ? gesture.way : '';
        if (way !== sticks[side].way) {
          sticks[side].way = way;
          sticks[side].node.dataset.way = way;
        }
      }
      for (const [name, b] of buttons) {
        if (b.node.hidden) continue;
        const lit = on.includes(name);
        const size = places.buttons[name].size;
        const key = `${size} ${lit} ${pixelRatio()}`;
        if (key !== b.drawn) {
          b.drawn = key;
          draw(b.face, name, size, lit);
          b.node.classList.toggle('on', lit);
        }
        b.node.classList.toggle('wanted', hint === name);
      }
    },
  };
}
