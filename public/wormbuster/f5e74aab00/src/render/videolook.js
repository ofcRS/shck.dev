/*
 * videolook.js: how the rendered picture reaches the screen: as analog FPV
 * video, or clean when the player turns the look off.
 *
 * INTERFACE (docs/interfaces.md, "Video look")
 *
 *   createVideoLook(renderer) -> {
 *     render(scene, camera, timeSeconds,    draw one frame. timeSeconds is
 *            still) -> bool                 unpaused game time, for noise
 *                                           and bars that move. still true
 *                                           keeps the last picture of the
 *                                           scene; true comes back when the
 *                                           scene itself was drawn
 *     setStatic(amount),                    0 clean signal .. 1 none; main
 *                                           sets 1 during 'impact'
 *     setLink(quality),                     1 strong .. 0 about to go: noise,
 *                                           tearing, lost lines and colour,
 *                                           always short of static
 *     setPicture(name),                     what the camera is: 'day',
 *                                           'thermal' (white-hot; what is hot
 *                                           is up to thermal.js) or 'night'
 *                                           (an image intensifier, which needs
 *                                           nobody else). The last two are
 *                                           drawn through the look even if
 *                                           that is off
 *     setThermal(on),                       the same as setPicture('thermal'),
 *                                           and back to 'day' from it
 *     setSize(width, height),               canvas size in CSS pixels, on
 *                                           every resize and once at start
 *     setEnabled(on),                       false: plain full-resolution
 *                                           render, no effect; a signal that
 *                                           is gone (static 1) still is
 *     setCost(step),                        an entry of economy.js: how many
 *                                           lines and samples; a computer has
 *                                           EVERYTHING, and never calls this
 *     setLetterbox(on),                     true: the analog picture is a
 *                                           centred 4:3 frame; default fills
 *     picture,                              { barrel, letterbox } as drawn
 *                                           now, for the OSD (setPicture);
 *                                           read it again after setPicture
 *   }
 *
 * HOW. Only the core `three` module is vendored, so there is no
 * EffectComposer. The scene is rendered into a small target, at most
 * LOOK.sourceLines tall (or what the step has), and one full-screen triangle draws it to the canvas through the
 * shader in videoshader.js. One extra pass, and the scene itself costs less
 * than at full resolution.
 *
 * On a high-density screen the picture has far more pixels than the video
 * has detail. There the canvas itself is made coarser, the step's pass lines down the
 * picture, and the page stretches it; the clean picture gets it all back.
 *
 * How dark it is comes from sky.js (lightLevel): the day camera gets noisier
 * with it, night vision turns up its gain. Night vision also needs the scene's
 * mip levels, for what blooms, so the target has them while it is on.
 *
 * The camera's aspect is set here each frame to the shape of the picture
 * being drawn, since a 4:3 frame in a wide window is not the window's shape.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as THREE from 'three';
import { BARREL, pictureRect } from './lens.js';
import { EVERYTHING } from './economy.js';
import { lightLevel } from './sky.js';
import { LOOK, VERTEX, FRAGMENT, darkness, nightGain } from './videoshader.js';

/* Widest the scene is rendered, pixels, however wide the window. */
const MAX_SOURCE_WIDTH = 1280;
/* Scan lines need this many canvas pixels per line to show cleanly; below
 * the first they are off, at the second they are at full depth. */
const SCAN_PIXELS = [1.6, 2.4];

const PICTURES = ['day', 'thermal', 'night'];

