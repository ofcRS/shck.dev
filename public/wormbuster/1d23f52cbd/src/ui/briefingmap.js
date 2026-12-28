/*
 * briefingmap.js: the top-down map on the briefing screen, drawn on a 2D
 * canvas straight from the terrain data. North (+x) is up and west (+y) is
 * left, like a paper map. A printed winter sheet that somebody has drawn on:
 * the launch point in ink, the circle in red pencil, twice, because the
 * first one was not round. It never shows a man or a vehicle.
 *
 *   drawBriefingMap(canvas, { terrain, mission }, { view, least })
 *   mapView(terrain, mission) -> { x, y, span }   the part of the map a small
 *                    one shows: the drone, the circle and the country between
 *
 * view, that or null for the whole map. least: canvas pixels a stroke of the pen
 * and a letter are not to go below, 1 being right for a map of 640.
 * The canvas is drawn at its current width and height in device pixels, and
 * lettered in the language of the moment.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { say } from '../i18n/index.js';

const INK = '#23262b';
const PEN = '#27356e';
const RED = '#b3281e';
const PAPER = 'rgba(222,225,221,0.88)';
/* Snow in slightly different greys; a kind the map does not know gets one by
 * its name. */
const FIELD_TONES = ['#d9dcd8', '#cfd1ca', '#dfe2df', '#d6d3c6', '#d2d6d2', '#cbccc2'];
const FIELD_KINDS = { stubble: 3, plough: 1, plowed: 1, grass: 2, pasture: 2, fallow: 0, crop: 4, wheat: 3, meadow: 4, scrub: 5 };

function tone(kind) {
  if (kind in FIELD_KINDS) return FIELD_TONES[FIELD_KINDS[kind]];
  let h = 0;
  for (const ch of String(kind)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return FIELD_TONES[h % FIELD_TONES.length];
}

function path(ctx, points, px, py, close) {
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(px(p), py(p)) : ctx.lineTo(px(p), py(p))));
  if (close) ctx.closePath();
}

/* Light from the north-west, as on a printed map. */
function relief(ctx, terrain, size, cells) {
  const step = terrain.size / cells;
  const cell = size / cells;
  for (let i = 0; i < cells; i += 1) {
    for (let j = 0; j < cells; j += 1) {
      const x = terrain.size / 2 - (i + 0.5) * step;
      const y = terrain.size / 2 - (j + 0.5) * step;
      const sx = (terrain.heightAt(x + step, y) - terrain.heightAt(x - step, y)) / (2 * step);
      const sy = (terrain.heightAt(x, y + step) - terrain.heightAt(x, y - step)) / (2 * step);
      const shade = Math.max(-1, Math.min(1, (sx + sy) * -9));
      if (Math.abs(shade) < 0.03) continue;
      ctx.fillStyle = shade > 0 ? `rgba(255,255,255,${0.45 * shade})` : `rgba(40,48,62,${-0.24 * shade})`;
      ctx.fillRect(j * cell, i * cell, cell + 0.5, cell + 0.5);
    }
  }
}

/* Once and a half round, never quite the same circle. The wobble comes from
 * the circle's own place, so a redraw gives the same hand. */
