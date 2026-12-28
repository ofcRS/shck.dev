/*
 * rates.js: stick rates, as Betaflight CLI text appended to the tune.
 *
 * Rates live INSIDE the module: Betaflight's own rate curve turns a stick
 * position into a rotation rate. JavaScript never shapes the sticks; it
 * sends -1..+1 and this text decides what that means. The vendored default
 * diff carries no rate profile on purpose, so one must be appended.
 *
 * "Actual" rates: centre is the sensitivity around mid stick and max is the
 * rate at full deflection, both in deg/s; expo 0..100 bends the curve.
 *
 * Derived from WebFPVSimulator's configs/rates.js (ratesDiff).
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/* Moderate: enough to roll into a dive, calm enough around centre to hold a
 * line on a moving vehicle. */
export const DEFAULT_RATES = Object.freeze({
  roll: Object.freeze({ centre: 150, max: 600, expo: 20 }),
  pitch: Object.freeze({ centre: 150, max: 600, expo: 20 }),
  yaw: Object.freeze({ centre: 120, max: 450, expo: 10 }),
});

/* Every line every time: a rate profile is not reset between inits. */
export function ratesDiff(rates = DEFAULT_RATES) {
  const lines = ['', '# Rates, from src/config/rates.js.', 'rateprofile 0', 'set rates_type = ACTUAL'];
  for (const axis of ['roll', 'pitch', 'yaw']) {
    const r = rates[axis];
    lines.push(`set ${axis}_rc_rate = ${Math.round(r.centre / 10)}`);
    lines.push(`set ${axis}_srate = ${Math.round(r.max / 10)}`);
    lines.push(`set ${axis}_expo = ${Math.round(r.expo)}`);
  }
  lines.push(
    'set quickrates_rc_expo = OFF',
    'set throttle_limit_type = OFF',
    'set throttle_limit_percent = 100',
    'set thr_mid = 50',
    'set thr_expo = 0',
    '',
  );
  return lines.join('\n');
}

/* The full text for sim.init: the tune, then the rates. */
export function buildDiff(tuneText, rates = DEFAULT_RATES) {
  return `${tuneText}\n${ratesDiff(rates)}`;
}
