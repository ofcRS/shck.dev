/*
 * treeshape.js: grow a bare tree as a list of straight pieces of wood. Pure
 * numbers, no Three.js, so tests can hold it to the capsule it stands for.
 *
 *   growTree(kind, rng) -> { ratio, pieces: [{ a, b, ra, rb, level }] }
 *   envelope(y, ratio)  -> how far from the axis the capsule reaches at y
 *
 * kind   0 tall and narrow, 1 broad with several trunks, 2 bush
 * ratio  the capsule's radius over its height, typical of the kind
 * a, b   [x, y, z], y up, the tree one unit high, foot at the origin
 * ra, rb thickness (radius) at each end, in the same unit
 * level  0 trunk, 1 branch, 2 side branch, 3 twig
 *
 * A tree collides as an upright capsule from the ground to its top. Nobody
 * should die against air, so the wood fills that capsule: branches leave the
 * trunk from low down and grow until they meet the envelope, shoots stand
 * round the foot, and nothing grows outside it.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export const TREE_RATIOS = [0.15, 0.25, 0.35];

/*
 * stems     how many trunks, how far their tops spread (of the radius),
 *           their thickness at the foot, how high the shortest reaches
 * branches  per trunk, the lowest one's height, the climb (rise over run)
 * sides     side branches per branch; twigs per side branch
 * shoots    thin stalks from the ground round the foot, their height
 */
const HABITS = [
  { stems: [1, 1], spread: 0.12, thick: 0.013, reach: 0.96, branches: 46, from: 0.06, climb: [0.7, 1.9], sides: 4, twigs: 3, shoots: 16, shootHeight: [0.08, 0.2] },
  { stems: [2, 3], spread: 0.45, thick: 0.017, reach: 0.82, branches: 20, from: 0.08, climb: [0.15, 1.1], sides: 5, twigs: 4, shoots: 22, shootHeight: [0.1, 0.28] },
  { stems: [6, 8], spread: 0.8, thick: 0.011, reach: 0.7, branches: 9, from: 0.06, climb: [0.2, 1.3], sides: 4, twigs: 3, shoots: 34, shootHeight: [0.2, 0.5] },
];

export function envelope(y, ratio) {
  if (y <= 1 - ratio) return ratio;
  const over = Math.min(ratio, y - (1 - ratio));
  return Math.sqrt(Math.max(0, ratio * ratio - over * over));
}

const lerp = (a, b, t) => a + (b - a) * t;

