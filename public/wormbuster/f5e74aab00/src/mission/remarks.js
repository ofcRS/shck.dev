/*
 * remarks.js: what the clerk has to say about this very hunt: lines that use
 * what happened (facts.js) and could not be said about another. They come
 * before anything general, and where none fits nothing is said. Pure.
 *
 *   manRemarks(result, seed) -> Map of id -> { key, text }
 *                      one line on how each man ended, never the same for two;
 *                      nobody is in it about whom there is nothing to say
 *   huntRemark(result, rng) -> { key, text } | null      one on the whole hunt
 *   REMARKS            the raw lines, for catalogue.js and the tests
 *
 * result is the mission's, with facts and page. key is the English of the line,
 * which is what the deck remembers; text is it in the player's language. Of the
 * lines that fit the one shown longest ago is taken, and one that has been shown
 * within the last reports is not (deck.js). A man killed with his hands up gets
 * none, and neither does his hunt.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { createRng } from '../util/rng.js';
import { pickFrom } from './deck.js';
import { didSomething } from './facts.js';
import { say, count, number } from '../i18n/index.js';

const dead = (p) => p.fate === 'dead';
const held = (p) => p.fate === 'captured';
const away = (p) => p.fate === 'escaped';

/* A line is [text, when(p, f, r), values(p, f, r)]: p the man's entry in
 * result.people, f what facts.js knows of him, r the result. A value called n
 * is counted, and never 1, so the English needs one form only. */

/* The last thing he shouted (dossier.js SHOUTS), and what came of it. */
const shouted = (words, ...fates) => (p, f) => f.last === words && (fates.length === 0 || fates.some((is) => is(p)));
const LAST_WORDS = [
  ['Says he is a cook. We gave him an onion. He is not a cook.', shouted('I\'m a cook.', held)],
  ['Here by accident, he says. So is his army.', shouted('I\'m only here by accident.', held)],
  ['Asked which way to go. First sensible question of this war.', shouted('Which way do I go?', held)],
  ['Had a week left. It has been cancelled.', shouted('I\'ve got a week left.', dead)],
  ['Asked if it was one of ours. It was one of ours.', shouted('Is it one of ours?')],
  ['He said not today. It was today.', shouted('Not today.', dead)],
  ['Said our battery would die first. It was close.', shouted('Its battery will die.', dead)],
  ['Told us he was busy. He is free now.', shouted('Go away, I\'m busy.', dead)],
  ['Insisted he was not here. The form now agrees.', shouted('I\'m not here.', dead)],
  ['Told it to get lost. It did.', shouted('Get lost.', away)],
  ['Shouted "not towards me" at a friend. The friendship suffered.', shouted('Not towards me.')],
  ['Asked who flies like that. You do.', shouted('Who flies like that?', dead)],
  ['He asked who flies like that. We gave him your name.', shouted('Who flies like that?', held, away)],
  ['The rifle jammed. He had cleaned it for the parade, on the outside.', shouted('It\'s jammed.', dead)],
  ['Wanted the drone put down as his. Done. So is the next one.', shouted('Put that down as mine.', dead)],
  ['They said he could not hit one. He wants that in writing now.', shouted('And they said I couldn\'t.', held, away)],
  ['Said he could see us. It was mutual.', shouted('I can see you.', dead)],
  ['Told the drone to hold still. It has stopped now.', shouted('Hold still.', dead)],
  ['His plan was to let it get closer. It went to plan.', shouted('Let it get closer.', dead)],
  ['Shouted to leave the keys. They left the vehicle as well.', shouted('Leave the keys.')],
  ['Told the other one to film it. We had that covered.', shouted('Film it, film it.')],
  ['Said something was buzzing. Correct.', shouted('Something\'s buzzing.', dead)],
  ['Asked it to go past. It had nowhere else to be.', shouted('Past. Go past.', dead)],
];

