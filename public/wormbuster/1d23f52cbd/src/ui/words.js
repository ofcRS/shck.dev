/*
 * words.js: the short words and number formats the paper screens share: the
 * order, the wait for the next bird, the report. Pure, no DOM. The long
 * lines are in src/mission/dossier.js. Everything here is in the player's
 * language at the moment of the call (src/i18n/index.js).
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { say, count as counted, term, mark, number } from '../i18n/index.js';

/* Who is out there, by hunt kind: [one man, more than one]. */
const KIND_WORDS = Object.freeze({
  field: [mark('One man, on foot'), mark('Two men, on foot')],
  treeline: [mark('One man, in the trees'), mark('Two men, in the trees')],
  trench: [mark('One man, dug in'), mark('Two men, dug in')],
  street: [mark('One man, in an empty town'), mark('Two men, in an empty town')],
  moto: [mark('Two men, one motorcycle'), mark('Two men, one motorcycle')],
  van: [mark('Two men, one UAZ van'), mark('Two men, one UAZ van')],
  armour: [mark('Armour, two men on top'), mark('Armour, two men on top')],
  lorry: [mark('Eighteen men, one open truck'), mark('Eighteen men, one open truck')],
  washer: [mark('One washing machine'), mark('One washing machine')],
});

/* own: the words of a special (src/mission/specials.js), for a kind that is not
 * here. */
export function whoWords(kind, count, own = null) {
  if (!KIND_WORDS[kind] && own?.who) return say(own.who);
  const words = KIND_WORDS[kind] ?? KIND_WORDS.field;
  return say(words[count === 1 ? 0 : 1]);
}

/* The same as one word, for the head of the report. */
const KIND = Object.freeze({
  field: mark('field##kind of hunt'), treeline: mark('tree line##kind of hunt'), trench: mark('trench##kind of hunt'), street: mark('town##kind of hunt'), moto: mark('motorcycle##kind of hunt'),
  van: mark('van##kind of hunt'), armour: mark('armour##kind of hunt'), lorry: mark('truck##kind of hunt'), washer: mark('appliance##kind of hunt'),
});
export const kindWord = (kind, own = null) => (KIND[kind] ? say(KIND[kind]) : own?.kind ? say(own.kind) : kind);

const NUMBERS = [
  mark('none##of birds'), mark('one##of birds'), mark('two##of birds'), mark('three##of birds'), mark('four##of birds'),
  mark('five##of birds'), mark('six##of birds'),
];
/* How many birds: the answer on a form, and the {number} in a sentence. */
const numberKey = (n) => (n === Infinity ? mark('as many as it takes') : NUMBERS[n] ?? String(n));
export const numberWord = (n) => (n === Infinity || NUMBERS[n] ? say(numberKey(n)) : String(n));

/* The best a sortie has been flown: 'two birds, 0:34.5'. */
export function bestWords({ birds, seconds }) {
  return counted(birds, 'one bird, {time}', '{number} birds, {time}', { number: numberWord(birds), time: clock(seconds) });
}

/* The rubber stamp on a file. */
const FATE_STAMP = Object.freeze({ dead: mark('FILE CLOSED'), captured: mark('HELD'), wounded: mark('NOT FINISHED'), escaped: mark('NOT FOUND') });
export const fateStamp = (fate) => say(FATE_STAMP[fate]);
/* And on the washing machine's. */
const WASHER_STAMP = Object.freeze({ dead: mark('STRUCK OFF'), escaped: mark('STILL THERE') });
export const washerStamp = (fate) => say(WASHER_STAMP[fate]);

/* How it came to that: [with the bird that did it, without one]. */
const HOW = Object.freeze({
  direct: [mark('Bird {n}. It hit him.'), mark('No bird. It hit him.')],
  vehicle: [mark('Bird {n}, by way of the vehicle.'), mark('No bird, by way of the vehicle.')],
  bled: [mark('Bird {n}, then some time.'), mark('No bird, then some time.')],
  blast: [mark('Bird {n}. It did not need to hit him.'), mark('No bird. It did not need to hit him.')],
  wounded: [mark('Bird {n}, partly.'), mark('No bird, partly.')],
  shamed: [mark('Bird {n}.'), mark('No bird.')],
  captured: [mark('Walked out behind bird {n}.'), mark('Walked out by himself.')],
});

/* One entry of result.people -> how it came to that. */
export function howWords(man) {
  if (man.fate === 'escaped') return say('None.');
  /* His hands were up: the number, and nothing else. */
  const key = man.fate === 'dead' && man.surrendered ? 'shamed' : man.fate === 'dead' ? man.how : man.fate;
  const [withBird, without] = HOW[key] ?? HOW.blast;
  return man.bird ? say(withBird, { n: man.bird }) : say(without);
}

/* The same for more than two of them: the figures. */
function crowdHeadline({ dead, held, hurt, all, left }) {
  if (dead === all) return say('ALL DEAD');
  if (dead && held) return say('{dead} DEAD, {held} TAKEN', { dead, held });
  if (dead && hurt) return say('{dead} DEAD, {hurt} HURT', { dead, hurt });
  if (dead) return say('{n} DEAD', { n: dead });
  if (held) return say('{n} TAKEN', { n: held });
  if (hurt) return say('{n} HURT', { n: hurt });
  return left ? say('YOU LEFT') : say('NOBODY');
}

