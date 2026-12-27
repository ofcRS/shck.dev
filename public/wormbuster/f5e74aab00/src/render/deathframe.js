/*
 * deathframe.js: the last picture of him in which he is still a man. At the
 * contact itself the lens is in his coat, so the picture that is held is one
 * from a few hundredths of a second before it, out of what replay.js has kept.
 * Which one, is decided here: pure, no Three.js.
 *
 *   pickMoment({ replay, casualties, offset, hidden?, seat? }) ->
 *                       { id, left, metres } or null: of whom, how many
 *                       seconds before the contact, how far the lens was from
 *                       him. null: nobody was killed or hurt near enough, or
 *                       none of them was in the picture. Whoever died goes
 *                       before whoever lived. Moves the replay about: seek
 *                       to `left` afterwards
 *       replay          createReplay's, with the contact as its last record
 *       casualties      the strike's
 *       offset(point, bird)   how far from the middle of the picture a point
 *                       is, 1 at its edge, more or Infinity outside, with the
 *                       bird there. bird is replay.frame.bird
 *       hidden(person)  something stands between him and the lens. Asked once
 *                       of a man, with the replay at his moment, and not of
 *                       everybody
 *       seat(person)    how high over his z he sits, metres; 0 without it
 *   stepBack(replay, metres) -> seconds     before the contact, when the bird was
 *                       so far from where it ended: of what was struck and is
 *                       no man there is a picture too, and not one of its paint
 *   axisOf(person, seat) -> [feet, face], two points of him
 *   metresTo(point, axis)
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/* Nearer than this he is cloth, further than that he was killed by a bird that
 * was not looking at him. Metres. */
export const FRAME_NEAR = 1.15;
export const FRAME_FAR = 5.5;
/* So far back at most, seconds, in steps of so many. */
const BACK = 0.6;
const STEP = 0.005;
/* His face may be this far off the middle before it counts as a fault: past
 * that the lens bends it and the display lies over it. So much of a picture
 * further out is as bad as a metre further away; at the edge it is no picture
 * of him. */
const INSIDE = 0.36;
const OUTWARD = 0.25;
const EDGE = 0.76;
/* hidden() is slow, and a truck full of men is behind one tarpaulin: after so
 * many of them, the nearest first, nobody was in the picture. */
const ASKED = 4;

const LYING = new Set(['prone', 'crawl', 'dead']);

export function axisOf(p, seat = 0) {
  if (LYING.has(p.pose)) {
    const [x, y] = [Math.cos(p.heading), Math.sin(p.heading)];
    return [{ x: p.x - 0.7 * x, y: p.y - 0.7 * y, z: p.z + 0.15 }, { x: p.x + 0.7 * x, y: p.y + 0.7 * y, z: p.z + 0.2 }];
  }
  const z = p.z + seat;
  return [{ x: p.x, y: p.y, z: z + 0.2 }, { x: p.x, y: p.y, z: z + Math.max(0.3, p.height - 0.17) }];
}

export function metresTo(point, [a, b]) {
  const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z];
  const t = ((point.x - a.x) * dx + (point.y - a.y) * dy + (point.z - a.z) * dz) / (dx * dx + dy * dy + dz * dz);
  const k = Math.min(1, Math.max(0, t));
  return Math.hypot(point.x - a.x - k * dx, point.y - a.y - k * dy, point.z - a.z - k * dz);
}

export function pickMoment({ replay, casualties, offset, hidden = () => false, seat = () => 0 }) {
  const { frame } = replay;
  const moments = [];
  for (const { id, before, after } of casualties) {
    if ((after !== 'dead' && after !== 'wounded') || before === 'dead') continue;
    const p = frame.people[id];
    let found = null;
    let least = Infinity;
    for (let i = 0; i * STEP <= BACK; i += 1) {
      replay.seek(i * STEP);
      const axis = axisOf(p, seat(p));
      const metres = metresTo(frame.bird, axis);
      if (metres > FRAME_FAR) break;
      if (metres < FRAME_NEAR) continue;
      const off = offset(axis[1], frame.bird);
      const cost = metres + Math.max(0, off - INSIDE) / OUTWARD;
      if (off > EDGE || cost >= least) continue;
      least = cost;
      found = { id, left: i * STEP, metres };
    }
    if (found) moments.push({ ...found, lived: after !== 'dead' });
  }
  moments.sort((a, b) => a.lived - b.lived || a.metres - b.metres);
  const best = moments.slice(0, ASKED).find(({ id, left }) => {
    replay.seek(left);
    return !hidden(frame.people[id]);
  });
  return best ? { id: best.id, left: best.left, metres: best.metres } : null;
}

export function stepBack(replay, metres) {
  const { bird } = replay.frame;
  replay.seek(0);
  const { x, y, z } = bird;
  let left = 0;
  while (left < BACK && Math.hypot(bird.x - x, bird.y - y, bird.z - z) < metres) {
    left += STEP;
    replay.seek(left);
  }
  return left;
}
