/*
 * replaycam.js: where the second drone is while a hit is shown from a moment
 * before it. It comes along, behind the bird and to one side and above, so
 * that the bird is near and large from the first moment and whoever it is
 * meant for lies ahead in the same picture. It falls behind as the bird gets
 * there, stops near enough to see a man's arms, and then climbs to where
 * spottercam.js looks down from.
 *
 *   createReplayCamera(terrain) -> {
 *     begin({ track, contact, hulls, smoke, aspect }),
 *                        find the place. track: moments at equal times, the
 *                        last one the contact; each { bird, subjects }, bird
 *                        { x, y, z }, subjects [{ x, y, z, r }], what has to be
 *                        seen and how large it is. contact { x, y, z }. hulls:
 *                        boxes that hide things, { x, y, z, hx, hy, length,
 *                        width, height }. smoke: [{ x, y }], where something
 *                        burns already. aspect: the picture's
 *     look(done, out),   the shot, done 0 at the beginning and 1 at the
 *                        contact
 *     rise(out, since, moved, rains),   out is spottercam.js's shot so long after the contact:
 *                        turn it into the way from here to there. moved: how far
 *                        what is looked at has gone since the contact, a
 *                        Vector3: the camera goes along with it. Or null. rains:
 *                        so many seconds things are in the air, and until then it
 *                        stays where it is and looks up at them; 0
 *     up,                { x, y }: the way the camera looks, and so what is up in
 *                        the picture once it looks straight down
 *   }
 *
 * A shot is { eye, at, view }: two THREE.Vector3 in the Three.js frame, and
 * the metres from the top of the picture to the bottom at the distance of
 * `at`. Everything else is in the physics frame.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { simPosToThree } from './frame.js';
import { sightLine } from '../targets/sight.js';

/* Metres from the contact where it stops, and more for something large. */
const STAND_OFF = 13;
const STAND_OFF_PER_METRE = 2.6;
/* While the bird is still so far from the contact, it is as much further back,
 * less what the bird gains on it: this share, and never more than so many
 * metres, or a fast one would be beside it and not ahead. It is nearer to the
 * bird at first, by this share of the distance it stops at, until the bird has
 * only so many metres to go. */
const GAINS = 0.16;
const GAINS_MOST = 4;
const CLOSER = 0.36;
const CLOSER_FROM = 14;
/* Metres of picture, top to bottom, that it closes in to. */
const VIEW_LEAST = 8.5;
/* What goes high is looked after: metres up, so much more in the picture, and how
 * soon, seconds. */
const RAIN = { up: 2.6, wider: 0.45, seconds: 0.5 };
/* So much more than what has to be in it, across and up. The lens (lens.js)
 * pushes what is near the edge over it, more so at the top and the bottom. */
const MARGIN = [1.45, 1.6];
/* Room for the bird itself and for the blast, metres. */
const BIRD_ROOM = 0.9;
const BLAST_ROOM = 1.6;
/* The camera's place, seen from the contact: degrees off the bird's way in,
 * and above the horizon. The first is the best, the rest are for woods,
 * holes and hillsides. Each costs this much. */
const ASIDE = [[34, 0], [48, 0.08], [66, 0.2], [22, 0.3], [90, 0.4], [120, 0.8]];
const ABOVE = [[30, 0], [42, 0.12], [57, 0.35], [74, 0.8]];
/* What it costs not to see the hit, or somebody it was meant for; on the way
 * there, the bird or who lies ahead; to look through smoke; to stop in a
 * hillside, or to come through one. */
const COST = { contact: 12, subject: 4, bird: 1.6, ahead: 0.5, smoke: 1.5, ground: 40, hill: 3 };
const LOOKS = 6;
/* Smoke goes this way (effects.js), in plan. */
const DOWNWIND = { x: 0.54, y: -0.84 };
/* It holds the picture for so long after the hit, then climbs for so long. */
const HOLD_SECONDS = 0.45;
const RISE_SECONDS = 1.75;
/* The moments either side that are averaged, so that it does not jerk. */
const SMOOTH = 7;

const RAD = Math.PI / 180;

/* The end of a line lies in a trench or behind a rim: looked at closer than
 * sightLine does. */
function overTheRim(terrain, from, to) {
  const d = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
  for (let m = 0.6; m < 7 && m < d; m += 0.6) {
    const t = 1 - m / d;
    if (terrain.heightAt(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t) > from.z + (to.z - from.z) * t) return false;
  }
  return true;
}

/* Does the line go through an upright box that is turned some way? */
function throughHull(from, to, h) {
  let t0 = 0;
  let t1 = 1;
  const slab = (a, b, lo, hi) => {
    const d = b - a;
    if (Math.abs(d) < 1e-9) return a > lo && a < hi;
    t0 = Math.max(t0, Math.min((lo - a) / d, (hi - a) / d));
    t1 = Math.min(t1, Math.max((lo - a) / d, (hi - a) / d));
    return t0 < t1;
  };
  const along = (p) => (p.x - h.x) * h.hx + (p.y - h.y) * h.hy;
  const across = (p) => (p.y - h.y) * h.hx - (p.x - h.x) * h.hy;
  return slab(along(from), along(to), -h.length / 2, h.length / 2)
    && slab(across(from), across(to), -h.width / 2, h.width / 2) && slab(from.z, to.z, h.z, h.z + h.height);
}