const alone = (r) => r.people.length === 1;
const onFoot = (r) => !r.vehicle;
/* Metres. Less than that is a man who stands about. */
const A_WALK = 20;
const DEEDS = [
  ['Shot one drone down. There was another behind it.', (p, f) => dead(p) && f.hits === 1],
  ['Shot it down. He is showing them how big it was.', (p, f) => away(p) && f.hits > 0],
  ['Fired {n} times. Hit the weather.', (p, f) => dead(p) && f.shots >= 5 && f.hits === 0, (p, f) => ({ n: f.shots })],
  ['Fired {n} times. One went near a crow. The crow is fine.', (p, f) => !away(p) && f.shots >= 3 && f.hits === 0, (p, f) => ({ n: f.shots })],
  ['Fired {n} rounds. He is not here to sign for them.', (p, f) => dead(p) && f.shots >= 12, (p, f) => ({ n: f.shots })],
  ['Fired once. Was saving the rest.', (p, f) => dead(p) && f.shots === 1],
  ['Fired {n} times, then surrendered. He calls them warning shots.', (p, f) => held(p) && f.shots > 1, (p, f) => ({ n: f.shots })],
  ['Had a rifle. Did not want to interrupt.', (p, f) => dead(p) && f.armed && f.shots === 0 && f.heard >= 5],
  ['Got off one stop early. It was the wrong stop.', (p, f) => dead(p) && f.jumped],
  ['Jumped off, thought about it, and asked if we take passengers.', (p, f) => held(p) && f.jumped],
  ['Got off and walked away. Nobody was filming. We were.', (p, f) => away(p) && f.jumped],
  ['Listened to your flying for {n} seconds. Came out to make it stop.', (p, f) => held(p) && f.heard >= 45, (p, f) => ({ n: f.heard })],
  ['Hands up in {n} seconds. He had been practising.', (p, f) => held(p) && f.heard > 1 && f.heard < 10, (p, f) => ({ n: f.heard })],
  ['Gave up at bird {nth}. The first ones, he says, lacked conviction.', (p) => held(p) && p.bird >= 3, (p) => ({ nth: p.bird })],
  ['Ran {n} metres, saw where he was running to, and stopped.', (p, f) => held(p) && f.ran >= 40, (p, f) => ({ n: f.ran })],
  ['Ran {n} metres at {age}. His doctor would have been pleased.', (p, f) => dead(p) && f.ran >= 50 && p.file?.age >= 45, (p, f) => ({ n: f.ran, age: p.file.age })],
  ['Ran {n} metres. That is not far, for a drone.', (p, f) => dead(p) && f.ran >= 30, (p, f) => ({ n: f.ran })],
  ['Ran {n} metres. The blast ran the rest.', (p, f) => dead(p) && p.how === 'blast' && f.ran >= 20, (p, f) => ({ n: f.ran })],
  ['Ran {n} metres. He was one short.', (p, f) => dead(p) && p.how === 'blast' && f.ran >= 15, (p, f) => ({ n: f.ran })],
  ['Heard it for {n} seconds. Used them to stand there.', (p, f, r) => dead(p) && onFoot(r) && f.heard >= 5 && f.ran < 3 && !f.jumped, (p, f) => ({ n: f.heard })],
  ['Never heard it. He was probably thinking about soup.', (p, f) => dead(p) && f.heard === null],
  ['Did not hear a thing. The leaflet says that is normal.', (p, f) => dead(p) && f.heard === null],
  ['{n} seconds of warning. The leaflet recommends sixty.', (p, f) => dead(p) && f.heard > 1 && f.heard < 5, (p, f) => ({ n: f.heard })],
  ['Had {n} seconds to think it over. We do not know what he decided.', (p, f) => dead(p) && f.heard >= 20, (p, f) => ({ n: f.heard })],
  ['It took {n} birds. He had started to take it personally.', (p) => dead(p) && p.bird >= 4, (p) => ({ n: p.bird })],
  ['First bird. Somebody had told him you were new.', (p, f, r) => dead(p) && alone(r) && p.bird === 1],
  ['The first bird missed. He had time to call it luck.', (p, f, r) => dead(p) && alone(r) && p.bird === 2 && r.facts.missed !== null],
  ['Outlived {n} birds. His unit gives a certificate for that, and a second go.', (p, f, r) => away(p) && r.birdsUsed >= 3, (p, f, r) => ({ n: r.birdsUsed })],
  ['Direct hit. The form asks for the distance. We put a dash.', (p) => dead(p) && p.how === 'direct'],
  ['Stayed with the vehicle, as instructed. The vehicle appreciated it.', (p, f) => dead(p) && p.how === 'vehicle' && !f.jumped],
  ['Help was called at once. It asked for the request in writing.', (p) => dead(p) && p.how === 'bled'],
  ['Never noticed us. Had a nice walk.', (p, f, r) => away(p) && onFoot(r) && f.heard === null && f.moved >= A_WALK],
  ['Ran {n} metres. In his report they are tactical.', (p, f) => away(p) && f.ran >= 40, (p, f) => ({ n: f.ran })],
  ['Stood where the last one stood. The boots were still warm.', (p, f, r) => dead(p) && alone(r) && onFoot(r) && r.page?.turn > 0 && f.ran < 10],
  ['Sent to the same place as the last one. He was told it was quiet.', (p, f, r) => (dead(p) || held(p)) && r.page?.turn > 0],
];

