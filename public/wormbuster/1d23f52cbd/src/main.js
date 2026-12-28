/*
 * main.js: boot, the game loop and the screen state machine. It wires the
 * modules together and holds no game rules of its own:
 *
 *   mission/ladder     LEVELS, createProgress()    which sortie, how hard
 *   mission/deck       createDeck()    what has been read already, so that it is not said twice
 *   world/terrain      generateTerrain(seed)       map data
 *   targets/hunt       placeHunt(terrain, seed)    who is out there
 *   targets/people     createPeople(...)           the men, alive
 *   mission/mission    createMission(...)          briefing..result
 *   mission/guide      createGuide(...)            how much is given away
 *   input/input        createInput()               the sticks
 *   input/touch        createTouch()               two thumbs on glass, seen and drawn by ui/touchsticks
 *   input/switches     createSwitches(...)         everything else on the radio
 *   sim/flight         createFlight(sim)           1 kHz physics, contacts
 *   render/*           meshes, effects, cameras, video look
 *   audio/audio        createAudio()               everything heard
 *   ui/*               display and paper
 *
 * TIME. Physics steps are exactly 1 ms, taken from an accumulator; the
 * frame time only decides HOW MANY steps run, never their size. The camera
 * is drawn between the two latest states. While the picture is static the
 * world stands still, and so it does while the spotter's view shows the hit
 * from a moment before (render/replay); from the blast on, and while the next
 * bird waits, the world goes on without one.
 *
 * THE LAST PICTURE. A bird that has hit somebody or something does not go to
 * static at once: the picture stands still, there is nothing to hear for
 * HIT_STOP seconds, and then the bang. Where a man near the lens was killed or
 * hurt by it (huntScene.deathFrame) it is the last one in which he was a man that
 * is held, DEATH_FRAME seconds, and kept for his file (ui/still); of what
 * else it did something to, the last one in which that was whole, LAST_OF_IT. The screen is
 * 'impact' already, and no time passes, not for the mission either.
 *
 * PACE. In quick pace a bird starts in the air: the one for the sortie hangs
 * there behind the start screen already, and the next follows the spotter's
 * view by itself. In real pace every bird is parked at the launch point and
 * a slip of paper comes between two. The mission knows which; here the one
 * rule is that whenever it says 'flying' with a bird this file has not put
 * out yet, that bird is put where mission.launch says. In the first two
 * sorties (level.waits) it then hangs there, and the world with it, until the
 * player touches a control: reading costs nothing. So does looking for the sticks
 * on a phone: after a pause it goes on when a thumb lands.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { createSim } from './sim/sim.js';
import { createFlight, makeTelemetry } from './sim/flight.js';
import { linkQuality } from './sim/link.js';
import { levelTilt } from './sim/attitude.js';
import { buildDiff } from './config/rates.js';
import { CAMERA_TILT_DEG } from './config/flight.js';
import { createInput } from './input/input.js';
import { FLIGHT_KEYS } from './input/keyboard.js';
import { createTouch } from './input/touch.js';
import { createSwitches } from './input/switches.js';
import { generateTerrain } from './world/terrain.js';
import { placeHunt } from './targets/hunt.js';
import { createPeople } from './targets/people.js';
import { createMission } from './mission/mission.js';
import { LEVELS, SPECIALS, levelById, openLevel, createProgress } from './mission/ladder.js';
import { createDeck } from './mission/deck.js';
import { createProps, rollSeconds } from './targets/props.js';
import { createGuide, listTargets } from './mission/guide.js';
import { createView } from './render/scene.js';
import { poseFpvCamera } from './render/camera.js';
import { createSpotterAim } from './render/spottercam.js';
import { terrainMeshSteps } from './render/terrainmesh.js';
import { createEconomy } from './render/economy.js';
import { createHuntScene } from './render/huntscene.js';
import { PROP_LOOKS, touches } from './render/props.js';
import { clatter } from './audio/clatter.js';
import { loadModels, FIRST_MODELS } from './render/models.js';
import { createProjector } from './render/project.js';
import { createThermal } from './render/thermal.js';
import { createVideoLook } from './render/videolook.js';
import { createPicture } from './render/picture.js';
import { pictureRect } from './render/lens.js';
import { createAudio } from './audio/audio.js';
import { createOsd } from './ui/osd.js';
import { createNotices } from './ui/notices.js';
import { createVoice } from './ui/voice.js';
import { createLanguageMenu } from './ui/flags.js';
import { createPauseMenu } from './ui/pause.js';
import { createSettings, nextOf, FLIGHTS } from './ui/settings.js';
import { createGuideLayer } from './ui/guide.js';
import { createCoach, approachOf } from './ui/coach.js';
import { shoutLowAt, ON_GLASS } from './ui/osdformat.js';
import { createPhone, onGlass } from './ui/phone.js';
import { createTouchSticks } from './ui/touchsticks.js';
import { createCalibrateScreen, createSticksLine } from './ui/calibrate.js';
import { createStart } from './ui/start.js';
import { createSwitchSheet, createSwitchLine, handsCaps } from './ui/switches.js';
import { createNextBird } from './ui/nextbird.js';
import { createResult } from './ui/result.js';
import { createStills } from './ui/still.js';
import { say } from './i18n/index.js';

const WASM_URL = new URL('../vendor/webfpv/sim.wasm', import.meta.url);
const DIFF_URL = new URL('../vendor/webfpv/betaflight-default.diff', import.meta.url);

/* A frame longer than this is treated as this long: after a stall the game
 * slows down for a moment instead of running hundreds of steps at once. */
const MAX_FRAME_SECONDS = 0.1;
/* The second drone stands off with a better radio than the first had. */
const SPOTTER_LINK = 0.85;
/* It hangs this near while it shows the hit from a moment before, metres. */
const REPLAY_DISTANCE = 20;
/* And from here it hears what goes on afterwards. */
const SPOTTER_DISTANCE = 50;
/* A key already on its way down when the bird went off does not mean "get on
 * with it": the spotter's view cannot be skipped sooner than this, seconds. */
const SKIP_AFTER = 0.35;
/* A hit: nothing at all for so long, then the bang; and how long the last
 * picture of him is held altogether, by the pace of the sortie. Seconds. */
