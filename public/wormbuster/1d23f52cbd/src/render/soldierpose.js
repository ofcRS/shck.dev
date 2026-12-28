/*
 * soldierpose.js: where a man's hips, chest, hands and feet are in every
 * pose, as plain numbers. Pure arithmetic, no Three.js, so it is tested
 * under Bun; soldiermodel.js bends the limbs to reach these points.
 *
 *   createStance() -> a stance with every key of KEYS
 *   setStance(out, person, extra) -> out      the pose of this instant
 *         person: { pose, phase, poseTime, speed, armed }
 *         extra:  { time, variant, elevation, sat }
 *                 variant    0..3, picks among ways to lie or hide
 *                 elevation  radians the drone stands above the horizon
 *                 sat        'moto' | 'moto2' | 'chair' | 'deck' | 'ground'
 *   blendStance(out, from, to, w) -> out
 *   BLEND_SECONDS, FALL_SECONDS
 *   fallYaw(variant, tx, ty) -> heading of a man thrown along (tx, ty)
 *
 * THE FRAME is the figure's own: x to his right, y up from the ground, z
 * behind him (he faces -z), metres. Angles are radians. A pitch is a lean
 * forward, a yaw a turn to his left, a roll a lean to his left.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export const BLEND_SECONDS = 0.2;
export const FALL_SECONDS = 0.55;

/*
 * hip*      pelvis centre; hipP, hipY, hipR its pitch, yaw, roll
 * sp*       the chest against the pelvis; hd* the head against the chest
 * fl*, fr*  ankles, left and right, in the figure's frame; flP the foot's
 *           pitch, toes up; flW 1 holds that pitch against the ground, 0
 *           lets the foot follow the shin
 * kl*, kr*  which way each knee points
 * al*, ar*  wrists in the CHEST's frame; el*, er* which way the elbows point
 * gripL/R   1 puts that hand on the rifle instead
 * gun*      the rifle's grip in the chest's frame, and its turn
 * drop      0 carried, 1 lying on the ground beside him
 * slung     1 across his back
 * open      1 fingers spread; look: how much his head follows the drone
 */
export const KEYS = [
  'hipX', 'hipUp', 'hipZ', 'hipP', 'hipY', 'hipR',
  'spP', 'spY', 'spR', 'hdP', 'hdY', 'hdR',
  'flX', 'flY', 'flZ', 'flP', 'flW', 'frX', 'frY', 'frZ', 'frP', 'frW',
  'klX', 'klY', 'klZ', 'krX', 'krY', 'krZ',
  'alX', 'alY', 'alZ', 'arX', 'arY', 'arZ',
  'elX', 'elY', 'elZ', 'erX', 'erY', 'erZ',
  'gripL', 'gripR', 'gunX', 'gunUp', 'gunZ', 'gunP', 'gunY', 'gunR',
  'drop', 'slung', 'open', 'look',
];

export function createStance() {
  const s = {};
  for (const k of KEYS) s[k] = 0;
  return s;
}

export function blendStance(out, from, to, w) {
  for (const k of KEYS) out[k] = from[k] + (to[k] - from[k]) * w;
  return out;
}

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.min(1, Math.max(0, t));

/* Up and down on a foot pump, radians a second: what is drawn of the pump goes by
 * it too (src/render/props/balloons.js). */
export const PUMP_RATE = 8.5;

/* Ankle height of a foot flat on the ground. */
const ANKLE = 0.09;

/* A man standing at ease, rifle across his chest: every pose starts here. */
function stand(s) {
  for (const k of KEYS) s[k] = 0;
  s.hipUp = 0.945;
  s.spP = 0.06;
  s.look = 1;
  s.flX = -0.12; s.flY = ANKLE; s.flZ = -0.02; s.flW = 1;
  s.frX = 0.12; s.frY = ANKLE; s.frZ = 0.03; s.frW = 1;
  s.klX = -0.18; s.klZ = -1;
  s.krX = 0.18; s.krZ = -1;
  /* Unarmed hands hang a little forward of the thighs. */
  s.alX = -0.28; s.alY = -0.16; s.alZ = -0.07;
  s.arX = 0.28; s.arY = -0.16; s.arZ = -0.07;
  s.elX = -0.35; s.elY = -0.2; s.elZ = 1;
  s.erX = 0.35; s.erY = -0.2; s.erZ = 1;
}

