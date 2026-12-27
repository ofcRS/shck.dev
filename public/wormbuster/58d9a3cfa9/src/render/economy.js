/*
 * economy.js: a phone that cannot keep up draws a cheaper picture. Pure: it is
 * told how long the frames take and says which of STEPS to draw by; main.js hands
 * that to the parts it is about.
 *
 *   createEconomy(steps = STEPS) -> {
 *     now,             the entry of steps in force
 *     frame(ms) -> bool,   every frame of a flight, the time since the last one
 *     between() -> bool,   when nobody looks closely: a bird is about to go up
 *   }
 * Both say whether `now` is another one than before.
 *
 * WHEN. Long frames are answered between two birds, where a picture that is a
 * little softer is not seen to change. In the middle of a flight only where it is
 * so slow that nobody can fly. Never back up: a phone that has got warm stays so.
 *
 * IF IT DOES NOT HELP, it was not the picture. A phone that saves its battery shows
 * thirty frames a second whatever is in them. Then the step before is the right
 * one, and stays.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/* source: lines the scene is drawn with, samples: per pixel of it, pass: canvas
 * pixels down the picture (videolook.js), ratio: canvas pixels to a CSS pixel for
 * the clean picture, weeds: share of what grows (weedmesh.js), with the next map. */
export const STEPS = Object.freeze([
  { source: 720, samples: 4, pass: 1080, ratio: 2, weeds: 0.75 },
  { source: 576, samples: 2, pass: 720, ratio: 1.5, weeds: 0.5 },
  { source: 432, samples: 0, pass: 576, ratio: 1, weeds: 0.3 },
].map(Object.freeze));

/* A computer has all of it. */
export const EVERYTHING = Object.freeze({ source: 720, samples: 4, pass: 1080, ratio: 2, weeds: 1 });

/* Frames longer than this are long, and than this too long to fly by, ms. */
const LONG = 22;
const TOO_LONG = 45;
/* So many frames make an opinion, and this many of them a hasty one. */
const ENOUGH = 90;
const HASTY = 40;
/* A step has helped when the frames are this much shorter. */
const HELPED = 0.9;
/* Not a frame but a pause: a tab that was away, a map being built. */
const GAP = 400;

export function createEconomy(steps = STEPS) {
  let at = 0;
  let settled = false;
  /* What the frames took before the last step, or null. */
  let before = null;
  let times = [];

  const median = () => [...times].sort((a, b) => a - b)[times.length >> 1];

  function go(to, from) {
    const moved = to !== at;
    at = to;
    before = from;
    times = [];
    return moved;
  }
  /* What to do about frames that take this long. */
  function judge(ms) {
    if (before !== null && ms > before * HELPED) {
      settled = true;
      return go(at - 1, null);
    }
    if (ms <= LONG || at === steps.length - 1) {
      before = null;
      return false;
    }
    return go(at + 1, ms);
  }

  return {
    get now() { return steps[at]; },
    frame(ms) {
      if (settled || !(ms > 0) || ms > GAP) return false;
      times.push(ms);
      if (times.length > ENOUGH) times.shift();
      /* Only a frame that is too long itself can make the most of them so. */
      if (ms <= TOO_LONG || times.length < HASTY || at === steps.length - 1 || before !== null) return false;
      const m = median();
      return m > TOO_LONG && judge(m);
    },
    between() {
      if (settled || times.length < HASTY) return false;
      return judge(median());
    },
  };
}
