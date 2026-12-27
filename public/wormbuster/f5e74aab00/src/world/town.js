/*
 * town.js: a small town that everybody has left, built where the first
 * village of the map would be. Three rows of four blocks on a level piece of
 * ground, square to the axes because the physics has no other boxes; the
 * through road of the map (road 0) is its main street.
 *
 *   townPlace(layout) -> { x, y, flat, ease, village }
 *       where it goes, before there is any ground: level to `flat` metres from
 *       the middle, the hills' own shape again at `ease` (heights.js
 *       levelHills). village is the one it replaces, 0
 *   buildTown({ terrain, rng, place })
 *       takes away the trees and houses in the way, pushes what is solid into
 *       terrain.houses and terrain.trees, and sets terrain.town:
 *   {
 *     x, y, z, side,     the middle of the main street, the ground, and the
 *                        side (+1 west, -1 east) that has two rows of blocks
 *     area,              { x0, x1, y0, y1 } all of it
 *     streets,           [{ x0, x1, y0, y1, along }]   from wall to wall
 *     blocks,            [{ kind, x0, x1, y0, y1, row, col }]
 *     square,            the block of that kind
 *     yards,             [{ x0, x1, y0, y1, arch: { x, y } | null }]
 *                        courtyards, and the way in through the house
 *     roofs,             [{ x0, x1, y0, y1, z, clear, row, col, free }]   flat roofs
 *                        a man can stand on: z above the sea, clear a rectangle
 *                        of it with nothing on it, free true when no higher
 *                        house is within 25 m of it
 *     buildings, things  for drawing (src/render/townmesh.js)
 *   }
 *
 * A solid of the town in terrain.houses is an ordinary entry with town: true,
 * which says that it is drawn elsewhere, and may have
 *     base     its underside, metres over the ground: a bird passes below, a
 *              man walks under it (WALK_UNDER)
 *     thin     a post or a swing: it stops a bird, it hides nobody
 *
 * FLYING. Streets are 16 m and 22 m from wall to wall, courtyards 28 m, gaps
 * between houses 7 m or more, and the way into a yard through a house is
 * ARCH.width by ARCH.height. What stands in a street stands at its sides.
 * There are no wires: nobody can see those, on this camera or on a real one.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/* A box with its underside at least this high is no wall to a man. */
export const WALK_UNDER = 2.2;
export const FLOOR = 2.9;
export const PLINTH = 0.6;
export const ARCH = Object.freeze({ width: 7, height: 5.2 });
export const flatsHeight = (storeys) => PLINTH + storeys * FLOOR;

const COLS = 4;
const BLOCK = { long: 64, deep: 52 };
/* From wall to wall. */
const MAIN = 22;
const CROSS = 16;
const BACK = 14;
/* Pavement along every wall. */
export const PAVEMENT = 3;
/* The ground round it: room for a bird to come in over level fields. */
const FLAT = 260;
const EASE = 520;
/* Kept clear beyond the last wall: a street is entered out of the open. */
const BELT = 34;
const HOUSE_DEEP = 12;
/* The middle of the square, from the main street inwards. */
const PLINTH_AT = 18;

export function townPlace(layout) {
  const spot = layout.warp(layout.villages[0].u, layout.villages[0].v, { x: 0, y: 0 });
  return { x: spot.x, y: spot.y, flat: FLAT, ease: EASE, village: 0 };
}

const inside = (p, r, margin = 0) => p.x > r.x0 - margin && p.x < r.x1 + margin && p.y > r.y0 - margin && p.y < r.y1 + margin;

function shuffled(rng, list) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = rng.int(0, i);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/* What stands in which block. The square is in the middle of the main street,
 * with houses on the three other sides of it. */
function planBlocks(rng) {
  const at = rng.pick([1, 2]);
  const plan = new Map([[`0 ${at}`, 'square'], [`2 ${at}`, 'yard'], [`0 ${at === 1 ? 0 : 3}`, 'yard'], [`1 ${at}`, 'yard']]);
  const rest = shuffled(rng, ['yard', 'yard', 'slabs', 'slabs', 'small', 'ruin', 'shops', 'tower']);
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < COLS; col += 1) if (!plan.has(`${row} ${col}`)) plan.set(`${row} ${col}`, rest.pop());
  }
  return plan;
}

