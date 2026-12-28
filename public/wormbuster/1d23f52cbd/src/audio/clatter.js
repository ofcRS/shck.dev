/*
 * clatter.js: what household goods sound like when they are hit and when they
 * come down, and which of thirty at once are heard. Pure numbers, the notes of
 * audio.js 'thing'; no WebAudio, no Math.random().
 *
 *   sheet(hz, { loud, ring })     a tin box, hz its lowest note: a washing
 *                                 machine is 150, a kettle 700. ring: how long
 *   iron(hz, { loud, ring })      a bath: heavy, and it goes on
 *   glass({ loud, hz })           a pane or a bulb, and the bits of it
 *   china({ loud })               what a lavatory is made of
 *   timber(hz, { loud })          a wardrobe
 *   cloth({ loud })               a sofa: hardly anything
 *   strings({ loud })             all the notes of a piano that nobody asked for
 *   drumRoll(turn)                -> (seconds) -> notes: hollow, one knock a turn
 *                                 of turn metres, slower and slower
 *   coinDown(seconds)             what is round lies down: faster and faster, and
 *                                 then nothing. Notes from 0 on
 *   All but drumRoll -> [note]. Mix them with [...a, ...b].
 *
 *   clatter(things) -> [{ notes, after }]     for audio.play('thing', ...)
 *     things: [{ id, type, delay, flight, sound, touches, rolls }], sound that of
 *     a look in src/render/props.js, touches the seconds at which it comes down,
 *     rolls how long it then goes on by itself.
 *     Each has a pitch of its own, by its id. The bang covers most of what is hit
 *     in it. No more than CROWD begin within SPACE, those that make the most
 *     noise first, and what comes down again is a small sound, the last a very
 *     small one: there has to be silence behind it to hear that.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/* How far apart, seconds, and how many at once. */
const SPACE = 0.07;
const CROWD = 2;
/* Of the notes of a sortie's largest heap: what a laptop plays without a crackle. */
export const MOST_NOTES = 170;
/* As loud as this the second time it comes down, and the third. */
const AGAIN = [1, 0.42, 0.17];
/* Two of a kind are never quite the same note. */
const PITCHES = [1, 0.89, 1.12, 0.94, 1.19, 0.84, 1.05];

/* Sheet metal does not ring in tune. */
const PLATE = [[1, 1], [1.59, 0.7], [2.14, 0.55], [2.93, 0.35]];

export const sheet = (hz, { loud = 1, ring = 1 } = {}) => [
  { type: 'lowpass', hz: hz * 9, to: hz * 2, attack: 0.001, decay: 0.03, peak: 0.34 * loud },
  { hz: hz * 0.55, to: hz * 0.36, attack: 0.002, decay: 0.05, peak: 0.26 * loud },
  ...PLATE.map(([k, p]) => ({ type: 'triangle', hz: hz * k * 1.9, attack: 0.001, decay: 0.055 * ring * (1.3 - 0.3 * k), peak: 0.075 * p * loud })),
];

export const iron = (hz, { loud = 1, ring = 1 } = {}) => [
  { type: 'lowpass', hz: 900, to: 200, attack: 0.001, decay: 0.03, peak: 0.36 * loud },
  { hz: hz * 0.5, to: hz * 0.42, attack: 0.002, decay: 0.09, peak: 0.24 * loud },
  ...[[1, 1], [1.52, 0.8], [2.51, 0.5], [3.87, 0.3]].map(([k, p]) => ({ hz: hz * k * 2, attack: 0.001, decay: 0.24 * ring / k ** 0.6, peak: 0.11 * p * loud })),
];

const BITS = [[0.03, 1], [0.055, 1.31], [0.1, 0.83], [0.135, 1.62], [0.21, 1.18], [0.33, 1.47]];
export const glass = ({ loud = 1, hz = 3100 } = {}) => [
  { type: 'highpass', hz: 2600, attack: 0.0008, decay: 0.028, peak: 0.34 * loud },
  { type: 'bandpass', hz: 5200, q: 1.2, at: 0.05, attack: 0.004, decay: 0.06, peak: 0.16 * loud },
  ...BITS.map(([at, k], i) => ({ at, hz: hz * k, attack: 0.001, decay: 0.032 - 0.003 * i, peak: 0.055 * loud * (1 - 0.1 * i) })),
];