/* The rifle slung across the chest, muzzle low to his left, both hands on it. */
function carry(s) {
  s.gripL = 1; s.gripR = 1;
  s.gunX = 0.12; s.gunUp = 0.1; s.gunZ = -0.27;
  s.gunP = 0.42; s.gunY = 0.95; s.gunR = 0.25;
  s.elX = -0.8; s.elY = -0.7; s.elZ = 0.45;
  s.erX = 0.9; s.erY = -0.5; s.erZ = 0.6;
}

/* One leg of a stride. `u` 0..1 round the cycle; the foot is on the ground
 * for the first `down` of it, going backwards, then swings through. */
function stride(s, side, u, a, g) {
  const f = side < 0 ? 'fl' : 'fr';
  let z;
  let y = ANKLE;
  let pitch;
  if (u < g.down) {
    const t = u / g.down;
    z = lerp(-g.front, g.back, t);
    const heel = ease(clamp01((t - 0.62) / 0.38));
    pitch = lerp(g.strike * (1 - clamp01(t / 0.18)), -g.push, heel);
    y += 0.11 * heel * (g.push / 0.6);
  } else {
    const t = (u - g.down) / (1 - g.down);
    z = lerp(g.back, -g.front, ease(t));
    y += lerp(0.11 * (g.push / 0.6), 0, t) + g.lift * Math.sin(Math.PI * Math.pow(t, 0.8));
    pitch = lerp(-g.push * 1.25, g.strike, ease(t));
  }
  s[`${f}X`] = side * lerp(0.12, g.wide, a);
  s[`${f}Y`] = lerp(ANKLE, y, a);
  s[`${f}Z`] = lerp(s[`${f}Z`], z, a);
  s[`${f}P`] = pitch * a;
  s[`${f}W`] = 1;
}

const WALK = { down: 0.6, front: 0.33, back: 0.36, lift: 0.13, strike: 0.25, push: 0.55, wide: 0.1 };
const RUN = { down: 0.38, front: 0.36, back: 0.5, lift: 0.34, strike: 0.12, push: 0.9, wide: 0.08 };

function gait(s, phase, a, g) {
  const u = (((phase / TAU) % 1) + 1) % 1;
  stride(s, 1, u, a, g);
  stride(s, -1, (u + 0.5) % 1, a, g);
}

function walk(s, person) {
  stand(s);
  const a = clamp01((person.speed ?? 1) / 0.9);
  const f = person.phase || 0;
  gait(s, f, a, WALK);
  s.hipUp = lerp(0.945, 0.885 - 0.022 * Math.cos(2 * f + 0.6), a);
  s.hipX = 0.028 * Math.sin(f) * a;
  s.hipP = 0.07 * a;
  s.hipY = 0.13 * Math.cos(f) * a;
  s.hipR = -0.04 * Math.sin(f) * a;
  s.spP = lerp(0.06, 0.16, a);
  s.spY = -0.2 * Math.cos(f) * a;
  s.spR = 0.05 * Math.sin(f) * a;
  s.hdP = -0.12 * a;
  if (person.armed) {
    carry(s);
    s.gunUp += 0.012 * Math.sin(2 * f) * a;
  } else {
    const swing = 0.24 * Math.cos(f) * a;
    s.alZ += swing; s.alY += 0.05 * Math.abs(swing) / 0.24 * a;
    s.arZ -= swing; s.arY += 0.05 * Math.abs(swing) / 0.24 * a;
  }
}

