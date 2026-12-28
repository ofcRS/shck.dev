/*
 * audio.js: everything the player hears, synthesised with WebAudio. No
 * files, no speech.
 *
 *   createAudio() -> {
 *     unlock(),                            // from any key or click; call it on every one
 *     update(telemetry, people, screen, engine),   // every rendered frame, in every
 *                                          // screen. engine: the nearest one that
 *                                          // runs, { type, speed, distance }, or null
 *     play(name, opts),
 *     near(metres),                        // every frame while flying: how far
 *                                          // he is, for the ticks; null for none
 *     setMuted(on), muted,
 *   }
 *
 * play names:
 *   'arm'           the bird is ready: one short dull beep
 *   'blast'         the warhead, as its own microphone hears it; { after }
 *                   seconds from now, and until then nothing at all
 *   'spotterBlast'  the same thing from the second drone; { distance } metres
 *                   sets how late it arrives (default 330), and how much of
 *                   it does when it hangs near
 *   'fuel'          what was in a wreck's tank, a moment after the hit;
 *                   { distance } as above
 *   'thing'         one of the things of src/render/props.js; { notes, after }:
 *                   notes [{ at, type, hz, to, attack, decay, peak, glide, q }],
 *                   each a tone, or a hiss where type is that of a filter
 *                   ('lowpass', 'bandpass', 'highpass'); at seconds after `after`.
 *                   type 'squeal' is the neck of a balloon that has been let go:
 *                   { seconds, hz, to, flap, peak }: the note goes from hz to `to`
 *                   and wobbles, and the rubber flaps at `flap` times a second
 *   'shot'          a rifle; { distance } metres, or { id } to measure from
 *                   that person to the drone, so a people event can be passed
 *                   as it is
 *   'droneHit'      a bullet in the frame
 *   'surrender', 'notice'   small sounds for the display
 *   'lock'          the machine can see him: two soft notes, once, when the
 *                   brackets close
 *   'warmer', 'colder'   one tick of the search; near() plays them by itself
 *   'cleared'       a sortie is done: pleased, briefly
 *   'report'        the phone and the drone under the result screen. The
 *                   'result' screen starts it by itself if nobody asked; it
 *                   ends when the screen moves on.
 *
 * `screen` is the screen name from main.js, or 'held' while the last picture
 * of a hit stands still: silence, but for the blast. 'flying', 'impact', 'spotter',
 * 'next' and 'result' sound; 'paused' and 'calibrate' freeze the sound where
 * it is, delayed shots and the tune included; the rest are silent. A hidden
 * tab freezes too: it gets no frames, so nobody would call update.
 *
 * Nothing exists before unlock(), and without WebAudio every call does
 * nothing. src/audio/sound.js decides the numbers; createSoundGraph(ctx) is
 * exported so that an OfflineAudioContext can render and measure it.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import {
  createMixer, createTicker, shotTiming, thumpDelay, thumpNear, reportPlan, motorPartials,
  limitCurve, driveCurve, clipCurve, fillNoise, fillCrackle,
} from './sound.js';

const CHANGE = 0.004;          // relative change worth telling the audio thread about
const FADE = 0.012;            // master fade, time constant
const FREEZE_AFTER_MS = 120;   // let the fade finish, then stop the clock
const BLAST_LENGTH = 0.19;     // then the microphone is gone
const WAKE_MS = 500;           // how long a sound may wait for the context to start
const MAX_VOICES = 64;
const NO_OPTIONS = Object.freeze({});

/* ------------------------------------------------------------------ */
/* The graph: the loops, the one-shots and the output chain.           */
/* ------------------------------------------------------------------ */