export function buildTown({ terrain, rng, place }) {
  const { x: cx, y: cy } = place;
  const z = terrain.heightAt(cx, cy);
  const side = rng.sign();
  const long = COLS * BLOCK.long + (COLS - 1) * CROSS;
  const rows = [
    { from: MAIN / 2, dir: side }, { from: MAIN / 2 + BLOCK.deep + BACK, dir: side }, { from: MAIN / 2, dir: -side },
  ];
  const far = MAIN / 2 + 2 * BLOCK.deep + BACK;
  const near = MAIN / 2 + BLOCK.deep;
  const span = (a, b) => ({ y0: cy + Math.min(side * a, side * b), y1: cy + Math.max(side * a, side * b) });
  const area = { x0: cx - long / 2, x1: cx + long / 2, ...span(-near, far) };

  const { houses, trees } = terrain;
  const keep = (list, test) => list.splice(0, list.length, ...list.filter(test));
  keep(houses, (h) => !inside(h, area, BELT + 2));
  keep(trees, (t) => !inside(t, area, BELT));

  const town = {
    x: cx, y: cy, z, side, area, streets: [], blocks: [], square: null, yards: [], roofs: [], buildings: [], things: [],
  };
  terrain.town = town;
  terrain.villages[place.village].yards = [[
    { x: area.x0 - 8, y: area.y0 - 8 }, { x: area.x1 + 8, y: area.y0 - 8 }, { x: area.x1 + 8, y: area.y1 + 8 }, { x: area.x0 - 8, y: area.y1 + 8 },
  ]];

  town.streets.push({ x0: area.x0, x1: area.x1, y0: cy - MAIN / 2, y1: cy + MAIN / 2, along: 'x' });
  town.streets.push({ x0: area.x0, x1: area.x1, ...span(near, near + BACK), along: 'x' });
  for (let i = 1; i < COLS; i += 1) {
    const x0 = area.x0 + i * BLOCK.long + (i - 1) * CROSS;
    town.streets.push({ x0, x1: x0 + CROSS, y0: area.y0, y1: area.y1, along: 'y' });
  }

  /* The middle of the map stays a safe place to stand (terrain.js). */
  const onOrigin = (b) => Math.hypot(Math.max(0, Math.abs(b.x) - b.sx / 2), Math.max(0, Math.abs(b.y) - b.sy / 2)) < 27;

  function solid(box) {
    houses.push({ z, wall: box.height, roof: 0, ridge: 'x', damaged: false, shed: false, tone: 0.5, town: true, ...box });
  }

  /* One block: a runs along the main street, b from the street inwards, both
   * in metres; a is measured from the middle and may be turned round. */
  function block(row, col, kind) {
    const { from, dir } = rows[row];
    const mx = area.x0 + BLOCK.long / 2 + col * (BLOCK.long + CROSS);
    const flip = rng.sign();
    const wx = (a) => mx + flip * a;
    const wy = (b) => cy + dir * (from + b);
    const rect = (a0, a1, b0, b1) => ({
      x0: Math.min(wx(a0), wx(a1)), x1: Math.max(wx(a0), wx(a1)), y0: Math.min(wy(b0), wy(b1)), y1: Math.max(wy(b0), wy(b1)),
    });
    const box = (r) => ({ x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2, sx: r.x1 - r.x0, sy: r.y1 - r.y0 });
    const own = { kind, row, col, ...rect(-BLOCK.long / 2, BLOCK.long / 2, 0, BLOCK.deep) };
    town.blocks.push(own);

    /* A building and its walls. yard: which way its doors look, in b. */
    function building(type, a0, a1, b0, b1, more = {}) {
      const r = rect(a0, a1, b0, b1);
      const b = { type, ...box(r), z, tone: rng.float(), burnt: false, seed: rng.int(1, 1e6), doors: 0, ...more };
      if (onOrigin(b)) return null;
      b.long = b.sx >= b.sy ? 'x' : 'y';
      town.buildings.push(b);
      return b;
    }

    /* Flats. arch: where along a the way through is. yard: +1 the doors are on
     * the far side in b (or in a, for a house that stands across), -1 the near one. */
    function flats(a0, a1, b0, b1, { storeys = 5, yard = 1, arch = null, burnt = rng.chance(0.3), type = 'flats' } = {}) {
      const height = flatsHeight(storeys);
      const b = building(type, a0, a1, b0, b1, { storeys, height, burnt });
      if (!b) return null;
      b.doors = b.long === 'x' ? yard * dir : yard * flip;
      if (arch === null) solid({ ...box(rect(a0, a1, b0, b1)), height, tone: b.tone });
      else {
        const half = ARCH.width / 2;
        b.arch = { x: wx(arch), y: wy((b0 + b1) / 2), width: ARCH.width, height: ARCH.height };
        solid({ ...box(rect(a0, arch - half, b0, b1)), height, tone: b.tone });
        solid({ ...box(rect(arch + half, a1, b0, b1)), height, tone: b.tone });
        solid({ ...box(rect(arch - half, arch + half, b0, b1)), base: ARCH.height, height, tone: b.tone });
      }
      roofOf(b);
      balconies(b);
      return b;
    }

    /* Two or three stacks on the yard side and one on the other. */
    function balconies(b) {
      b.stacks = [];
      const length = b.long === 'x' ? b.sx : b.sy;
      const bays = Math.floor(length / 3.2);
      for (const face of [-1, 1]) {
        for (let i = 1; i < bays - 1; i += 1) {
          if (!rng.chance(face === b.doors ? 0.3 : 0.16)) continue;
          const s = (i + 0.5) * (length / bays) - length / 2;
          if (b.arch && Math.abs(s - (b.long === 'x' ? b.arch.x - b.x : b.arch.y - b.y)) < ARCH.width / 2 + 2) continue;
          if (b.stacks.some((o) => o.face === face && Math.abs(o.s - s) < 5)) continue;
          b.stacks.push({ s, face, wide: 2.8, deep: 1.05 });
          const out = (b.long === 'x' ? b.sy : b.sx) / 2 + 0.52;
          solid(b.long === 'x'
            ? { x: b.x + s, y: b.y + face * out, sx: 2.8, sy: 1.05, base: PLINTH + FLOOR, height: b.height - 1.6, thin: true }
            : { x: b.x + face * out, y: b.y + s, sx: 1.05, sy: 2.8, base: PLINTH + FLOOR, height: b.height - 1.6, thin: true });
        }
      }
    }

    /* The head of the stairs towards one end, a few vents: the rest of the
     * roof is free. */
    function roofOf(b) {
      const alongX = b.long === 'x';
      const length = alongX ? b.sx : b.sy;
      const end = rng.sign();
      const spot = (s, t) => (alongX ? { x: b.x + s, y: b.y + t } : { x: b.x + t, y: b.y + s });
      b.roof = [];
      const add = (type, s, t, ds, dt, up) => {
        const at = { type, ...spot(s, t), sx: alongX ? ds : dt, sy: alongX ? dt : ds, up };
        b.roof.push(at);
        solid({ x: at.x, y: at.y, sx: at.sx, sy: at.sy, base: b.height - 0.2, height: b.height + up, thin: type !== 'stairs' });
      };
      add('stairs', end * (length / 2 - 4), rng.range(-1.5, 1.5), 3.4, 2.8, 2.3);
      const edge = Math.min(9, length / 3);
      for (let i = 0; i < 2; i += 1) add('vent', end * (length / 2 - edge - 1.6 * i), (i ? -1 : 1) * 3, 0.7, 0.7, 1);
      const s0 = end > 0 ? -length / 2 : -length / 2 + edge + 2.6;
      const s1 = end > 0 ? length / 2 - edge - 2.6 : length / 2;
      const half = (alongX ? b.sy : b.sx) / 2;
      const [p, q] = [spot(s0, -half), spot(s1, half)];
      town.roofs.push({
        x0: b.x - b.sx / 2, x1: b.x + b.sx / 2, y0: b.y - b.sy / 2, y1: b.y + b.sy / 2, z: z + b.height, row, col, free: true,
        clear: { x0: Math.min(p.x, q.x), x1: Math.max(p.x, q.x), y0: Math.min(p.y, q.y), y1: Math.max(p.y, q.y) },
      });
    }

    /* Something that stands about. (sx, sy) is what of it is solid, turned
     * with the block; no size, and it is only drawn. */
    function thing(type, a, b, { along = 0, across = 0, height = 0, base = 0, thin = false, turn = 0, ...more } = {}) {
      const at = { x: wx(a), y: wy(b) };
      if (onOrigin({ ...at, sx: along, sy: across })) return;
      town.things.push({ type, ...at, z, heading: turn + (dir > 0 ? 0 : Math.PI), flip: flip * dir, tone: rng.float(), ...more });
      if (height > 0) solid({ ...at, sx: along, sy: across, height, thin, ...(base > 0 ? { base } : {}) });
    }
    const car = (a, b, across = false) => {
      const [along, wide] = across ? [1.8, 4.3] : [4.3, 1.8];
      thing('car', a, b, { along, across: wide, height: 1.35, turn: (across ? Math.PI / 2 : 0) + (rng.chance(0.5) ? Math.PI : 0) });
    };
    const tree = (a, b) => {
      const at = { x: wx(a), y: wy(b) };
      if (onOrigin({ ...at, sx: 4, sy: 4 })) return;
      trees.push({ ...at, z, height: rng.range(6, 8.5), radius: rng.range(0.95, 1.35), kind: 1, tone: rng.float() });
    };
    const lamp = (a, b) => thing('lamp', a, b, { along: 0.24, across: 0.24, height: 7.4, thin: true, turn: b < BLOCK.deep / 2 ? -Math.PI / 2 : Math.PI / 2 });

    /* A courtyard: b0..b1 between two houses. */
    function yard(b0, b1, arch) {
      const r = rect(-BLOCK.long / 2, BLOCK.long / 2, b0, b1);
      town.yards.push({ ...r, arch });
      const mid = (b0 + b1) / 2;
      const s = rng.sign();
      thing('swing', s * 9, mid + 3, { along: 3.2, across: 1.6, height: 2.3, thin: true });
      thing('slide', s * 15, mid - 2, { along: 3.4, across: 0.9, height: 2.2, thin: true });
      thing('roundabout', s * 8, mid - 5, { along: 2, across: 2, height: 0.8, thin: true });
      thing('sandpit', s * 14.5, mid + 4, { along: 0.3, across: 0.3, height: 2.3, thin: true });
      thing('carpets', -s * 17, mid + 4, { along: 3.4, across: 0.3, height: 1.9, thin: true });
      thing('bench', -s * 7, b1 - 3.2);
      thing('bench', -s * 13, b1 - 3.2);
      car(-s * 23, mid - 3);
      for (const [a, b] of [[-s * 20, mid + 8], [s * 21, mid + 2.5], [s * 25, mid - 5]]) if (rng.chance(0.75)) tree(a + rng.range(-1, 1), b + rng.range(-1, 1));
    }

    const half = BLOCK.long / 2;
    if (kind === 'yard') {
      const arch = rng.pick([-10, 0, 10]);
      const front = flats(-half, half, 0, HOUSE_DEEP, { arch });
      flats(-half, 14, 40, BLOCK.deep, { yard: -1 });
      yard(HOUSE_DEEP, 40, front?.arch ? { x: front.arch.x, y: front.arch.y } : null);
      building('garages', half - 5, half, 38, 52, { height: 2.6 }) && solid({ ...box(rect(half - 5, half, 38, 52)), height: 2.6 });
    } else if (kind === 'slabs') {
      const storeys = rng.pick([4, 5]);
      for (const [i, a] of [-26, 0, 26].entries()) flats(a - 6, a + 6, 0, BLOCK.deep, { storeys, yard: i === 2 ? -1 : 1 });
      for (const a of [-13, 13]) {
        thing('bench', a + 5.2, 20);
        thing('bins', a - 4, 38, { along: 1.4, across: 2.8, height: 1.3, thin: true });
        if (rng.chance(0.7)) car(a + 4, 30, true);
        if (rng.chance(0.6)) tree(a - 4, 14 + rng.range(-3, 3));
      }
    } else if (kind === 'small') {
      for (const a of [-21, 0, 21]) {
        for (const b of [10, 41]) {
          if (rng.chance(0.12)) continue;
          const [sx, sy] = [rng.range(8.5, 11), rng.range(7, 8.5)];
          const damaged = rng.chance(0.35);
          const wall = rng.range(3, 3.6) * (damaged ? rng.range(0.55, 0.9) : 1);
          const roof = damaged ? 0 : rng.range(1.7, 2.3);
          const home = { x: wx(a), y: wy(b), z, sx, sy, height: wall + roof / 2, wall, roof, ridge: 'x', damaged, shed: false, tone: rng.float() };
          if (onOrigin(home)) continue;
          houses.push(home);
          if (rng.chance(0.5)) {
            const shed = { x: wx(a + 5), y: wy(b < 26 ? 21 : 30), z, sx: 4, sy: 3.4, height: 2.6, wall: 2.3, roof: 0.6, ridge: 'x', damaged: false, shed: true, tone: rng.float() };
            houses.push(shed);
          }
          if (rng.chance(0.7)) tree(a - 5, b < 26 ? 20 : 32);
        }
      }
      for (const [a0, a1, b] of [[-half, half, 1], [-half, half, BLOCK.deep - 1]]) town.things.push({ type: 'fence', ...box(rect(a0, a1, b - 0.05, b + 0.05)), z, tone: rng.float(), seed: rng.int(1, 1e6) });
    } else if (kind === 'square') {
      town.square = own;
      const hall = building('hall', -20, 20, 41, BLOCK.deep, { height: 9, doors: -dir });
      if (hall) solid({ ...box(rect(-20, 20, 41, BLOCK.deep)), height: 9 });
      if (hall) solid({ ...box(rect(-13, 13, 37.4, 41)), base: 6.6, height: 8.4 });
      for (let i = 0; hall && i < 6; i += 1) solid({ x: wx(-12 + 4.8 * i), y: wy(38), sx: 0.8, sy: 0.8, height: 6.6, thin: true });
      for (const a of [-29, 29]) for (const b of [3, 33]) lamp(a, b);
      for (const a of [-14, -8, 8, 14]) thing('bench', a, 34.5);
      thing('kiosk', 27, 44, { along: 3, across: 3, height: 2.9 });
      if (rng.chance(0.8)) thing('fir', -27, 45);
      /* Whoever stood here has been taken away for the bronze. */
      thing('plinth', 0, PLINTH_AT, { along: 2.6, across: 2.6, height: 3.9 });
    } else if (kind === 'ruin') {
      flats(-half, -2, 0, HOUSE_DEEP, { burnt: true, type: 'torn' });
      const low = building('stump', -2, 9, 0, HOUSE_DEEP, { storeys: 2, height: flatsHeight(2), burnt: true });
      if (low) solid({ ...box(rect(-2, 9, 0, HOUSE_DEEP)), height: flatsHeight(2) });
      const heap = building('heap', 9, 27, -1, HOUSE_DEEP + 3, { height: 2.6, burnt: true });
      if (heap) solid({ ...box(rect(12, 24, 1.5, HOUSE_DEEP)), height: 1.7 });
      flats(-half, 10, 40, BLOCK.deep, { yard: -1, storeys: 4 });
      yard(HOUSE_DEEP + 4, 40, null);
    } else if (kind === 'shops') {
      const row1 = building('shops', -28, 28, 0, 13, { height: 4.6, doors: -dir });
      if (row1) solid({ ...box(rect(-28, 28, 0, 13)), height: 4.6 });
      const row2 = building('garages', -30, 30, 45, 51, { height: 2.6, doors: -dir });
      if (row2) solid({ ...box(rect(-30, 30, 45, 51)), height: 2.6 });
      const pick = rng.sign();
      thing('billboard', pick * 14, 26, { along: 7, across: 0.4, height: 6.6, base: 2.6 });
      for (const a of [-2.6, 2.6]) solid({ x: wx(pick * 14 + a), y: wy(26), sx: 0.25, sy: 0.25, height: 2.6, thin: true });
      for (const [a, b] of [[-20, 22], [-9, 36], [3, 21], [22, 37]]) if (rng.chance(0.7)) car(a, b, rng.chance(0.5));
      thing('bins', -pick * 26, 17, { along: 2.8, across: 1.4, height: 1.3, thin: true });
    } else if (kind === 'tower') {
      flats(-10, 10, 14, 33, { storeys: 9, yard: -1 });
      const low = building('shops', half - 14, half, 4, 40, { height: 4.4, doors: -flip });
      if (low) solid({ ...box(rect(half - 14, half, 4, 40)), height: 4.4 });
      for (const [a, b] of [[-23, 12], [-23, 17], [-22, 30], [-4, 43]]) if (rng.chance(0.75)) car(a, b);
      thing('bench', -13, 24);
      for (const [a, b] of [[-28, 40], [-20, 46], [8, 46]]) tree(a, b);
    }
  }

  /* Lamp posts by turns down the main street, the bus stop, and the cars that
   * did not leave. */
  function furnishStreets() {
    const put = (type, x, y, heading, size, more = {}) => {
      if (onOrigin({ x, y, sx: 5, sy: 5 })) return;
      if (houses.some((h) => (h.base ?? 0) < 5 && Math.abs(h.x - x) < h.sx / 2 + 3 && Math.abs(h.y - y) < h.sy / 2 + 1.5)) return;
      town.things.push({ type, x, y, z, heading, flip: 1, tone: rng.float(), ...more });
      if (size) solid({ x, y, ...size });
    };
    const kerb = MAIN / 2 - PAVEMENT - 0.5;
    const stop = town.square.x0 < cx ? town.square.x1 + CROSS + 14 : town.square.x0 - CROSS - 14;
    put('stop', stop, cy + side * (MAIN / 2 - 2), side > 0 ? -Math.PI / 2 : Math.PI / 2, { sx: 5, sy: 1.7, height: 2.6 });
    for (let i = 0, x = area.x0 + 10; x < area.x1; x += 24, i += 1) {
      const s = i % 2 ? 1 : -1;
      if (town.streets.some((o) => o.along === 'y' && x > o.x0 - 1 && x < o.x1 + 1)) continue;
      put('lamp', x, cy + s * kerb, s > 0 ? -Math.PI / 2 : Math.PI / 2, { sx: 0.24, sy: 0.24, height: 7.4, thin: true }, { dead: rng.chance(0.25) });
    }
    for (let x = area.x0 + 22; x < area.x1 - 10; x += rng.range(26, 60)) {
      const s = rng.sign();
      if (town.yards.some((yard) => yard.arch && Math.abs(yard.arch.x - x) < 8)) continue;
      put('car', x, cy + s * 5.9, rng.chance(0.5) ? 0 : Math.PI, { sx: 4.3, sy: 1.8, height: 1.35 });
    }
    for (const street of town.streets.slice(1)) {
      const alongX = street.along === 'x';
      const [lo, hi, mid] = alongX ? [street.x0, street.x1, (street.y0 + street.y1) / 2] : [street.y0, street.y1, (street.x0 + street.x1) / 2];
      for (let s = lo + rng.range(8, 30); s < hi - 8; s += rng.range(34, 70)) {
        const off = rng.sign() * 3.2;
        const [x, y] = alongX ? [s, mid + off] : [mid + off, s];
        if (town.streets.some((o) => o !== street && inside({ x, y }, o, 2))) continue;
        if (alongX && town.yards.some((yard) => yard.arch && Math.abs(yard.arch.x - x) < 8)) continue;
        put('car', x, y, alongX ? 0 : Math.PI / 2, alongX ? { sx: 4.3, sy: 1.8, height: 1.35 } : { sx: 1.8, sy: 4.3, height: 1.35 });
      }
    }
  }

  for (const [key, kind] of planBlocks(rng)) {
    const [row, col] = key.split(' ').map(Number);
    block(row, col, kind);
  }
  furnishStreets();
  for (const roof of town.roofs) {
    roof.free = !town.buildings.some((b) => z + b.height > roof.z + 1
      && b.x + b.sx / 2 > roof.x0 - 25 && b.x - b.sx / 2 < roof.x1 + 25 && b.y + b.sy / 2 > roof.y0 - 25 && b.y - b.sy / 2 < roof.y1 + 25);
  }
  return town;
}
