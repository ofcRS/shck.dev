/*
 * sound.js: the arithmetic behind the sound: what every loop should be
 * doing for a given flight state, when a rifle shot arrives, the curves, the
 * noise, and the tune on the dead man's phone. Pure numbers, no WebAudio;
 * src/audio/audio.js turns them into nodes.
 *
 *   createMixer() -> { mix, update(telemetry, screen) -> mix }
 *       screen as audio.js has it; 'held' is silence at once
 *       `mix` is one reused object, see makeMix. Nothing is allocated in
 *       update, which runs every frame.
 *       update takes a third thing, the nearest engine that runs, or null:
 *       { type, speed, distance }, in metres and m/s
 *   shotTiming(distance) -> { crack, thump, gain, hz }
 *   thumpDelay(distance) -> seconds
 *   reportPlan() -> { buzz, notes, gates, start, breakAt, end }
 *   createTicker() -> { update(metres, time) -> 'warmer' | 'colder' | null,
 *       reset() }
 *       the search as a sound: a tick now, or not. Closing in ticks, faster
 *       the nearer it is; going away ticks lower and half as often; keeping
 *       the distance is quiet. metres is null when there is nothing to find
 *   tickGap(metres) -> s between two ticks when closing in
 *   motorPartials(), limitCurve(), driveCurve(), clipCurve(),
 *   fillNoise(array, seed), fillCrackle(array, perSecond, rate, seed)
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export const SOUND_SPEED = 343;

/* Pack current at full throttle, measured on the physics module. Propeller
 * power goes with the cube of the speed, so the cube root of the current is
 * an honest rev counter, with the motors' own inertia already in it. */
const FULL_AMPS = 130;
/* Shaft turns per second, stopped-but-armed and flat out. Three blades, so
 * the note heard is three times this: about 390 Hz in a hover. */
const SHAFT_IDLE = 42;
const SHAFT_RANGE = 190;

/* The four motors are never quite alike. Front left, front right, rear left,
 * rear right. */
export const MOTOR_DETUNE = [1, 1.0066, 0.9903, 1.0131];
/* How far a hard roll or pitch pulls the pairs apart. */
const RATE_SPLIT = 0.045;
const FULL_RATE = 6;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const num = (v, fallback) => (Number.isFinite(v) ? v : fallback);

/* Gains are linear, frequencies in Hz, all as they should be NOW; the graph
 * glides to them. */
export function makeMix() {
  return {
    motor0: SHAFT_IDLE, motor1: SHAFT_IDLE, motor2: SHAFT_IDLE, motor3: SHAFT_IDLE,
    motorGain: 0,
    drive: 1,        // how hard the motors push the clipper: grit
    tone: 1500,      // low-pass over the motors
    flutter: 0,      // 0..1, the shudder of propellers in bad air
    propGain: 0, propHz: 900,
    windGain: 0, windHz: 300, rumbleGain: 0,
    hissGain: 0, buzzGain: 0, crackleGain: 0,
    engineHz: 30, engineGain: 0, engineTone: 300,   // somebody else's, on the ground
    settle: 0.03,    // seconds, time constant for getting there
  };
}

/* An engine by what it is in: the note at rest, how much it climbs with every
 * m/s, how loud, and how much of it is top. A motorcycle is a wasp in a tin;
 * the tank and the truck are more felt than heard, and the old tank is a sewing
 * machine. */
const ENGINES = {
  moto: { hz: 62, climb: 8.5, loud: 0.12, tone: 1500 },
  van: { hz: 38, climb: 4.2, loud: 0.12, tone: 620 },
  truck: { hz: 27, climb: 3.1, loud: 0.17, tone: 420 },
  apc: { hz: 30, climb: 3.4, loud: 0.17, tone: 460 },
  tank: { hz: 22, climb: 3.2, loud: 0.21, tone: 380 },
  oldtank: { hz: 41, climb: 9, loud: 0.13, tone: 900 },
  /* The same one, with the door shut. */
  shed: { hz: 22, climb: 3.2, loud: 0.21, tone: 260 },
};
/* Half as loud this far off, metres, and not to be heard beyond that. */
const ENGINE_HALF = 22;
const ENGINE_REACH = 170;

