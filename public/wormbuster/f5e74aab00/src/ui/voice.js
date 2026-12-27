/*
 * voice.js: one voice at a time in the air. The men shout and the operator
 * talks over the same picture, and nobody can read two things and fly: whoever
 * speaks first has it, and after him nobody says anything for a while. Pure.
 *
 *   createVoice(seconds?) -> {
 *     tick(dt),        time goes on, seconds
 *     take() -> bool,  may I? true: it is yours, and the next one waits. false:
 *                      say nothing, and do not say it later either
 *     clear(),         another sortie: somebody may speak at once
 *   }
 * The men ask through notices.js, the operator through guide.js.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/* One line in so many seconds, from the beginning of one to that of the next. */
export const VOICE_SECONDS = 8;

export function createVoice(seconds = VOICE_SECONDS) {
  let quiet = Infinity;
  return {
    tick(dt) { quiet += dt; },
    take() {
      if (quiet < seconds) return false;
      quiet = 0;
      return true;
    },
    clear() { quiet = Infinity; },
  };
}
