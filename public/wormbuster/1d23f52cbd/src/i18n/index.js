/*
 * index.js: the three languages. English is written where it is used and is
 * the key; uk.js and ru.js are plain tables from that English to theirs.
 * Pure: it runs without a browser, and then the language is English.
 *
 * INTERFACE
 *
 *   say(text, values) -> string       text is the whole English sentence, with
 *                         named gaps: say('Sortie {n} of {total}', { n, total }).
 *                         Never glue two translated pieces into one sentence
 *   count(n, one, many, values) -> string     for whatever depends on a number:
 *                         count(3, 'one bird', '{n} birds'). {n} is filled in
 *                         by itself. one may be null where English has only
 *                         one form. The key in the tables is `many`
 *   term(text) -> a value for a gap that is itself to be translated, in the
 *                         form the sentence asks for:
 *                         say('In the {region}.', { region: term('Tula region') })
 *   mark(text) -> text    does nothing: it marks a text in a table of
 *                         constants, which is said later, for catalogue.js
 *   number(n, digits = 0) -> '1,234.5' or '1 234,5'
 *   lang() -> 'en' | 'uk' | 'ru',  setLang(code),  LANGS
 *   onLang(fn) -> stop    fn() after every change; for what was drawn once.
 *                         The player's choice is settings.lang: createSettings
 *                         (src/ui/settings.js) calls setLang, nobody else has to
 *   browserLang() -> what a new player gets
 *   unsaid                Set of keys asked for in a language that lacks them
 *   listen(fn | null), setTable(code, table)      for tests and tools: fn(key)
 *                         hears every key asked for; another table for a language
 *
 * KEYS. say, count, term and mark want a literal in single quotes: that is how
 * catalogue.js finds them. The same English in two meanings gets a note after
 * two hashes, which is never shown: say('Taken##how he was captured').
 *
 * THE TABLES. 'English': 'translation', or an object of forms:
 *   for count   { one, few, many }, by the last figures of the number (21 is
 *               one, 22 few, 25 many); and '1', '2', ... for exactly that
 *               number, which goes first: { 1: 'one alone', one: ... }
 *   for term    any names, { nom, loc, gen }; a sentence asks with {region:loc},
 *               and the first one is taken where it does not ask
 * What a table lacks is shown in English and lands in unsaid.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import uk from './uk.js';
import ru from './ru.js';

export const LANGS = Object.freeze(['en', 'uk', 'ru']);

const TABLES = { en: null, uk, ru };
const GAP = /\{(\w+)(?::(\w+))?\}/g;
/* Figures in threes, and what stands before the fraction. A space that does
 * not break the line. */
const FIGURES = { en: [',', '.'], uk: ['\u00a0', ','], ru: ['\u00a0', ','] };

let code = 'en';
const listeners = new Set();
let listener = null;

export const unsaid = new Set();

export const lang = () => code;

export function setLang(next) {
  if (next === code || !LANGS.includes(next)) return;
  code = next;
  /* For the browser: hyphens, quotation marks, whoever reads aloud. */
  if (globalThis.document?.documentElement) document.documentElement.lang = code;
  for (const fn of [...listeners]) fn(code);
}

export function onLang(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function browserLang(language = globalThis.navigator?.language) {
  const short = String(language ?? '').slice(0, 2).toLowerCase();
  return LANGS.includes(short) ? short : 'en';
}

export function listen(fn) {
  listener = fn;
}

export function setTable(which, table) {
  TABLES[which] = table;
  if (which === code) for (const fn of [...listeners]) fn(code);
}

export const mark = (text) => text;
export const term = (text) => ({ term: text });

/* The English without the note to the translator. */
export function plainEnglish(key) {
  const at = key.indexOf('##');
  return at < 0 ? key : key.slice(0, at);
}

const own = (table, key) => (table && Object.hasOwn(table, key) ? table[key] : undefined);

/* What the table has for a key, or undefined, which is written down. */
function entryOf(key) {
  const table = TABLES[code];
  listener?.(key);
  if (!table) return undefined;
  const entry = own(table, key);
  if (entry === undefined && key !== '') unsaid.add(key);
  return entry;
}

function formOf(entry, name) {
  if (typeof entry === 'string') return entry;
  return entry[name] ?? Object.values(entry)[0];
}

function fill(text, values) {
  if (!values || !text.includes('{')) return text;
  return text.replace(GAP, (gap, name, form) => {
    const value = values[name];
    if (value === undefined) return gap;
    if (value === null || typeof value !== 'object') return String(value);
    const entry = entryOf(value.term);
    return entry === undefined ? plainEnglish(value.term) : formOf(entry, form);
  });
}

export function say(text, values) {
  const entry = entryOf(text);
  return fill(entry === undefined ? plainEnglish(text) : formOf(entry), values);
}

/* Ukrainian and Russian count alike. */
export function pluralForm(n) {
  const last = Math.abs(n) % 10;
  const teens = Math.abs(n) % 100;
  if (last === 1 && teens !== 11) return 'one';
  return last >= 2 && last <= 4 && !(teens >= 12 && teens <= 14) ? 'few' : 'many';
}

export function count(n, one, many, values) {
  const all = { n, ...values };
  const entry = entryOf(many);
  if (entry === undefined) return fill(plainEnglish(n === 1 && one !== null ? one : many), all);
  if (typeof entry === 'string') return fill(entry, all);
  return fill(entry[n] ?? entry[pluralForm(n)] ?? Object.values(entry)[0], all);
}

export function number(n, digits = 0) {
  const [group, point] = FIGURES[code];
  const [whole, part] = n.toFixed(digits).split('.');
  const figures = whole.replace(/\B(?=(\d{3})+$)/g, group);
  return part ? `${figures}${point}${part}` : figures;
}