export function createMixer() {
  const mix = makeMix();
  let lastTime = 0;
  let lastRoll = 0;
  let lastPitch = 0;
  let rollRate = 0;
  let pitchRate = 0;

  function silent() {
    mix.motorGain = 0;
    mix.flutter = 0;
    mix.propGain = 0;
    mix.windGain = 0;
    mix.rumbleGain = 0;
    mix.hissGain = 0;
    mix.buzzGain = 0;
    mix.crackleGain = 0;
    mix.settle = 0.05;
  }

  function setShafts(shaft, roll, pitch) {
    mix.motor0 = shaft * MOTOR_DETUNE[0] * (1 + roll + pitch);
    mix.motor1 = shaft * MOTOR_DETUNE[1] * (1 - roll + pitch);
    mix.motor2 = shaft * MOTOR_DETUNE[2] * (1 + roll - pitch);
    mix.motor3 = shaft * MOTOR_DETUNE[3] * (1 - roll - pitch);
  }

  /* Turn rates from the angles on the display. A jump (a respawn, or the
   * angles flipping over the top) counts as no turn at all. */
  function readRates(t) {
    const time = num(t.time, 0);
    const dt = time - lastTime;
    const roll = num(t.roll, 0);
    const pitch = num(t.pitch, 0);
    if (dt > 0) {
      const usable = dt < 0.25;
      const dr = roll - lastRoll;
      const dp = pitch - lastPitch;
      rollRate = usable && Math.abs(dr) < 1 ? clamp(dr / dt / FULL_RATE, -1, 1) : 0;
      pitchRate = usable && Math.abs(dp) < 1 ? clamp(dp / dt / FULL_RATE, -1, 1) : 0;
    } else if (dt < 0) {
      rollRate = 0;
      pitchRate = 0;
    }
    lastTime = time;
    lastRoll = roll;
    lastPitch = pitch;
  }

  function flying(t) {
    readRates(t);
    const link = clamp(num(t.link, 1), 0, 1);
    const lost = 1 - link;
    const speed = Math.max(0, num(t.speed, 0));
    const sinking = clamp(-num(t.climb, 0) / 25, 0, 1);
    const throttle = clamp(num(t.throttle, 0), 0, 1);
    const power = Number.isFinite(t.amps)
      ? clamp(Math.cbrt(Math.max(0, t.amps) / FULL_AMPS), 0, 1.1)
      : throttle ** 0.8;
    /* A dive drives the propellers past the speed the motors ask for. */
    const strain = clamp(sinking * clamp(speed / 22, 0, 1) + Math.max(0, power - 0.8), 0, 1);

    if (t.armed) {
      const shaft = (SHAFT_IDLE + SHAFT_RANGE * power) * (1 + 0.16 * strain);
      setShafts(shaft, rollRate * RATE_SPLIT, pitchRate * RATE_SPLIT);
      /* The sound comes down the same link as the picture. */
      mix.motorGain = (0.045 + 0.15 * power ** 1.3) * (0.5 + 0.5 * link);
      mix.drive = 0.8 + 2.2 * power * power + 2.6 * strain;
      mix.tone = 1500 + 4300 * power + 1200 * strain;
      mix.flutter = strain;
      mix.propGain = 0.16 * power * power * (1 + 0.6 * strain);
      mix.propHz = shaft * 8;
      mix.settle = 0.03;
    } else {
      setShafts(SHAFT_IDLE * 0.4, 0, 0);
      mix.motorGain = 0;
      mix.propGain = 0;
      mix.flutter = 0;
      mix.settle = 0.16;
    }

    const v = clamp(speed / 35, 0, 1.25);
    mix.windGain = 0.24 * v * v;
    mix.windHz = 260 + 700 * v;
    mix.rumbleGain = 0.3 * v * v;
    mix.hissGain = 0.007 + 0.18 * lost ** 1.5;
    mix.buzzGain = 0.02 * lost * lost;
    mix.crackleGain = 0.35 * clamp((0.65 - link) / 0.65, 0, 1);
  }

  /* No signal: the whole spectrum and the field rate buzz. */
  function deadChannel() {
    silent();
    mix.hissGain = 0.29;
    mix.buzzGain = 0.045;
    mix.crackleGain = 0.2;
    mix.settle = 0.003;
  }

  /* The second drone, high up: its own motors through its own frame and a
   * little air. Meant to be noticed only because everything else stopped. */
  function farAway(level) {
    silent();
    setShafts(104, 0, 0);
    mix.motorGain = 0.008 * level;
    mix.drive = 0.7;
    mix.tone = 420;
    mix.windGain = 0.011 * level;
    mix.windHz = 260;
    mix.hissGain = 0.0016 * level;
    mix.settle = 0.02;
  }

  /* The bird's microphone hears it through its own motors: only near. */
  function engine(running, share) {
    const e = running && ENGINES[running.type];
    const metres = e ? num(running.distance, Infinity) : Infinity;
    const near = clamp(1 - metres / ENGINE_REACH, 0, 1);
    mix.engineGain = 0;
    if (!e || near === 0 || share === 0) return;
    mix.engineGain = (share * e.loud * near) / (1 + metres / ENGINE_HALF);
    mix.engineHz = e.hz + e.climb * Math.max(0, num(running.speed, 0));
    /* Snow and air take the top off it. */
    mix.engineTone = e.tone * (0.45 + 0.55 * near * near);
  }

  return {
    mix,
    update(telemetry, screen, running = null) {
      engine(running, screen === 'flying' ? 1 : screen === 'spotter' || screen === 'next' ? 0.6 : 0);
      if (screen === 'flying') flying(telemetry);
      else if (screen === 'impact') deadChannel();
      else if (screen === 'spotter') farAway(1);
      else if (screen === 'next') farAway(0.6);
      else silent();
      if (screen === 'held') mix.settle = 0.002;
      return mix;
    },
  };
}

