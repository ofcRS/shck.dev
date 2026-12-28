/*
 * deck.js: floors that are not the ground: a flat roof, a wooden stand. A map
 * of its own (maps.js) puts them into terrain.decks; no other map has any.
 *
 *   terrain.decks = [{ x0, x1, y0, y1, z, low }]
 *       a rectangle square to the axes, z metres above the sea. low: a step from
 *       the ground, and anybody gets down where he likes. Without it nobody
 *       leaves it by himself (nav.js), and the house below it is no wall to
 *       those on it
 *
 *   deckAt(terrain, x, y) -> deck | null
 *   floorAt(terrain, x, y) -> z    what a man there stands on, and what falls
 *                                  there falls on: a deck, or the ground
 *   floorOf(terrain) -> (x, y) => z     the same, and terrain.heightAt itself
 *                                  where there are none
 *
 * The physics knows nothing of it: a roof is the top of a house there, and a
 * stand a solid thing (src/targets/props.js).
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export function deckAt(terrain, x, y) {
  if (!terrain.decks) return null;
  for (const deck of terrain.decks) if (x >= deck.x0 && x <= deck.x1 && y >= deck.y0 && y <= deck.y1) return deck;
  return null;
}

export const floorAt = (terrain, x, y) => deckAt(terrain, x, y)?.z ?? terrain.heightAt(x, y);

export const floorOf = (terrain) => (terrain.decks?.length ? (x, y) => floorAt(terrain, x, y) : terrain.heightAt);
