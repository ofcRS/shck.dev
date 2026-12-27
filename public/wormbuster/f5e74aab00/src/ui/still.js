/*
 * still.js: the last picture of a man, kept: taken off the canvas in the very
 * moment it is held on the screen (src/main.js), shown on his file.
 *
 *   createStills() -> {
 *     take(canvas, rect, face) -> still,   what is round his face, { x, y }, in
 *                    the part of the canvas the picture fills; both in the
 *                    window's own units (lens.js pictureRect). Call it right
 *                    after the picture has been drawn, in
 *                    the same turn, or the canvas is empty.
 *                    still: { url, width, height }; url is null until the
 *                    browser has packed it, some milliseconds later
 *     clear(),       the hunt is over: every url is let go
 *   }
 *   stillOf(result, id) -> still or null, of that man. It lies on his
 *                    casualty in result.strikes[].casualties[], as `still`
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

const HEIGHT = 480;
/* What a photograph on a file is, across by down (.photo in styles.css). */
const SHAPE = 3 / 2;
const QUALITY = 0.86;
/* How much of the picture's height it is, and how far down it his face. More of
 * it, and a man who lies at the lower edge is lost under a field. */
const SHARE = 0.5;
const FACE_AT = 0.38;

export function stillOf(result, id) {
  const casualties = result.strikes.flatMap((s) => s.casualties ?? []);
  return casualties.find((c) => c.id === id && c.still?.url)?.still ?? null;
}

export function createStills() {
  let urls = [];
  /* Goes up with clear: a picture packed after that is nobody's. */
  let hunt = 0;
  return {
    take(canvas, rect, face) {
      const k = canvas.width / (canvas.clientWidth || canvas.width);
      const wide = Math.min(rect.width, rect.height * SHAPE * SHARE);
      const tall = wide / SHAPE;
      const within = (at, least, room) => least + Math.min(room, Math.max(0, at - least));
      const x = within(face.x - wide / 2, rect.x, rect.width - wide);
      const y = within(face.y - tall * FACE_AT, rect.y, rect.height - tall);
      const small = Object.assign(document.createElement('canvas'), { width: Math.round(HEIGHT * SHAPE), height: HEIGHT });
      small.getContext('2d').drawImage(
        canvas, x * k, y * k, wide * k, tall * k, 0, 0, small.width, small.height,
      );
      const still = { url: null, width: small.width, height: small.height };
      const mine = hunt;
      small.toBlob((blob) => {
        if (!blob || mine !== hunt) return;
        still.url = URL.createObjectURL(blob);
        urls.push(still.url);
      }, 'image/jpeg', QUALITY);
      return still;
    },
    clear() {
      hunt += 1;
      for (const url of urls) URL.revokeObjectURL(url);
      urls = [];
    },
  };
}