/* A rifle at `distance` metres firing at the listener. The bullet outruns
 * its own bang: a dry crack first, then the thump from the muzzle. */
export function shotTiming(distance) {
  const d = clamp(num(distance, 60), 1, 1500);
  return {
    crack: d / 800,
    thump: d / SOUND_SPEED,
    gain: 1 / (1 + d / 45),
    /* Air eats the top end. */
    hz: clamp(120000 / (d + 20), 350, 5200),
  };
}

/* How late the bang reaches the drone that watched it happen. */
export function thumpDelay(distance) {
  return clamp(num(distance, 330), 0, 1200) / SOUND_SPEED;
}

/* 1 right beside it, 0 from 120 metres on: how much of the bang is more than
 * a thump. */
export function thumpNear(distance) {
  return clamp(1 - num(distance, 330) / 120, 0, 1);
}

/* Seconds between two ticks, near and far, and the metres that go with it. */
const TICK_FAST = 0.16;
const TICK_SLOW = 1.5;
const TICK_NEAR = 6;
const TICK_FAR = 300;
/* m/s towards or away from him that count as going somewhere. */
const TICK_SPEED = 1.2;

export function tickGap(metres) {
  const k = Math.log(clamp(metres, TICK_NEAR, TICK_FAR) / TICK_NEAR) / Math.log(TICK_FAR / TICK_NEAR);
  return TICK_FAST + (TICK_SLOW - TICK_FAST) * k;
}

export function createTicker() {
  let lastMetres = null;
  let lastTime = 0;
  let speed = 0;            // m/s of closing, smoothed
  let ticked = -Infinity;
  function reset() {
    lastMetres = null;
    speed = 0;
    ticked = -Infinity;
  }
  return {
    reset,
    update(metres, time) {
      if (!Number.isFinite(metres)) {
        reset();
        return null;
      }
      const dt = time - lastTime;
      const moved = lastMetres === null ? 0 : lastMetres - metres;
      /* Another man, another bird or a long pause: start over. */
      if (lastMetres === null || dt < 0 || dt > 0.5 || Math.abs(moved) > 15) speed = 0;
      else if (dt > 0) speed += (moved / dt - speed) * (1 - Math.exp(-dt / 0.35));
      lastMetres = metres;
      lastTime = time;
      if (Math.abs(speed) < TICK_SPEED) return null;
      const warmer = speed > 0;
      if (time - ticked < tickGap(metres) * (warmer ? 1 : 2)) return null;
      ticked = time;
      return warmer ? 'warmer' : 'colder';
    },
  };
}

/*
 * THE PHONE. A tune written for this game, in seven, for one bad speaker: it
 * keeps leaning on a tritone and never gets home. [semitones from A4,
 * eighths]. The network buzzes in the speaker before it rings; part of the
 * way through the call the signal goes, the note sticks, sags and stops.
 */
const TUNE = [
  [7, 2], [10, 1], [9, 2], [4, 2],
  [5, 3], [11, 2], [10, 2],
  [7, 1], [4, 1], [2, 2], [8, 3],
  [9, 2], [5, 1], [3, 2], [8, 2],
];
const EIGHTH = 0.19;
const RING_AT = 5.2;
const STICK_ON = 11;      // the note that never finishes
const STUTTERS = 13;