export const china = ({ loud = 1 } = {}) => [
  { type: 'bandpass', hz: 1500, q: 0.9, attack: 0.001, decay: 0.025, peak: 0.42 * loud },
  { type: 'triangle', hz: 640, to: 560, attack: 0.001, decay: 0.022, peak: 0.16 * loud },
  ...[[0.045, 1720], [0.08, 1330], [0.14, 2150], [0.23, 1580]].map(([at, hz], i) => ({ at, type: 'triangle', hz, attack: 0.001, decay: 0.017, peak: (0.09 - 0.015 * i) * loud })),
];

export const timber = (hz, { loud = 1 } = {}) => [
  { type: 'bandpass', hz: hz * 4, q: 1.1, attack: 0.001, decay: 0.035, peak: 0.42 * loud },
  { hz, to: hz * 0.62, attack: 0.002, decay: 0.05, peak: 0.28 * loud },
  { at: 0.055, type: 'bandpass', hz: hz * 7, q: 2, attack: 0.001, decay: 0.018, peak: 0.24 * loud },
];

export const cloth = ({ loud = 1 } = {}) => [
  { type: 'lowpass', hz: 330, to: 120, attack: 0.006, decay: 0.05, peak: 0.36 * loud },
  { at: 0.02, type: 'triangle', hz: 412, to: 395, attack: 0.004, decay: 0.09, peak: 0.018 * loud },
];

const KEYS = [55, 58.3, 87.3, 92.5, 138.6, 207.7, 233.1, 311.1, 440, 622.3];
export const strings = ({ loud = 1 } = {}) => [
  ...timber(120, { loud }),
  ...KEYS.map((hz, i) => ({ at: 0.013 * ((i * 7) % 10), type: 'triangle', hz, attack: 0.002, decay: 0.42 - 0.028 * i, peak: 0.062 * loud })),
];

/* Over the ground with the speed going down evenly to nothing. */
export const drumRoll = (turn, speed = 11) => (seconds) => {
  const length = (speed * seconds) / 2;
  const out = [];
  for (let d = turn; d < length; d += turn) {
    const left = Math.sqrt(1 - d / length);
    out.push(
      { at: seconds * (1 - left), type: 'triangle', hz: 196, to: 178, attack: 0.003, decay: 0.045, peak: 0.05 + 0.1 * left },
      { at: seconds * (1 - left), type: 'bandpass', hz: 480, q: 1.4, attack: 0.002, decay: 0.03, peak: 0.05 + 0.13 * left },
    );
  }
  return out;
};

export function coinDown(seconds) {
  const out = [];
  const count = 13;
  for (let i = 0; i < count; i += 1) {
    const at = seconds * (1 - (1 - i / count) ** 2);
    const soft = 1 - 0.6 * (i / count);
    out.push({ at, type: 'triangle', hz: 330 + 16 * i, attack: 0.001, decay: 0.022, peak: 0.13 * soft });
  }
  return out;
}

const loudness = (notes) => notes.reduce((sum, { peak }) => sum + peak, 0);
const tuned = (notes, pitch, loud) => notes.map((note) => ({ ...note, hz: note.hz * pitch, ...(note.to && { to: note.to * pitch }), peak: note.peak * loud }));
/* What is only a tick has no bits falling off it. */
const small = (notes) => notes.filter(({ at = 0 }) => at === 0).slice(0, 4);

export function clatter(things) {
  const wanted = [];
  for (const { id, delay = 0, flight, sound, touches = [], rolls = 0 } of things) {
    if (!sound) continue;
    const pitch = PITCHES[id % PITCHES.length];
    /* What has only sagged has not gone anywhere. */
    const struck = (flight === null && sound.sags) || sound.struck;
    if (struck) wanted.push({ after: delay, notes: tuned(struck, pitch, 1) });
    if (sound.down) {
      const last = rolls > 0 ? 1 : touches.length;
      touches.slice(0, last).forEach((after, i) => wanted.push({ after, notes: tuned(i === 0 ? sound.down : small(sound.down), pitch, AGAIN[i] ?? AGAIN.at(-1)) }));
    }
    /* That is the one that is listened to. */
    if (sound.roll && rolls > 0) wanted.push({ after: touches.at(-1) ?? 0, notes: sound.roll(rolls), first: true });
  }
  const order = [...wanted].sort((a, b) => (b.first ? 1 : 0) - (a.first ? 1 : 0) || loudness(b.notes) - loudness(a.notes));
  const heard = [];
  let count = 0;
  for (const one of order) {
    const near = heard.filter((h) => !h.first && Math.abs(h.after - one.after) < SPACE).length;
    if (!one.first && near >= CROWD) continue;
    if (count + one.notes.length > MOST_NOTES) continue;
    count += one.notes.length;
    heard.push(one);
  }
  return heard.sort((a, b) => a.after - b.after).map(({ notes, after }) => ({ notes, after }));
}
