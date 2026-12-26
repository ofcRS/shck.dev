/*
 * spottercam.js: the second drone. It hangs high over the last detonation
 * and looks almost straight down, drifting a little and closing in slowly.
 *
 *   createSpotterAim() -> {
 *     begin(focus, wentOff, thing, before),   a new view, over mission.focus.
 *                                   thing: { x, y, z }, what this bird
 *                                   destroyed that was not a man: it is looked
 *                                   at instead, from low down. wentOff false:
 *                                   the bird fell and left nothing to look at
 *                                   but the man who shot it. before: what
 *                                   huntScene.startReplay gave, or null
 *     pose(camera, list, dt, paper),   every frame: through the replay, up
 *                                   from it, and then down on them. list is
 *                                   people.list, not looked at before the hit
 *     follow(list, dt, paper) -> focus for poseSpotter
 *   }
 *
 * The operator of the second drone looks at what was done: at the dead man,
 * close, and at whoever is left beside him; with nobody dead, or once the
 * slip is out, at the hole and the nearest man who can still move. paper is
 * true while the slip for the next bird covers the lower part of the picture,
 * and everything is then held a little higher in it.
 *
 *   poseSpotter(camera, focus, t)
 *
 * focus is { x, y, z, view } in the physics frame, view the metres of ground
 * from top to bottom once it has closed in; low, true when it hangs at a third
 * of its height, for something small that lies open; up, { x, y }, what is up in
 * the picture, north without it; t the seconds since the view began. Sets the
 * camera's place, attitude and field of view; poseFpvCamera (camera.js) sets
 * its own field of view back.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { simPosToThree, simDirToThree } from './frame.js';

/* Metres over the focus. A quadcopter with a good lens, not a satellite;
 * well above the tallest tree. */
const HEIGHT = 48;
const HEIGHT_LOW = 16;
/* Metres of ground from the top of the picture to the bottom: at the start,
 * where it settles, and over a body. */
const VIEW_WIDE = 38;
const VIEW_SETTLED = 26;
const VIEW_BODY = 13;
const VIEW_LOW_WIDE = 12;
const VIEW_THING = 5;
const ZOOM_SECONDS = 4;
const ZOOM_LOW_SECONDS = 1.4;
/* It is never quite overhead: this far to the side, metres. */
const ASIDE = 7;

const NORTH = { x: 1, y: 0 };

const shot = { eye: new THREE.Vector3(), at: new THREE.Vector3(), view: 0 };
const ahead = new THREE.Vector3();
const look = new THREE.Vector3();

/* What it shows t seconds after the hit: see replaycam.js for a shot. */
function overhead(focus, t, out) {
  const time = Math.max(0, t);
  const { eye, at } = out;
  simPosToThree(focus.x, focus.y, focus.z, at);
  const height = focus.low ? HEIGHT_LOW : HEIGHT;
  const wide = focus.low ? VIEW_LOW_WIDE : VIEW_WIDE;
  /* From low down it closes in at once: there is not long to look. */
  const zoomSeconds = focus.low ? ZOOM_LOW_SECONDS : ZOOM_SECONDS;
  /* A slow swing round the point, and the small corrections of a hover. */
  const swing = 0.9 + time * 0.045;
  const right = Math.cos(swing) * ASIDE + 0.35 * Math.sin(time * 0.7);
  const back = Math.sin(swing) * ASIDE + 0.3 * Math.sin(time * 0.9 + 1);
  const up = focus.up ?? NORTH;
  simDirToThree(up.x, up.y, 0, ahead);
  eye.set(
    at.x - ahead.z * right - ahead.x * back,
    at.y + height + 0.4 * Math.sin(time * 0.43),
    at.z + ahead.x * right - ahead.z * back,
  );
  /* The aim lags and wanders by a hand's breadth on the ground. */
  at.x += 0.5 * Math.sin(time * 0.53 + 2);
  at.z += 0.4 * Math.sin(time * 0.81);
  const zoom = Math.min(1, time / zoomSeconds);
  const eased = zoom * zoom * (3 - 2 * zoom);
  out.view = wide + ((focus.view ?? VIEW_SETTLED) - wide) * eased;
}

