/*
 * scenes.js: who and what is there in a special, where that is more than one
 * of the kinds of hunt.js. One file each in src/targets/scenes; null in the
 * table is no scene, and level.kind decides.
 *
 *   SCENES[id]({ rng, terrain, nav, level, build }) -> null | {
 *     vehicles, people, target?     as placeHunt describes them, people without
 *                   an id: { x, y, heading, path, trail, vehicle, seat } and, if
 *                   it matters, armed, nerve, cloak, kit, stands
 *     props,        things: hunt.props of props.js; optional
 *     goal,         { men, things } of goal.js; optional, else level.goal
 *     kind,         a key of KIND_WORDS (src/ui/words.js), or one of its own;
 *                   optional, else level.kind
 *   }
 * null: this map has no room for it; the hunt is then one man in a field.
 * rng is the scene's own, nav navFor(terrain). build(kind, more) makes what
 * hunt.js makes for a kind, with level.who and more laid over it, in the shape
 * returned here: a scene may only add to it.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import outing from './scenes/outing.js';
import removal from './scenes/removal.js';
import shed from './scenes/shed.js';
import balloons from './scenes/balloons.js';
import roof from './scenes/roof.js';
import parade from './scenes/parade.js';

export const SCENES = Object.freeze({ outing, removal, shed, balloons, roof, parade });