export function reportPlan() {
  const hz = (semitones) => 880 * 2 ** (semitones / 12);
  const notes = [];
  const gates = [];
  let t = RING_AT;
  for (let i = 0; i < STICK_ON; i += 1) {
    const [pitch, eighths] = TUNE[i];
    const span = eighths * EIGHTH;
    notes.push({ at: t, hold: span * 0.82, hz: hz(pitch), sag: 1 });
    t += span;
  }
  const breakAt = t - TUNE[STICK_ON - 1][1] * EIGHTH * 0.55;
  /* Dropouts come closer together, then the last note is chopped to bits. */
  for (const [back, length] of [[1.9, 0.05], [1.2, 0.09], [0.75, 0.06], [0.3, 0.12]]) {
    gates.push({ at: breakAt - back, off: length });
  }
  const last = hz(TUNE[STICK_ON - 1][0]);
  let gap = 0.03;
  let s = t;
  for (let i = 0; i < STUTTERS; i += 1) {
    const k = i / (STUTTERS - 1);
    notes.push({ at: s, hold: 0.034, hz: last * (1 - 0.13 * k * k), sag: 1 - 0.05 * k });
    s += 0.034 + gap;
    gap *= 1.17;
  }
  /* The handset answering the mast: short pulses, twice. */
  const buzz = [];
  for (const start of [RING_AT - 1.5, breakAt - 0.1]) {
    for (const [at, length] of [[0, 0.05], [0.1, 0.05], [0.2, 0.05], [0.42, 0.34]]) {
      buzz.push({ at: start + at, hold: length });
    }
  }
  return { buzz, notes, gates, start: RING_AT, breakAt, end: s };
}

/*
 * One turn of one shaft as partials. Three blades make 3, 6, 9... strong;
 * the rest is imbalance; 14, 28 and 42 are the seven pole pairs whining.
 * Phases are scattered so the wave is not one tall spike.
 */
export function motorPartials(count = 48) {
  const real = new Float32Array(count);
  const imag = new Float32Array(count);
  for (let n = 1; n < count; n += 1) {
    let level = 0.05 / Math.sqrt(n);
    if (n === 1) level = 0.1;
    if (n % 3 === 0) level = 1 / (n / 3) ** 1.15;
    if (n % 14 === 0) level += 0.17;
    const phase = n * n * 0.7;
    real[n] = level * Math.cos(phase);
    imag[n] = level * Math.sin(phase);
  }
  return { real, imag };
}

function curve(fn, n = 1025) {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) out[i] = fn((i / (n - 1)) * 2 - 1);
  return out;
}

/* The last thing in the chain. Straight up to 0.6, then bent, so nothing
 * can leave above CEILING. The browser clamps the input to +-1. */
export const CEILING = 0.89;
export function limitCurve() {
  const knee = 0.6;
  const room = CEILING - knee;
  return curve((x) => {
    const a = Math.abs(x);
    if (a <= knee) return x;
    const over = (a - knee) / room;
    return Math.sign(x) * (knee + room * Math.min(1, over - over * over * 0.25));
  });
}

/* Motor grit: soft until it is pushed. */
export function driveCurve() {
  return curve((x) => Math.tanh(1.8 * x) / Math.tanh(1.8));
}

/* An overloaded microphone: flat tops, and lopsided. */
export function clipCurve() {
  return curve((x) => clamp(x * 2.2, -0.86, 0.95));
}

/* White noise, -1..1, the same every time (xorshift32). */
function noiseSource(seed) {
  let s = (seed | 0) || 1;
  return () => {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    return (s >>> 0) / 2147483648 - 1;
  };
}

export function fillNoise(array, seed = 1) {
  const next = noiseSource(seed);
  for (let i = 0; i < array.length; i += 1) array[i] = next();
  return array;
}

/* Sparse ticks with short tails, for a link that is about to go. */
export function fillCrackle(array, perSecond, rate, seed = 1) {
  const next = noiseSource(seed);
  const chance = perSecond / rate;
  let level = 0;
  for (let i = 0; i < array.length; i += 1) {
    if ((next() + 1) / 2 < chance) level = 0.3 + 0.35 * (next() + 1);
    array[i] = level * next();
    level *= 0.985;
  }
  return array;
}