/* The hunt: [text, when(h, r), values(h, r)], h being result.facts. */
/* Nobody hurt, and nothing broken either: twelve washing machines are not nothing,
 * nor is a tank. */
const untouched = (r) => r.people.length > 0 && r.people.every(away) && !r.things?.out && !(r.strikes ?? []).some(didSomething);
/* Nearer than that it was not near nobody, metres. */
const NEAR = 10;
const HUNT = [
  ['Two trees. One more and it counts as logging.', (h) => h.tree === 2],
  ['Tree number {nth}. The forestry office has asked for your name.', (h) => h.tree >= 3, (h) => ({ nth: h.tree })],
  ['{n} drones planted in the snow. Nothing will come up.', (h, r) => h.ground >= 3 && untouched(r), (h) => ({ n: h.ground })],
  ['Shot down {n} times. They are thinking of giving him your medal.', (h, r) => h.shot >= 2 && alone(r) && untouched(r), (h) => ({ n: h.shot })],
  ['{n} drones. At this rate the budget surrenders first.', (h, r) => r.birdsUsed >= 6, (h, r) => ({ n: r.birdsUsed })],
  ['You gave up {n} good drones. They are forming a union.', (h) => h.left >= 2, (h) => ({ n: h.left })],
  ['One bird flew off by itself. It was the only one with a plan.', (h) => h.strayed === 1],
  ['Missed by {n} metres. He has kept the propeller.', (h, r) => alone(r) && untouched(r) && h.missed > 1 && h.missed < 6, (h) => ({ n: h.missed })],
  ['You flew {km} km to dig a hole.', (h, r) => untouched(r) && h.ground > 0 && h.metres >= 1000, (h) => ({ km: number(h.metres / 1000, 1) })],
  ['{n} seconds in the air. The paperwork is due on Thursday.', (h, r) => r.outcome === 'cleared' && h.seconds > 1 && h.seconds < 25, (h) => ({ n: h.seconds })],
  ['{n} minutes in the air. Some airlines serve a meal.', (h) => h.seconds >= 240, (h) => ({ n: Math.floor(h.seconds / 60) })],
  ['Struck him at {kmh} km/h. In a village that is a fine.', (h) => h.fast >= 80, (h) => ({ kmh: h.fast })],
  ['Attempt {nth}. The map is getting used to you.', (h, r) => r.page?.turn >= 2, (h, r) => ({ nth: r.page.turn + 1 })],
  ['Set off {n} times near nobody. The echo has complained.', (h, r) => h.trigger >= 2 && untouched(r) && (h.missed === null || h.missed >= NEAR), (h) => ({ n: h.trigger })],
  ['Hit the vehicle {n} times. It has your signature on it.', (h) => h.vehicle >= 3, (h) => ({ n: h.vehicle })],
];

export const REMARKS = Object.freeze({ lastWords: LAST_WORDS, deeds: DEEDS, hunt: HUNT });

const speak = (line, args) => {
  const [key, , values] = line;
  const gaps = values?.(...args);
  return { key, text: gaps && 'n' in gaps ? count(gaps.n, null, key, gaps) : say(key, gaps) };
};

/* The first list with something in it that fits and has not been heard lately. */
function choose(rng, lists, args, page, used) {
  for (const list of lists) {
    const open = list.filter(([key, when]) => !used.has(key) && !page?.resting(key) && when(...args));
    if (open.length > 0) return pickFrom(rng, open, page, ([key]) => key);
  }
  return null;
}

const shamed = (p) => dead(p) && p.surrendered;

export function manRemarks(result, seed) {
  const out = new Map();
  const used = new Set();
  if (!result.facts) return out;
  for (const p of result.people) {
    const args = [p, result.facts.men[p.id], result];
    if (shamed(p)) continue;
    const line = choose(createRng(seed, `remark ${p.id}`), [LAST_WORDS, DEEDS], args, result.page, used);
    if (!line) continue;
    used.add(line[0]);
    out.set(p.id, speak(line, args));
  }
  return out;
}

export function huntRemark(result, rng) {
  if (!result.facts || result.people.some(shamed)) return null;
  const args = [result.facts, result];
  const line = choose(rng, [HUNT], args, result.page, new Set());
  return line && speak(line, args);
}