function run(s, person) {
  stand(s);
  const f = person.phase || 0;
  gait(s, f, 1, RUN);
  s.hipUp = 0.85 + 0.035 * Math.sin(2 * f + 0.4);
  s.hipP = 0.24;
  s.hipY = 0.2 * Math.cos(f);
  s.hipR = -0.05 * Math.sin(f);
  s.spP = 0.3;
  s.spY = -0.34 * Math.cos(f);
  s.spR = 0.06 * Math.sin(f);
  s.hdP = -0.4;
  const swing = Math.cos(f);
  if (person.armed) {
    /* The rifle pumps in the right hand; the left arm runs on its own. */
    carry(s);
    s.gripL = 0;
    s.gunX = 0.24; s.gunUp = 0.0 + 0.04 * swing; s.gunZ = -0.2 - 0.13 * swing;
    s.gunP = 0.35 - 0.2 * swing; s.gunY = 0.45; s.gunR = 0.2;
  } else {
    s.arX = 0.24; s.arY = 0.04 + 0.06 * swing; s.arZ = -0.12 - 0.24 * swing;
    s.erX = 0.45; s.erY = -0.4; s.erZ = 1;
  }
  s.alX = -0.22; s.alY = 0.05 - 0.07 * swing; s.alZ = -0.14 + 0.26 * swing;
  s.elX = -0.45; s.elY = -0.4; s.elZ = 1;
}

/* Down on one knee, folded over, making himself small. */
function crouch(s, person, extra) {
  stand(s);
  s.hipUp = 0.47; s.hipZ = 0.06; s.hipP = 0.3;
  s.spP = 0.5; s.hdP = -0.45;
  s.flX = -0.17; s.flZ = -0.3;
  s.frX = 0.13; s.frY = 0.13; s.frZ = 0.42; s.frP = -1.15;
  s.klX = -0.3; s.krX = 0.2; s.krZ = -0.55; s.krY = -0.8;
  if (person.armed) {
    carry(s);
    s.gunX = 0.1; s.gunUp = 0.06; s.gunZ = -0.3; s.gunP = -0.75; s.gunY = 0.3; s.gunR = 0.1;
  } else if (extra.variant % 2) {
    /* Hands over the back of his head. */
    s.alX = -0.11; s.alY = 0.62; s.alZ = -0.02;
    s.arX = 0.11; s.arY = 0.6; s.arZ = 0.0;
    s.elX = -0.9; s.elY = -0.2; s.elZ = -1;
    s.erX = 0.9; s.erY = -0.2; s.erZ = -1;
  } else {
    s.alX = -0.1; s.alY = 0.1; s.alZ = -0.3;
    s.arX = 0.12; s.arY = 0.06; s.arZ = -0.3;
    s.elX = -1; s.elY = -0.6; s.erX = 1; s.erY = -0.6;
  }
}

/* Face down in the snow. */
function flat(s) {
  stand(s);
  s.hipUp = 0.15; s.hipZ = 0.12; s.hipP = 1.5;
  s.spP = -0.02; s.hdP = -0.35;
  s.flX = -0.24; s.flY = 0.09; s.flZ = 0.96; s.flP = -1.75;
  s.frX = 0.2; s.frY = 0.09; s.frZ = 1.0; s.frP = -1.75;
  s.klX = -0.5; s.klY = -1; s.klZ = -0.2;
  s.krX = 0.5; s.krY = -1; s.krZ = -0.2;
}

