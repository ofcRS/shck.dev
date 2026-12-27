/*
 * damage.js: the rule table that turns "which face of the box, and where on
 * it" into the words on the result screen and a damage verdict. Data only;
 * src/mission/hitlocation.js reads it.
 *
 * For each vehicle type the rules are tried top to bottom and the first one
 * that fits wins, so the last rule of a face is its catch-all.
 *
 *   face     'top' | 'front' | 'rear' | 'side' | 'bottom': the box face
 *            the drone touched
 *   along    [min, max] metres from the body's centre, + toward the nose
 *   up       [min, max] metres above the road
 *   reach    [min, max] metres from the centre line, either side
 *   where    the words; {side} becomes 'left' or 'right'
 *   verdict  'destroyed'  a kill
 *            'disabled'   it stops and stays, but could be recovered
 *            'damaged'    it drives on
 *
 * The thinking: a strike drone carries a shaped charge about as good as an
 * RPG round. That goes through anything on a truck or a carrier, and through
 * a tank's roof, engine deck and rear, but not its frontal armour, and a
 * hit low on the side only takes a track or a wheel off. A motorcycle or a
 * van is not armour at all, and a tank of the thirties was built against
 * rifles.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { VEHICLE_LAYOUT } from '../targets/layout.js';

const { truck, apc, tank, moto, van, oldtank, shed } = VEHICLE_LAYOUT;
const ANY = [-Infinity, Infinity];
const turretFront = tank.turretAlong + tank.turretHalfLength;
const turretRear = tank.turretAlong - tank.turretHalfLength;

export const VERDICTS = Object.freeze(['destroyed', 'disabled', 'damaged']);

export const DAMAGE_RULES = Object.freeze({
  truck: [
    { face: 'top', along: [truck.cabRear, Infinity], where: 'cab roof', verdict: 'destroyed' },
    { face: 'top', where: 'cargo bed', verdict: 'destroyed' },
    { face: 'front', where: 'cab front', verdict: 'destroyed' },
    { face: 'rear', where: 'tailgate', verdict: 'destroyed' },
    { face: 'side', along: [truck.cabRear, Infinity], up: [1.0, Infinity], where: 'cab, {side} door', verdict: 'destroyed' },
    { face: 'side', up: [-Infinity, truck.bedFloor], where: 'chassis and fuel tank, {side} side', verdict: 'destroyed' },
    { face: 'side', where: 'cargo bed, {side} side', verdict: 'destroyed' },
    { face: 'bottom', where: 'chassis', verdict: 'destroyed' },
  ],
  apc: [
    { face: 'top', along: [apc.turretAlong - apc.turretRadius, apc.turretAlong + apc.turretRadius], reach: [0, apc.turretRadius], where: 'turret', verdict: 'destroyed' },
    { face: 'top', along: [-Infinity, apc.engineFront], where: 'engine deck', verdict: 'destroyed' },
    { face: 'top', along: [apc.cabinRear, Infinity], where: 'driver\'s hatches', verdict: 'destroyed' },
    { face: 'top', where: 'troop compartment roof', verdict: 'destroyed' },
    { face: 'front', where: 'front plate', verdict: 'damaged' },
    { face: 'rear', where: 'rear plate', verdict: 'destroyed' },
    { face: 'side', up: [-Infinity, apc.wheelTop], where: 'wheels, {side} side', verdict: 'disabled' },
    { face: 'side', along: [-Infinity, apc.engineFront], where: 'engine bay, {side} side', verdict: 'destroyed' },
    { face: 'side', where: 'hull, {side} side', verdict: 'destroyed' },
    { face: 'bottom', where: 'wheels', verdict: 'disabled' },
  ],
  tank: [
    { face: 'top', along: [turretRear, turretFront], reach: [0, tank.turretHalfWidth], where: 'turret roof', verdict: 'destroyed' },
    { face: 'top', along: [-Infinity, tank.engineFront], where: 'engine deck', verdict: 'destroyed' },
    { face: 'top', along: [turretFront, Infinity], where: 'glacis', verdict: 'damaged' },
    { face: 'top', where: 'track guard, {side} side', verdict: 'disabled' },
    { face: 'front', up: [tank.deck, Infinity], where: 'turret front', verdict: 'damaged' },
    { face: 'front', where: 'frontal armour', verdict: 'damaged' },
    { face: 'rear', up: [tank.deck, Infinity], where: 'engine deck', verdict: 'destroyed' },
    { face: 'rear', where: 'rear plate', verdict: 'destroyed' },
    { face: 'side', up: [-Infinity, tank.trackTop], where: 'track, {side} side', verdict: 'disabled' },
    { face: 'side', along: [-Infinity, tank.engineFront], where: 'engine compartment, {side} side', verdict: 'destroyed' },
    { face: 'side', along: [turretRear, turretFront], up: [tank.deck, Infinity], where: 'turret, {side} side', verdict: 'damaged' },
    { face: 'side', where: 'side armour, {side} side', verdict: 'disabled' },
    { face: 'bottom', where: 'tracks', verdict: 'disabled' },
  ],
  oldtank: [
    { face: 'top', along: [oldtank.turretAlong - oldtank.turretRadius, oldtank.turretAlong + oldtank.turretRadius], where: 'turret roof', verdict: 'destroyed' },
    { face: 'top', along: [-Infinity, oldtank.engineFront], where: 'engine deck', verdict: 'destroyed' },
    { face: 'top', where: 'glacis', verdict: 'destroyed' },
    { face: 'front', where: 'frontal armour', verdict: 'destroyed' },
    { face: 'rear', where: 'rear plate', verdict: 'destroyed' },
    { face: 'side', up: [-Infinity, oldtank.trackTop], where: 'track, {side} side', verdict: 'disabled' },
    { face: 'side', where: 'side armour, {side} side', verdict: 'destroyed' },
    { face: 'bottom', where: 'tracks', verdict: 'disabled' },
  ],
  /* The tank, once the shed round it has a hole there: src/targets/props.js. */
  shed: [
    { face: 'rear', where: 'open back', verdict: 'destroyed' },
    { face: 'top', along: [-Infinity, shed.engineFront], where: 'engine deck', verdict: 'destroyed' },
    { face: 'top', where: 'turret roof', verdict: 'destroyed' },
    { face: 'front', where: 'frontal armour', verdict: 'disabled' },
    { face: 'side', up: [-Infinity, shed.trackTop], where: 'track, {side} side', verdict: 'disabled' },
    { face: 'side', along: [-Infinity, shed.engineFront], where: 'engine compartment, {side} side', verdict: 'destroyed' },
    { face: 'side', where: 'turret, {side} side', verdict: 'destroyed' },
    { face: 'bottom', where: 'tracks', verdict: 'disabled' },
  ],
  moto: [
    { face: 'top', where: 'the riders', verdict: 'destroyed' },
    { face: 'front', where: 'front wheel', verdict: 'destroyed' },
    { face: 'rear', where: 'pillion', verdict: 'destroyed' },
    { face: 'side', along: [moto.tankAlong, Infinity], where: 'fuel tank, {side} side', verdict: 'destroyed' },
    { face: 'side', up: [-Infinity, moto.seatTop], where: 'engine, {side} side', verdict: 'destroyed' },
    { face: 'side', where: 'the riders, {side} side', verdict: 'destroyed' },
    { face: 'bottom', where: 'frame', verdict: 'destroyed' },
  ],
  van: [
    { face: 'top', along: [van.cabRear, Infinity], where: 'cab roof', verdict: 'destroyed' },
    { face: 'top', where: 'cabin roof', verdict: 'destroyed' },
    { face: 'front', where: 'windscreen', verdict: 'destroyed' },
    { face: 'rear', where: 'back doors', verdict: 'destroyed' },
    { face: 'side', up: [-Infinity, van.wheelTop], where: 'wheels, {side} side', verdict: 'disabled' },
    { face: 'side', along: [van.cabRear, Infinity], where: '{side} door', verdict: 'destroyed' },
    { face: 'side', where: 'cabin, {side} side', verdict: 'destroyed' },
    { face: 'bottom', where: 'wheels', verdict: 'disabled' },
  ],
});

/* For a type the table does not know: a hit is a hit. */
export const FALLBACK_RULE = Object.freeze({ face: 'any', along: ANY, where: 'hull', verdict: 'damaged' });