/* The report's heading; own as above. */
export function headline(result, own = null) {
  const special = result.outcome === 'cleared' ? own?.won : own?.lost;
  if (special) return say(special);
  if (result.kind === 'washer') return result.outcome === 'cleared' ? say('IT IS DEAD') : say('IT IS STILL THERE');
  const men = result.people ?? [];
  const alone = men.length === 1;
  const count = (fate) => men.filter((m) => m.fate === fate).length;
  const dead = count('dead');
  const held = count('captured');
  /* Things were asked for: it is about those. */
  if (result.things && (result.things.out > 0 || dead + held === 0)) {
    const { out, all } = result.things;
    return out === 0 ? say('NOTHING BROKEN') : out === all ? say('ALL BROKEN') : say('{n} OF {all} BROKEN', { n: out, all });
  }
  if (men.length > 2) return crowdHeadline({ dead, held, hurt: count('wounded'), all: men.length, left: result.outcome === 'abandoned' });
  if (dead === 2) return say('BOTH DEAD');
  if (held === 2) return say('BOTH TAKEN');
  if (dead && held) return say('ONE DEAD, ONE TAKEN');
  if (dead) return alone ? say('HE IS DEAD') : say('ONE DEAD');
  if (held) return alone ? say('TAKEN') : say('ONE TAKEN');
  if (count('wounded')) return alone ? say('HE IS HURT') : say('SOMEBODY IS HURT');
  return result.outcome === 'abandoned' ? say('YOU LEFT') : say('NOBODY');
}

const STRUCK = Object.freeze({
  ground: mark('field##what a bird hit'), tree: mark('tree##what a bird hit'), house: mark('house##what a bird hit'), trigger: mark('air##what a bird hit'),
  shot: mark('shot down##how a bird ended'), left: mark('given up##how a bird ended'), strayed: mark('flew off##how a bird ended'),
});

/* One entry of result.strikes, for the log: 'field, 9 m off'. s.where and
 * s.verdict are the English of src/mission/damage.js. */
export function strikeWords(s) {
  const speed = s.impactSpeed > 0 ? Math.round(s.impactSpeed) : null;
  if (s.kind === 'person') return speed === null ? say('him##what a bird hit') : say('him, {speed} m/s', { speed });
  if (s.kind === 'washer') return speed === null ? say('the door##of the washing machine, what a bird hit') : say('the door, {speed} m/s', { speed });
  if (s.kind === 'prop') return speed === null ? say(s.where) : say('{where}, {speed} m/s', { where: term(s.where), speed });
  if (s.kind === 'vehicle') {
    /* What was built round it took that. */
    if (s.verdict === null && s.things?.length > 0) return speed === null ? say(s.where) : say('{where}, {speed} m/s', { where: term(s.where), speed });
    const what = { where: term(s.where ?? mark('vehicle##what a bird hit')), verdict: term(`${s.verdict ?? 'struck'}##verdict`), speed };
    return speed === null ? say('{where}, {verdict}', what) : say('{where}, {verdict}, {speed} m/s', what);
  }
  const what = STRUCK[s.kind] ?? s.kind;
  const near = typeof s.nearest === 'number' && !['left', 'strayed', 'shot'].includes(s.kind);
  return near ? say('{where}, {distance} off', { where: term(what), distance: metres(s.nearest) }) : say(what);
}
/* The verdicts of damage.js, and one for want of any. */
export const VERDICT_KEYS = Object.freeze([mark('destroyed##verdict'), mark('disabled##verdict'), mark('damaged##verdict'), mark('struck##verdict')]);

const POINTS = Object.freeze([
  mark('north'), mark('north-east'), mark('east'), mark('south-east'), mark('south'), mark('south-west'), mark('west'), mark('north-west'),
]);

/* Compass degrees to one of eight points: the key, and the word. */
const pointKey = (degrees) => POINTS[Math.round((((degrees % 360) + 360) % 360) / 45) % 8];
export const compassPoint = (degrees) => say(pointKey(degrees));

export function pad(value, width) {
  return String(value).padStart(width, '0');
}

/* mission.brief -> '1.02 km north-east, bearing 045', for the order. */
export function placeWords({ distance, bearing }) {
  return say('{distance} {point}, bearing {bearing}', {
    distance: metres(distance), point: term(pointKey(bearing)), bearing: pad(Math.round(bearing) % 360, 3),
  });
}

/* mission.brief -> 'About 220 m, bearing 140': tens of metres, whole tens of
 * degrees, since the circle it leads to is wider than that. */
export function whereWords({ distance, bearing }) {
  const ten = (n) => Math.round(n / 10) * 10;
  return say('About {distance} m, bearing {bearing}', { distance: ten(distance), bearing: pad(ten(bearing) % 360, 3) });
}

/* 75.4 -> '1:15.4' */
export function clock(seconds) {
  const s = Math.max(0, seconds);
  return `${Math.floor(s / 60)}:${number(s % 60, 1).padStart(4, '0')}`;
}

/* 1234.5 -> '1.23 km', 87.3 -> '87 m' */
export function metres(m) {
  return m >= 1000 ? say('{n} km', { n: number(m / 1000, 2) }) : say('{n} m', { n: Math.round(m) });
}

/* The radio in the pause menu: input.device, or null; or words already. */
export function deviceWords(device) {
  if (typeof device === 'string') return device;
  if (!device) return say('No radio or gamepad seen. Flying on the keyboard.');
  return device.calibrated ? say('{name}: calibrated', { name: device.name }) : say('{name}: not calibrated', { name: device.name });
}