function prone(s, person, extra) {
  flat(s);
  if (person.armed && extra.variant % 2 === 0) {
    /* Up on his elbows behind the rifle. */
    s.spP = -0.34; s.hdP = -0.75;
    s.hipUp = 0.15;
    s.gripL = 1; s.gripR = 1;
    s.gunX = 0.13; s.gunUp = 0.36; s.gunZ = -0.24; s.gunP = -1.2; s.gunY = 0.04;
    s.elX = -0.8; s.elY = -0.25; s.elZ = -0.9;
    s.erX = 0.8; s.erY = -0.45; s.erZ = -0.9;
    s.flX = -0.32; s.frX = 0.3;
  } else {
    /* Hands over his head, one knee drawn up. */
    s.alX = -0.1; s.alY = 0.6; s.alZ = 0.04;
    s.arX = 0.12; s.arY = 0.58; s.arZ = 0.06;
    s.elX = -1; s.elY = 0.25; s.elZ = -0.15;
    s.erX = 1; s.erY = 0.25; s.erZ = -0.15;
    s.hdP = 0.1;
    s.frX = 0.34; s.frZ = 0.72; s.krX = 1; s.krY = 0; s.krZ = -0.4;
    s.drop = person.armed ? 1 : 0;
    s.look = 0.45;
  }
}

/* Elbows and one good leg; the other is towed. */
function crawl(s, person) {
  flat(s);
  const f = person.phase || 0;
  const c = Math.cos(f);
  s.hipUp = 0.16; s.hipY = 0.13 * c; s.hipR = 0.12 * Math.sin(f);
  s.spP = -0.2; s.spY = -0.22 * c; s.hdP = -0.55;
  s.alX = -0.24; s.alY = 0.5 + 0.17 * c; s.alZ = -0.16 + 0.07 * Math.max(0, Math.sin(f));
  s.arX = 0.24; s.arY = 0.5 - 0.17 * c; s.arZ = -0.16 + 0.07 * Math.max(0, -Math.sin(f));
  s.elX = -1; s.elY = -0.5; s.elZ = -0.35;
  s.erX = 1; s.erY = -0.5; s.erZ = -0.35;
  /* The right leg pushes, the left only follows. */
  s.frX = 0.3; s.frZ = 0.8 - 0.16 * c; s.krX = 1; s.krY = -0.1; s.krZ = -0.4;
  s.flX = -0.14; s.flZ = 1.02;
  s.open = 1;
  s.drop = 1;
}

/* Feet planted, leaning into it, the rifle on the drone. */
function aim(s, person, extra) {
  stand(s);
  const up = Math.min(1.15, Math.max(-0.25, extra.elevation || 0));
  const shake = 0.012 * Math.sin((extra.time || 0) * 23) + 0.01 * Math.sin((extra.time || 0) * 37);
  s.hipUp = 0.875; s.hipZ = 0.05; s.hipY = -0.45; s.hipP = 0.06 - 0.12 * up;
  s.flX = -0.17; s.flZ = -0.3; s.frX = 0.2; s.frZ = 0.3; s.frP = 0;
  s.klX = -0.2; s.krX = 0.6;
  s.spP = 0.16 - 0.5 * up; s.spY = 0.05;
  s.hdY = 0.38; s.hdP = 0.02 - 0.3 * up; s.hdR = -0.16;
  s.gripL = 1; s.gripR = 1;
  s.gunX = 0.13; s.gunUp = 0.33; s.gunZ = -0.27;
  s.gunP = -0.22 - 0.38 * up + shake; s.gunY = 0.4 + shake;
  s.elX = -0.5; s.elY = -1; s.elZ = 0.1;
  s.erX = 1; s.erY = -0.55; s.erZ = 0.35;
}

/* Hands as high as they go, knees not quite holding, the rifle in the snow. */
function handsup(s, person, extra) {
  stand(s);
  const t = extra.time || 0;
  const shiver = 0.012 * Math.sin(t * 31) + 0.008 * Math.sin(t * 47 + 1);
  s.hipUp = 0.905; s.spP = -0.05; s.hdP = -0.05;
  s.flX = -0.17; s.frX = 0.17; s.klX = -0.5; s.krX = 0.5;
  s.alX = -0.36 + shiver; s.alY = 0.79; s.alZ = -0.13;
  s.arX = 0.34 + shiver; s.arY = 0.82; s.arZ = -0.1;
  s.elX = -1; s.elY = -0.15; s.elZ = 0.12;
  s.erX = 1; s.erY = -0.15; s.erZ = 0.12;
  s.open = 1;
  s.drop = 1;
}

