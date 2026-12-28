/*
 * goal.js: when a hunt is done, and what of it is left to do. Everybody who has
 * to know asks here: the mission, the launch of the next bird, the help.
 *
 *   hunt.goal   null, or { men, things, vehicles, any }: how many of each have to
 *               be out of it, and all that are there; with `any` one of them is
 *               enough. A vehicle is out when it was disabled. Without `things`
 *               nobody asks for any, and without `men` the men who are there are
 *               nobody's business (they are in the report all the same). Without
 *               a goal it is every man, or hunt.enough of them, as ever
 *
 *   wantsMen(hunt) -> bool
 *   countsHurt(hunt) -> bool       a wounded man is out of it too
 *   tally({ hunt, people, props }) -> {
 *     men:    { out, enough, all } | null
 *     things: { out, enough, all } | null     out may be more than enough
 *     vehicles: the same
 *     done,
 *   }
 *   leftOf({ hunt, people, props }) -> [man or thing]    those that still count,
 *               each with x, y, z, heading, speed, vehicle; [] once it is done
 *
 * people is createPeople's, props createProps's or null.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

const atLarge = (p) => p.health !== 'dead' && !p.captured;

export const wantsMen = (hunt) => !hunt.goal || hunt.goal.men !== undefined;
export const countsHurt = (hunt) => hunt.enough !== undefined || hunt.goal?.men !== undefined;

const counted = (props) => (props?.list ?? []).filter((p) => p.counts);

export function tally({ hunt, people, props = null }) {
  const out = { men: null, things: null, vehicles: null, done: false };
  if (wantsMen(hunt)) {
    const all = people.list.length;
    const hurt = countsHurt(hunt);
    out.men = { out: people.list.filter((p) => !atLarge(p) || (hurt && p.health === 'wounded')).length, enough: Math.min(all, hunt.goal?.men ?? hunt.enough ?? all), all };
  }
  if (hunt.goal?.things !== undefined) {
    const things = counted(props);
    out.things = { out: things.filter((p) => p.state !== 'whole').length, enough: Math.min(things.length, hunt.goal.things), all: things.length };
  }
  if (hunt.goal?.vehicles !== undefined) {
    const { vehicles } = people;
    out.vehicles = { out: vehicles.filter((v) => v.verdict !== null && v.verdict !== 'damaged').length, enough: Math.min(vehicles.length, hunt.goal.vehicles), all: vehicles.length };
  }
  const groups = [out.men, out.things, out.vehicles].filter((n) => n !== null);
  out.done = groups[hunt.goal?.any ? 'some' : 'every']((n) => n.out >= n.enough);
  return out;
}

export function leftOf({ hunt, people, props = null }) {
  const { men, things, done } = tally({ hunt, people, props });
  if (done) return [];
  return [
    ...(men && men.out < men.enough ? people.list.filter(atLarge) : []),
    ...(things && things.out < things.enough ? counted(props).filter((p) => p.state === 'whole') : []),
  ];
}
