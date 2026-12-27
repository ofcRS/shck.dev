/*
 * balloons.js: nine tanks on a field in a neat row. Eight came by post; the engine
 * of the ninth is warm, and its two men stand behind it to warm their hands. A
 * third runs up and down with a foot pump. See ../scenes.js.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

const PLACES = 9;
const APART = 5.7;
/* Out from each of them, metres, and how level the ground has to be there and from
 * one end of the row to the other. */
const ROOM = 5;
const LEVEL = 0.35;
const LEVEL_ROW = 2.6;
const EDGE = 420;
const TRIES = 4000;
const RUBBER = [0xffffff, 0xf4f7ee, 0xe9efe2, 0xffffff];

/* A place for the whole row, square to the axes because the boxes of the physics
 * are: { spots, heading }, or null. */
function parkingPlace(rng, terrain, nav) {
  const reach = terrain.size / 2 - EDGE;
  for (let i = 0; i < TRIES; i += 1) {
    const [x, y] = [rng.range(-reach, reach), rng.range(-reach, reach)];
    const heading = (rng.int(0, 3) * Math.PI) / 2;
    const [c, s] = [Math.round(Math.cos(heading)), Math.round(Math.sin(heading))];
    const spots = Array.from({ length: PLACES }, (_, k) => {
      const across = (k - (PLACES - 1) / 2) * APART;
      return { x: x - across * s, y: y + across * c };
    });
    const heights = spots.map((p) => terrain.heightAt(p.x, p.y));
    if (Math.max(...heights) - Math.min(...heights) > LEVEL_ROW) continue;
    const good = (p, k) => nav.open(p.x, p.y, ROOM) && nav.hole(p.x, p.y) === 0 && nav.roadDistance(p.x, p.y) > 9
      && [[3, 0], [-3, 0], [0, 3], [0, -3]].every(([dx, dy]) => Math.abs(terrain.heightAt(p.x + dx, p.y + dy) - heights[k]) < LEVEL);
    if (spots.every(good)) return { spots, heading, c, s };
  }
  return null;
}

export default function balloons({ rng, terrain, nav }) {
  const place = parkingPlace(rng.fork('place'), terrain, nav);
  if (!place) return null;
  const { spots, heading, c, s } = place;
  /* Not at an end, nor in the middle, where the arrow points as long as nobody
   * says which it is; and the tired one well away from it. */
  const real = rng.pick([1, 2, PLACES - 3, PLACES - 2]);
  const limp = (real + rng.pick([3, 4, 5])) % PLACES;
  const at = (spot, along, across) => ({ x: spot.x + along * c - across * s, y: spot.y + along * s + across * c });
  const warm = spots[real];
  const row = spots.map((spot, k) => ({ spot, k })).filter(({ k }) => k !== real);
  /* The turret goes before the rubber, or the second operator would look at that. */
  const first = [
    { type: 'realtank', ...warm, heading },
    { type: 'tankturret', ...at(warm, 0.3, 0), z: terrain.heightAt(warm.x, warm.y) + 1.35, heading, counts: false },
  ];
  const rubber = row.map(({ spot, k }) => ({ type: k === limp ? 'limptank' : 'rubbertank', ...spot, heading, counts: false, tint: RUBBER[k % RUBBER.length] }));
  /* He begins at the tired one and works away from it. */
  const start = row.findIndex(({ k }) => k === limp);
  const rounds = row.map((_, i) => (start + i) % row.length).map((i) => ({ ...at(row[i].spot, -4.15, 0.75), heading, thing: first.length + i }));
  const end = spots[limp < real ? 0 : PLACES - 1];
  const out = limp < real ? -1 : 1;
  const man = (more) => ({ path: [], trail: [], vehicle: null, seat: null, cloak: false, ...more });
  return {
    kind: 'inflatable',
    vehicles: [],
    people: [
      man({ ...at(warm, -4.35, 0.7), heading: heading - 0.1, stands: true, armed: true, nerve: 0.4 }),
      man({ ...at(warm, -4.5, -0.75), heading: heading + 0.25, stands: true, armed: false, nerve: 0.5 }),
      man({ x: rounds[0].x, y: rounds[0].y, heading, rounds, armed: false, nerve: 0.5, kit: 'olive' }),
    ],
    goal: { things: 1 },
    props: [
      ...first,
      ...rubber,
      { type: 'footpump', ...at(rounds[0], 0.4, -0.14), man: 2, heading, at: { along: 0.4, across: -0.14, up: 0 }, held: { along: 0.05, across: -0.36, up: 0.62 }, counts: false },
      ...[[0.2, 4.6, 0, 0], [-1.4, 4.4, 0.25, 0], [0.1, 4.5, -0.2, 0.9]].map(([along, across, turn, z]) => {
        const spot = at(end, along, out * across);
        return { type: 'parcel', ...spot, z: terrain.heightAt(spot.x, spot.y) + z, heading: heading + turn, counts: false };
      }),
    ],
  };
}