/* Swinging the rifle at the drone like a stick; bare hands if he has none. */
function flail(s, person, extra) {
  stand(s);
  const w = Math.sin((extra.time || 0) * 9.5);
  s.hipUp = 0.87; s.hipY = 0.3 * w; s.hipP = 0.06;
  s.flX = -0.24; s.flZ = -0.17; s.frX = 0.24; s.frZ = 0.2; s.frP = -0.2; s.frY = 0.12;
  s.klX = -0.5; s.krX = 0.6;
  s.spP = -0.14; s.spY = 0.55 * w; s.spR = -0.2 * w; s.hdP = -0.25;
  s.elX = -1; s.elY = -0.2; s.elZ = 0.1;
  s.erX = 1; s.erY = -0.2; s.erZ = 0.1;
  if (person.armed) {
    s.gripL = 1; s.gripR = 1;
    s.gunX = 0.05 - 0.1 * w; s.gunUp = 0.6; s.gunZ = -0.22;
    s.gunP = -1.0 + 0.2 * w; s.gunY = 1.3 * w; s.gunR = 0.4 * w;
  } else {
    s.alX = -0.2 + 0.25 * w; s.alY = 0.72; s.alZ = -0.24;
    s.arX = 0.25 + 0.25 * w; s.arY = 0.6 - 0.12 * w; s.arZ = -0.3;
    s.open = 1;
  }
}

function sit(s, person, extra) {
  stand(s);
  const sway = 0.02 * Math.sin((extra.time || 0) * 2.3 + extra.variant);
  const where = extra.sat;
  if (where === 'moto') {
    /* The driver: knees at the tank, hands on the bars. */
    s.hipUp = 0.84; s.hipP = 0.1; s.spP = 0.3; s.hdP = -0.3; s.hipR = sway;
    s.flX = -0.2; s.flY = 0.36; s.flZ = -0.1; s.frX = 0.2; s.frY = 0.36; s.frZ = -0.1;
    s.klX = -0.35; s.krX = 0.35;
    s.alX = -0.33; s.alY = 0.06; s.alZ = -0.44; s.arX = 0.33; s.arY = 0.06; s.arZ = -0.44;
    s.elX = -0.9; s.elY = -0.4; s.elZ = 0.6; s.erX = 0.9; s.erY = -0.4; s.erZ = 0.6;
    s.slung = 1;
    return;
  }
  if (where === 'moto2') {
    /* The passenger: higher, close behind, holding the man in front. */
    s.hipUp = 0.9; s.hipP = 0.1; s.spP = 0.16; s.hdP = -0.1; s.hdY = 0.35; s.hipR = sway;
    s.flX = -0.24; s.flY = 0.42; s.flZ = -0.12; s.frX = 0.24; s.frY = 0.42; s.frZ = -0.12;
    s.klX = -0.45; s.krX = 0.45;
    s.alX = -0.19; s.alY = -0.02; s.alZ = -0.34; s.arX = 0.19; s.arY = -0.02; s.arZ = -0.34;
    s.elX = -1; s.elY = -0.5; s.elZ = 0.3; s.erX = 1; s.erY = -0.5; s.erZ = 0.3;
    s.slung = 1;
    return;
  }
  const chair = where === 'chair';
  s.hipUp = chair ? 0.5 : 0.13;
  s.hipP = -0.2 + sway; s.spP = 0.42; s.hdP = -0.2;
  if (chair) {
    s.flX = -0.15; s.flZ = -0.5; s.frX = 0.15; s.frZ = -0.5;
    s.alX = -0.17; s.alY = 0.08; s.alZ = -0.42; s.arX = 0.17; s.arY = 0.08; s.arZ = -0.42;
    s.slung = 1;
  } else {
    /* Knees up, the rifle held upright between them, or hugging his shins. */
    s.flX = -0.17; s.flZ = -0.56; s.frX = 0.15; s.frZ = -0.44;
    s.klX = -0.25; s.klY = 1; s.krX = 0.25; s.krY = 1;
    if (person.armed) {
      s.gripL = 1; s.gripR = 1;
      s.gunX = 0.05; s.gunUp = 0.05; s.gunZ = -0.36; s.gunP = -1.35; s.gunY = 0.2;
    } else {
      s.alX = -0.1; s.alY = 0.02; s.alZ = -0.44; s.arX = 0.1; s.arY = 0.0; s.arZ = -0.44;
    }
  }
  s.elX = -1; s.elY = -0.6; s.elZ = 0.3; s.erX = 1; s.erY = -0.6; s.erZ = 0.3;
}