export function createVideoLook(renderer) {
  let enabled = true;
  let letterbox = false;
  let staticAmount = 0;
  let weak = 0;
  let picture = 'day';
  let width = 1;
  let height = 1;
  let frame = 0;
  let cost = EVERYTHING;
  /* False until the target holds a picture of the current size. */
  let haveFrame = false;
  let rect = { x: 0, y: 0, width: 1, height: 1 };

  /* Half float keeps the dark end smooth in linear light; four samples
   * tame the stair-steps that so few lines would otherwise show. */
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
    samples: cost.samples,
  });

  const uniforms = {
    tScene: { value: target.texture },
    uSource: { value: new THREE.Vector2(1, 1) },
    uAspect: { value: 1 },
    uTime: { value: 0 },
    uFrame: { value: 0 },
    uStatic: { value: 0 },
    uScan: { value: 0 },
    uLines: { value: LOOK.lines },
    uWeak: { value: 0 },
    uThermal: { value: 0 },
    uNight: { value: 0 },
    uGain: { value: 1 },
    uDark: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  /* One triangle that covers the screen: no diagonal seam, no overdraw. */
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const triangle = new THREE.Mesh(geometry, material);
  triangle.frustumCulled = false;
  const passScene = new THREE.Scene();
  passScene.add(triangle);
  const passCamera = new THREE.Camera();

  /* The canvas density the scene set up, for the clean picture. */
  const sharpest = renderer.getPixelRatio();

  /* The analog look is on: always, for a picture that is not the day's. */
  const analog = () => enabled || picture !== 'day';
  /* The picture goes through the pass: also when there is none. */
  const active = () => analog() || staticAmount >= 1;

  function layout() {
    rect = pictureRect(width, height, analog() && letterbox);
    const fullRatio = Math.min(sharpest, cost.ratio);
    const ratio = active() ? Math.min(fullRatio, Math.max(1, cost.pass / rect.height)) : fullRatio;
    if (Math.abs(renderer.getPixelRatio() - ratio) > 1e-3) renderer.setPixelRatio(ratio);
    const pixels = rect.height * ratio;
    const aspect = rect.width / rect.height;
    const lines = Math.max(2, Math.round(Math.min(LOOK.lines, pixels)));
    const down = Math.max(2, Math.round(Math.min(LOOK.sourceLines, cost.source, pixels)));
    const across = Math.max(2, Math.round(Math.min(down * aspect, MAX_SOURCE_WIDTH)));
    if (target.width !== across || target.height !== down) {
      target.setSize(across, down);
      haveFrame = false;
    }
    uniforms.uSource.value.set(across, down);
    uniforms.uLines.value = lines;
    uniforms.uAspect.value = aspect;
    const perLine = pixels / lines;
    uniforms.uScan.value = LOOK.scanlines * Math.min(1, Math.max(0, (perLine - SCAN_PIXELS[0]) / (SCAN_PIXELS[1] - SCAN_PIXELS[0])));
  }

  function setPicture(name) {
    const next = PICTURES.includes(name) ? name : 'day';
    if (next === picture) return;
    picture = next;
    const mips = picture === 'night';
    if (target.texture.generateMipmaps !== mips) {
      target.texture.generateMipmaps = mips;
      target.texture.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
      /* The renderer looks at these only when it makes the target anew. */
      target.dispose();
      haveFrame = false;
    }
    layout();
  }

  function aim(camera, aspect) {
    if (Math.abs(camera.aspect - aspect) > 1e-6) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
  }

  return {
    render(scene, camera, timeSeconds, still = false) {
      if (!active()) {
        if (still) return false;
        /* What the target holds is from before the player turned this off. */
        haveFrame = false;
        aim(camera, width / height);
        renderer.setRenderTarget(null);
        renderer.setViewport(0, 0, width, height);
        renderer.render(scene, camera);
        return true;
      }
      /* With no signal the screen shows snow over the last picture that
       * arrived, so the scene is not drawn again. */
      const drawn = (staticAmount < 1 && !still) || !haveFrame;
      if (drawn) {
        aim(camera, rect.width / rect.height);
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        haveFrame = true;
      }
      frame = (frame + 1) % 65536;
      uniforms.uTime.value = timeSeconds;
      uniforms.uFrame.value = frame;
      uniforms.uStatic.value = staticAmount;
      uniforms.uWeak.value = weak;
      uniforms.uThermal.value = picture === 'thermal' ? 1 : 0;
      uniforms.uNight.value = picture === 'night' ? 1 : 0;
      uniforms.uGain.value = nightGain(lightLevel.value);
      uniforms.uDark.value = darkness(lightLevel.value);
      renderer.setRenderTarget(null);
      /* The clear covers the whole canvas (black bars beside a 4:3
       * picture); the viewport, measured from the bottom, places the pass. */
      renderer.setViewport(rect.x, height - rect.y - rect.height, rect.width, rect.height);
      renderer.render(passScene, passCamera);
      return drawn;
    },
    setStatic(amount) {
      const was = active();
      staticAmount = Math.min(1, Math.max(0, Number(amount) || 0));
      if (active() !== was) layout();
    },
    setLink(quality) {
      const q = Number(quality);
      weak = Number.isFinite(q) ? 1 - Math.min(1, Math.max(0, q)) : 0;
    },
    setPicture,
    setThermal(on) {
      if (on) setPicture('thermal');
      else if (picture === 'thermal') setPicture('day');
    },
    setSize(w, h) {
      width = Math.max(1, w);
      height = Math.max(1, h);
      layout();
    },
    setEnabled(on) {
      enabled = Boolean(on);
      layout();
    },
    setCost(step) {
      cost = step;
      if (target.samples !== cost.samples) {
        target.samples = cost.samples;
        target.dispose();
        haveFrame = false;
      }
      layout();
    },
    setLetterbox(on) {
      letterbox = Boolean(on);
      layout();
    },
    get picture() {
      return { barrel: analog() ? BARREL : 0, letterbox: analog() && letterbox };
    },
  };
}