const HIT_STOP = 0.08;
/* A bird against something full of air. */
const BOING = Object.freeze([
  { type: 'sine', hz: 78, to: 210, attack: 0.008, decay: 0.16, peak: 0.32, glide: 0.3 },
  { at: 0.12, type: 'triangle', hz: 150, to: 320, attack: 0.01, decay: 0.09, peak: 0.1, glide: 0.2 },
  { type: 'lowpass', hz: 420, decay: 0.03, peak: 0.25 },
]);
/* What a phone does to the hand at a hit, milliseconds. */
const BUZZ = 90;
/* A bird this high, metres, has left the ground. */
const LIFTED = 0.4;
const DEATH_FRAME = Object.freeze({ quick: 0.6, real: 1 });
const LAST_OF_IT = 0.4;
/* Nor does a second Enter mean "and on": the report cannot be left by a key
 * sooner than this after it opens, nor the order that follows it. Seconds. A
 * switch waits as long: GO_AFTER in input/switches.js. */
const REPORT_AFTER = 0.6;
const ORDER_AFTER = 0.4;

/*
 * SCREENS. Exactly one is current.
 *   loading    fetching the module
 *   briefing, flying, impact, spotter, next, result
 *              the mission's own states, under the same names
 *   paused     over flying; Esc toggles
 *   calibrate  from the pause menu or an order; returns to it
 *   switches   from the pause menu or the order; returns to where it was opened
 */
/* Milliseconds of every frame that go into building the next sortie. */
const BUILD_MS = 12;
/* The world goes on in these. */
const LIVE = new Set(['flying', 'spotter', 'next']);
/* Any of these ends the spotter's view in quick pace, and the last picture of
 * him at both. */
const SKIP_KEYS = new Set([...FLIGHT_KEYS, 'Enter', 'Space']);
/* The mission is told of every frame in these. */
const TIMED = new Set(['flying', 'impact', 'spotter', 'next']);
/* A form lies over everything: not even the noise of the picture goes on. */
const FORMS = new Set(['paused', 'calibrate', 'switches']);

/* What a sortie being built says when it can only wait. */
const LATER = Symbol('later');

