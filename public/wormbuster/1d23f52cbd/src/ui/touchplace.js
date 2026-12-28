/*
 * touchplace.js: where on the glass the buttons are, and where the two sticks
 * wait for a thumb. Pure numbers, CSS pixels; src/ui/touchsticks.js draws them.
 *
 *   touchPlaces({ width, height, inset, rect, scale }, shown) -> {
 *     buttons: { [action]: { x, y, size } },   the middle of each and how wide it
 *                      is; one that is not in `shown` has no place
 *     left, right,     { x, y }: the middles of the resting sticks
 *     ring,            how far a stick goes, pixels
 *     side,            how far the words of the display have to come in from the
 *                      edges of the picture, so that they are beside the small
 *                      buttons; where the big ones are it has none
 *   }
 *   actsAtOnce(name, lifted) -> bool   whether a button acts when the finger lands,
 *                      and not when it lifts. lifted: the last thumb that left a
 *                      stick, { over, ago }: the button it was over, or null, and
 *                      how many milliseconds ago; or null
 *   HELD               a finger that rests on a button for longer, milliseconds, is
 *                      a thumb that has not found its stick
 * inset is { left, right, top, bottom }, what the phone keeps for its camera and
 * its corners; rect the picture (render/lens.js); scale pixels in a millimetre;
 * shown a list of 'pause', 'mode', 'giveup', 'prisoner', 'thermal', 'night',
 * 'detonate'.
 *
 * The analog picture is 4:3 and a phone is twice as wide as high, so there is a
 * black bar at each side: that is where the buttons are, and the thumbs.
 * What is reached for in a hurry is big and just over the thumb that is free for
 * it: the right one sets it off, the left one, whose throttle stays where it is,
 * takes a prisoner. While he has his hands up there is nothing else on the left
 * but the pause, so that nobody gives the bird up instead.
 * A tablet has the glass for more: there the thermal picture is just over the
 * charge, and held upright, with the black under the picture, all that is for a
 * thumb lies there.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { THROW } from '../input/touch.js';

/* Never smaller than a thumb. */
const SMALL = 52;
const LEAST = 48;
const BIG = 80;
const EDGE = 8;
const GAP = 6;
/* The sticks wait this far down the glass. */
const REST = 0.63;
/* Lower than this there is less room for everything. */
const LOW = 380;
/* And higher than this the top is out of reach. */
const HIGH = 600;

const AT_ONCE = new Set(['detonate', 'prisoner']);
/* A stick floats, so a thumb that pushed it far lifts over a button, and comes
 * down there again to push on. */
const REGRIP = 450;
export const HELD = 600;
export const actsAtOnce = (name, lifted) => AT_ONCE.has(name) && !(lifted?.over === name && lifted.ago < REGRIP);

export function touchPlaces({ width, height, inset, rect, scale }, shown) {
  const ring = THROW * scale;
  const small = height < LOW ? LEAST : SMALL;
  const top = inset.top + EDGE;
  const lane = BIG + EDGE;
  const bars = { left: rect.x - inset.left, right: width - rect.x - rect.width - inset.right };
  /* In the middle of the bar, or at the edge of the glass where that is narrow. */
  const across = (least) => ({
    left: inset.left + Math.max(least, bars.left) / 2,
    right: width - inset.right - Math.max(least, bars.right) / 2,
  });
  const middle = across(lane);
  const corner = across(small + EDGE);
  const buttons = {};
  const has = (name) => shown.includes(name);
  /* One under the other from the top, or two side by side where the bar has room.
   * Returns where they end. */
  function stack(x, names, abreast, from = top) {
    let y = from;
    for (let i = 0; i < names.length; i += abreast) {
      const row = names.slice(i, i + abreast);
      row.forEach((name, k) => { buttons[name] = { x: x + (k - (row.length - 1) / 2) * (small + GAP), y: y + small / 2, size: small }; });
      y += small + GAP;
    }
    return y;
  }
  const foot = rect.y + rect.height;
  /* From the middle of the charge to that of the stick under it. */
  const apart = BIG / 2 + 1.5 * EDGE + ring;
  const under = height - inset.bottom - foot >= BIG + 2 * ring + 3.5 * EDGE;
  const rest = under ? foot + EDGE + BIG / 2 + apart : REST * height;
  const over = rest - apart;
  const seeing = ['thermal', 'night'].filter(has);
  const wide = bars.right >= 2 * small + GAP + EDGE;
  let y = over;
  if (under) {
    seeing.forEach((name, k) => { buttons[name] = { x: middle.right - (BIG + small) / 2 - GAP - k * (small + GAP), y, size: small }; });
  } else {
    const from = height < HIGH ? top : over - BIG / 2 - seeing.length * (small + GAP);
    y = Math.max(over, stack(corner.right, seeing, wide ? 2 : 1, from) + GAP + BIG / 2);
  }
  const end = stack(corner.left, (has('prisoner') ? ['pause'] : ['pause', 'mode', 'giveup']).filter(has), 1);
  if (has('detonate')) buttons.detonate = { x: middle.right, y, size: BIG };
  if (has('prisoner')) buttons.prisoner = { x: middle.left, y: over, size: BIG };
  const waits = Math.min(height - inset.bottom - ring - EDGE, Math.max(rest, y + apart));
  return {
    buttons,
    left: { x: Math.max(middle.left, inset.left + ring + EDGE), y: waits },
    right: { x: Math.min(middle.right, width - inset.right - ring - EDGE), y: waits },
    ring,
    side: under && end <= rect.y ? 0 : Math.max(0, small + 1.5 * EDGE - Math.min(bars.left, bars.right)),
  };
}
