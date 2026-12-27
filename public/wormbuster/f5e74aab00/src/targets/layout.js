/*
 * layout.js: where the recognisable parts of each vehicle sit inside its
 * body box. The drawn model (src/render/vehiclemodels.js) and the hit
 * naming (src/mission/damage.js) both read these numbers, so "the cab" on
 * the result screen is the cab that was drawn.
 *
 * Vehicle frame, metres: `along` from the body's centre, + toward the nose;
 * `across` from the centre line, + to the left; `up` from the road.
 *
 * `seats` is where the men aboard sit, seat 0 first: the point their weight
 * rests on, facing the nose, or turned by `turn` radians to the left of it.
 * src/targets/people.js puts them there, so the drawing can too.
 * `open` is true when they ride in the open and can be struck one by one
 * (on armour); false when the vehicle's own box already holds them. `holds`
 * is true when they sit inside something, so that only the dead fall out.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export const VEHICLE_LAYOUT = Object.freeze({
  /* Cab-over 6x6: the cab fills the nose, the open bed the rest. Two in the
   * cab, the driver first, then eight a side on two benches along the bed,
   * knees to the middle, those by the tailgate last. */
  truck: Object.freeze({
    cabRear: 1.7,        // the cab is everything ahead of this
    cabTop: 2.85,
    bedFloor: 1.3,       // below this on the side is frame, tanks and wheels
    open: false,
    holds: true,
    benchUp: 1.72,
    benchAcross: 0.86,
    seats: Object.freeze([
      { along: 2.6, across: 0.6, up: 1.6 }, { along: 2.6, across: -0.6, up: 1.6 },
      ...Array.from({ length: 16 }, (_, i) => {
        const side = i % 2 === 0 ? 1 : -1;
        return { along: 0.52 - 0.56 * Math.floor(i / 2), across: 0.86 * side, up: 1.72, turn: (-side * Math.PI) / 2 };
      }),
    ]),
  }),
  /* Eight-wheeled carrier: driver in front, small turret behind him, troops
   * amidships, engine in the tail. */
  apc: Object.freeze({
    deck: 2.0,           // hull roof
    wheelTop: 1.1,
    turretAlong: 1.2,    // turret centre
    turretRadius: 0.75,
    engineFront: -1.6,   // the engine bay is everything behind this
    cabinRear: 2.0,      // driver and commander sit ahead of this
    open: true,          // on the roof behind the turret
    seats: Object.freeze([{ along: -0.5, across: 0.9, up: 2.0 }, { along: -1.6, across: -0.8, up: 2.0 }]),
  }),
  /* Main battle tank: turret amidships, engine under the rear deck. */
  tank: Object.freeze({
    deck: 1.35,          // hull roof
    trackTop: 1.05,
    turretAlong: 0.3,    // turret centre
    turretHalfLength: 1.55,
    turretHalfWidth: 1.35,
    engineFront: -1.3,   // the engine deck is everything behind this
    open: true,          // on the engine deck behind the turret
    seats: Object.freeze([{ along: -1.9, across: 0.95, up: 1.35 }, { along: -2.4, across: -0.9, up: 1.35 }]),
  }),
  /* A light tank of the thirties, on parade: whoever is in it is not seen. */
  oldtank: Object.freeze({
    deck: 0.98,          // hull roof
    trackTop: 0.8,
    turretAlong: 0.0,    // turret centre
    turretRadius: 0.5,
    engineFront: -0.7,   // the engine deck is everything behind this
    open: true,          // nobody rides on it
    seats: Object.freeze([]),
  }),
  /* The same tank inside a garden shed that is open at the back, where two sit
   * on kitchen chairs on the engine deck and look at where they have been. */
  shed: Object.freeze({
    deck: 1.35, trackTop: 1.05, turretAlong: 0.3, turretHalfLength: 1.55, turretHalfWidth: 1.35, engineFront: -1.3,
    open: false,
    holds: true,
    seats: Object.freeze([{ along: -2.55, across: 0.72, up: 1.83, turn: Math.PI - 0.12 }, { along: -2.4, across: -0.78, up: 1.83, turn: Math.PI + 0.2 }]),
  }),
  /* Enduro motorcycle, two up: driver, then the man holding on to him. */
  moto: Object.freeze({
    seatTop: 0.85,       // below this on the side is wheels, engine and frame
    tankAlong: 0.3,      // the fuel tank and handlebars are ahead of this
    open: false,
    seats: Object.freeze([{ along: -0.05, across: 0, up: 0.8 }, { along: -0.55, across: 0, up: 0.85 }]),
  }),
  /* UAZ-452: a loaf on wheels, the engine between the two front seats. */
  van: Object.freeze({
    cabRear: 0.7,        // the front seats are everything ahead of this
    wheelTop: 0.75,      // below this on the side is wheels and fuel tanks
    open: false,
    holds: true,
    seats: Object.freeze([{ along: 1.2, across: 0.5, up: 1.0 }, { along: 1.2, across: -0.5, up: 1.0 }]),
  }),
});
