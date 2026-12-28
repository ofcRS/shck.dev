/*
 * osdink.js: the display's characters as something to draw with: the size of
 * its grid, the prebuilt atlas of outlined glyphs, and a small canvas that
 * holds one line of them. Shared by the display itself (osd.js), the arrow
 * and brackets (guide.js) and the prompts (coach.js), so that they are one
 * display and not three.
 *
 *   gridCell(rect) -> { cellW, cellH, fp }   for a picture rectangle in any
 *                        unit; fp is one font pixel in that unit
 *   buildAtlas(canvas, fp, slant, ink?) -> { w, h, lean }
 *                        every glyph side by side at fp pixels a font pixel;
 *                        ink is { fill, edge }, white with a black edge
 *   drawGlyphs(ctx, atlas, text, x, y, cellW, fp)
 *                        atlas: { canvas, w, h, lean }
 *   createLabel(className) -> { el, set(text, cell, { slant }), width, height }
 *                        a canvas element that is redrawn only when the text
 *                        or the size changes; sizes in CSS pixels
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { CHARS, glyphRows, CELL_W, CELL_H, DOT, GLYPH_X, GLYPH_Y } from './osdfont.js';

/* The grid: this many rows down the picture, and never fewer columns than
 * this across it (a narrow window shrinks the characters instead). */
export const ROWS = 16;
export const MIN_COLS = 30;
/* Canvas pixels per CSS pixel, at most; more buys nothing for fat dots. */
export const MAX_PIXEL_RATIO = 2;
/* A slanted glyph is pushed sideways by up to this many font pixels, on both
 * sides of its cell. */
const LEAN = 2;
const WHITE_INK = Object.freeze({ fill: '#fff', edge: '#000' });

export function gridCell(rect) {
  const cellW = Math.min(((rect.height / ROWS) * CELL_W) / CELL_H, rect.width / MIN_COLS);
  return { cellW, cellH: (cellW * CELL_H) / CELL_W, fp: cellW / CELL_W };
}

export function pixelRatio() {
  return Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
}

/* One glyph's dots with its corner at x, y. Edges are rounded one by one so
 * dots stay crisp at any scale. grow: the outline, in font pixels. */
export function fillGlyph(ctx, ch, x, y, fp, { grow = 0, slant = false } = {}) {
  const rows = glyphRows(ch);
  if (!rows) return;
  for (let r = 0; r < rows.length; r += 1) {
    const lean = slant ? LEAN + ((3 - r) * LEAN) / 3 : 0;
    for (let c = 0; c < rows[r].length; c += 1) {
      if (rows[r][c] !== '#') continue;
      const x0 = Math.round((GLYPH_X + lean + c * DOT - grow) * fp);
      const y0 = Math.round((GLYPH_Y + r * DOT - grow) * fp);
      const x1 = Math.round((GLYPH_X + lean + (c + 1) * DOT + grow) * fp);
      const y1 = Math.round((GLYPH_Y + (r + 1) * DOT + grow) * fp);
      ctx.fillRect(x + x0, y + y0, x1 - x0, y1 - y0);
    }
  }
}

export function buildAtlas(canvas, fp, slant, ink = WHITE_INK) {
  const w = Math.ceil((CELL_W + (slant ? 2 * LEAN : 0)) * fp);
  const h = Math.ceil(CELL_H * fp);
  canvas.width = w * CHARS.length;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (const grow of [1, 0]) {
    ctx.fillStyle = grow ? ink.edge : ink.fill;
    for (let i = 0; i < CHARS.length; i += 1) fillGlyph(ctx, CHARS[i], i * w, 0, fp, { grow, slant });
  }
  return { w, h, lean: slant ? LEAN : 0 };
}

export function drawGlyphs(ctx, atlas, text, x, y, cellW, fp) {
  const { canvas, w, h, lean } = atlas;
  const left = x - lean * fp;
  for (let i = 0; i < text.length; i += 1) {
    const at = CHARS.indexOf(text[i]);
    if (at < 0) continue;
    ctx.drawImage(canvas, at * w, 0, w, h, Math.round(left + i * cellW), Math.round(y), w, h);
  }
}

export function createLabel(className) {
  const el = document.createElement('canvas');
  el.className = className;
  const ctx = el.getContext('2d');
  let drawn = '';
  const label = {
    el,
    width: 0,
    height: 0,
    /* cell: gridCell's answer in CSS pixels. */
    set(text, cell, { slant = false } = {}) {
      const ratio = pixelRatio();
      const key = `${text}|${cell.fp}|${ratio}|${slant}`;
      if (key === drawn) return;
      drawn = key;
      const fp = cell.fp * ratio;
      const pad = slant ? 2 * LEAN : 0;
      label.width = text.length * cell.cellW + pad * cell.fp;
      label.height = cell.cellH;
      el.width = Math.max(1, Math.ceil(label.width * ratio));
      el.height = Math.max(1, Math.ceil(label.height * ratio));
      el.style.width = `${label.width}px`;
      el.style.height = `${label.height}px`;
      for (const grow of [1, 0]) {
        ctx.fillStyle = grow ? WHITE_INK.edge : WHITE_INK.fill;
        for (let i = 0; i < text.length; i += 1) fillGlyph(ctx, text[i], Math.round(i * CELL_W * fp), 0, fp, { grow, slant });
      }
    },
  };
  return label;
}
