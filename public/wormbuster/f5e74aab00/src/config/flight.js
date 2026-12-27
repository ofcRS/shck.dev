/*
 * flight.js: every number that shapes how the drone flies and how a contact
 * is judged, in one place. Pure data; no imports.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/*
 * HEAVY FEEL. The module only has its 0.65 kg 5-inch racer. A strike drone
 * with a warhead hovers near 40 to 50 percent throttle, sinks when the
 * throttle is cut and carries its speed. Two module scales fake that:
 *
 *   gravity  scales WEIGHT only (thrust, mass and inertia stay). Measured
 *            hover throttle on this module: 1.0 -> 27 %, 1.6 -> 35 %,
 *            2.0 -> 40 %. It also makes the craft FALL faster than real
 *            (1.6 g), so it is kept moderate: at 2.0 a dive runs away.
 *   air      scales drag. Below 1 the craft carries further with the sticks
 *            centred, which is what more mass per drag area does.
 *
 * First guess, to be tuned by flying. Limits: gravity 0.5..2.5, air 0.5..2.
 * tests/sim.test.js holds hover below 60 %.
 */
export const GRAVITY_SCALE = 1.6;
export const AIR_SCALE = 0.8;

/* Stick samples handed to Betaflight per second. Its feedforward and RC
 * smoothing expect a steady radio-like rate, not one per physics step. */
export const RC_HZ = 250;

/* CG height of the parked 5-inch above the surface it stands on, metres
 * (plant.c hull_hz_down). The module then settles 2 mm lower. */
export const PARKED_HEIGHT = 0.033;

/* Ground material: Coulomb friction and low-speed restitution (WebFPV's
 * grass values). */
export const GROUND_MU = 0.6;
export const GROUND_E = 0.0;

/* Steepest ground the plane is tilted to, as rise over run. Trench walls
 * and crater rims beyond it are treated as this slope. */
export const GROUND_MAX_SLOPE = 1.0;

/* A contact with the ground, a tree or a house at or above this speed,
 * m/s, is a crash. Below it the drone bounces, slides or lands. */
export const CRASH_SPEED = 5.0;

/* Arming by throttle: the stick must first be seen below LOW, then the
 * motors start when it passes START. */
export const ARM_THROTTLE_LOW = 0.05;
export const ARM_THROTTLE_START = 0.08;

/*
 * FPV camera: uptilt and vertical field of view, degrees. A racer's lens
 * (110) leaves a man a speck until the last second; the published footage
 * is shot through something narrower. The narrower the lens, the less uptilt
 * keeps the ground in the picture: at these two the horizon of a hovering
 * drone lies half way down the lower half, where 30 and 110 had it.
 */
export const CAMERA_TILT_DEG = 20;
export const CAMERA_FOV_DEG = 88;
