/*
 * notices.js: which one warning the display shows now. The men can shout,
 * shoot and give up within the same second, and a bullet comes three times a
 * second; the player should read one thing at a time. Pure, no DOM; the
 * words are in osdformat.js.
 *
 *   createNotices(voice?) -> {
 *     push(event, time),        a person event (src/targets/people.js), or
 *                               one of main.js's own; time in game seconds
 *     current(time, waiting, caps),   { text, sub } or null. waiting: somebody
 *                               has his hands up within reach, and that notice
 *                               stays for as long as he does: first what he
 *                               shouts, then the two keys, never both. caps:
 *                               { take, off }, the names of two switches in
 *                               place of the keys (handsCaps of switches.js), or
 *                               ON_GLASS (osdformat.js) where both are buttons
 *     clear(),
 *   }
 * voice (voice.js), optional, is asked before anything that was shouted is
 * written: when it says no, the warning goes without the words, and an event that
 * is nothing but words is not shown at all.
 * The same object comes back for as long as it is the same notice; after a
 * change of language it is written anew.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { noticeFor, surrenderChoice } from './osdformat.js';
import { say, lang } from '../i18n/index.js';

/* How long a notice stays, seconds. */
export const NOTICE_SECONDS = 2.6;
/* His own words come first, this long; the keys work from the start. */
export const HANDS_SECONDS = 1.4;
/* A higher one is not pushed aside by a lower one while it shows. */
const RANK = { shout: 0, spotted: 1, dismount: 2, shot: 2, died: 3, strayed: 3, surrender: 4, captured: 5, droneHit: 6 };

/* An event with its words, in the language of the moment. */
const worded = (event) => ({ event, notice: noticeFor(event), said: lang() });

function wordsOf(entry) {
  if (entry.said !== lang()) {
    entry.said = lang();
    entry.notice = noticeFor(entry.event);
  }
  return entry.notice;
}

export function createNotices(voice = null) {
  let showing = null;       // { type, id, words, until }
  let hands = null;         // the latest surrender: { words, at }
  const choice = { notice: null, said: null, take: null, off: null };

  function choiceNow(caps) {
    const { take = null, off = null } = caps ?? {};
    if (choice.said !== lang() || choice.take !== take || choice.off !== off) {
      Object.assign(choice, { said: lang(), take, off, notice: { text: surrenderChoice(caps), sub: '' } });
    }
    return choice.notice;
  }

  return {
    push(event, time) {
      const live = showing !== null && time < showing.until;
      /* The next shot of a burst keeps the words of the first. */
      if (live && showing.type === event.type && showing.words.notice.text) {
        showing.until = time + NOTICE_SECONDS;
        return;
      }
      const lower = live && (RANK[event.type] ?? 0) < (RANK[showing.type] ?? 0);
      const heard = Boolean(event.line) && !lower && (voice?.take() ?? true);
      const words = worded(heard ? event : { ...event, line: null });
      if (!words.notice) return;
      if (event.type === 'surrender') hands = { words, at: heard ? time : -Infinity };
      if (lower) return;
      showing = { type: event.type, id: event.id, words, until: time + NOTICE_SECONDS };
    },
    current(time, waiting = false, caps = null) {
      if (showing !== null && time < showing.until && showing.type !== 'surrender') return wordsOf(showing.words);
      if (!waiting || !hands) return null;
      return time < hands.at + HANDS_SECONDS ? wordsOf(hands.words) : choiceNow(caps);
    },
    clear() {
      showing = null;
      hands = null;
    },
  };
}