/* ---- Men with a part to play (src/targets/act.js) ---- */

/* Chest out, heels together, a hand at the edge of whatever he wears. side 1
 * is the right one. */
function salute(s, person, extra, side = 1) {
  stand(s);
  s.hipUp = 0.955; s.spP = -0.09; s.hdP = -0.06; s.look = 0;
  s.flX = -0.075; s.frX = 0.075; s.flZ = 0; s.frZ = 0;
  s.klX = -0.05; s.krX = 0.05;
  s.alX = -0.25; s.alY = -0.17; s.alZ = -0.01; s.arX = 0.25; s.arY = -0.17; s.arZ = -0.01;
  /* His arm gets heavy. */
  const tires = 0.012 * Math.sin((extra.time || 0) * 1.7);
  const [hand, elbow] = side > 0 ? ['ar', 'er'] : ['al', 'el'];
  s[`${hand}X`] = side * 0.17; s[`${hand}Y`] = 0.555 + tires; s[`${hand}Z`] = -0.13;
  s[`${elbow}X`] = side; s[`${elbow}Y`] = -0.12; s[`${elbow}Z`] = 0.05;
  s.open = 1;
  s.slung = 1;
}
const saluteleft = (s, person, extra) => salute(s, person, extra, -1);

/* The pole goes up hand over hand. */
function raise(s, person) {
  stand(s);
  const k = ease(clamp01((person.poseTime || 0) / 2.2));
  const hand = 0.05 * Math.sin((person.poseTime || 0) * 7);
  s.hipUp = lerp(0.78, 0.92, k); s.hipP = lerp(0.5, 0.02, k); s.spP = lerp(0.5, -0.1, k); s.hdP = -0.35; s.look = 0;
  s.flX = -0.2; s.flZ = -0.24; s.frX = 0.2; s.frZ = 0.2;
  s.alX = -0.24; s.alY = lerp(0.02, 0.62, k) + hand; s.alZ = -0.4;
  s.arX = -0.06; s.arY = lerp(-0.06, 0.34, k) - hand; s.arZ = -0.42;
  s.elX = -1; s.elY = -0.6; s.elZ = 0.2; s.erX = 1; s.erY = -0.6; s.erZ = 0.2;
  s.slung = 1;
}

/* Bent over what lies there. */
function stoop(s, person, extra) {
  stand(s);
  const tug = 0.03 * Math.sin((extra.time || 0) * 5);
  s.hipUp = 0.76; s.hipZ = 0.16; s.hipP = 0.75; s.spP = 0.5; s.hdP = -0.2; s.look = 0;
  s.flX = -0.2; s.flZ = -0.18; s.frX = 0.2; s.frZ = 0.14;
  s.alX = -0.16; s.alY = -0.05 + tug; s.alZ = -0.38; s.arX = 0.16; s.arY = -0.05 + tug; s.arZ = -0.4;
  s.elX = -1; s.elY = -0.2; s.elZ = 0.6; s.erX = 1; s.erY = -0.2; s.erZ = 0.6;
  s.slung = 1;
}