async function fetchOk(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url.pathname}: HTTP ${res.status}`);
  return res;
}

async function boot() {
  let screen = 'loading';
  /* First of all: it knows the language, also for saying that nothing works. */
  const settings = createSettings();
  const screensEl = document.getElementById('screens');
  const view = createView(document.getElementById('view'), { plain: onGlass() });
  const videoLook = createVideoLook(view.renderer);
  /* A phone draws what it can. */
  const economy = onGlass() ? createEconomy() : null;
  if (economy) videoLook.setCost(economy.now);
  const thermal = createThermal(view.scene);
  const osdEl = document.getElementById('osd');
  const osd = createOsd(osdEl);
  const guideLayer = createGuideLayer(osdEl);
  const coach = createCoach(osdEl);
  const project = createProjector(view.camera, guideLayer.toWindow);
  const audio = createAudio();
  /* The men and the operator: one of them at a time. */
  const voice = createVoice();
  const notices = createNotices(voice);
  const phone = createPhone(document.body, settings, { onLost: letGo });
  const touch = createTouch();
  const input = createInput({ touch, source: phone.glass ? 'touch' : 'keyboard' });
  const switches = createSwitches({ sticks: () => input.stickAxes });
  const spotterAim = createSpotterAim();
  const progress = createProgress();
  const stills = createStills();
  /* What this player has read already, in this visit and before. */
  const deck = createDeck();
  const onRead = (lines) => deck.show(lines);

  const [wasm, tune] = await Promise.all([
    fetchOk(WASM_URL).then((r) => r.arrayBuffer()),
    fetchOk(DIFF_URL).then((r) => r.text()),
    /* Before the first hunt is built. One that is missing is drawn from code. */
    loadModels(FIRST_MODELS),
  ]);
  /* The vehicles come while the first order is being read. */
  let vehiclesIn = false;
  const vehicles = loadModels().then(() => { vehiclesIn = true; });
  const sim = await createSim(wasm, buildDiff(tune));
  const flight = createFlight(sim);

  /* The sortie in hand: one of LEVELS, or an openLevel. */
  let level = null;
  let seed = 0;
  /* A hunt kind forced from the console, kept for the retry; else null. */
  let forcedKind = null;
  /* The pace this sortie was built for; the setting may have moved on. */
  let pace = 'quick';
  /* The number of the bird that has been put out, whether it flies yet or not. */
  let birdOut = 0;
  let guide = null;
  /* What the guide says this frame, and the locked or bracketed target's id. */
  let cue = null;
  /* What the report has to say about the way on; null until there is one. */
  let onward = null;
  let terrain = null;
  let hunt = null;
  let people = null;
  let props = null;
  let mission = null;
  let huntScene = null;
  let ground = null;
  /* The sortie being built while the last one is still in the picture, or null:
   * { level, kind, steps, launch }. See startSortie. */
  let build = null;
  /* The order lies on the table before its map is built, and there is nothing
   * worth showing behind it. */
  let blind = false;
  /* Unpaused game time, the part of it in which the world went on, both in
   * seconds, and the fraction of a step not yet run. */
  let gameTime = 0;
  let worldTime = 0;
  /* What the picture's noise and the words on it run on: they go on while a
   * bird waits for its first key and the world with it. */
  let pictureTime = 0;
  let spotterSince = 0;
  /* The picture that stands still: { age, seconds, him, long }, him being
   * deathFrame's until his picture has been taken; or null. */
  let last = null;
  /* When the screen last changed, page time, and what it was before. */
  let openedAt = 0;
  let cameFrom = 'loading';
  /* This bird hangs there until a control is touched; and whether one has
   * been, after which its flight mode is settled. */
  let waiting = false;
  let settled = false;
  /* The radio flew the last frame; it has gone since, and nobody has been told;
   * and that is why the game stops. */
  let radioFlew = false;
  let radioGone = false;
  let radioLost = false;
  /* The thumbs have been taken off the glass, and not by whoever they belong to. */
  let glassLost = false;
  /* The game goes on when one lands. */
  let untilThumb = false;
  let accumulatorMs = 0;
  let lastFrameMs = performance.now();
  /* The pause menu's picture settings change these two (settings.subscribe below). */
  let cameraTilt = (CAMERA_TILT_DEG * Math.PI) / 180;
  const telemetry = Object.assign(makeTelemetry(), {
    source: 'keyboard', device: '', calibrated: true, cameraTilt, lastContact: null,
    bird: 1, birds: 1, link: 1, picture: 'day', thermal: false, spotter: false, replaying: false, notice: null, shoutLow: false,
  });

  const touchSticks = createTouchSticks(document.getElementById('touch'), touch, {
    onAction(name) {
      coach.used(name);
      TAPPED[name][screen]?.();
    },
    onLost: letGo,
  });
  /* The player's settings (src/ui/settings.js): applied now and on every change. */
  settings.subscribe((s) => {
    cameraTilt = (s.cameraTiltDeg * Math.PI) / 180;
    videoLook.setEnabled(s.videoLook);
    videoLook.setLetterbox(s.letterbox);
    shapePicture();
    audio.setMuted(!s.sound);
    huntScene?.setLimbs(s.limbs);
    flight.setAngleMode(s.flight === 'angle');
    input.setGentle(s.flight === 'angle');
    guide?.setSetting(s.help);
    /* The order on the table is for the other pace now: draw it up again. */
    if (screen === 'briefing' && s.pace !== (build ?? { pace }).pace) startSortie(build?.level ?? level, { kind: build ? build.kind : forcedKind });
  });

  /* Whatever is drawn over the picture has to know its shape. */
  function shapePicture() {
    for (const layer of [osd, guideLayer, coach, touchSticks]) layer.setPicture(videoLook.picture);
  }

  const picture = createPicture({
    thermal, videoLook,
    onChange(name) {
      shapePicture();
      telemetry.picture = name;
      telemetry.thermal = name === 'thermal';
    },
  });

  /* The line about the radio's switches, once on every sheet that has it. */
  const switchLines = [];
  let switchesFrom = 'paused';
  function switchRows() {
    const line = createSwitchLine(switches, { onOpen: () => { switchesFrom = screen; setScreen('switches'); } });
    switchLines.push(line);
    return line.nodes;
  }

  /* And the one about sticks nobody has calibrated. */
  const sticksLines = [];
  let sticksFrom = 'paused';
  const calibrate = () => { sticksFrom = screen; setScreen('calibrate'); };
  function sticksLine() {
    const line = createSticksLine({ onOpen: calibrate });
    sticksLines.push(line);
    return line.node;
  }

  const pauseMenu = createPauseMenu(screensEl, {
    onResume: () => {
      phone.fullscreen();
      setScreen('flying');
    },
    onCalibrate: calibrate,
    onReset: abandon,
    onOrders: () => startSortie(level, { kind: forcedKind }),
  }, settings, { switches: switchRows, sticks: sticksLine, glass: phone.glass });
  const calibrateScreen = createCalibrateScreen(screensEl, {
    onDone: (mapping) => { input.setMapping(mapping); setScreen(sticksFrom); },
    onForget: () => { input.forgetMapping(); setScreen(sticksFrom); },
    onCancel: () => setScreen(sticksFrom),
  }, { glass: phone.glass });
  const switchSheet = createSwitchSheet(screensEl, switches, { onClose: () => setScreen(switchesFrom) });
  const start = createStart(screensEl, settings, { switches: switchRows, sticks: sticksLine, radio: switches, phone });
  const nextBird = createNextBird(screensEl);
  const resultScreen = createResult(screensEl);
  const languages = createLanguageMenu(screensEl, settings);
  const papers = [pauseMenu, calibrateScreen, switchSheet, start, nextBird, resultScreen];

  /* The second drone has the picture, unless the last bird was given up:
   * then nobody is looking at anything. */
  const watching = () => screen === 'spotter' || (screen === 'next' && mission.lastStrike.kind !== 'left');

  /* Nothing on these but the picture, and what is written over it. */
  const BARE = new Set(['loading', 'flying', 'impact', 'spotter']);

  /* The only place the screen changes. */
  function setScreen(next) {
    for (const paper of papers) paper.hide();
    cameFrom = screen;
    openedAt = performance.now();
    screen = next;
    languages.setVisible(!BARE.has(next));
    if (cameFrom === 'spotter') huntScene.endReplay();
    if (next !== 'impact') last = null;
    if (next === 'paused') pauseMenu.show({ device: input.device, pace, lost: radioLost });
    radioLost = false;
    if (next === 'calibrate') calibrateScreen.show(input.device);
    if (next === 'switches') switchSheet.show();
    if (next === 'briefing') showOrder(build?.plan ?? { mission, terrain, level });
    if (next === 'next') nextBird.show({ mission, people, seed, page: deck.page(shelf(level)), onLaunch: launch, onAbandon: abandon, onRead });
    if (next === 'result') showResult();
    if (next === 'spotter') {
      const { target } = mission;
      spotterSince = gameTime;
      const replay = huntScene.startReplay(view.camera.aspect);
      spotterAim.begin(mission.focus, mission.lastStrike.kind !== 'shot', target?.destroyed ? target : null, replay, huntScene.hulk, mission.lastStrike.encore, mission.lastStrike.rains);
      if (!replay) tellHit();
    }
    telemetry.spotter = watching();
    videoLook.setStatic(blind || (next === 'impact' && !last) || (next === 'next' && !watching()) ? 1 : 0);
    osd.setVisible(next === 'flying' || next === 'paused' || last !== null || watching());
    if (next !== 'flying') {
      guideLayer.hide();
      coach.hide();
    }
    /* The throttle is cut only when a bird is parked. */
    if (next !== 'flying') input.release();
    untilThumb = next === 'flying' && cameFrom === 'paused' && input.source === 'touch';
    if (!BARE.has(next)) touch.letGo();
    /* Time spent in a menu must not arrive as one long frame. */
    lastFrameMs = performance.now();
  }

  /* The picture stands still from here on, if there was anything to it. */
  function holdPicture() {
    const { casualties, verdict, things, wrecks } = mission.lastStrike;
    if (verdict === null && things.length === 0 && wrecks.length === 0 && !casualties.some((c) => c.after !== c.before)) return;
    const him = settings.values.deathFrame ? huntScene.deathFrame(view.camera, telemetry.cameraTilt) : null;
    last = { age: 0, seconds: !him ? HIT_STOP : him.casualty ? DEATH_FRAME[pace] : LAST_OF_IT, him: him?.casualty ? him : null, long: him !== null };
  }

  /* And there it goes. */
  function cutOff() {
    last = null;
    videoLook.setStatic(1);
    osd.setVisible(false);
  }

  /* The bang, as the second drone hears it. Where there is a replay, not before
   * that has got there. */
  function tellHit(opts) {
    if (mission.lastStrike.kind !== 'shot' && !mission.lastStrike.dud) audio.play('spotterBlast', opts);
  }

  function showOrder(plan) {
    start.show({ mission: plan.mission, terrain: plan.terrain, seed: plan.level.seed, level: plan.level, levels: LEVELS, specials: SPECIALS, progress, onLaunch: launch, onPick: pick, onRead });
  }

  /* Follow the mission when it moves on. */
  function syncMissionScreen() {
    if (mission.state === 'flying' && mission.birds.used > birdOut) putOut(mission.birds.used);
    if (mission.state !== screen) setScreen(mission.state);
  }

  /* Bird number `bird` at mission.launch: parked there, or in the air over
   * it. After the first, into the world as it is by then. */
  function putOut(bird) {
    const { air = null } = mission.launch;
    birdOut = bird;
    if (economy?.between()) videoLook.setCost(economy.now);
    flight.spawn(mission.launch, { keepWorld: bird > 1, air });
    huntScene.newBird();
    telemetry.lastContact = null;
    accumulatorMs = 0;
    /* What a replay was still keeping back when it was skipped is about the
     * last one. */
    if (bird > 1) hearPeople();
    notices.clear();
    if (bird > 1 && mission.lastStrike?.kind === 'strayed') notices.push({ type: 'strayed' }, pictureTime);
    input.clear({ air: air !== null });
    coach.newBird();
    waiting = air !== null && level.waits;
    settled = false;
    /* The help of this very frame is about the new bird: the last one went off
     * beside him, and F would be asked for at once. */
    readTelemetry();
  }

  /* Where the memory keeps how often this one has been read about. */
  const shelf = ({ id, seed: map }) => (id === 'open' ? `open ${map}` : id);

  /* Everything a sortie determines except its picture. The same level gives
   * the same men in the same places. */
  function planSortie(nextLevel, kind) {
    const nextPace = settings.values.pace;
    const at = completed(nextLevel, kind);
    const land = onMap(at) ? terrain : generateTerrain(at.seed, { map: at.map ?? null });
    const quarry = placeHunt(land, at.seed, { kind, level: at });
    const men = createPeople(land, quarry, at.seed, { tuning: at.men });
    const things = createProps(land, quarry, at.seed, { scale: at.men?.blastScale });
    return {
      level: at, kind, pace: nextPace, terrain: land, hunt: quarry, people: men, props: things,
      mission: createMission({ seed: at.seed, terrain: land, hunt: quarry, people: men, props: things, pace: nextPace, level: at, page: deck.page(shelf(at)) }),
    };
  }

  /* The open hunt is a different one at each pace; its heat stays. Whoever asks
   * for a kind of hunt asks for the country it is found in. */
  function completed(nextLevel, kind) {
    if (nextLevel.id !== 'open') return nextLevel;
    const at = { ...openLevel(nextLevel.heat, nextLevel.seed, { pace: settings.values.pace }), heat: nextLevel.heat, who: nextLevel.who ?? null };
    return kind ? { ...at, map: null } : at;
  }

  /* The map in hand is that of this sortie. */
  const onMap = (at) => terrain?.seed === at.seed && terrain.map === (at.map ?? null);

  /* What they say to that, and what they say when they come down. */
  function hearThings(changes) {
    for (const one of clatter(changes.map((change) => ({ ...change, sound: PROP_LOOKS[change.type].sound, touches: touches(change), rolls: rollSeconds(change.flight ?? {}) })))) audio.play('thing', one);
  }

  const pictureHunt = (plan) => createHuntScene({
    terrain: plan.terrain, hunt: plan.hunt, people: plan.people, props: plan.props, thermal, target: plan.mission.target,
    limbs: settings.values.limbs, onFuel: () => audio.play('fuel', { distance: SPOTTER_DISTANCE }), onThings: hearThings,
  });

  /* Put a planned sortie in place of the one in hand, and its first bird out.
   * meshes is the picture of its terrain, scene that of the hunt. */
  function adopt(plan, meshes, scene) {
    const same = level !== null && plan.level.id === level.id && plan.level.seed === level.seed;
    ({ level, pace, terrain, hunt, people, props, mission } = plan);
    ({ seed } = level);
    forcedKind = plan.kind;
    onward = null;
    cue = null;
    ground = meshes;
    stills.clear();
    guide = createGuide({
      /* There is no lock to be had: no flight mode here flies at him by itself. */
      level: { ...level, lock: 0 },
      setting: settings.values.help, failures: progress.failures(level.id), terrain, area: mission.targetArea, voice,
    });
    voice.clear();
    huntScene = scene;
    picture.begin(huntScene, { light: level.light, same });
    view.setWorld(ground, huntScene.groups, { light: level.light });
    flight.load(terrain, hunt.vehicles, people, { target: hunt.target ?? null, props });
    gameTime = 0;
    worldTime = 0;
    putOut(1);
    /* The start screen may lie beside the live picture, so everybody has to
     * be standing in it. */
    huntScene.update({ time: 0, dt: 0, camera: view.camera, poses: flight.vehiclePoses });
  }

  /* Start a sortie. kind forces a hunt kind, for the console and the browser
   * check; go flies at once, without waiting for FLY.
   *
   * On the map in hand it is there when this returns. Another map takes the
   * better part of a second to build, so that is done a little in every frame:
   * the page goes on answering, the order is on the table within a frame or
   * two, and FLY pressed early counts as soon as there is something to fly in.
   * Another click meanwhile drops this one. Until adopt, everything here is
   * still the last sortie's. */
  function startSortie(nextLevel, { kind = null, go = false } = {}) {
    dropBuild();
    if (onMap(completed(nextLevel, kind))) {
      const plan = planSortie(nextLevel, kind);
      adopt(plan, ground, pictureHunt(plan));
      blind = false;
      setScreen(mission.state);
      if (go) launch();
      return;
    }
    build = { level: nextLevel, kind, pace: settings.values.pace, plan: null, launch: go, fresh: true, sent: [], steps: null };
    build.steps = buildSortie(build);
    /* From another order its picture may stay until there is a new one. From a
     * report or out of the air nobody wants to see the last camera again: the
     * noise is there before the sheet is taken away. */
    if (screen !== 'briefing') {
      blind = true;
      videoLook.setStatic(1);
    }
  }

  function dropBuild() {
    for (const texture of build?.sent ?? []) texture.dispose();
    build = null;
  }

  function* buildSortie(job) {
    job.plan = planSortie(job.level, job.kind);
    if (screen === 'briefing') showOrder(job.plan);
    else setScreen('briefing');
    yield;
    const parts = terrainMeshSteps(job.plan.terrain, { weeds: economy?.now.weeds });
    let part = parts.next();
    for (; !part.done; part = parts.next()) {
      if (part.value) {
        /* Sent to the graphics card here, one at a time, and not all together
         * in the first frame that shows the new map. */
        view.renderer.initTexture(part.value);
        job.sent.push(part.value);
      }
      yield;
    }
    while (job.plan.hunt.vehicles.length && !vehiclesIn) yield LATER;
    const scene = pictureHunt(job.plan);
    yield;
    build = null;
    adopt(job.plan, part.value, scene);
    blind = false;
    videoLook.setStatic(0);
    lastFrameMs = performance.now();
    if (job.launch) launch();
  }

  /* As much of it as fits into this frame. */
  function goOnBuilding(budgetMs) {
    /* The click shows first. */
    if (build?.fresh && budgetMs < Infinity) {
      build.fresh = false;
      return;
    }
    const until = performance.now() + budgetMs;
    while (build && performance.now() < until) {
      const step = build.steps.next();
      if (step.done) build = null;
      else if (step.value === LATER) return;
    }
  }

  const openHunt = (nextSeed = 1 + Math.floor(Math.random() * 0x7fffffff), heat = progress.heat) => ({ id: 'open', seed: nextSeed, heat });
  const sortieOf = (id) => levelById(id) ?? openHunt();

  /* From the strip on the start screen. */
  function pick(id) {
    progress.select(id);
    /* The one in hand lies there already, and nothing has happened in it. */
    if (screen === 'briefing' && !build && id !== 'open' && level.id === id) return;
    startSortie(sortieOf(id));
  }

  /* The report: write it down once, and find out what comes after. */
  function showResult() {
    if (!onward) {
      const { result } = mission;
      const cleared = result.outcome === 'cleared';
      const open = level.id === 'open';
      const before = progress.heat;
      /* Whoever flies it again finds somebody else there. */
      deck.turn(shelf(level));
      progress.record(level.id, { cleared, birds: result.birdsUsed, seconds: result.flightTime });
      /* An open hunt from the address bar does not end anybody's ladder. */
      const next = open ? 'open' : progress.next();
      onward = { next: levelById(next) ?? { id: 'open' }, heat: open ? { before, after: progress.heat } : null };
      if (cleared) audio.play('cleared');
    }
    resultScreen.show({
      result: mission.result, seed, level, next: onward.next, heat: onward.heat, offerSkip: progress.offersSkip(level.id),
      /* Nobody has to win a special to see the next one. */
      done: progress.done(level.id) || level.special === true, onRead,
      onNext: () => startSortie(sortieOf(onward.next.id)),
      onRetry: retry,
      onSkip: () => startSortie(sortieOf(progress.skip(level.id))),
    });
  }

  /* The same men in the same places. In quick pace nobody needs to read the
   * order twice. */
  function retry() {
    phone.fullscreen();
    if (level.id !== 'open') progress.select(level.id);
    startSortie(level, { kind: forcedKind, go: settings.values.pace === 'quick' });
  }

  /* The next bird: the first from the order, the others from the slip of
   * paper between two. */
  function launch() {
    if (screen !== 'briefing' && screen !== 'next') return;
    /* Whatever took the thumbs away before, he is back. */
    glassLost = false;
    phone.fullscreen();
    if (build) {
      build.launch = true;
      return;
    }
    mission.dispatch({ type: 'launch' });
    syncMissionScreen();
  }

  /* Enough of the spotter's view, or of the last picture. */
  function skip() {
    if (last?.long && last.age >= SKIP_AFTER) {
      cutOff();
      return;
    }
    if (screen !== 'spotter' || pace !== 'quick' || gameTime - spotterSince < SKIP_AFTER) return;
    mission.dispatch({ type: 'skip' });
    syncMissionScreen();
  }

  /* From the air: this bird is lost. From between two: the hunt is over. */
  function abandon() {
    mission.dispatch({ type: 'abandon' });
    syncMissionScreen();
  }

  /* The subscriber above tells the flight and the keys. */
  function toggleMode() {
    settings.set({ flight: nextOf(FLIGHTS, settings.values.flight) });
  }

  /* A bird that starts in the air has no switch: off, it only falls. */
  function toggleArmed() {
    if (mission.launch.air) return;
    if (flight.armed) flight.disarm();
    else flight.arm();
  }

  const toggleThermal = () => picture.toggle('thermal');
  const toggleNight = () => picture.toggle('night');

  function takeHim() {
    const id = people.givingUp(telemetry.pos);
    if (id === null) return;
    mission.dispatch({ type: 'capture', id });
    notices.push({ type: 'captured' }, pictureTime);
    audio.play('notice');
    syncMissionScreen();
  }

  /* From flight.advance. Returning true stops the physics mid-frame. */
  function onContact(event) {
    telemetry.lastContact = event;
    /* What they did until now, and how they stood, before it is done to them. */
    if (event.kind !== 'shot') hearPeople();
    huntScene.record(flight, event);
    mission.dispatch(event);
    if (mission.state === 'flying') return false;
    huntScene.strike(event, mission.lastStrike);
    /* What was on the display was about a bird that is gone. */
    notices.clear();
    if (input.source === 'touch') phone.buzz(BUZZ);
    if (event.kind !== 'shot') {
      holdPicture();
      /* What is full of air only says boing. */
      if (mission.lastStrike.dud) audio.play('thing', { notes: BOING, after: last ? HIT_STOP : 0 });
      else audio.play('blast', { after: last ? HIT_STOP : 0 });
    }
    return true;
  }

  /* What the men did since the last frame. */
  function hearPeople() {
    for (const event of people.takeEvents()) {
      mission.dispatch({ type: 'heard', event });
      notices.push(event, pictureTime);
      if (event.type === 'shot') {
        huntScene.shot(event, telemetry.pos);
        audio.play('shot', event);
      } else if (event.type === 'droneHit' || event.type === 'surrender') {
        audio.play(event.type);
      } else if (event.type === 'spotted') {
        audio.play('notice');
      }
    }
  }

  const KEYS = {
    Escape: { flying: () => setScreen('paused'), paused: () => setScreen('flying'), calibrate: () => setScreen(sticksFrom), switches: () => switchSheet.escape() },
    Enter: { briefing: launch, next: launch },
    KeyR: { flying: abandon, paused: abandon, next: abandon },
    KeyM: { flying: toggleMode, paused: toggleMode },
    KeyT: { flying: toggleThermal, spotter: toggleThermal, next: toggleThermal },
    KeyN: { flying: toggleNight, spotter: toggleNight, next: toggleNight },
    KeyF: { flying: () => { waiting = false; untilThumb = false; flight.trigger(); } },
    KeyE: { flying: takeHim },
    Space: { flying: toggleArmed },
  };
  /* The same on the radio (ACTIONS of input/bindings.js). R means the end of the
   * hunt between two birds; a switch only ever gives up the one in the air. */
  const SWITCHED = {
    detonate: KEYS.KeyF, prisoner: KEYS.KeyE, thermal: KEYS.KeyT, night: KEYS.KeyN, giveup: { flying: abandon },
    go: { ...KEYS.Enter, impact: skip, spotter: skip, paused: () => setScreen('flying'), result: () => resultScreen.press('Enter') },
  };

  /* And on the glass (ui/touchplace.js). */
  const TAPPED = {
    detonate: KEYS.KeyF, prisoner: KEYS.KeyE, thermal: KEYS.KeyT, night: KEYS.KeyN, mode: KEYS.KeyM, giveup: { flying: abandon }, pause: { flying: KEYS.Escape.flying },
  };

  /* Whatever was flipped since the last frame. Which of them may fire, and when
   * not, is input/switches.js: no bird goes off by a switch that was left on.
   * Asked on every screen, or it would miss them being left on. */
  function obeySwitches() {
    const asked = switches.sample(screen, birdOut);
    for (const action of asked.events) {
      coach.used(action);
      SWITCHED[action][screen]?.();
    }
    if (asked.picture) {
      coach.used(asked.picture);
      picture.set(asked.picture);
    }
    if (screen === 'switches') switchSheet.update();
    else if (screen === 'briefing' || screen === 'paused') {
      for (const line of switchLines) line.update();
      for (const line of sticksLines) line.update(input.device);
    }
    if (screen === 'briefing') start.update();
    if (screen === 'paused') pauseMenu.update(input.device);
  }

  /* The radio in his hands has been unplugged, or is empty: no bird flies on by
   * a keyboard he has not got his fingers on, nor does the next one. */
  function watchRadio() {
    const flies = input.source === 'gamepad';
    if (radioFlew && !flies && TIMED.has(screen) && input.device === null) radioGone = true;
    radioFlew = flies;
    if (!radioGone) return;
    if (!TIMED.has(screen) || input.device !== null) radioGone = false;
    else if (screen === 'flying') {
      radioGone = false;
      radioLost = true;
      setScreen('paused');
    }
  }

  /* A call, another page, the phone upright: nobody flies on by himself. */
  function letGo() {
    touch.letGo();
    if (screen === 'flying') setScreen('paused');
    else if (input.source === 'touch' && TIMED.has(screen)) glassLost = true;
  }
  function watchGlass() {
    if (glassLost && (touch.down || !TIMED.has(screen))) glassLost = false;
    if (screen === 'flying' && (glassLost || phone.upright)) {
      glassLost = false;
      setScreen('paused');
    }
    if (untilThumb && (touch.down || input.source !== 'touch')) untilThumb = false;
  }

  /* Only what does something now, and as little of it as there is. */
  function buttonsOnGlass(handsUp) {
    const dark = level.light === 'evening' || level.light === 'night';
    return ['pause', 'mode', 'giveup', 'thermal', ...(dark || picture.name === 'night' ? ['night'] : []), 'detonate', ...(handsUp ? ['prisoner'] : [])];
  }
  /* While the hit is shown only thumbs that fly stay thumbs: from whoever has a
   * radio a tap ends the view from above, and does not take the next bird. */
  function drawSticks(handsUp) {
    const byThumb = input.source === 'touch';
    const drawn = screen === 'flying' && byThumb;
    touchSticks.update({
      live: screen === 'flying' || (byThumb && (screen === 'impact' || screen === 'spotter')), drawn, calls: waiting || untilThumb,
      shown: drawn ? buttonsOnGlass(handsUp) : [], on: picture.name === 'day' ? [] : [picture.name], hint: drawn ? coach.icon : null,
    });
    osd.setSide(touchSticks.side);
  }

  /* This sheet is so new that whoever presses something may still mean the last. */
  const tooSoon = () => (performance.now() - openedAt) / 1000 < (screen === 'result' ? REPORT_AFTER : screen === 'briefing' && cameFrom === 'result' ? ORDER_AFTER : 0);

  window.addEventListener('keydown', (ev) => {
    /* The browser lets sound start only from a key or a click. */
    audio.unlock();
    /* An Enter held down, or too soon after the last one, is still that one;
     * the button that has the focus must not take it for another. */
    if (ev.code === 'Enter' && !FORMS.has(screen) && (ev.repeat || tooSoon())) {
      ev.preventDefault();
      return;
    }
    if (ev.repeat || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    /* The keys on the report are printed on its buttons. */
    if (screen === 'result') {
      if (!tooSoon() && resultScreen.press(ev.code)) ev.preventDefault();
      return;
    }
    const action = KEYS[ev.code]?.[screen] ?? ((screen === 'spotter' || last) && SKIP_KEYS.has(ev.code) ? skip : null);
    if (!action) return;
    /* Or Enter would also press the button that has the focus. */
    ev.preventDefault();
    action();
  });
  /* A click does not say so in every browser. */
  let byFinger = false;
  window.addEventListener('pointerdown', (ev) => {
    byFinger = ev.pointerType === 'touch';
    audio.unlock();
    skip();
  });
  /* For a finger it is the lifting that counts as having asked for something. */
  for (const type of ['pointerup', 'touchend']) window.addEventListener(type, () => audio.unlock());
  /* The tap that ended the view from above, once too often, is no answer either, nor
   * is the second of two on NEXT. */
  window.addEventListener('click', (ev) => {
    if (!byFinger || !tooSoon()) return;
    ev.preventDefault();
    ev.stopPropagation();
  }, true);

  function resize() {
    const { width, height } = view.resize();
    videoLook.setSize(width, height);
  }
  window.addEventListener('resize', resize);
  /* A hidden tab gets no frames; do not fly blind when it comes back: letGo, which
   * phone.js calls. */

  /* Whole milliseconds owed to the world; the rest stays in the accumulator. */
  function takeSteps(dt) {
    accumulatorMs += dt * 1000;
    const steps = Math.floor(accumulatorMs);
    accumulatorMs -= steps;
    return steps;
  }

  function readTelemetry() {
    /* The display stands still with the picture. */
    if (last) return;
    const wasArmed = telemetry.armed;
    flight.telemetry(telemetry);
    if (telemetry.armed && !wasArmed) audio.play('arm');
    telemetry.cameraTilt = flight.angleMode && mission.launch.air ? levelTilt(cameraTilt, telemetry.speed) : cameraTilt;
    const { pos } = telemetry;
    telemetry.link = linkQuality({
      distance: Math.hypot(pos.x - mission.launch.x, pos.y - mission.launch.y),
      altitude: telemetry.altitude,
      outside: Math.max(Math.abs(pos.x), Math.abs(pos.y)) - terrain.size / 2,
    });
    const { device } = input;
    telemetry.source = input.source;
    telemetry.device = device ? device.name : '';
    telemetry.glass = phone.glass;
    telemetry.calibrated = device ? device.calibrated : true;
    telemetry.bird = Math.max(1, mission.birds.used);
    telemetry.birds = mission.birds.total;
    telemetry.tally = mission.tally;
  }

  /* A radio that knows its sticks means acro, until the player chooses: a
   * radio that is flown, not one that only lies there. Whoever touches the
   * controls first settles it, and nothing changes under a bird in the air. */
  function settleControls() {
    if (settled) return;
    settings.radio(input.source === 'gamepad' && input.device?.calibrated === true);
    if (screen === 'flying' && input.touched) {
      settled = true;
      waiting = false;
    }
  }

  /* The help over the picture: arrow, brackets, circle, one line or one
   * prompt. The camera has to be posed for this frame already. */
  function showHelp(dt, sticks) {
    const targets = listTargets({ hunt, people, props, mission, poses: flight.vehiclePoses, scale: level.men?.blastScale });
    cue = guide.update({ time: gameTime, telemetry, targets, trail: hunt.people[0]?.trail ?? null, dt: waiting || untilThumb ? 0 : dt, quiet: unseen() });
    const { pos } = telemetry;
    const handsUp = people.givingUp(pos) !== null;
    const metresTo = (t) => Math.hypot(t.x - pos.x, t.y - pos.y, t.z - pos.z);
    const nearest = targets.reduce((best, t) => (!best || metresTo(t) < metresTo(best) ? t : best), null);
    const distance = nearest ? metresTo(nearest) : Infinity;
    view.camera.updateMatrixWorld();
    if (nearest) {
      const spot = project(cue.bracket ?? nearest);
      const { rect } = guideLayer;
      telemetry.shoutLow = shoutLowAt(spot.visible && rect ? (spot.y - rect.y) / rect.height : null, telemetry.shoutLow);
    }
    /* The ticks give away as much as an arrow does. */
    audio.near(guide.help !== 'none' && Number.isFinite(distance) ? distance : null);
    if (settings.values.help === 'off') {
      guideLayer.hide();
      coach.hide();
      return;
    }
    coach.update({
      mode: telemetry.mode, source: telemetry.source, sticks, level: level.id, distance, reach: nearest?.reach,
      above: nearest ? pos.z - nearest.z : 0, climb: telemetry.climb,
      handsUp, dark: level.light === 'evening' || level.light === 'night', thermal: thermal.on, blind: level.light === 'night' && picture.name === 'day', switches, busy: telemetry.notice !== null || !telemetry.armed,
      lost: mission.birds.used - 1, waiting, bearing: cue.arrow?.bearing ?? null, approach: approachOf(telemetry, nearest),
      astray: mission.astray, parked: !mission.launch.air && telemetry.altitude < LIFTED, last: mission.birds.left <= 0,
    }, dt);
    guideLayer.update(cue, { project, ground: terrain.heightAt, pos, heading: telemetry.heading, quiet: unseen() });
  }
  /* A prompt or a warning is up where the operator's line would be. */
  const unseen = () => coach.showing !== null || telemetry.notice !== null || !telemetry.armed;

  /* The nearest engine that somebody still has his foot on, for the ear. */
  const heardEngine = { type: null, speed: 0, distance: 0 };
  function engineHeard() {
    heardEngine.type = null;
    hunt.vehicles.forEach(({ type }, slot) => {
      const pose = flight.vehiclePoses[slot];
      if (!['drive', 'flee'].includes(people.vehicles[slot].state)) return;
      const distance = watching() ? SPOTTER_DISTANCE : Math.hypot(pose.x - telemetry.pos.x, pose.y - telemetry.pos.y, pose.z - telemetry.pos.z);
      if (heardEngine.type === null || distance < heardEngine.distance) Object.assign(heardEngine, { type, speed: pose.speed, distance });
    });
    return heardEngine.type === null ? null : heardEngine;
  }

  function frame(nowMs) {
    requestAnimationFrame(frame);
    const dt = Math.min(MAX_FRAME_SECONDS, Math.max(0, (nowMs - lastFrameMs) / 1000));
    if (screen === 'flying' && economy?.frame(nowMs - lastFrameMs)) videoLook.setCost(economy.now);
    lastFrameMs = nowMs;
    /* A bird that waits for the first key takes that key at once. */
    const sticks = input.sample(screen === 'flying' ? dt : 0);
    watchRadio();
    watchGlass();
    obeySwitches();
    settleControls();

    if (last) {
      last.age += dt;
      if (last.age >= last.seconds) cutOff();
    }
    /* The hit from a moment before: the world stands still for it. */
    const replaying = screen === 'spotter' && huntScene.replaying;
    const still = (waiting || untilThumb) && screen === 'flying';
    const live = LIVE.has(screen) && !still && !replaying;
    const timed = TIMED.has(screen) && !still && !last;
    if (!FORMS.has(screen)) {
      pictureTime += dt;
      voice.tick(dt);
    }
    if (timed) gameTime += dt;
    if (live) worldTime += dt;
    if (screen === 'flying' && live) {
      flight.advance(takeSteps(dt), sticks, onContact);
      huntScene.record(flight);
    } else if (live) flight.coast(takeSteps(dt));
    else if (screen === 'calibrate') calibrateScreen.update(input.rawAxes(), dt);

    readTelemetry();
    /* Before the first step the display knows the throttle all the same. */
    if (screen === 'flying' && !live) telemetry.throttle = sticks.throttle;
    if (replaying && huntScene.play(dt)) tellHit({ distance: REPLAY_DISTANCE });
    /* What became of them is not told before it has been seen. */
    if (!huntScene.holding) hearPeople();
    if (timed) {
      mission.dispatch({ type: 'frame', time: gameTime, telemetry });
      syncMissionScreen();
    }
    /* After the screens: a replay begins with one of them. */
    telemetry.replaying = huntScene.replaying;
    const handsUp = screen === 'flying' && people.givingUp(telemetry.pos) !== null;
    telemetry.notice = notices.current(pictureTime, handsUp, !handsUp ? null : input.source === 'touch' ? ON_GLASS : input.source === 'gamepad' ? handsCaps(switches) : null);
    /* The key that sets it off goes before whatever he is shouting. */
    if (telemetry.notice && coach.showing === 'trigger') telemetry.notice = { ...telemetry.notice, sub: null };

    /* accumulatorMs is the part of the next step already owed: 0..1. */
    if (watching()) spotterAim.pose(view.camera, people.list, dt, screen === 'next');
    /* With the bird gone it stays where its last picture was taken. */
    else if (screen !== 'impact') poseFpvCamera(view.camera, flight.prev, flight.curr, screen === 'flying' ? accumulatorMs : 1, telemetry.cameraTilt);
    /* Also in the very frame in which the replay begins. */
    if (live || replaying || huntScene.replaying) huntScene.update({ time: worldTime, dt, camera: view.camera, poses: flight.vehiclePoses });
    /* Also over a picture that stands still: a notice must not lie over his face. */
    osd.update(telemetry);
    audio.update(telemetry, people, last ? 'held' : screen, engineHeard());
    if (screen === 'flying') showHelp(dt, sticks);
    drawSticks(handsUp);
    videoLook.setLink(watching() ? SPOTTER_LINK : telemetry.link);
    /* Nothing moves behind an order: while the next map is being built the last
     * picture stays, and the time goes to the map. */
    if (videoLook.render(view.scene, view.camera, pictureTime, build !== null && (screen === 'briefing' || screen === 'switches' || screen === 'calibrate'))) view.tidy();
    if (last?.him) {
      const canvas = view.renderer.domElement;
      last.him.casualty.still = stills.take(canvas, pictureRect(canvas.clientWidth, canvas.clientHeight, videoLook.picture.letterbox), project(last.him.face));
      last.him = null;
    }
    goOnBuilding(BUILD_MS);
  }

  resize();
  const asked = Number(new URLSearchParams(location.search).get('seed'));
  startSortie(asked ? openHunt(asked) : sortieOf(progress.current));
  goOnBuilding(Infinity);
  if (build) {
    await vehicles;
    goOnBuilding(Infinity);
  }
  document.getElementById('loading')?.remove();
  /* For the browser console and automated checks; nothing in the game reads it. */
  window.game = {
    sim, flight, telemetry, view, audio, thermal, settings, progress, switches, touch,
    /* An open hunt on this map, with a hunt kind of one's own ({ kind }, also
     * 'lorry' and 'washer', which chance never picks) and with { who } what
     * hunt.js takes from a level, `enough` included; or a sortie. */
    startMission: (nextSeed, { who = null, ...options } = {}) => startSortie({ ...openHunt(nextSeed), who }, options),
    startLevel: pick,
    get level() { return level; },
    get cue() { return cue; },
    get waiting() { return waiting || untilThumb; },
    /* Whether another sortie is on its way; until then all these are the last. */
    get building() { return build !== null; },
    get screen() { return screen; },
    get picture() { return picture.name; },
    /* The last picture of a hit stands still. */
    get frozen() { return last !== null; },
    /* The hit is being shown from a moment before. */
    get replaying() { return huntScene.replaying; },
    get mission() { return mission; },
    get seed() { return seed; },
    get terrain() { return terrain; },
    get hunt() { return hunt; },
    get people() { return people; },
    get props() { return props; },
  };
  requestAnimationFrame(frame);
}

boot().catch((err) => {
  console.error(err);
  document.getElementById('loading')?.remove();
  const pre = document.createElement('pre');
  pre.className = 'readout';
  pre.textContent = /webgl/i.test(err.message)
    ? say('This needs WebGL. Turn on hardware acceleration in the browser, or try another one.')
    : say('Could not start: {message}', { message: err.message });
  document.body.appendChild(pre);
});