export function growTree(kind, rng) {
  const habit = HABITS[kind];
  const ratio = TREE_RATIOS[kind];
  const pieces = [];

  /* A length of wood from p along d in `steps` bent pieces, kept inside the
   * envelope. Returns its joints. */
  function grow(p, d, length, ra, rb, steps, level, wander, lift) {
    const joints = [p];
    let at = p;
    let dir = d;
    for (let i = 0; i < steps; i += 1) {
      /* A trunk keeps coming back to its line; anything thinner strays. */
      if (level === 0) dir = d;
      dir = [dir[0] + rng.range(-wander, wander), dir[1] + rng.range(-wander, wander) * 0.6 + lift, dir[2] + rng.range(-wander, wander)];
      const size = Math.hypot(...dir);
      dir = dir.map((c) => c / size);
      const step = length / steps;
      const go = (part) => [0, 1, 2].map((k) => at[k] + dir[k] * step * part);
      const fits = (q) => q[1] < 0.995 && q[1] > 0 && Math.hypot(q[0], q[2]) <= envelope(q[1], ratio);
      /* Wood that meets the envelope ends there: no sliding along it. */
      let next = go(1);
      const ends = !fits(next);
      if (ends) {
        let lo = 0;
        let hi = 1;
        for (let k = 0; k < 7; k += 1) {
          const mid = (lo + hi) / 2;
          if (fits(go(mid))) lo = mid;
          else hi = mid;
        }
        if (lo < 0.03) break;
        next = go(lo);
      }
      pieces.push({ a: at, b: next, ra: lerp(ra, rb, i / steps), rb: lerp(ra, rb, (i + 1) / steps), level });
      joints.push(next);
      at = next;
      if (ends) break;
    }
    if (joints.length === 1) joints.push([p[0], p[1] + 1e-3, p[2]]);
    return joints;
  }

  /* A point t (0..1) of the way along a run of joints. */
  function along(joints, t) {
    const at = Math.min(0.999, Math.max(0, t)) * (joints.length - 1);
    const i = Math.floor(at);
    return [0, 1, 2].map((k) => lerp(joints[i][k], joints[i + 1][k], at - i));
  }

  const stems = rng.int(...habit.stems);
  const turn = rng.range(0, 2 * Math.PI);
  let facing = rng.range(0, 2 * Math.PI);
  for (let s = 0; s < stems; s += 1) {
    const lean = turn + (s / stems) * 2 * Math.PI + rng.range(-0.3, 0.3);
    const top = s === 0 ? 0.985 : rng.range(habit.reach, 0.97);
    const spread = (s === 0 && stems < 4 ? 0.3 : 1) * habit.spread * ratio * rng.range(0.7, 1.1);
    const foot = stems > 1 ? 0.12 * ratio : 0;
    const p = [Math.cos(lean) * foot, 0, Math.sin(lean) * foot];
    const d = [Math.cos(lean) * spread, top, Math.sin(lean) * spread];
    const thick = habit.thick * rng.range(0.8, 1.15);
    const trunk = grow(p, d.map((c) => c / Math.hypot(...d)), top, thick, 0.0016, 7, 0, 0.13, 0);
    for (let i = 0; i < habit.branches; i += 1) {
      const t = lerp(habit.from, 0.97, (i + rng.float() * 0.8) / habit.branches);
      const from = along(trunk, t);
      /* Golden angle: no two neighbours grow over each other. */
      facing += 2.39996;
      /* Steeper towards the top, where wood reaches for the light. */
      const climb = rng.range(...habit.climb) * (0.8 + 1.6 * t * t);
      /* As long as it takes to reach the envelope along that climb. */
      const room = envelope(Math.min(0.99, from[1] + climb * ratio * 0.6), ratio) * (rng.chance(0.55) ? 1.12 : rng.range(0.4, 1));
      const length = Math.max(0.03, room * Math.hypot(1, climb));
      const size = Math.hypot(1, climb);
      const rb = lerp(0.0048, 0.0016, t);
      const limb = grow(from, [Math.cos(facing) / size, climb / size, Math.sin(facing) / size], length, rb, 0.0009, 3, 1, 0.16, 0.05);
      for (let j = 0; j < habit.sides; j += 1) {
        const q = along(limb, lerp(0.3, 0.95, (j + rng.float()) / habit.sides));
        const a = facing + rng.sign() * rng.range(0.5, 1.3);
        const reach = length * rng.range(0.3, 0.6);
        const side = grow(q, [Math.cos(a) * 0.75, rng.range(0.1, 0.9), Math.sin(a) * 0.75], reach, 0.0013, 0.0006, 1, 2, 0.1, 0);
        for (let k = 0; k < habit.twigs; k += 1) {
          const b = a + rng.range(-1.4, 1.4);
          grow(along(side, rng.range(0.25, 1)), [Math.cos(b) * 0.7, rng.range(-0.1, 1), Math.sin(b) * 0.7], reach * rng.range(0.35, 0.75), 0.0008, 0.0003, 1, 3, 0.1, 0);
        }
      }
    }
  }
  for (let i = 0; i < habit.shoots; i += 1) {
    /* Spread evenly over the foot, as seeds in a sunflower. */
    const a = turn + i * 2.39996;
    const r = ratio * Math.sqrt((i + 0.5) / habit.shoots) * 0.95;
    grow([Math.cos(a) * r, 0, Math.sin(a) * r], [rng.range(-0.3, 0.3), 1, rng.range(-0.3, 0.3)], rng.range(...habit.shootHeight), 0.0014, 0.0005, 2, 3, 0.2, 0);
  }
  return { ratio, pieces };
}