function pencilCircle(ctx, x, y, r, unit) {
  ctx.strokeStyle = RED;
  ctx.lineWidth = 2.2 * unit;
  ctx.globalAlpha = 0.82;
  ctx.beginPath();
  const start = -2.1 + (x % 7) * 0.05;
  for (let a = 0; a <= Math.PI * 3.1; a += 0.05) {
    const wobble = 1 + 0.022 * Math.sin(a * 1.45 + y) + 0.012 * Math.sin(a * 3.7 + x) + a * 0.003;
    const px = x + r * wobble * Math.cos(start + a);
    const py = y + r * wobble * 0.985 * Math.sin(start + a);
    if (a === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function label(ctx, text, x, y, color, align = 'left') {
  ctx.textAlign = align;
  ctx.lineWidth = 3;
  ctx.strokeStyle = PAPER;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

const LEAST_SPAN = 1500;
export function mapView({ size }, { launch, targetArea }) {
  if (!targetArea) return { x: 0, y: 0, span: size };
  const { x, y, radius } = targetArea;
  /* Room for the words over the circle and beside the drone. */
  const across = Math.max(Math.abs(x - launch.x), Math.abs(y - launch.y));
  const span = Math.min(size, Math.max(LEAST_SPAN, 1.5 * across + 2.6 * radius));
  const keep = (v) => Math.min((size - span) / 2, Math.max((span - size) / 2, v));
  return { x: keep((x + launch.x) / 2), y: keep((y + launch.y) / 2), span };
}

export function drawBriefingMap(canvas, { terrain, mission }, { view = null, least = 0 } = {}) {
  const ctx = canvas.getContext('2d');
  const size = Math.min(canvas.width, canvas.height);
  const { x: midX, y: midY, span } = view ?? { x: 0, y: 0, span: terrain.size };
  const k = size / span;
  const unit = Math.max(least, size / 640);   // line widths and type scale with the map
  const px = (p) => size / 2 - (p.y - midY) * k;
  const py = (p) => size / 2 - (p.x - midX) * k;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.font = `${Math.round(11 * unit)}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#d5d8d4';
  ctx.fillRect(0, 0, size, size);
  for (const f of terrain.fields ?? []) {
    path(ctx, f.polygon, px, py, true);
    ctx.fillStyle = tone(f.kind);
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,66,70,0.3)';
    ctx.lineWidth = 0.6 * unit;
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(px({ y: terrain.size / 2 }), py({ x: terrain.size / 2 }));
  relief(ctx, terrain, terrain.size * k, 72);
  ctx.restore();

  /* Grid: a line every 500 m. */
  ctx.strokeStyle = 'rgba(58,88,120,0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let g = 500; g < terrain.size; g += 500) {
    const across = Math.round(px({ y: terrain.size / 2 - g })) + 0.5;
    const down = Math.round(py({ x: terrain.size / 2 - g })) + 0.5;
    ctx.moveTo(across, 0); ctx.lineTo(across, size);
    ctx.moveTo(0, down); ctx.lineTo(size, down);
  }
  ctx.stroke();

  ctx.fillStyle = '#6d6a62';
  for (const c of terrain.craters ?? []) {
    ctx.beginPath();
    ctx.arc(px(c), py(c), Math.max(1.2 * unit, c.radius * k), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const t of terrain.trenches ?? []) {
    path(ctx, t.points, px, py, false);
    ctx.strokeStyle = '#3a342c';
    ctx.lineWidth = Math.max(1.6 * unit, t.width * k);
    ctx.stroke();
  }

  /* Roads: a dark casing under a pale dirt line, so they read on any field. */
  for (const pass of [{ color: '#55524a', extra: 1.6 * unit }, { color: '#f3f2ec', extra: 0 }]) {
    for (const road of terrain.roads ?? []) {
      path(ctx, road.points, px, py, road.closed);
      ctx.strokeStyle = pass.color;
      ctx.lineWidth = Math.max(1.5 * unit, road.width * k) + pass.extra;
      ctx.stroke();
    }
  }

  /* The streets of the town. */
  ctx.fillStyle = '#eceae2';
  for (const s of terrain.town?.streets ?? []) ctx.fillRect(px({ y: s.y1 }), py({ x: s.x1 }), (s.y1 - s.y0) * k, (s.x1 - s.x0) * k);

  ctx.fillStyle = '#4a5149';
  for (const t of terrain.trees ?? []) {
    const r = Math.max(0.9 * unit, t.radius * k);
    ctx.fillRect(px(t) - r, py(t) - r, 2 * r, 2 * r);
  }
  ctx.fillStyle = '#37302c';
  for (const h of terrain.houses ?? []) {
    if (h.thin || h.base) continue;
    const w = Math.max(2.5 * unit, h.sy * k);
    const d = Math.max(2.5 * unit, h.sx * k);
    ctx.fillRect(px(h) - w / 2, py(h) - d / 2, w, d);
  }

  const { launch, targetArea } = mission;
  const lx = px(launch);
  const ly = py(launch);
  let caption = null;         // how far down the circle's label lies

  if (targetArea) {
    const tx = px(targetArea);
    const ty = py(targetArea);
    const r = targetArea.radius * k;
    /* The line of flight, stopping at the circle. */
    const d = Math.hypot(tx - lx, ty - ly) || 1;
    ctx.strokeStyle = 'rgba(39,53,110,0.6)';
    ctx.lineWidth = 1 * unit;
    ctx.setLineDash([2 * unit, 5 * unit]);
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(tx - ((tx - lx) / d) * Math.min(r, d), ty - ((ty - ly) / d) * Math.min(r, d));
    ctx.stroke();

    ctx.setLineDash([]);
    pencilCircle(ctx, tx, ty, r, unit);
    const above = ty - r - 14 * unit > 12 * unit;
    caption = above ? ty - r - 14 * unit : ty + r + 16 * unit;
    label(ctx, say('IN HERE, ROUGHLY'), tx, caption, RED, 'center');
  }

  /* Launch point: a ring and an arrowhead along the drone's heading. */
  const hx = -Math.sin(launch.yaw);
  const hy = -Math.cos(launch.yaw);
  ctx.strokeStyle = PEN;
  ctx.fillStyle = PEN;
  ctx.lineWidth = 1.6 * unit;
  ctx.beginPath();
  ctx.arc(lx, ly, 6 * unit, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(lx + hx * 19 * unit, ly + hy * 19 * unit);
  ctx.lineTo(lx + hx * 8 * unit - hy * 5 * unit, ly + hy * 8 * unit + hx * 5 * unit);
  ctx.lineTo(lx + hx * 8 * unit + hy * 5 * unit, ly + hy * 8 * unit - hx * 5 * unit);
  ctx.closePath();
  ctx.fill();
  const right = lx < size - 80 * unit;
  /* Beside the ring, away from the arrow; above it near the bottom edge,
   * where the scale bar is. */
  const low = ly > size - 60 * unit;
  let up = low ? -24 : hy < 0 ? 14 : -14;
  /* The circle close by has a label of its own: this one goes to the side of
   * the ring that is further from it. */
  if (targetArea && caption !== null && Math.abs(caption - (ly + up * unit)) < 22 * unit) up = caption < ly ? 20 : -24;
  label(ctx, say('YOU##on the map, where the drone starts'), lx + (right ? 12 : -12) * unit, ly + up * unit, PEN, right ? 'left' : 'right');

  /* North arrow, top right. */
  const nx = size - 24 * unit;
  const ny = 40 * unit;
  ctx.fillStyle = PAPER;
  ctx.fillRect(nx - 14 * unit, ny - 30 * unit, 28 * unit, 52 * unit);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.moveTo(nx, ny - 12 * unit);
  ctx.lineTo(nx - 6 * unit, ny + 14 * unit);
  ctx.lineTo(nx, ny + 8 * unit);
  ctx.lineTo(nx + 6 * unit, ny + 14 * unit);
  ctx.closePath();
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillText(say('N##north, on the map'), nx, ny - 21 * unit);

  /* Scale bar, bottom left: one kilometre in two halves. */
  const bar = 1000 * k;
  const bx = 16 * unit;
  const by = size - 18 * unit;
  ctx.fillStyle = PAPER;
  ctx.fillRect(bx - 8 * unit, by - 20 * unit, bar + 16 * unit, 30 * unit);
  ctx.fillStyle = INK;
  ctx.fillRect(bx, by, bar / 2, 3 * unit);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1 * unit;
  ctx.strokeRect(bx, by, bar, 3 * unit);
  ctx.textAlign = 'left';
  ctx.fillText('0', bx, by - 9 * unit);
  ctx.textAlign = 'center';
  ctx.fillText('500', bx + bar / 2, by - 9 * unit);
  ctx.textAlign = 'right';
  ctx.fillText(say('{n} m', { n: 1000 }), bx + bar + 4 * unit, by - 9 * unit);
}
