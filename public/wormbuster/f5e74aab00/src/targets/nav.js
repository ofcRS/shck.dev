/*
 * nav.js: where a man on foot can go. Everything the hunt asks about the
 * map underfoot: is this spot free, which trunk is nearest, is there a hole
 * to lie in, and which way round an obstacle. Trees are looked up through a
 * grid, so all of it is cheap enough for every tick.
 *
 *   navFor(terrain) -> {              one per terrain, built once
 *     withHulls(hulls),               the same map with standing vehicles on
 *                                     it: hulls is an array the caller fills
 *                                     and may change, of { x, y, hx, hy,
 *                                     length, width }, hx, hy the unit
 *                                     heading. For free, steer and settle
 *     open(x, y, margin),             outside every tree CROWN and house by
 *                                     margin metres, and off the map edge
 *     lineOpen(ax, ay, bx, by, margin)   the same all the way along
 *     free(x, y, from),               a man fits: clear of trunks, walls and
 *                                     hulls, and off the map edge; with from
 *                                     { x, y } nearer the edge than allowed,
 *                                     no further out than that
 *     steer(x, y, heading, side),     the nearest free heading to this one,
 *                                     trying `side` (+1 left, -1 right) first
 *     settle(p, from),                push { x, y } out of whatever it is in,
 *                                     and in from the edge as far as from
 *     nearestTree(x, y, reach, accept),  terrain.trees entry or null
 *     hole(x, y),                     depth of the trench or crater there, 0
 *                                     on open ground
 *     edge(x, y, from),               from is on a roof, and that is over the
 *                                     edge of it
 *     roadDistance(x, y),             to the nearest road's centre line
 *   }
 *
 * CROWN AND TRUNK. A tree collides with the drone as one capsule as wide as
 * its crown. A man walks under the crown and stands against the trunk, so
 * only the trunk stops him; that is what hiding behind a tree means here.
 * Start points, planned paths and trails use `open` and stay out from under
 * the crowns altogether.
 *
 * THE EDGE. Roads run on past the strip where men may stand, so a rider can
 * get off out there. He is left where he landed; steer then allows only
 * headings that bring him in.
 *
 * ON A ROOF (src/world/deck.js) the edge is where that is, and what stands on it
 * is in the way, not the house below: for free, steer and settle of somebody who
 * is up there. There are no trees and no holes. open is about the ground.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { boxDist, segDist2 } from '../world/geometry.js';
import { WALK_UNDER } from '../world/town.js';
import { deckAt } from '../world/deck.js';
import { distanceToRoad } from './route.js';

/* A trunk and half a man, metres, from the trunk's centre line. */
export const TRUNK_CLEAR = 0.6;
/* Half a man, from a wall. */
const WALL_CLEAR = 0.5;
/* The same, from the side of a vehicle that stands. */
export const HULL_CLEAR = 0.5;
/* From the edge of a roof. */
const ROOF_CLEAR = 0.5;
/* Nobody goes nearer the map edge than this. */
export const EDGE_CLEAR = 60;
const CELL = 16;
/* Look this far ahead when steering, metres. */
const PROBE = 2.2;
/* Out past the edge he must gain this much on every metre he goes. */
const HOMEWARD = 0.4;
const TURNS = [0.4, 0.8, 1.25, 1.75, 2.4];

const built = new WeakMap();

export function navFor(terrain) {
  let nav = built.get(terrain);
  if (!nav) {
    nav = createNav(terrain);
    built.set(terrain, nav);
  }
  return nav;
}

/* The trees, filed by square. */
function plantGrid(terrain) {
  const half = terrain.size / 2;
  const n = Math.ceil(terrain.size / CELL);
  const cellOf = (v) => Math.min(n - 1, Math.max(0, Math.floor((v + half) / CELL)));
  const cells = new Map();
  let widest = 0;
  for (const tree of terrain.trees) {
    const key = cellOf(tree.y) * n + cellOf(tree.x);
    if (cells.has(key)) cells.get(key).push(tree);
    else cells.set(key, [tree]);
    widest = Math.max(widest, tree.radius);
  }
  return { n, cellOf, cells, widest };
}

