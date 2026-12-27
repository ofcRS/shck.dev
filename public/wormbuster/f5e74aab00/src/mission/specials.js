/*
 * specials.js: the sorties beside the ladder: six occasions, each with one
 * joke that can be seen. Any of them can be flown at any time and none of them
 * moves the ladder (src/mission/ladder.js, whose shape of a level they share).
 * Data only.
 *
 *   SPECIALS       the six, in the order of their strip. A special is a level of
 *                  ladder.js (id, title, order, adds, seed, kind, target, who,
 *                  launch, waits, area, birds, help, pointAt, lock, men, light)
 *                  and besides
 *     special,     true
 *     photo,       'truck' is assets/orders/truck.jpg: on the order and the strip
 *     map,         null, or a key of MAPS (src/world/maps.js): ground of its own
 *     goal,        null: the hunt's own (src/targets/goal.js), or what this one
 *                  is cleared by, { men, things, vehicles, any }
 *     words,       what is said about it besides the order. All of it English,
 *                  in the tables of src/i18n like everything else:
 *       who, kind        on the order 'Eighteen men, one open truck', and in the
 *                        head of the report 'truck'. Only for a hunt kind that
 *                        src/ui/words.js does not know
 *       won, lost        the heading of the report, in capitals; without them it
 *                        counts the dead, or the things
 *       closing          [text, or [text, when(result)]]: the last line of the
 *                        report when it was cleared, before any other. What was
 *                        struck is in result.strikes[].things, [{ type, after }]
 *       operator         { seen: [text], ... }: the second operator says these in
 *                        place of his own (OPERATOR in dossier.js), eight words
 *   specialById(id)      or null
 *
 * A NEW ONE is a file in src/mission/specials, src/targets/scenes (who and what
 * is there), src/targets/props and src/render/props (what can be broken): each
 * special has its own four, and nobody has to touch a list.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { MEN_TUNING } from '../targets/tuning.js';
import outing from './specials/outing.js';
import removal from './specials/removal.js';
import shed from './specials/shed.js';
import balloons from './specials/balloons.js';
import roof from './specials/roof.js';
import parade from './specials/parade.js';

const complete = ({ men = {}, words, ...own }) => Object.freeze({
  special: true, title: words.title, order: words.order, adds: words.adds, words: Object.freeze(words),
  target: 'men', who: null, waits: false, help: 'some', pointAt: 'man', lock: 0, light: null, map: null, goal: null,
  men: Object.freeze({ ...MEN_TUNING, ...men }), ...own,
});

export const SPECIALS = Object.freeze([outing, removal, shed, balloons, roof, parade].map(complete));

export const specialById = (id) => SPECIALS.find((level) => level.id === id) ?? null;