/* Behind a camera at the height of his chin, one eye shut. */
function film(s, person, extra) {
  stand(s);
  const sway = 0.012 * Math.sin((extra.time || 0) * 0.9);
  s.hipUp = 0.86; s.hipZ = 0.12; s.hipP = 0.24; s.spP = 0.3; s.hdP = -0.42; s.hdR = 0.12; s.look = 0;
  s.flX = -0.24; s.flZ = -0.12; s.frX = 0.24; s.frZ = 0.12; s.klX = -0.4; s.krX = 0.4;
  s.alX = -0.14 + sway; s.alY = 0.3; s.alZ = -0.36; s.arX = 0.15 + sway; s.arY = 0.36; s.arZ = -0.34;
  s.elX = -1; s.elY = -0.8; s.elZ = 0.1; s.erX = 1; s.erY = -0.8; s.erZ = 0.1;
  s.slung = 1;
}

/* A trumpet at his mouth, and the other arm says higher. */
function direct(s, person, extra) {
  stand(s);
  const wave = Math.sin((extra.time || 0) * 5.5);
  s.hipUp = 0.93; s.hipP = -0.02; s.spP = -0.06; s.spY = 0.16; s.hdP = -0.1; s.look = 0;
  s.flX = -0.19; s.flZ = -0.16; s.frX = 0.17; s.frZ = 0.14;
  s.arX = 0.09; s.arY = 0.46; s.arZ = -0.24; s.erX = 1; s.erY = -0.7; s.erZ = 0.2;
  s.alX = -0.42 - 0.05 * wave; s.alY = 0.56 + 0.17 * wave; s.alZ = -0.22; s.elX = -0.8; s.elY = -0.8; s.elZ = 0.3;
  s.slung = 1;
}

/* Both hands on his head, and round it goes. */
function despair(s, person, extra) {
  stand(s);
  const shake = Math.sin((extra.time || 0) * 3.2);
  s.hipUp = 0.915; s.hipP = 0.08; s.spP = 0.22 + 0.05 * shake; s.hdP = 0.34; s.hdY = 0.22 * shake; s.look = 0;
  s.flX = -0.16; s.frX = 0.17; s.klX = -0.4; s.krX = 0.4;
  s.alX = -0.13; s.alY = 0.66; s.alZ = -0.08; s.arX = 0.13; s.arY = 0.67; s.arZ = -0.08;
  s.elX = -1; s.elY = 0.05; s.elZ = -0.45; s.erX = 1; s.erY = 0.05; s.erZ = -0.45;
  s.slung = 1;
}

