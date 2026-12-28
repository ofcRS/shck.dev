/*
 * touch.js: fly with two thumbs on glass. What two sticks are to a radio, in
 * mode 2: the left thumb has throttle and yaw, the right one pitch and roll.
 * Pure: src/ui/touchsticks.js hears the fingers and draws all this.
 *
 *   createTouch({ scale }) -> {
 *     press(id, side, x, y) -> bool,   a finger lands on the 'left' or 'right'
 *                         half. False: that half has a thumb already, and this
 *                         one is a palm
 *     move(id, x, y), lift(id),
 *     letGo(),            a call, a lost touch, another page: nobody's thumb is
 *                         on the glass any more. The throttle stays
 *     sample(dt) -> { roll, pitch, yaw, throttle },   the sticks, as input.js
 *                         has them. dt 0: nobody is flying, nothing moves
 *     clear({ air }),     another bird: throttle at hover, or shut for a parked
 *                         one, under a thumb that lies there too
 *     centre(),           the springs are at rest; the throttle stays
 *     take(throttle),     whoever flew until now had it there
 *     setGentle(on),      the mode that levels itself: the end of a stick is what
 *                         a key gives there, and yaw is slow
 *     setScale(scale),    CSS pixels in a millimetre, pxPerMm(width, height)
 *     presses,            goes up with every thumb that lands
 *     down,               whether one is on the glass
 *     touched,            whether a stick has been moved since the last clear.
 *                         Resting a thumb is not moving it
 *     throttle,
 *     thumbs,             { left, right }, each null or { id, x0, y0, x, y }: the
 *                         middle of its stick and where it is, for the drawing
 *   }
 * x and y are CSS pixels, y down, any origin.
 *
 * FLOATING. A stick's middle is where the thumb lands, so nobody has to look
 * for it. Roll, pitch and yaw spring back when it lifts. The throttle does not,
 * as on a radio: it keeps its value, and a thumb that lands again goes on from
 * there, without a jump. Nothing here holds a height or flies for anybody.
 *
 * MILLIMETRES. A thumb is as long on a small phone as on a big one, so all ways
 * are in millimetres of glass and not a share of the screen. THROW is the ring that
 * is drawn.
 *
 * ONE THUMB, TWO THINGS. A thumb turns about its root and never goes straight.
 * While the left one goes up or down, the middle of yaw goes along with it, so
 * that only a move to the side is a turn; while it goes to the side, the throttle
 * stays. On the right stick a push nearly along an axis is one along the axis.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { DEFLECT, GENTLE, HOVER_THROTTLE } from './keyboard.js';

/* From the middle of a stick to its end, millimetres. In the mode that levels
 * itself the end comes sooner, inside the ring that is drawn: whoever pushes only
 * most of the way has pushed all the way, as with a key. */
export const THROW = 8.5;
export const GENTLE_THROW = 6;
/* The throttle, millimetres from end to end near where the thumb landed, where
 * a height is held, and how much quicker it gets further off. */
const THROTTLE_MM = 50;
const THROTTLE_FAR = 6e-5;
/* Nothing happens this near the middle. */
const DEAD = 0.8;
const YAW_DEAD = 1.5;
/* A thumb that rests on the throttle trembles by less. */
const THROTTLE_DEAD = 0.4;
/* How soft a stick begins: 0 is a straight line, 1 all curve. */
const SOFT = 0.45;
/* What there is of the other axis in a push along one is taken off it, up to
 * this share of the push. */
const SLANT = 0.4;
/* Past its end a stick comes along, this many throws from its middle. */
const LEASH = 1.4;
/* Seconds in which a stick has mostly followed a jerk of the thumb. */
const FOLLOW = 0.03;
/* Which way the left thumb goes is what it did over the last so many mm. */
const WAY = 2;
/* The throttle has been moved, not trembled at. */
const MOVED = 0.01;

/* Phones agree on 160 CSS pixels to the inch, give or take; tablets have fewer. */
const INCH = 25.4;
export const pxPerMm = (width, height) => (Math.min(width, height) < 700 ? 157 : 135) / INCH;

/* mm off the middle -> 0..1: soft at first, and in the gentle one soft at the
 * end as well. */
function curve(mm, dead, gentle) {
  const u = Math.min(1, Math.max(0, (mm - dead) / ((gentle ? GENTLE_THROW : THROW) - dead)));
  return gentle ? u * u * (3 - 2 * u) : u * (1 - SOFT) + u * u * u * SOFT;
}

/* Of a push along b, what goes along a besides. */
const straight = (a, b) => Math.sign(a) * Math.max(0, Math.abs(a) - SLANT * Math.max(0, Math.abs(b) - Math.abs(a)));
const SPRINGS = ['roll', 'pitch', 'yaw'];