/* Point the camera, `up` at the top of the picture however steeply it looks. */
function point(camera, { eye, at, view }, up) {
  camera.position.copy(eye);
  look.copy(at).sub(eye);
  const distance = look.length();
  simDirToThree(up.x, up.y, 0, ahead);
  camera.up.copy(ahead).multiplyScalar(-look.y).setY(Math.max(1e-3, Math.hypot(look.x, look.z)));
  camera.lookAt(at);
  camera.up.set(0, 1, 0);
  const fov = (2 * Math.atan(view / 2 / distance) * 180) / Math.PI;
  if (camera.fov !== fov) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
}

export function poseSpotter(camera, focus, t) {
  overhead(focus, t, shot);
  point(camera, shot, focus.up ?? NORTH);
}

/* He is followed out to here, metres; beyond it he has got away. */
const FOLLOW_REACH = 45;
/* The hole stays this near the middle, metres, or it leaves the picture. */
const HOLE_REACH = 9;
/* A body this near the hole is this bird's doing, and a living man this near
 * the body fits into the picture with it. */
const BODY_REACH = 10;
const BESIDE = 8;
/* How far the slip pushes the view, as a share of what is seen, and how
 * quickly the operator moves. */
const PAPER_SHIFT = 0.154;
const FOLLOW_RATE = 1.7;

export function createSpotterAim() {
  const hole = { x: 0, y: 0, z: 0 };
  const now = { x: 0, y: 0, z: 0, view: VIEW_SETTLED, low: false, up: NORTH };
  let holds = true;
  let before = null;
  let since = 0;

  const aim = {
    begin(focus, wentOff, thing = null, replay = null) {
      Object.assign(hole, thing ? { x: thing.x, y: thing.y, z: thing.z } : focus);
      Object.assign(now, hole, { view: thing ? VIEW_THING : VIEW_SETTLED, low: thing !== null, up: replay?.camera.up ?? NORTH });
      holds = wentOff;
      before = replay;
      since = 0;
    },
    pose(camera, list, dt, paper = false) {
      if (before && before.done < 1) {
        point(camera, before.camera.look(before.done, shot), now.up);
        return;
      }
      overhead(aim.follow(list, dt, paper), since, shot);
      before?.camera.rise(shot, since);
      point(camera, shot, now.up);
      since += dt;
    },
    follow(list, dt, paper) {
      if (now.low) return now;
      let man = null;
      let near = FOLLOW_REACH;
      let body = null;
      let bodyAt = BODY_REACH;
      for (const p of list) {
        const d = Math.hypot(p.x - hole.x, p.y - hole.y);
        if (p.health === 'dead') {
          if (d < bodyAt) {
            bodyAt = d;
            body = p;
          }
        } else if (!p.captured && d < near) {
          near = d;
          man = p;
        }
      }
      let { x, y } = hole;
      let view = VIEW_SETTLED;
      const apart = body && man ? Math.hypot(man.x - body.x, man.y - body.y) : 0;
      if (body && (apart < BESIDE || !paper)) {
        /* The body, and half way to whoever is beside it. One who has run
         * is looked for when this has been seen. */
        const beside = man && apart < BESIDE ? man : body;
        x = (body.x + beside.x) / 2;
        y = (body.y + beside.y) / 2;
        view = Math.min(VIEW_SETTLED, VIEW_BODY + (beside === body ? 0 : apart));
      } else if (man && near > 0.1) {
        const k = Math.min(holds ? 0.6 : 1, (holds ? HOLE_REACH : FOLLOW_REACH) / near);
        x += (man.x - hole.x) * k;
        y += (man.y - hole.y) * k;
      }
      const ease = 1 - Math.exp(-dt * FOLLOW_RATE);
      /* Looking further back, down the picture, lifts it all. */
      const shift = paper ? PAPER_SHIFT * view : 0;
      now.x += (x - now.up.x * shift - now.x) * ease;
      now.y += (y - now.up.y * shift - now.y) * ease;
      now.view += (view - now.view) * ease;
      return now;
    },
  };
  return aim;
}