/* Four ways of lying where the blast put him. None is asleep. */
function dead(s, person, extra) {
  const k = extra.variant % 4;
  stand(s);
  s.look = 0; s.drop = 1; s.open = 1;
  if (k === 0 || k === 3) {
    /* On his back, head away from the blast. */
    s.hipUp = 0.14; s.hipZ = -0.1; s.hipP = -1.5; s.spP = -0.06; s.spY = k ? -0.22 : 0.16;
    s.hdP = -0.22; s.hdY = k ? 0.95 : -0.7;
    s.flX = -0.34; s.flY = 0.1; s.flZ = -0.9; s.flP = 1.2; s.flW = 0.4;
    s.klX = -0.7; s.klY = 1; s.klZ = 0;
    if (k === 0) {
      s.frX = 0.42; s.frY = 0.1; s.frZ = -0.5; s.krX = 1; s.krY = 0.35; s.krZ = -0.2; s.frP = 0.8;
      s.alX = -0.52; s.alY = 0.55; s.alZ = 0.1; s.arX = 0.3; s.arY = -0.1; s.arZ = 0.05;
    } else {
      /* One leg folded under him. */
      s.frX = 0.3; s.frY = 0.12; s.frZ = -0.02; s.krX = 1; s.krY = 0.25; s.krZ = -0.6; s.frP = -0.6;
      s.alX = -0.62; s.alY = 0.2; s.alZ = 0.08; s.arX = 0.2; s.arY = 0.68; s.arZ = 0.1;
    }
    s.elX = -0.6; s.elY = -0.5; s.elZ = 0.7; s.erX = 0.8; s.erY = -0.4; s.erZ = 0.6;
  } else if (k === 1) {
    /* On his face, one arm under him, legs crossed at the shin. */
    flat(s);
    s.look = 0; s.drop = 1; s.open = 1;
    s.hipUp = 0.15; s.hipY = 0; s.hipR = 0.14; s.spY = 0.2; s.spP = 0.05; s.hdP = 0.15; s.hdY = 1.05;
    s.alX = -0.05; s.alY = 0.1; s.alZ = -0.14; s.arX = 0.42; s.arY = 0.66; s.arZ = -0.1;
    s.elX = -1; s.elY = 0; s.elZ = -0.1; s.erX = 1; s.erY = -0.3; s.erZ = 0;
    s.flX = 0.12; s.flZ = 0.98; s.frX = 0.34; s.frZ = 0.74; s.krX = 1; s.krY = -0.1; s.krZ = -0.3;
  } else {
    /* On his side, knees drawn up. */
    s.hipUp = 0.2; s.hipR = 1.45; s.hipP = 0.15; s.spP = 0.42; s.spR = 0.06; s.hdP = 0.32; s.hdR = 0.25;
    s.flX = 0.24; s.flY = 0.09; s.flZ = -0.28; s.flW = 0; s.frX = 0.5; s.frY = 0.12; s.frZ = 0.1; s.frW = 0;
    s.klX = -0.1; s.klY = 0; s.klZ = -1; s.krX = 0.1; s.krY = 0.1; s.krZ = -1;
    s.alX = -0.1; s.alY = 0.26; s.alZ = -0.38; s.arX = 0.12; s.arY = 0.0; s.arZ = -0.34;
    s.elX = -0.4; s.elY = -1; s.elZ = -0.2; s.erX = 0.8; s.erY = -0.7; s.erZ = 0;
  }
}

/* Both hands on the raised knee, up and down on the pump, for ever. */
function pump(s, person, extra) {
  stand(s);
  const down = 0.5 - 0.5 * Math.cos((extra.time || 0) * PUMP_RATE);
  s.hipUp = 0.9 - 0.06 * down; s.hipZ = 0.05; s.hipP = 0.24 + 0.1 * down; s.hipR = 0.06 * down;
  s.spP = 0.42 + 0.16 * down; s.hdP = -0.2;
  s.flX = -0.14; s.flZ = 0.16;
  s.frX = 0.13; s.frY = ANKLE + 0.29 - 0.2 * down; s.frZ = -0.36; s.frP = -0.05;
  s.krX = 0.2; s.krY = 0.3;
  s.alX = -0.02; s.alY = 0.0; s.alZ = -0.36; s.arX = 0.16; s.arY = 0.0; s.arZ = -0.34;
  s.elX = -1; s.elY = -0.1; s.elZ = 0.3; s.erX = 1; s.erY = -0.1; s.erZ = 0.3;
  s.slung = 1;
}

const POSES = { walk, run, crouch, prone, aim, handsup, crawl, flail, dead, pump, ride: sit, sit, salute, saluteleft, raise, stoop, film, direct, despair };

export function setStance(out, person, extra) {
  (POSES[person.pose] || walk)(out, person, extra);
  /* A long coat stands out under a hand that hangs. */
  if (person.kit === 'dress' && out.hipP < 1) {
    if (out.alY < 0) out.alX -= 0.085;
    if (out.arY < 0) out.arX += 0.085;
  }
  return out;
}

/* Thrown on his back he had been facing the blast; on his face he had his
 * back to it; on his side it caught him across. */
export function fallYaw(variant, tx, ty) {
  const along = Math.atan2(ty, tx);
  const turn = [Math.PI, 0, -Math.PI / 2, Math.PI][variant % 4];
  return along + turn;
}