export function createSoundGraph(ctx, destination = ctx.destination) {
  let voices = 0;
  let shotCount = 0;
  let report = null;

  /* --- small builders --- */

  function gainNode(value, out) {
    const node = ctx.createGain();
    node.gain.value = value;
    if (out) node.connect(out);
    return node;
  }

  function filterNode(type, hz, q, out) {
    const node = ctx.createBiquadFilter();
    node.type = type;
    node.frequency.value = hz;
    node.Q.value = q;
    if (out) node.connect(out);
    return node;
  }

  function shaperNode(curve, oversample, out) {
    const node = ctx.createWaveShaper();
    node.curve = curve;
    node.oversample = oversample;
    if (out) node.connect(out);
    return node;
  }

  function buffer(seconds, fill) {
    const data = ctx.createBuffer(1, Math.ceil(seconds * ctx.sampleRate), ctx.sampleRate);
    fill(data.getChannelData(0));
    return data;
  }

  function loop(data, out) {
    const node = ctx.createBufferSource();
    node.buffer = data;
    node.loop = true;
    node.connect(out);
    node.start();
    return node;
  }

  function oscillator(type, hz, out) {
    const node = ctx.createOscillator();
    if (typeof type === 'string') node.type = type;
    else node.setPeriodicWave(type);
    node.frequency.value = hz;
    node.connect(out);
    return node;
  }

  /* --- output: master fade, limiter, hard ceiling --- */

  const ceiling = shaperNode(limitCurve(), 'none', destination);
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -9;
  limiter.knee.value = 4;
  limiter.ratio.value = 16;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.14;
  /* The compressor adds its own make-up gain, (1 / gain at full scale) to
   * the power 0.6: about 5 dB here. Taken off again before it. */
  limiter.connect(ceiling);
  const master = gainNode(0, limiter);

  /* --- the drone's own microphone: motors, air, and the radio link --- */

  const world = gainNode(1, master);
  const white = buffer(3.1, (a) => fillNoise(a, 7));
  const crackle = buffer(2.7, (a) => fillCrackle(a, 45, ctx.sampleRate, 11));

  const mic = filterNode('highpass', 70, 0.7, world);
  const motorGain = gainNode(0, mic);
  const motorTone = filterNode('lowpass', 1500, 0.6, motorGain);
  const motorClip = shaperNode(driveCurve(), '2x', motorTone);
  const motorDrive = gainNode(1, motorClip);
  const motorSum = gainNode(0.27, motorDrive);
  const partials = motorPartials();
  const motorWave = ctx.createPeriodicWave(partials.real, partials.imag);
  const motors = [0, 1, 2, 3].map(() => oscillator(motorWave, 42, motorSum));

  /* Each motor hunts a little round its speed, and all of them shudder
   * together when the air is bad. */
  [0.83, 1.37, 1.91, 2.63].forEach((hz, i) => {
    const wander = gainNode(7);
    wander.connect(motors[i].detune);
    oscillator('sine', hz, wander).start();
  });
  const flutterPitch = gainNode(0);
  motors.forEach((m, i) => { if (i % 2 === 0) flutterPitch.connect(m.detune); });
  const flutterLevel = gainNode(0, motorSum.gain);
  const shudder = gainNode(1);
  shudder.connect(flutterPitch);
  shudder.connect(flutterLevel);
  oscillator('sine', 17.3, shudder).start();
  oscillator('triangle', 11.9, shudder).start();

  /* Propeller noise, chopped by the blades: the motor sum drives the gain. */
  const propGain = gainNode(0, mic);
  const chop = gainNode(0.6, propGain);
  const propBand = filterNode('bandpass', 900, 0.8, chop);
  const chopDepth = gainNode(1.1, chop.gain);
  motorSum.connect(chopDepth);

  const windGain = gainNode(0, mic);
  const windBand = filterNode('bandpass', 300, 0.8, windGain);
  const rumbleGain = gainNode(0, mic);
  const rumbleSwell = gainNode(0.65, rumbleGain);
  const rumbleBand = filterNode('lowpass', 150, 0.5, rumbleSwell);
  const swellDepth = gainNode(0.3, rumbleSwell.gain);
  oscillator('sine', 0.71, swellDepth).start();
  oscillator('sine', 2.3, swellDepth).start();

  const hissGain = gainNode(0, world);
  const hissTop = filterNode('lowpass', 7000, 0.5, hissGain);
  const hissBand = filterNode('highpass', 700, 0.5, hissTop);
  const buzzGain = gainNode(0, world);
  const buzzBand = filterNode('highpass', 240, 0.7, buzzGain);
  oscillator('sawtooth', 50, buzzBand).start();
  const crackleGain = gainNode(0, world);
  loop(crackle, crackleGain);

  /* Somebody else's engine: two notes an octave apart, and its rattle, which
   * is noise let through by the lower one. */
  const engineGain = gainNode(0, world);
  const engineTone = filterNode('lowpass', 300, 0.8, engineGain);
  const engineNote = oscillator('sawtooth', 30, engineTone);
  const engineHalf = oscillator('square', 15, gainNode(0.5, engineTone));
  const rattle = gainNode(0.25, engineTone);
  const rattleDepth = gainNode(0.5, rattle.gain);
  engineHalf.connect(rattleDepth);
  const rattleBand = filterNode('bandpass', 420, 0.7, rattle);
  engineNote.start();
  engineHalf.start();

  const noise = loop(white, propBand);
  noise.connect(rattleBand);
  noise.connect(windBand);
  noise.connect(rumbleBand);
  noise.connect(hissBand);
  motors.forEach((m) => m.start());

  /* What follows the mix: [field, parameter, scale]. Written flat, with the
   * last value sent beside it, so a frame costs a loop and no objects. */
  const controls = [
    ['motor0', motors[0].frequency, 1], ['motor1', motors[1].frequency, 1],
    ['motor2', motors[2].frequency, 1], ['motor3', motors[3].frequency, 1],
    ['motorGain', motorGain.gain, 1], ['drive', motorDrive.gain, 1],
    ['tone', motorTone.frequency, 1],
    ['flutter', flutterPitch.gain, 22], ['flutter', flutterLevel.gain, 0.05],
    ['propGain', propGain.gain, 1], ['propHz', propBand.frequency, 1],
    ['windGain', windGain.gain, 1], ['windHz', windBand.frequency, 1],
    ['rumbleGain', rumbleGain.gain, 1],
    ['hissGain', hissGain.gain, 1], ['buzzGain', buzzGain.gain, 1],
    ['crackleGain', crackleGain.gain, 1],
    ['engineHz', engineNote.frequency, 1], ['engineHz', engineHalf.frequency, 0.5],
    ['engineGain', engineGain.gain, 1], ['engineTone', engineTone.frequency, 1],
  ];
  const fields = controls.map((c) => c[0]);
  const params = controls.map((c) => c[1]);
  const scales = Float64Array.from(controls, (c) => c[2]);
  const sent = new Float64Array(controls.length);

  function set(mix, when) {
    for (let i = 0; i < params.length; i += 1) {
      const value = mix[fields[i]] * scales[i];
      const change = Math.abs(value - sent[i]);
      if (change === 0 || (value !== 0 && change < CHANGE * Math.abs(sent[i]))) continue;
      sent[i] = value;
      params[i].setTargetAtTime(value, when, mix.settle);
    }
  }

  /* --- one-shots: every one rises from zero and is cut only when silent --- */

  function envelope(at, attack, peak, decay, out) {
    const node = gainNode(0, out);
    node.gain.setValueAtTime(0, at);
    node.gain.linearRampToValueAtTime(peak, at + attack);
    node.gain.setTargetAtTime(0, at + attack, decay);
    return node;
  }

  /* Run a source for the length of its envelope and let go of the chain. */
  function voice(source, at, end, last, offset, counts = 1) {
    voices += counts;
    if (offset === undefined) source.start(at);
    else source.start(at, offset);
    source.stop(end);
    source.onended = () => {
      voices -= counts;
      source.disconnect();
      last.disconnect();
    };
  }

  function hiss(at, { attack = 0.001, decay, peak, type, hz, to, q = 0.7, counts }, out) {
    const env = envelope(at, attack, peak, decay, out);
    const filter = filterNode(type, hz, q, env);
    if (to) {
      filter.frequency.setValueAtTime(hz, at);
      filter.frequency.exponentialRampToValueAtTime(to, at + attack + decay * 3);
    }
    const source = ctx.createBufferSource();
    source.buffer = white;
    source.loop = true;
    source.connect(filter);
    shotCount += 1;
    voice(source, at, at + attack + decay * 9, env, (shotCount * 0.377) % 3, counts);
  }

  function tone(at, { type = 'sine', attack = 0.002, decay, peak, hz, to, glide = decay * 2, counts }, out) {
    const env = envelope(at, attack, peak, decay, out);
    const source = oscillator(type, hz, env);
    if (to) {
      source.frequency.setValueAtTime(hz, at);
      source.frequency.exponentialRampToValueAtTime(to, at + glide);
    }
    voice(source, at, at + attack + decay * 9, env, undefined, counts);
  }

  /* Air that leaves by a rubber neck: a reedy note that cannot hold its pitch, and
   * the two lips of it clapping together, slower the less there is behind them. */
  function squeal(at, { seconds, hz, to, flap = 38, peak = 0.12, counts }, out) {
    const end = at + seconds;
    const body = gainNode(0, out);
    body.gain.setValueAtTime(0, at);
    body.gain.linearRampToValueAtTime(peak, at + 0.03);
    body.gain.setValueAtTime(peak, at + seconds * 0.7);
    body.gain.linearRampToValueAtTime(0, end);
    /* The clapping opens and shuts everything else. */
    const lips = gainNode(0.5, body);
    const throat = filterNode('bandpass', hz * 2.2, 1.1, lips);
    throat.frequency.setValueAtTime(hz * 2.2, at);
    throat.frequency.exponentialRampToValueAtTime(to * 2, end);
    const reed = oscillator('sawtooth', hz, throat);
    reed.frequency.setValueAtTime(hz, at);
    /* Up while it is tight, and down when it is not. */
    reed.frequency.exponentialRampToValueAtTime(hz * 1.7, at + seconds * 0.45);
    reed.frequency.exponentialRampToValueAtTime(to, end);
    const wobble = gainNode(hz * 0.13);
    wobble.connect(reed.frequency);
    const sway = oscillator('sine', 6.3, wobble);
    sway.frequency.setValueAtTime(5, at);
    sway.frequency.linearRampToValueAtTime(13, end);
    const claps = gainNode(0.5);
    claps.connect(lips.gain);
    const clap = oscillator('square', flap, claps);
    clap.frequency.setValueAtTime(flap * 1.6, at);
    clap.frequency.exponentialRampToValueAtTime(flap * 0.38, end);
    const wind = ctx.createBufferSource();
    wind.buffer = white;
    wind.loop = true;
    wind.connect(gainNode(0.5, throat));
    for (const source of [sway, clap]) {
      source.start(at);
      source.stop(end + 0.05);
    }
    voice(wind, at, end + 0.05, throat, 0.7, counts);
    voice(reed, at, end + 0.05, body, undefined, counts);
  }

  /* A held beep with soft corners. */
  function beep(at, hold, hz, peak, out, type = 'triangle') {
    const env = gainNode(0, out);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(peak, at + 0.004);
    env.gain.setValueAtTime(peak, at + Math.max(0.005, hold - 0.006));
    env.gain.linearRampToValueAtTime(0, at + Math.max(0.011, hold));
    const source = oscillator(type, hz, env);
    voice(source, at, at + hold + 0.02, env);
    return source;
  }

  const beeper = filterNode('lowpass', 1300, 0.7, master);
  const blastGate = gainNode(0, master);
  const blastTone = filterNode('lowpass', 7000, 0.5, blastGate);
  const blastClip = shaperNode(clipCurve(), 'none', blastTone);

  const sounds = {
    arm(at) {
      beep(at, 0.11, 587, 0.2, beeper);
    },

    notice(at) {
      beep(at, 0.045, 1040, 0.17, beeper);
    },

    /* Two sines a fifth apart, the second leaning on the first. Soft: it
     * comes every time somebody walks into the frame. */
    lock(at) {
      tone(at, { attack: 0.008, decay: 0.05, peak: 0.1, hz: 740 }, master);
      tone(at + 0.085, { attack: 0.01, decay: 0.12, peak: 0.12, hz: 1109 }, master);
    },

    /* A fingernail on a tin, and on a fuller tin. */
    warmer(at) {
      tone(at, { type: 'triangle', attack: 0.001, decay: 0.009, peak: 0.075, hz: 1480 }, master);
    },
    colder(at) {
      tone(at, { type: 'triangle', attack: 0.001, decay: 0.016, peak: 0.07, hz: 520 }, master);
    },

    /* The till has opened. The last note is not quite where it belongs. */
    cleared(at) {
      [[0, 523, 0.06], [0.1, 659, 0.06], [0.2, 784, 0.07], [0.34, 1035, 0.24]].forEach(([after, hz, decay]) => {
        tone(at + after, { type: 'triangle', attack: 0.004, decay, peak: 0.12, hz }, beeper);
      });
    },

    /* A service desk bell, one step flat. */
    surrender(at) {
      tone(at, { type: 'triangle', attack: 0.004, decay: 0.16, peak: 0.15, hz: 659 }, beeper);
      tone(at + 0.24, { type: 'triangle', attack: 0.004, decay: 0.26, peak: 0.15, hz: 604 }, beeper);
    },

    /* Everything the microphone can do, all at once, then no microphone.
     * The bird's own sound stops under it; what comes back is the mix for
     * the next screen, which is static. */
    blast(now, { after = 0 }) {
      const at = now + after;
      const cut = at + BLAST_LENGTH;
      world.gain.setTargetAtTime(0, now, 0.001);
      world.gain.setTargetAtTime(1, cut, 0.001);
      blastGate.gain.setValueAtTime(0, at);
      blastGate.gain.linearRampToValueAtTime(0.75, at + 0.0015);
      blastGate.gain.setValueAtTime(0.75, cut - 0.003);
      blastGate.gain.linearRampToValueAtTime(0, cut);
      blastTone.frequency.setValueAtTime(8000, at);
      blastTone.frequency.setTargetAtTime(700, at + 0.03, 0.045);
      hiss(at, { attack: 0.0008, decay: 0.11, peak: 1.6, type: 'lowpass', hz: 6000 }, blastClip);
      tone(at, { attack: 0.001, decay: 0.12, peak: 1.5, hz: 165, to: 36, glide: 0.16 }, blastClip);
    },

    /* One thump, late, and the end of the matter. */
    spotterBlast(at, opts) {
      const t = at + thumpDelay(opts.distance);
      const near = thumpNear(opts.distance);
      tone(t, { attack: 0.012 - 0.009 * near, decay: 0.11 + 0.05 * near, peak: 0.15 + 0.35 * near, hz: 138, to: 52, glide: 0.25 }, master);
      hiss(t, { attack: 0.009 - 0.007 * near, decay: 0.09, peak: 0.42 + 0.4 * near, type: 'lowpass', hz: 420 + 1500 * near, to: 130 }, master);
      hiss(t + 0.03, { attack: 0.08, decay: 0.3, peak: 0.05, type: 'lowpass', hz: 230 }, master);
    },

    /* No crack: a cough, and then a long breath out. */
    fuel(at, opts) {
      const t = at + Math.min(0.12, thumpDelay(opts.distance));
      const near = thumpNear(opts.distance);
      tone(t, { attack: 0.02, decay: 0.2, peak: 0.2 + 0.25 * near, hz: 92, to: 38, glide: 0.4 }, master);
      hiss(t, { attack: 0.03, decay: 0.26, peak: 0.3 + 0.3 * near, type: 'lowpass', hz: 700 + 900 * near, to: 140 }, master);
      hiss(t + 0.08, { attack: 0.15, decay: 0.55, peak: 0.09, type: 'lowpass', hz: 420 }, master);
    },

    /* clatter.js has counted them, and most of them are for later: they must
     * not keep a shot from being heard. */
    thing(at, { notes = [], after = 0 }) {
      for (const { at: late = 0, ...note } of notes) (note.type === 'squeal' ? squeal : note.type?.endsWith('pass') ? hiss : tone)(at + after + late, { ...note, counts: 0 }, master);
    },

    shot(at, opts) {
      const s = shotTiming(opts.distance);
      const g = s.gain;
      hiss(at + s.crack, { attack: 0.0006, decay: 0.007, peak: 0.95 * g, type: 'highpass', hz: 1900 }, master);
      hiss(at + s.crack + 0.004, { attack: 0.002, decay: 0.02, peak: 0.16 * g, type: 'bandpass', hz: 3100, q: 1.5 }, master);
      hiss(at + s.thump, { attack: 0.0015, decay: 0.036, peak: 0.85 * g, type: 'lowpass', hz: s.hz, to: Math.max(180, s.hz * 0.25) }, master);
      tone(at + s.thump, { attack: 0.002, decay: 0.03, peak: 0.42 * g, hz: 185, to: 72 }, master);
      hiss(at + s.thump + 0.05, { attack: 0.05, decay: 0.17, peak: 0.07 * g, type: 'lowpass', hz: 520 }, master);
    },

    /* Hard plastic, a bright tick of metal, and a motor out of step. */
    droneHit(at) {
      hiss(at, { attack: 0.0006, decay: 0.012, peak: 0.6, type: 'highpass', hz: 1400 }, master);
      tone(at, { attack: 0.001, decay: 0.02, peak: 0.35, hz: 310, to: 120 }, master);
      tone(at, { type: 'triangle', attack: 0.001, decay: 0.045, peak: 0.13, hz: 1730 }, master);
      tone(at, { type: 'triangle', attack: 0.001, decay: 0.03, peak: 0.1, hz: 2790 }, master);
      tone(at + 0.02, { type: 'sawtooth', attack: 0.008, decay: 0.07, peak: 0.13, hz: 1250, to: 290, glide: 0.2 }, beeper);
    },
  };

  /* --- the report --- */

  function startReport(at) {
    if (report) return;
    const bus = gainNode(1, master);
    const sources = [];

    /* Two low notes a hair apart and a third that does not belong, slowly
     * drifting. Small speakers only pass the rough part above 100 Hz. */
    const low = gainNode(0, bus);
    low.gain.setValueAtTime(0, at);
    low.gain.linearRampToValueAtTime(0.0075, at + 5);
    const lowTone = filterNode('lowpass', 210, 0.6, low);
    const drift = gainNode(9);
    for (const [type, hz] of [['sawtooth', 54.6], ['sawtooth', 55.25], ['triangle', 77.4], ['triangle', 109.1]]) {
      const osc = oscillator(type, hz, lowTone);
      drift.connect(osc.detune);
      sources.push(osc);
    }
    sources.push(oscillator('sine', 0.07, drift));

    /* The phone: one small speaker, in a pocket, somewhere. */
    const plan = reportPlan();
    const speaker = filterNode('highpass', 750, 0.9, bus);
    const cone = filterNode('peaking', 1900, 2.2, speaker);
    cone.gain.value = 7;
    const cloth = filterNode('lowpass', 3300, 0.8, cone);
    const signal = gainNode(1, cloth);
    for (const gate of plan.gates) {
      const t = at + gate.at;
      signal.gain.setTargetAtTime(0, t, 0.0015);
      signal.gain.setTargetAtTime(1, t + gate.off, 0.0015);
    }
    for (const note of plan.notes) {
      const t = at + note.at;
      const osc = beep(t, note.hold, note.hz, 0.016, signal, 'square');
      if (note.sag !== 1) {
        osc.frequency.setValueAtTime(note.hz, t);
        osc.frequency.linearRampToValueAtTime(note.hz * note.sag, t + note.hold);
      }
      sources.push(osc);
    }
    for (const pulse of plan.buzz) sources.push(beep(at + pulse.at, pulse.hold, 217, 0.011, cone, 'sawtooth'));

    for (let i = 0; i < 5; i += 1) sources[i].start(at);
    report = { bus, sources };
  }

  function stopReport(at) {
    if (!report) return;
    const { bus, sources } = report;
    report = null;
    bus.gain.setTargetAtTime(0, at, 0.05);
    for (const source of sources) source.stop(at + 0.5);
    /* The low notes are the last to go; they take the bus with them. */
    sources[0].onended = () => bus.disconnect();
  }

  return {
    set,
    startReport,
    stopReport,
    level(on, when) {
      master.gain.setTargetAtTime(on ? 0.62 : 0, when, FADE);
    },
    play(name, when, opts = NO_OPTIONS) {
      if (name === 'report') startReport(when);
      else if (Object.hasOwn(sounds, name) && voices < MAX_VOICES) sounds[name](when, opts);
    },
    get voices() { return voices; },
  };
}