function createNav(terrain, hulls = [], trees = plantGrid(terrain)) {
  const edge = terrain.size / 2 - EDGE_CLEAR;
  const { n, cellOf, cells, widest } = trees;

  /* What hangs over his head is no wall: a balcony, the way into a yard. */
  const walls = terrain.houses.filter((h) => !(h.base >= WALK_UNDER));

  /* Calls visit(tree, distance) for trees whose trunk is within reach;
   * stops and returns true when visit does. */
  function around(x, y, reach, visit) {
    const x1 = cellOf(x + reach);
    const y1 = cellOf(y + reach);
    for (let cy = cellOf(y - reach); cy <= y1; cy += 1) {
      for (let cx = cellOf(x - reach); cx <= x1; cx += 1) {
        const list = cells.get(cy * n + cx);
        if (!list) continue;
        for (const tree of list) {
          const d = Math.hypot(tree.x - x, tree.y - y);
          if (d <= reach && visit(tree, d)) return true;
        }
      }
    }
    return false;
  }

  /* The roof he is on, not a step he can get down from, and what is on it. */
  const roofAt = (x, y) => {
    const deck = deckAt(terrain, x, y);
    return deck && !deck.low ? deck : null;
  };
  const upstairs = new Map((terrain.decks ?? []).map((deck) => [deck,
    terrain.houses.filter((h) => h.z + h.height > deck.z + 0.3 && h.z + (h.base ?? 0) < deck.z + WALK_UNDER)]));

  function nearHouse(x, y, margin, list = walls) {
    for (const h of list) {
      if (Math.abs(h.x - x) < h.sx / 2 + margin && Math.abs(h.y - y) < h.sy / 2 + margin && boxDist(x, y, h) < margin) return h;
    }
    return null;
  }

  /* The hull this point is in, or within HULL_CLEAR of, and the point in
   * its frame. */
  function inHull(x, y) {
    for (const hull of hulls) {
      const dx = x - hull.x;
      const dy = y - hull.y;
      const along = dx * hull.hx + dy * hull.hy;
      const across = dy * hull.hx - dx * hull.hy;
      if (Math.abs(along) < hull.length / 2 + HULL_CLEAR && Math.abs(across) < hull.width / 2 + HULL_CLEAR) return { hull, along, across };
    }
    return null;
  }

  /* Out through the nearest wall. */
  function leaveHouse(p, h) {
    const outX = h.sx / 2 + WALL_CLEAR + 0.01 - Math.abs(p.x - h.x);
    const outY = h.sy / 2 + WALL_CLEAR + 0.01 - Math.abs(p.y - h.y);
    if (outX < outY) p.x += (p.x < h.x ? -1 : 1) * outX;
    else p.y += (p.y < h.y ? -1 : 1) * outY;
  }

  const outward = (p) => Math.max(edge, Math.abs(p.x), Math.abs(p.y));

  const nav = {
    withHulls: (list) => createNav(terrain, list, trees),

    open(x, y, margin = 1) {
      if (Math.abs(x) > edge || Math.abs(y) > edge) return false;
      if (nearHouse(x, y, margin)) return false;
      return !around(x, y, widest + margin, (tree, d) => d < tree.radius + margin);
    },

    lineOpen(ax, ay, bx, by, margin = 1) {
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 1.5));
      for (let i = 0; i <= steps; i += 1) {
        if (!nav.open(ax + ((bx - ax) * i) / steps, ay + ((by - ay) * i) / steps, margin)) return false;
      }
      return true;
    },

    edge(x, y, from) {
      const roof = roofAt(from.x, from.y);
      return roof !== null && (x < roof.x0 + ROOF_CLEAR || x > roof.x1 - ROOF_CLEAR || y < roof.y0 + ROOF_CLEAR || y > roof.y1 - ROOF_CLEAR);
    },

    free(x, y, from = null) {
      const roof = roofAt(from?.x ?? x, from?.y ?? y);
      if (roof) return !nav.edge(x, y, from ?? { x, y }) && !nearHouse(x, y, WALL_CLEAR, upstairs.get(roof));
      const limit = from ? outward(from) : edge;
      if (Math.abs(x) > limit || Math.abs(y) > limit) return false;
      if (nearHouse(x, y, WALL_CLEAR) || inHull(x, y)) return false;
      return !around(x, y, TRUNK_CLEAR, () => true);
    },

    steer(x, y, heading, side = 1) {
      const here = { x, y };
      const out = outward(here) > edge;
      const probe = (px, py, gone) => {
        if (!nav.free(px, py, here)) return false;
        return !out || outward({ x: px, y: py }) <= Math.max(edge, outward(here) - HOMEWARD * gone);
      };
      const clear = (h) => probe(x + PROBE * Math.cos(h), y + PROBE * Math.sin(h), PROBE)
        && probe(x + 0.5 * PROBE * Math.cos(h), y + 0.5 * PROBE * Math.sin(h), 0.5 * PROBE);
      if (clear(heading)) return heading;
      /* Round a vehicle always the same way: what is nearest changes sides
       * half way along it, and he would turn back for ever. */
      if (hulls.length > 0 && [0.5, 1].some((k) => inHull(x + k * PROBE * Math.cos(heading), y + k * PROBE * Math.sin(heading)))) {
        for (const turn of TURNS) if (clear(heading + side * turn)) return heading + side * turn;
      }
      for (const turn of TURNS) {
        if (clear(heading + side * turn)) return heading + side * turn;
        if (clear(heading - side * turn)) return heading - side * turn;
      }
      return heading + Math.PI;
    },

    settle(p, from = null) {
      const roof = roofAt(from?.x ?? p.x, from?.y ?? p.y);
      if (roof) {
        const h = nearHouse(p.x, p.y, WALL_CLEAR, upstairs.get(roof));
        if (h) leaveHouse(p, h);
        p.x = Math.min(roof.x1 - ROOF_CLEAR, Math.max(roof.x0 + ROOF_CLEAR, p.x));
        p.y = Math.min(roof.y1 - ROOF_CLEAR, Math.max(roof.y0 + ROOF_CLEAR, p.y));
        return p;
      }
      const limit = from ? outward(from) : edge;
      for (let pass = 0; pass < 3; pass += 1) {
        const h = nearHouse(p.x, p.y, WALL_CLEAR);
        if (h) leaveHouse(p, h);
        const at = inHull(p.x, p.y);
        if (at) {
          /* Out over the nearest side. */
          const { hull, along, across } = at;
          const outAlong = hull.length / 2 + HULL_CLEAR + 0.01 - Math.abs(along);
          const outAcross = hull.width / 2 + HULL_CLEAR + 0.01 - Math.abs(across);
          const a = outAlong < outAcross ? Math.sign(along || 1) * outAlong : 0;
          const c = outAlong < outAcross ? 0 : Math.sign(across || 1) * outAcross;
          p.x += a * hull.hx - c * hull.hy;
          p.y += a * hull.hy + c * hull.hx;
        }
        around(p.x, p.y, TRUNK_CLEAR, (tree, d) => {
          const ux = d > 1e-6 ? (p.x - tree.x) / d : 1;
          const uy = d > 1e-6 ? (p.y - tree.y) / d : 0;
          p.x = tree.x + ux * (TRUNK_CLEAR + 0.01);
          p.y = tree.y + uy * (TRUNK_CLEAR + 0.01);
          return true;
        });
        p.x = Math.min(limit, Math.max(-limit, p.x));
        p.y = Math.min(limit, Math.max(-limit, p.y));
      }
      return p;
    },

    nearestTree(x, y, reach, accept = () => true) {
      if (roofAt(x, y)) return null;
      let best = null;
      let bestD = Infinity;
      around(x, y, reach, (tree, d) => {
        if (d < bestD && accept(tree, d)) {
          best = tree;
          bestD = d;
        }
        return false;
      });
      return best;
    },

    hole(x, y) {
      if (deckAt(terrain, x, y)) return 0;
      for (const t of terrain.trenches) {
        const reach = (t.width / 2) * (t.width / 2);
        for (let i = 1; i < t.points.length; i += 1) {
          const a = t.points[i - 1];
          const b = t.points[i];
          if (segDist2(x, y, a.x, a.y, b.x, b.y) < reach) return t.depth;
        }
      }
      for (const c of terrain.craters) {
        if (Math.hypot(c.x - x, c.y - y) < 0.8 * c.radius) return c.depth;
      }
      return 0;
    },

    roadDistance(x, y) {
      let best = Infinity;
      for (const road of terrain.roads) best = Math.min(best, distanceToRoad(road, x, y));
      return best;
    },
  };
  return nav;
}
