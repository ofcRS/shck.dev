/*
 * villages.js: houses along the village streets the layout planned.
 *
 * The physics has only axis-aligned boxes, and the layout keeps village
 * streets straight and square to the axes, so every house simply faces its
 * street. Plots line both sides of the main road and of each side street; a
 * plot may hold a house, a shed behind it and a garden tree, or stand empty.
 *
 *   buildVillages(layout, roadGrid, rng, blocked) -> {
 *     houses:  [{ x, y, z, sx, sy, height, wall, roof, ridge, damaged, shed, tone }],
 *     gardens: [{ x, y }]      where a garden tree may stand
 *   }
 *
 * height is what collides: the box top, half way up the roof, so a drone
 * neither lands in mid-air over the eaves nor sinks far into the ridge.
 * wall (eaves height), roof (rise above the eaves, 0 when burnt off), ridge
 * ('x' or 'y') and tone (0..1) are for drawing. z is filled in by terrain.js.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/* Clear ground between a road's centre line and the nearest wall: the
 * widest road's half width plus room for a tank and then some. */
export const HOUSE_ROAD_CLEARANCE = 6.5;
/* Clear ground between two buildings. */
const HOUSE_GAP = 3;
/* The most houses (sheds apart) one village gets. */
const HOMES_MAX = 30;

function overlaps(a, b) {
  return Math.abs(a.x - b.x) < (a.sx + b.sx) / 2 + HOUSE_GAP && Math.abs(a.y - b.y) < (a.sy + b.sy) / 2 + HOUSE_GAP;
}

/* The least distance from a footprint's outline to any road. */
function roadClearance(box, roadGrid) {
  let best = Infinity;
  for (let i = -1; i <= 1; i += 1) {
    for (let j = -1; j <= 1; j += 1) {
      best = Math.min(best, roadGrid.distance(box.x + (i * box.sx) / 2, box.y + (j * box.sy) / 2));
    }
  }
  return best;
}

export function buildVillages(layout, roadGrid, rng, blocked) {
  const houses = [];
  const gardens = [];
  let homes = 0;
  const spot = { x: 0, y: 0 };

  /* A building of `front` metres along the street and `depth` back from it,
   * centred `along` metres down the street and `back` metres off it. */
  function place(p0, du, dv, side, along, back, front, depth, look) {
    layout.warp(p0.u + du * along - dv * side * back, p0.v + dv * along + du * side * back, spot);
    const box = {
      x: spot.x, y: spot.y, z: 0,
      sx: Math.abs(du) * front + Math.abs(dv) * depth,
      sy: Math.abs(du) * depth + Math.abs(dv) * front,
      ...look,
    };
    box.ridge = box.sx >= box.sy ? 'x' : 'y';
    if (blocked(box.x, box.y, 10)) return false;
    if (roadClearance(box, roadGrid) < HOUSE_ROAD_CLEARANCE) return false;
    if (houses.some((other) => overlaps(box, other))) return false;
    houses.push(box);
    return true;
  }

  function houseLook() {
    const damaged = rng.chance(0.3);
    /* A burnt-out house has lost its roof and often part of its walls. */
    const wall = rng.range(2.8, 3.6) * (damaged ? rng.range(0.55, 1) : 1);
    const roof = damaged ? 0 : rng.range(1.4, 2.2);
    return { height: wall + roof / 2, wall, roof, ridge: 'x', damaged, shed: false, tone: rng.float() };
  }

  function shedLook() {
    const wall = rng.range(2.1, 2.6);
    return { height: wall + 0.3, wall, roof: 0.6, ridge: 'x', damaged: false, shed: true, tone: rng.float() };
  }

  /* Plots down both sides of a street that starts at p0 and runs `length`
   * metres along the unit grid direction (du, dv). */
  function row(p0, du, dv, length, halfWidth) {
    for (const side of [-1, 1]) {
      let s = rng.range(6, 18);
      while (s + 9 < length) {
        const front = rng.range(8, 13);
        const depth = rng.range(6, 8.5);
        const back = halfWidth + rng.range(6.5, 11) + depth / 2;
        const look = houseLook();
        const shed = { front: rng.range(3.5, 5.5), depth: rng.range(3, 4.5), gap: rng.range(4, 10), shift: rng.range(-0.5, 0.5), look: shedLook() };
        const garden = { back: rng.range(8, 20), shift: rng.range(-0.5, 0.5) };
        const empty = rng.chance(0.18);
        const hasShed = rng.chance(0.35);
        const hasGarden = rng.chance(0.6);
        const along = s + front / 2;
        if (!empty && homes < HOMES_MAX && place(p0, du, dv, side, along, back, front, depth, look)) {
          homes += 1;
          const behind = back + depth / 2;
          if (hasShed) place(p0, du, dv, side, along + shed.shift * front, behind + shed.gap + shed.depth / 2, shed.front, shed.depth, shed.look);
          if (hasGarden) {
            layout.warp(p0.u + du * (along + garden.shift * front) - dv * side * (behind + garden.back), p0.v + dv * (along + garden.shift * front) + du * side * (behind + garden.back), spot);
            gardens.push({ x: spot.x, y: spot.y });
          }
        }
        s += front + rng.range(15, 32);
      }
    }
  }

  for (const village of layout.villages) {
    homes = 0;
    const alongU = village.axis === 'u';
    const main = layout.specs[village.road];
    const start = alongU ? { u: village.u - village.span / 2, v: village.v } : { u: village.u, v: village.v - village.span / 2 };
    row(start, alongU ? 1 : 0, alongU ? 0 : 1, village.span, main.width / 2);
    for (const index of village.streets) {
      const street = layout.specs[index];
      const length = Math.abs(street.b.u - street.a.u) + Math.abs(street.b.v - street.a.v);
      row(street.a, (street.b.u - street.a.u) / length, (street.b.v - street.a.v) / length, length, street.width / 2);
    }
  }
  return { houses, gardens };
}