export function createReplayCamera(terrain) {
  const up = { x: 1, y: 0 };
  /* One a moment: where it is, a point it looks at and the metres it sees. */
  let looks = [];
  const last = { eye: new THREE.Vector3(), at: new THREE.Vector3(), view: 0 };

  function sees(place, point, hulls) {
    return sightLine(terrain, place, point) && overTheRim(terrain, place, point) && !hulls.some((h) => throughHull(place, point, h));
  }

  /* Its place at a moment, if it stops at `place`. */
  function follow(place, bird, contact, out) {
    const dx = bird.x - contact.x;
    const dy = bird.y - contact.y;
    const d = Math.hypot(dx, dy);
    const t = Math.min(1, d / CLOSER_FROM);
    const keeps = 1 - GAINS_MOST / (d + GAINS_MOST / GAINS);
    const share = 1 - CLOSER * t * t * (3 - 2 * t);
    out.x = contact.x + share * (place.x - contact.x) + keeps * dx;
    out.y = contact.y + share * (place.y - contact.y) + keeps * dy;
    out.z = contact.z + share * (place.z - contact.z) + keeps * Math.max(0, bird.z - contact.z);
    return out;
  }

  function choose({ track, contact, hulls, smoke }, off) {
    /* Where it comes from; one that hung there or fell comes from nowhere. */
    const start = track[0];
    const dx = start.bird.x - contact.x;
    const dy = start.bird.y - contact.y;
    const comes = Math.hypot(dx, dy) > 3 ? Math.atan2(dy, dx) : null;
    const end = track[track.length - 1];
    const watched = Array.from({ length: LOOKS }, (_, k) => track[Math.round(((track.length - 1) * k) / LOOKS)]);
    const there = {};
    const places = [];
    for (const [above, costUp] of ABOVE) {
      for (const [aside, costAside] of comes === null ? [[0, 0], [60, 0], [120, 0]] : ASIDE) {
        for (const side of [1, -1]) {
          const a = (comes ?? 0.5) + side * aside * RAD + (comes === null && side < 0 ? Math.PI : 0);
          const x = Math.cos(a);
          const y = Math.sin(a);
          places.push({ x, y, above: above * RAD, cost: costUp + costAside + 0.15 * (x * DOWNWIND.x + y * DOWNWIND.y) });
        }
      }
    }
    places.sort((a, b) => a.cost - b.cost);
    let best = null;
    const place = { x: 0, y: 0, z: 0 };
    for (const p of places) {
      if (best && p.cost >= best.cost) break;
      const flat = off * Math.cos(p.above);
      place.x = contact.x + p.x * flat;
      place.y = contact.y + p.y * flat;
      place.z = contact.z + off * Math.sin(p.above);
      let { cost } = p;
      if (place.z - terrain.heightAt(place.x, place.y) < 3) cost += COST.ground;
      if (!sees(place, { ...contact, z: contact.z + 0.3 }, hulls)) cost += COST.contact;
      for (const s of end.subjects) if (!s.hull && !sees(place, s, hulls)) cost += COST.subject;
      for (const { bird, subjects } of watched) {
        if (cost >= (best?.cost ?? Infinity)) break;
        follow(place, bird, contact, there);
        if (there.z - terrain.heightAt(there.x, there.y) < 2.5) cost += COST.hill;
        if (!sees(there, bird, hulls)) cost += COST.bird;
        if (subjects.length > 0 && !sees(there, subjects[0], hulls)) cost += COST.ahead;
      }
      for (const s of smoke) {
        /* Beside the line, or up the wind from it. */
        const t = Math.min(1, Math.max(0, ((s.x - contact.x) * p.x + (s.y - contact.y) * p.y) / flat));
        const mx = contact.x + p.x * flat * t - s.x;
        const my = contact.y + p.y * flat * t - s.y;
        const down = mx * DOWNWIND.x + my * DOWNWIND.y;
        if (down > -2 && down < 14 && Math.abs(mx * DOWNWIND.y - my * DOWNWIND.x) < 2.5) cost += COST.smoke;
      }
      if (!best || cost < best.cost) best = { x: p.x, y: p.y, above: p.above, cost };
    }
    return best;
  }

  /* Turn towards the middle of what has to be seen, and find how much picture
   * it takes. */
  function fit(eye, points, aspect) {
    const look = { x: 0, y: 0, z: 0, half: 0 };
    for (const p of points) { look.x += p.x - eye.x; look.y += p.y - eye.y; look.z += p.z - eye.z; }
    for (let round = 0; round < 4; round += 1) {
      const long = Math.hypot(look.x, look.y, look.z);
      const [x, y, z] = [look.x / long, look.y / long, look.z / long];
      /* To the right of the look, and above it. */
      const plan = Math.hypot(x, y);
      const [rx, ry] = [y / plan, -x / plan];
      const [ux, uy, uz] = [-z * x / plan, -z * y / plan, plan];
      let [r0, r1, u0, u1] = [Infinity, -Infinity, Infinity, -Infinity];
      for (const p of points) {
        const [px, py, pz] = [p.x - eye.x, p.y - eye.y, p.z - eye.z];
        const ahead = Math.max(1, px * x + py * y + pz * z);
        const r = (px * rx + py * ry) / ahead;
        const u = (px * ux + py * uy + pz * uz) / ahead;
        const room = p.r / ahead;
        r0 = Math.min(r0, r - room); r1 = Math.max(r1, r + room);
        u0 = Math.min(u0, u - room); u1 = Math.max(u1, u + room);
      }
      const r = (r0 + r1) / 2;
      const u = (u0 + u1) / 2;
      look.x = x + rx * r + ux * u;
      look.y = y + ry * r + uy * u;
      look.z = z + uz * u;
      look.half = Math.max(((u1 - u0) / 2) * MARGIN[1], ((r1 - r0) / 2 / aspect) * MARGIN[0]);
    }
    const long = Math.hypot(look.x, look.y, look.z);
    look.x /= long; look.y /= long; look.z /= long;
    return look;
  }

  function look(done, out) {
    const at = Math.min(1, Math.max(0, done)) * (looks.length - 1);
    const i = Math.min(looks.length - 2, Math.floor(at));
    const a = looks[i];
    const b = looks[i + 1];
    out.eye.lerpVectors(a.eye, b.eye, at - i);
    out.at.lerpVectors(a.at, b.at, at - i);
    out.view = a.view + (b.view - a.view) * (at - i);
    return out;
  }

  /* The mean of what lies round each entry: no jerks. */
  function smooth(list, fields) {
    return list.map((_, i) => {
      const mean = {};
      for (const f of fields) {
        let sum = 0;
        for (let k = i - SMOOTH; k <= i + SMOOTH; k += 1) sum += list[Math.min(list.length - 1, Math.max(0, k))][f];
        mean[f] = sum / (2 * SMOOTH + 1);
      }
      return mean;
    });
  }

  return {
    up,
    look,
    begin(scene) {
      const { track, contact, aspect } = scene;
      const largest = track[track.length - 1].subjects.reduce((r, s) => Math.max(r, s.r), 1);
      const distance = STAND_OFF + STAND_OFF_PER_METRE * (largest - 1);
      const best = choose(scene, distance);
      const flat = distance * Math.cos(best.above);
      const place = { x: contact.x + best.x * flat, y: contact.y + best.y * flat, z: contact.z + distance * Math.sin(best.above) };
      up.x = -best.x;
      up.y = -best.y;

      const least = VIEW_LEAST / 2 + 0.8 * (largest - 1);
      const eyes = smooth(track.map(({ bird }) => follow(place, bird, contact, {})), ['x', 'y', 'z']);
      const shots = track.map(({ bird, subjects }, i) => {
        const shot = fit(eyes[i], [{ ...contact, r: BLAST_ROOM }, ...subjects, { ...bird, r: BIRD_ROOM }], aspect);
        const far = Math.hypot(eyes[i].x - contact.x, eyes[i].y - contact.y, eyes[i].z - contact.z);
        return { ...shot, far, half: Math.max(least / far, shot.half) };
      });
      /* It only ever closes in. */
      for (let i = shots.length - 2; i >= 0; i -= 1) shots[i].half = Math.max(shots[i].half, shots[i + 1].half);
      looks = smooth(shots, ['x', 'y', 'z', 'far', 'half']).map(({ x, y, z, far, half }, i) => {
        const eye = eyes[i];
        const k = far / Math.hypot(x, y, z);
        return {
          eye: simPosToThree(eye.x, eye.y, eye.z, new THREE.Vector3()),
          at: simPosToThree(eye.x + k * x, eye.y + k * y, eye.z + k * z, new THREE.Vector3()),
          view: 2 * far * half,
        };
      });
      look(1, last);
    },
    rise(out, since, moved = null, rains = 0) {
      const t = Math.min(1, Math.max(0, (since - Math.max(HOLD_SECONDS, rains)) / RISE_SECONDS));
      const w = t * t * (3 - 2 * t);
      const { eye, at } = out;
      eye.lerpVectors(last.eye, eye, w);
      at.lerpVectors(last.at, at, w);
      if (moved) {
        eye.addScaledVector(moved, 1 - w);
        at.addScaledVector(moved, 1 - w);
      }
      out.view = last.view + (out.view - last.view) * w;
      if (rains > 0) {
        const up = Math.min(1, since / RAIN.seconds);
        const k = up * (2 - up) * (1 - w);
        at.y += RAIN.up * k;
        out.view += last.view * RAIN.wider * k;
      }
    },
  };
}
