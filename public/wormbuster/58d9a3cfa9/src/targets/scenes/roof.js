/*
 * roof.js: who and what is there in 'roof': three men on a flat roof, and a
 * flag that does not stay up. One salutes it, one films that, one directs
 * (../act.js). See ../scenes.js.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/* Along the way the flag looks, and to the left of it, metres. */
const ACTOR = [0.1, -0.62];
const LENS = 6.9;
const CAMERAMAN = 7.55;
const DIRECTOR = [8.7, 2.1];
const CHAIR = [9.6, 0.9];

/* Of all that. */
const MIDDLE = 4.4;

/* Not square to the house: from the street one would only see its edge. */
const ASKEW = [0.45, 0.65];

export default function roof({ rng, terrain }) {
  const stage = terrain.town?.stage;
  if (!stage) return null;
  const { clear } = stage;
  const x = (clear.x0 + clear.x1) / 2;
  const y = (clear.y0 + clear.y1) / 2;
  const long = clear.x1 - clear.x0 > clear.y1 - clear.y0 ? 0 : Math.PI / 2;
  const heading = long + (rng.chance(0.5) ? Math.PI : 0) + rng.sign() * rng.range(...ASKEW);
  const [c, s] = [Math.cos(heading), Math.sin(heading)];
  /* The middle of the scene in the middle of the roof. */
  const at = (along, left) => ({ x: x + (along - MIDDLE) * c - left * s, y: y + (along - MIDDLE) * s + left * c });
  const back = Math.atan2(-s, -c);
  const man = (place, way, plays) => ({ ...place, heading: way, path: [], trail: [], vehicle: null, seat: null, armed: false, cloak: false, nerve: 0.5, plays });
  return {
    kind: 'film',
    vehicles: [],
    people: [
      { ...man(at(...ACTOR), heading, { role: 'actor', late: 2.6 }), kit: 'olive' },
      { ...man(at(CAMERAMAN, 0), back, { role: 'camera', late: 1.2 }), kit: 'mixed' },
      { ...man(at(...DIRECTOR), Math.atan2(at(0, 0).y - at(...DIRECTOR).y, at(0, 0).x - at(...DIRECTOR).x), { role: 'director', late: 1.4 }), kit: 'white' },
    ],
    props: [
      { type: 'flag', ...at(0, 0), heading, holder: 0 },
      { type: 'camera', ...at(LENS, 0), heading: back, counts: false },
      { type: 'megaphone', ...at(DIRECTOR[0] + 0.3, DIRECTOR[1] - 0.4), heading: back, holder: 2, counts: false },
      { type: 'folding', ...at(...CHAIR), heading: back + 0.3, counts: false },
    ],
    goal: { things: 1, men: 2 },
  };
}
