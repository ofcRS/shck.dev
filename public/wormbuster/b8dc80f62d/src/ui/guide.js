/*
 * guide.js: help drawn over the picture: a fat arrow to him with the metres
 * beside it, corner brackets round him, the circle on the ground, and one
 * line from the operator in the next chair. What to show is decided in
 * src/mission/guide.js, where it goes in src/ui/guideplace.js.
 *
 * INTERFACE
 *
 *   createGuideLayer(container) -> {
 *     update(cue, view),   every rendered frame while flying
 *     hide(),              over the static, the spotter's view, the papers
 *     setPicture(shape),   { barrel, letterbox } as for osd.setPicture
 *     rect,                the picture in the window, CSS pixels, or null
 *     toWindow(nx, ny, behind, out),   the lens: a camera's straight -1..1
 *                          coordinates (y up) to a projected point
 *   }
 * container is the #osd element.
 *
 *   cue   createGuide's (src/mission/guide.js), points in the physics frame:
 *           arrow { bearing, distance, x, y, z }: x, y, z may be missing,
 *             the point is then worked out from bearing (+ to the left) and
 *             distance, two metres above the ground
 *           bracket { locked, x, y, z, height, width }: z is his middle.
 *             locked: holding the key would work, so they close and go red
 *           area { x, y, radius }, line: English, one of dossier.js OPERATOR's,
 *             said here
 *   view  { project(point) -> { x, y, visible, behind },   CSS pixels
 *           ground(x, y) -> z,
 *           pos: { x, y, z }, heading,   the drone's, as in the telemetry
 *           quiet }     true: a prompt is up (coach.js), so no line
 * project may reuse the object it returns.
 *
 * HOW IT IS DRAWN. The arrow and the words are small elements moved with a
 * CSS transform, like the horizon; brackets and circle are four SVG paths.
 * Nothing the size of the window is repainted.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { pictureRect } from '../render/lens.js';
import { DOT } from './osdfont.js';
import { gridCell, createLabel, pixelRatio } from './osdink.js';
import { ndcToWindow, placeArrow, bracketBox, groundPoint, metresLabel } from './guideplace.js';
import { wrapText } from './osdformat.js';
import { say } from '../i18n/index.js';

/* The arrow, pointing right, in the display's own dots. */
const ARROW = [
  '.....##.....',
  '.....####...',
  '###########.',
  '############',
  '###########.',
  '.....####...',
  '.....##.....',
];

/* Its size in those dots, at the edge and over him. At the edge it has to be
 * seen by somebody who is looking at everything else. */
const AT_EDGE = 2;
const OVER_HIM = 1;

/* Seconds to follow a point: enough to take the shake out of it. */
const FOLLOW = 0.05;
/* The brackets close from this to 1 when the machine has him. */
const OPEN = 1.3;
const CLOSE_SECONDS = 0.09;
/* About a head above the ground, metres: for an arrow with no point. */
const HEAD = 1.9;
const RING_POINTS = 48;
/* Where the operator's line sits: rows below the top. Sky, as a rule. */
const LINE_ROW = 4.1;

const SVG = 'http://www.w3.org/2000/svg';

function svgPath(parent, className) {
  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('class', className);
  parent.append(p);
  return p;
}

function drawArrow(canvas, cell) {
  const ratio = pixelRatio();
  const dot = AT_EDGE * DOT * cell.fp * ratio;
  const edge = AT_EDGE * cell.fp * ratio * 0.75;
  const cols = ARROW[0].length;
  const w = cols * dot + 2 * edge;
  const h = ARROW.length * dot + 2 * edge;
  canvas.width = Math.ceil(w);
  canvas.height = Math.ceil(h);
  canvas.style.width = `${w / ratio}px`;
  canvas.style.height = `${h / ratio}px`;
  const ctx = canvas.getContext('2d');
  for (const grow of [edge, 0]) {
    ctx.fillStyle = grow ? '#000' : '#fff';
    ARROW.forEach((row, r) => [...row].forEach((c, i) => {
      if (c !== '#') return;
      const x0 = Math.round(edge + i * dot - grow);
      const y0 = Math.round(edge + r * dot - grow);
      ctx.fillRect(x0, y0, Math.round(edge + (i + 1) * dot + grow) - x0, Math.round(edge + (r + 1) * dot + grow) - y0);
    }));
  }
  return { width: w / ratio / AT_EDGE, height: h / ratio / AT_EDGE };
}

/* A clip path is found by its id in the whole page. */
let copies = 0;
/* The numbers in the lower corners, in cells: how wide and how high. */
const CORNER = { cols: 9, rows: 3.9 };