/* ------------------------------------------------------------------ */
/* The player's side: the context, and what the current screen allows. */
/* ------------------------------------------------------------------ */

const FROZEN = new Set(['paused', 'calibrate']);

const ignore = () => {};

/* Opening the loudspeaker can take a browser from a tenth of a second to a
 * whole one, and this runs in the key press that starts a flight. Where the
 * browser can, the context is made without one, which takes no time, and gets
 * it afterwards, while the picture goes on. */
function openContext() {
  const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!Context) return null;
  const later = 'setSinkId' in Context.prototype;
  const ctx = new Context({ latencyHint: 'interactive', ...(later ? { sinkId: { type: 'none' } } : {}) });
  if (later) ctx.setSinkId('').catch(ignore);
  return ctx;
}

/* The two arguments are for tests. */
export function createAudio(makeContext = openContext, makeGraph = createSoundGraph) {
  const mixer = createMixer();
  const ticker = createTicker();
  const listener = { x: 0, y: 0, z: 0 };
  let ctx = null;
  let graph = null;
  let broken = false;
  let muted = false;
  let screen = 'loading';
  let people = null;
  let hidden = Boolean(globalThis.document?.hidden);
  let freezeTimer = null;
  let askedAt = -Infinity;
  let suspending = false;   // asked to stop, but ctx.state may not say so yet

  const frozen = () => hidden || FROZEN.has(screen);

  /* The browser may refuse to run before a real key press; the next unlock
   * asks again. */
  function run() {
    if (ctx.state === 'running' && !suspending) return;
    suspending = false;
    askedAt = performance.now();
    Promise.resolve(ctx.resume()).catch(ignore);
  }

  /* A call has been taken, and Safari says 'interrupted' until it is over; then
   * it is up to the page to go on. */
  let was = '';
  function awake() {
    const again = was === 'interrupted' && ctx.state === 'suspended';
    was = ctx.state;
    if (again && !frozen()) run();
  }

  /* Bring the context in line with the screen, the tab and the mute. */
  function settle() {
    if (!ctx) return;
    clearTimeout(freezeTimer);
    freezeTimer = null;
    graph.level(!muted && !frozen(), ctx.currentTime);
    if (!frozen()) {
      run();
    } else {
      freezeTimer = setTimeout(() => {
        freezeTimer = null;
        if (ctx.state !== 'running') return;
        suspending = true;
        Promise.resolve(ctx.suspend()).catch(ignore);
      }, FREEZE_AFTER_MS);
    }
  }

  globalThis.document?.addEventListener?.('visibilitychange', () => {
    hidden = document.hidden;
    settle();
  });

  function distanceTo(id) {
    if (!people) return undefined;
    for (let i = 0; i < people.length; i += 1) {
      const p = people[i];
      if (p.id === id) return Math.hypot(p.x - listener.x, p.y - listener.y, p.z - listener.z);
    }
    return undefined;
  }

  return {
    unlock() {
      if (broken) return;
      if (!ctx) {
        try {
          ctx = makeContext();
          graph = ctx && makeGraph(ctx);
          if (ctx) ctx.onstatechange = awake;
        } catch {
          ctx = null;
        }
        if (!ctx) {
          broken = true;
          return;
        }
        settle();
        if (screen === 'result') graph.startReport(ctx.currentTime);
      } else if (!frozen()) {
        run();
      }
    },

    /* `peopleNow` is createPeople's object or its list. */
    update(telemetry, peopleNow, screenNow, engine = null) {
      people = peopleNow ? peopleNow.list ?? peopleNow : null;
      const pos = telemetry && telemetry.pos;
      if (pos) {
        listener.x = pos.x;
        listener.y = pos.y;
        listener.z = pos.z;
      }
      if (screenNow !== screen) {
        const wasFrozen = frozen();
        const before = screen;
        screen = screenNow;
        if (wasFrozen !== frozen()) settle();
        if (graph && screen === 'result') graph.startReport(ctx.currentTime);
        else if (graph && before === 'result') graph.stopReport(ctx.currentTime);
      }
      if (!graph || frozen() || ctx.state !== 'running') return;
      graph.set(mixer.update(telemetry, screen, engine), ctx.currentTime);
    },

    play(name, opts = NO_OPTIONS) {
      if (!graph || frozen()) return;
      /* A context that never woke must not save everything up for later. */
      if (ctx.state !== 'running' && performance.now() - askedAt > WAKE_MS) return;
      let use = opts;
      if (name === 'shot' && opts.distance === undefined && opts.id !== undefined) {
        use = { distance: distanceTo(opts.id) };
      }
      graph.play(name, ctx.currentTime, use);
    },

    near(metres) {
      if (!graph || frozen() || screen !== 'flying' || ctx.state !== 'running') {
        ticker.reset();
        return;
      }
      const tick = ticker.update(metres, ctx.currentTime);
      if (tick) graph.play(tick, ctx.currentTime, NO_OPTIONS);
    },

    setMuted(on) {
      if (muted === Boolean(on)) return;
      muted = Boolean(on);
      if (graph) graph.level(!muted && !frozen(), ctx.currentTime);
    },
    get muted() { return muted; },
  };
}
