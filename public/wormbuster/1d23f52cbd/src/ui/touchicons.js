/*
 * touchicons.js: the little pictures on the buttons for a thumb, and what is
 * drawn on the cap of a prompt when it is a thumb that has to do it. In the same
 * fat dots as the letters of the display (osdfont.js), each row a string, '#' for
 * a lit dot. Pure but for the canvas it is handed.
 *
 *   ICONS                       name -> rows
 *   THUMB[side][way]            the name of the gesture: a phone, and on its left
 *                               or right half the way the thumb goes: 'up', 'down',
 *                               'left', 'right', 'updown', 'sides' or 'all'
 *   gestureOf(name) -> { side, way } | null
 *   iconSize(name) -> { w, h }  in dots
 *   iconSvg(name) -> markup     the same on paper, one unit to a dot, in the
 *                               colour of the words
 *   fillIcon(ctx, name, x, y, dot, { grow })    dot: canvas pixels to a dot;
 *                               grow: the outline, in dots
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

const DRAWN = {
  pause: ['##.##', '##.##', '##.##', '##.##', '##.##', '##.##', '##.##'],
  /* An eye that sees the warm ones. A flame here was taken for the charge. */
  thermal: [
    '...#####...', '.##.....##.', '#...###...#', '#...###...#', '#...###...#', '.##.....##.', '...#####...',
  ],
  night: [
    '...###...', '.###.....', '.##......', '###......', '###......', '###......', '####....#', '.####..##', '.#######.', '...###...',
  ],
  /* Fire. A burst with rays was taken for a sun, and so for the light. */
  detonate: [
    '....#....', '....##...', '.#..###..', '.##.####.', '.#######.', '####.####', '###...###', '###...###', '.##...##.', '..#####..',
  ],
  /* Level, or as far over as one likes. */
  mode: ['........##.', '......##...', '....##.....', '..##.......', '##.........', '...........', '###########'],
  /* Hands up. */
  prisoner: [
    '#...###...#', '#...###...#', '#...###...#', '##.......##', '.#########.', '...#####...', '...#####...', '...#####...', '...##.##...', '...##.##...', '...##.##...',
  ],
  /* This one is written off: on to the next. */
  giveup: ['#....#..#', '##...##.#', '###..####', '####.####', '###..####', '##...##.#', '#....#..#'],
};

/* A phone on its side; in one half an arrow, in the other a thumb at rest. */
const WAYS = {
  up: ['.......', '...#...', '..###..', '.#####.', '...#...', '...#...', '...#...', '.......', '.......'],
  down: ['.......', '.......', '...#...', '...#...', '...#...', '.#####.', '..###..', '...#...', '.......'],
  left: ['.......', '.......', '..#....', '.##....', '######.', '.##....', '..#....', '.......', '.......'],
  right: ['.......', '.......', '....#..', '....##.', '.######', '....##.', '....#..', '.......', '.......'],
  updown: ['...#...', '..###..', '.#####.', '...#...', '...#...', '...#...', '.#####.', '..###..', '...#...'],
  sides: ['.......', '.......', '.#...#.', '##...##', '#######', '##...##', '.#...#.', '.......', '.......'],
  all: ['...#...', '..###..', '...#...', '.#.#.#.', '#######', '.#.#.#.', '...#...', '..###..', '...#...'],
};
const REST = ['.......', '.......', '.......', '...#...', '..###..', '...#...', '.......', '.......', '.......'];

function phone(side, way) {
  const [left, right] = side === 'left' ? [WAYS[way], REST] : [REST, WAYS[way]];
  const rows = left.map((row, i) => `#.${row}.${right[i]}.#`);
  return [`.${'#'.repeat(17)}.`, ...rows, `.${'#'.repeat(17)}.`];
}

export const THUMB = Object.freeze(Object.fromEntries(['left', 'right'].map((side) => [
  side, Object.freeze(Object.fromEntries(Object.keys(WAYS).map((way) => [way, `${side}-${way}`]))),
])));

export const ICONS = Object.freeze({
  ...DRAWN,
  ...Object.fromEntries(Object.entries(THUMB).flatMap(([side, ways]) => Object.entries(ways).map(([way, name]) => [name, phone(side, way)]))),
});

export function gestureOf(name) {
  const [side, way] = String(name).split('-');
  return THUMB[side]?.[way] === name ? { side, way } : null;
}

export const iconSize = (name) => ({ w: ICONS[name][0].length, h: ICONS[name].length });

export function iconSvg(name) {
  const { w, h } = iconSize(name);
  const d = ICONS[name].flatMap((row, y) => [...row.matchAll(/#+/g)].map((run) => `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`)).join('');
  return `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><path fill="currentColor" d="${d}"/></svg>`;
}

export function fillIcon(ctx, name, x, y, dot, { grow = 0 } = {}) {
  ICONS[name].forEach((row, r) => {
    /* A run of dots at a time: no seams between them. */
    for (const run of row.matchAll(/#+/g)) {
      const x0 = Math.round(x + (run.index - grow) * dot);
      const y0 = Math.round(y + (r - grow) * dot);
      ctx.fillRect(x0, y0, Math.round(x + (run.index + run[0].length + grow) * dot) - x0, Math.round(y + (r + 1 + grow) * dot) - y0);
    }
  });
}