const at = (x, y) => `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;

export function createGuideLayer(container) {
  const layer = document.createElement('div');
  layer.className = 'guide-layer';
  layer.style.display = 'none';
  const svg = document.createElementNS(SVG, 'svg');
  /* The circle keeps out of the numbers in the lower corners. */
  copies += 1;
  const clip = document.createElementNS(SVG, 'clipPath');
  clip.id = `guide-ring-${copies}`;
  const clipShape = svgPath(clip, 'clip');
  const rings = document.createElementNS(SVG, 'g');
  rings.setAttribute('clip-path', `url(#${clip.id})`);
  svg.append(clip, rings);
  const ringEdge = svgPath(rings, 'ring edge');
  const ring = svgPath(rings, 'ring');
  const cornersEdge = svgPath(svg, 'corners edge');
  const corners = svgPath(svg, 'corners');
  const arrow = document.createElement('div');
  arrow.className = 'guide-arrow';
  const art = document.createElement('canvas');
  arrow.append(art);
  const metres = createLabel('guide-metres');
  const lines = [createLabel('guide-line'), createLabel('guide-line')];
  layer.append(svg, arrow, metres.el, ...lines.map((l) => l.el));
  container.appendChild(layer);

  let shape = { barrel: 0, letterbox: false };
  let stale = true;
  let shown = false;
  let rect = null;
  let cell = null;
  let arrowSize = { width: 0, height: 0 };
  let lastMs = 0;
  let grip = OPEN;
  let said = null;
  const spot = { on: false, over: false, x: 0, y: 0, angle: 0 };
  const place = {};
  const box = {};
  const foot = {};
  const head = {};

  new ResizeObserver(() => { stale = true; }).observe(container);

  function layout() {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!width || !height) return false;
    stale = false;
    rect = pictureRect(width, height, shape.letterbox);
    cell = gridCell(rect);
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    layer.style.setProperty('--dot', `${(DOT * cell.fp).toFixed(2)}px`);
    layer.style.setProperty('--edge', `${(cell.fp * 4).toFixed(2)}px`);
    layer.style.setProperty('--clip', `${rect.y}px ${width - rect.x - rect.width}px ${height - rect.y - rect.height}px ${rect.x}px`);
    const cw = CORNER.cols * cell.cellW;
    const ch = CORNER.rows * cell.cellH;
    clipShape.setAttribute('d', `M${rect.x} ${rect.y}h${rect.width}v${rect.height - ch}h${-cw}v${ch}h${2 * cw - rect.width}v${-ch}h${-cw}z`);
    arrowSize = drawArrow(art, cell);
    said = null;
    return true;
  }

  function showArrow(cue, view, dt, box) {
    const { bearing, distance } = cue;
    const point = Number.isFinite(cue.x) ? cue : groundPoint(view.pos, view.heading, bearing, distance, (x, y) => view.ground(x, y) + HEAD);
    placeArrow(view.project(point), bearing, rect, cell, place);
    /* From one edge to another, or onto him, it jumps; along one it glides. */
    const same = spot.on && spot.over === place.over && spot.angle === place.angle;
    const k = same ? 1 - Math.exp(-dt / FOLLOW) : 1;
    spot.on = true;
    spot.over = place.over;
    spot.angle = place.angle;
    spot.x += (place.x - spot.x) * k;
    spot.y += (place.y - spot.y) * k;

    metres.set(metresLabel(distance), cell);
    /* Brackets already say where he is; then only the metres, under them. */
    const framed = place.over && box !== null;
    arrow.style.display = framed ? 'none' : '';
    const size = place.over ? OVER_HIM : AT_EDGE;
    const length = arrowSize.width * size;
    /* spot is where the arrow's point is. */
    arrow.style.transform = `${at(spot.x, spot.y)} rotate(${spot.angle.toFixed(3)}rad) scale(${size / AT_EDGE})`;
    arrow.classList.toggle('marching', !place.over);
    let x;
    let y;
    if (framed) {
      x = box.x + box.width / 2 - metres.width / 2;
      y = box.y + box.height + 0.15 * cell.cellH;
      /* He comes in at the foot of the picture: then over his head. */
      if (y + cell.cellH > rect.y + rect.height) y = box.y - 1.15 * cell.cellH;
    } else if (Math.abs(Math.cos(spot.angle)) > 0.5) {
      /* Under it, so that arrow and number read as one thing. */
      x = spot.angle === 0 ? spot.x - Math.max(length, metres.width) : spot.x;
      y = spot.y + (arrowSize.height * size) / 2 + 0.05 * cell.cellH;
    } else {
      x = spot.x - metres.width / 2;
      y = spot.angle > 0 ? spot.y - length - cell.cellH * 1.05 : spot.y + length + 0.1 * cell.cellH;
    }
    x = Math.min(rect.x + rect.width - metres.width - 0.5 * cell.cellW, Math.max(rect.x + 0.5 * cell.cellW, x));
    metres.el.style.transform = at(x, Math.min(y, rect.y + rect.height - cell.cellH * 1.2));
  }

  /* Four corners of the box, each a quarter of its side long. */
  function showBrackets(bracket, view, dt) {
    const { x: ex, y: ey, z: ez, height, width } = bracket;
    Object.assign(foot, view.project({ x: ex, y: ey, z: ez - height / 2 }));
    Object.assign(head, view.project({ x: ex, y: ey, z: ez + height / 2 }));
    bracketBox(foot, head, width / height, cell, box);
    if (!box.ok) return null;
    grip += ((bracket.locked ? 1 : OPEN) - grip) * (1 - Math.exp(-dt / CLOSE_SECONDS));
    const w = box.width * grip;
    const h = box.height * grip;
    const x0 = box.x + box.width / 2 - w / 2;
    const y0 = box.y + box.height / 2 - h / 2;
    const long = Math.max(0.35 * cell.cellH, Math.min(w, h) * 0.28);
    const f = (v) => v.toFixed(1);
    let d = '';
    for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x0 + w, y0, -1, 1], [x0 + w, y0 + h, -1, -1], [x0, y0 + h, 1, -1]]) {
      d += `M${f(x + sx * long)} ${f(y)}H${f(x)}V${f(y + sy * long)}`;
    }
    corners.setAttribute('d', d);
    cornersEdge.setAttribute('d', d);
    layer.classList.toggle('locked', bracket.locked);
    Object.assign(box, { x: x0, y: y0, width: w, height: h });
    return box;
  }

  function showArea(area, view) {
    let d = '';
    let pen = false;
    for (let i = 0; i <= RING_POINTS; i += 1) {
      const a = (i / RING_POINTS) * 2 * Math.PI;
      const x = area.x + Math.cos(a) * area.radius;
      const y = area.y + Math.sin(a) * area.radius;
      const p = view.project({ x, y, z: view.ground ? view.ground(x, y) : 0 });
      /* Far outside the picture the lens has no answer worth drawing. */
      const usable = !p.behind && Math.abs(p.x - rect.x - rect.width / 2) < rect.width * 1.5 && Math.abs(p.y - rect.y - rect.height / 2) < rect.height * 1.5;
      if (usable) d += `${pen ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
      pen = usable;
    }
    ring.setAttribute('d', d);
    ringEdge.setAttribute('d', d);
  }

  function speak(text) {
    if (text === said) return;
    said = text;
    const words = wrapText(text).slice(0, 2);
    lines.forEach((label, i) => {
      label.el.style.display = words[i] ? '' : 'none';
      if (!words[i]) return;
      label.set(words[i], cell, { slant: true });
      label.el.style.transform = at(rect.x + rect.width / 2 - label.width / 2, rect.y + (LINE_ROW + i * 1.1) * cell.cellH);
    });
  }

  const visible = (el, on) => { el.style.display = on ? '' : 'none'; };

  function hide() {
    if (!shown) return;
    shown = false;
    spot.on = false;
    layer.style.display = 'none';
  }

  return {
    update(cue, view) {
      if (!cue || (stale && !layout())) {
        hide();
        return;
      }
      const now = performance.now();
      const dt = shown ? Math.min(0.1, (now - lastMs) / 1000) : 1;
      lastMs = now;
      if (!shown) layer.style.display = '';
      shown = true;

      const framed = cue.bracket ? showBrackets(cue.bracket, view, dt) : null;
      visible(corners, framed !== null);
      visible(cornersEdge, framed !== null);
      if (!framed) grip = OPEN;

      if (cue.arrow) showArrow(cue.arrow, view, dt, framed);
      else {
        spot.on = false;
        visible(arrow, false);
      }
      visible(metres.el, Boolean(cue.arrow));

      if (cue.area) showArea(cue.area, view);
      visible(ring, Boolean(cue.area));
      visible(ringEdge, Boolean(cue.area));
      speak(view.quiet || !cue.line ? '' : say(cue.line));
    },
    hide,
    get rect() { return rect; },
    setPicture(next) {
      shape = { barrel: next.barrel, letterbox: next.letterbox };
      stale = true;
    },
    toWindow(nx, ny, behind, out) {
      if (stale) layout();
      return rect ? ndcToWindow(nx, ny, behind, rect, shape.barrel, out) : Object.assign(out ?? {}, { x: 0, y: 0, visible: false, behind: true });
    },
  };
}