export function createTouch({ scale = pxPerMm(844, 390) } = {}) {
  const out = { roll: 0, pitch: 0, yaw: 0, throttle: 0 };
  const want = { roll: 0, pitch: 0, yaw: 0 };
  /* side -> { id, x0, y0, x, y } in CSS pixels, or null. The left one has besides
   * from (the throttle at y0) and the way it has been going, wx and wy, mm. */
  const thumbs = { left: null, right: null };
  let mm = scale;
  let gentle = false;
  let throttle = 0;
  /* The throttle at the last clear, and whether a stick has moved since. */
  let was = 0;
  let touched = false;
  let presses = 0;

  const byId = (id) => (thumbs.left?.id === id ? 'left' : thumbs.right?.id === id ? 'right' : null);

  /* From here on the throttle is counted from where the thumb is now. */
  function anchor(value) {
    throttle = value;
    if (thumbs.left) Object.assign(thumbs.left, { y0: thumbs.left.y, from: value });
  }

  function moveLeft(t, x, y) {
    const dx = (x - t.x) / mm;
    const dy = (t.y - y) / mm;
    const keep = Math.exp(-Math.hypot(dx, dy) / WAY);
    t.wx = t.wx * keep + dx;
    t.wy = t.wy * keep + dy;
    const sideways = Math.abs(t.wx) > Math.abs(t.wy);
    const turning = Math.abs(t.x - t.x0) / mm > YAW_DEAD;
    if (!sideways && !turning) t.x0 += dx * mm;
    if (Math.abs(t.wx) > 2 * Math.abs(t.wy)) t.y0 -= dy * mm;
    t.x = x;
    t.y = y;
    const far = t.x - t.x0;
    const most = THROW * LEASH * mm;
    if (Math.abs(far) > most) t.x0 = t.x - Math.sign(far) * most;
    const up = (t.y0 - t.y) / mm;
    const by = Math.sign(up) * Math.max(0, Math.abs(up) - THROTTLE_DEAD);
    const next = t.from + by / THROTTLE_MM + by * by * by * THROTTLE_FAR;
    /* At an end there is no way beyond it that would have to be come back. */
    if (next > 1 || next < 0) anchor(next > 1 ? 1 : 0);
    else throttle = next;
  }

  function moveRight(t, x, y) {
    t.x = x;
    t.y = y;
    const far = Math.hypot(x - t.x0, y - t.y0);
    const most = THROW * LEASH * mm;
    if (far <= most) return;
    t.x0 = x - ((x - t.x0) * most) / far;
    t.y0 = y - ((y - t.y0) * most) / far;
  }

  /* Where the springs are drawn to: right, up and yaw, -1..+1. */
  function aim() {
    want.roll = 0; want.pitch = 0; want.yaw = 0;
    const { left, right } = thumbs;
    if (left) {
      const x = (left.x - left.x0) / mm;
      want.yaw = Math.sign(x) * curve(Math.abs(x), YAW_DEAD, gentle) * (gentle ? GENTLE.yaw : 1);
    }
    if (right) {
      const x = (right.x - right.x0) / mm;
      const y = (right.y0 - right.y) / mm;
      const r = Math.hypot(x, y);
      const sx = straight(x, y);
      const sy = straight(y, x);
      const long = Math.hypot(sx, sy) || 1;
      const size = curve(r, DEAD, gentle) * (gentle ? DEFLECT : 1);
      want.roll = (sx / long) * size;
      want.pitch = -(sy / long) * size;
    }
  }

  return {
    thumbs,
    get presses() { return presses; },
    get down() { return thumbs.left !== null || thumbs.right !== null; },
    get touched() { return touched; },
    get throttle() { return throttle; },
    press(id, side, x, y) {
      if (thumbs[side]) return false;
      thumbs[side] = { id, x0: x, y0: y, x, y };
      if (side === 'left') Object.assign(thumbs.left, { from: throttle, wx: 0, wy: 0 });
      presses += 1;
      return true;
    },
    move(id, x, y) {
      const side = byId(id);
      if (side === 'left') moveLeft(thumbs.left, x, y);
      else if (side === 'right') moveRight(thumbs.right, x, y);
    },
    lift(id) {
      const side = byId(id);
      if (side) thumbs[side] = null;
    },
    letGo() {
      thumbs.left = null;
      thumbs.right = null;
    },
    sample(dt) {
      out.throttle = throttle;
      if (!(dt > 0)) return out;
      aim();
      const share = 1 - Math.exp(-dt / FOLLOW);
      for (const axis of SPRINGS) {
        const by = want[axis] - out[axis];
        out[axis] = Math.abs(by) < 1e-3 ? want[axis] + 0 : out[axis] + by * share;
        if (want[axis] !== 0) touched = true;
      }
      if (Math.abs(throttle - was) > MOVED) touched = true;
      return out;
    },
    clear({ air = false } = {}) {
      this.centre();
      anchor(air ? HOVER_THROTTLE : 0);
      was = throttle;
      touched = false;
    },
    centre() {
      out.roll = 0; out.pitch = 0; out.yaw = 0;
    },
    take(value) {
      anchor(value);
    },
    setGentle(on) { gentle = Boolean(on); },
    setScale(next) {
      if (next === mm) return;
      mm = next;
      anchor(throttle);
    },
  };
}
