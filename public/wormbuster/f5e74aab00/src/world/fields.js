/*
 * fields.js: the patchwork. Every cell of the layout grid is a field, or
 * two or three strips of one; each gets a crop state and a furrow direction.
 * Also lists the grid edges between fields, which is where tree lines and
 * roads run.
 *
 *   planFields(layout, rng) -> {
 *     fields: [{ polygon: [{x, y}], kind, dir, tone }],
 *     edges:  [{ axis, fixed, lo, hi, road }],
 *   }
 *
 * kind: 'ploughed' | 'stubble' | 'fallow' | 'unharvested'.
 * dir: 'x' or 'y', the map axis the furrows and rows run along.
 * tone: 0..1, a per-field shade for the drawing.
 * An edge runs along `axis` ('u' or 'v') at grid coordinate `fixed`, from lo
 * to hi; road is the road index on it or -1.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export const FIELD_KINDS = ['ploughed', 'stubble', 'fallow', 'unharvested'];
const KIND_WEIGHTS = [0.3, 0.28, 0.24, 0.18];

function pickKind(rng) {
  let r = rng.float();
  for (let i = 0; i < KIND_WEIGHTS.length; i += 1) {
    r -= KIND_WEIGHTS[i];
    if (r < 0) return FIELD_KINDS[i];
  }
  return FIELD_KINDS[0];
}

export function planFields(layout, rng) {
  const { U, V } = layout;
  const fields = [];
  const addField = (u0, v0, u1, v1) => {
    const kind = pickKind(rng);
    /* Furrows run the long way of the field, as a tractor would. */
    const dir = (u1 - u0) >= (v1 - v0) ? 'x' : 'y';
    fields.push({ polygon: layout.rect(u0, v0, u1, v1), kind, dir, tone: rng.float() });
  };
  for (let j = 0; j < V.length - 1; j += 1) {
    for (let i = 0; i < U.length - 1; i += 1) {
      const u0 = U[i];
      const u1 = U[i + 1];
      const v0 = V[j];
      const v1 = V[j + 1];
      const wide = (u1 - u0) >= (v1 - v0);
      const long = wide ? u1 - u0 : v1 - v0;
      const strips = rng.chance(0.5) ? (long > 620 && rng.chance(0.35) ? 3 : 2) : 1;
      /* Cut across the long side, at uneven places. */
      const cuts = [0];
      for (let s = 1; s < strips; s += 1) cuts.push((s + rng.range(-0.18, 0.18)) / strips);
      cuts.push(1);
      for (let s = 0; s < strips; s += 1) {
        if (wide) addField(u0 + (u1 - u0) * cuts[s], v0, u0 + (u1 - u0) * cuts[s + 1], v1);
        else addField(u0, v0 + (v1 - v0) * cuts[s], u1, v0 + (v1 - v0) * cuts[s + 1]);
      }
    }
  }

  const edges = [];
  for (let j = 1; j < V.length - 1; j += 1) {
    for (let i = 0; i < U.length - 1; i += 1) {
      edges.push({ axis: 'u', fixed: V[j], lo: U[i], hi: U[i + 1], road: layout.roadOnEdge('u', V[j], U[i], U[i + 1]) });
    }
  }
  for (let i = 1; i < U.length - 1; i += 1) {
    for (let j = 0; j < V.length - 1; j += 1) {
      edges.push({ axis: 'v', fixed: U[i], lo: V[j], hi: V[j + 1], road: layout.roadOnEdge('v', U[i], V[j], V[j + 1]) });
    }
  }
  return { fields, edges };
}
