/*
 * videoshader.js: the one full-screen pass that turns the rendered scene
 * into an analog FPV picture, and the constants that tune it.
 *
 * Order inside the pass, following the real signal chain:
 *   lens      barrel distortion and vignette (happens before the sensor)
 *   camera    small dynamic range: crushed blacks, clipped highlights
 *             or, with uThermal, a white-hot heat picture instead, or,
 *             with uNight, an image intensifier
 *   link      soft horizontal detail with ringing edges, smeared colour,
 *             false colour in fine detail, noise, line jitter, tearing, a
 *             rolling interference bar; all grow with uStatic, and uWeak
 *             adds the breakup of a link that is still there
 *   display   scan lines
 * Scan lines, noise and tearing are laid out in screen lines, not in the
 * bent picture, because the screen is flat.
 *
 * FALSE COLOUR. Composite video carries colour as a fast ripple on top of
 * brightness, so a receiver takes any brightness detail about as fine as
 * that ripple for colour: grass, twigs and furrows shimmer purple and
 * green. The loop over TAPS does what the receiver does: it multiplies the
 * brightness along the line with the colour carrier and averages.
 *
 * THERMAL. Hot things are drawn by thermal.js in values far above any real
 * light (HOT_FLOOR and up), so one pass tells them from the rest. All else
 * is cold and gets its brightness inverted: snow and sky dark, bare wood
 * and dead grass a little lighter.
 *
 * NIGHT VISION. The same light as the day camera gets, amplified: nothing in
 * it is hot, a man is a shape. The gain follows the light there is, but never
 * all the way, so at night the snow lies in the middle of the scale and by day
 * everything is crowded against the top of it, washed out. Past the top it
 * spills over: BLOOM reads the scene's small mip levels, which videolook.js
 * has made only while this picture is on. The sparkle is made in the tube, one
 * scene pixel in size, finer than the link's noise, and there is more of it
 * the less light there is. The tube is round and its phosphor green, which also
 * tells it from the grey of the thermal picture at a glance.
 *
 * The scene arrives in linear light (a half-float target); the pass works
 * on display values and writes them straight to the canvas.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { BARREL } from './lens.js';

/* ---- The look. Change these, reload, look. ---- */
export const LOOK = Object.freeze({
  /* Picture lines. PAL has 576 visible; the scene is rendered this tall. */
  lines: 576,
  /* Rendered lines: a little finer than the picture, because the lens
   * magnifies the middle of it. */
  sourceLines: 720,
  /* Horizontal softness of brightness, in rendered pixels. */
  lumaSoft: 1.2,
  /* Overshoot at edges, 0..1: the receiver's sharpening. */
  ringing: 0.55,
  /* False colour in fine detail, and the colour carrier's cycles across
   * the picture width. */
  crossColour: 7.5,
  carrier: 236,
  /* How late colour arrives, in rendered pixels. */
  chromaShift: 1.8,
  /* 1 keeps the scene's colour, 0 is black and white. */
  saturation: 0.85,
  /* Levels: scene values at or below `black` and at or above `white` clip. */
  black: 0.05,
  white: 0.87,
  /* 0..1, how much S-curve contrast the cheap camera adds. */
  contrast: 0.4,
  /* Colour cast of the camera and link, as RGB gains. */
  tint: [0.985, 0.98, 1.02],
  /* Grain: brightness and colour noise at full signal. */
  noise: 0.06,
  chromaNoise: 0.05,
  /* Noise grain width in rendered pixels: analog noise is wider than tall. */
  noiseWidth: 1.6,
  /* Darkening between lines, 0..1; faded out when lines are too thin to
   * show without moire. */
  scanlines: 0.14,
  /* Random sideways wobble of each line, as a fraction of picture width. */
  jitter: 0.0004,
  /* Tearing: chance per tick of a band of lines being pulled sideways,
   * ticks per second, the pull as a fraction of width, the band height. */
  tearChance: 0.06,
  tearRate: 6.0,
  tearShift: 0.012,
  tearHeight: 0.035,
  /* Rolling interference bar: brightness, height, screens per second. */
  bar: 0.022,
  barHeight: 0.16,
  barSpeed: 0.11,
  /* Darkening at the corners, 0..1. */
  vignette: 0.34,
  /* At setStatic(1) this much of the picture is snow; the rest is the
   * ghost of the last frame. */
  snow: 0.86,
  /* Thermal: brightness of the coldest and the warmest cold thing. */
  thermalCold: [0.03, 0.56],
  /* The day camera's own noise in the dark, added to noise at night. */
  darkNoise: 0.07,
  /* Night vision. How strongly it sees red, green and blue: mostly what lies
   * beyond red, where the snow is bright and a coat is not. */
  nightSense: [0.5, 0.4, 0.1],
  /* Amplification on a white day, and how much of the missing light it makes
   * up for in the dark: 1 would be all of it. */
  nightGain: 11,
  nightReach: 0.385,
  /* Bloom: how bright, after the gain, a thing has to be by day (half of that
   * at night), and how much. */
  nightBloomFrom: 3.2,
  nightBloom: 0.3,
  /* Tube noise on a white day and at night; the share of pixels that spark. */
  nightNoise: [0.05, 0.2],
  nightSparks: 0.012,
  /* Phosphor, dim and bright, as RGB. */
  phosphor: [[0.12, 0.86, 0.3], [0.74, 1, 0.7]],
  /* The rim of the tube, from the middle in half picture heights: where it
   * begins to darken and where it is darkest, and how dark that is. */
  tube: [0.85, 2.0],
  tubeDark: 0.8,
});

/* Light at which it is as dark as this look knows (SKIES.night is there). */
const DARKEST = 0.028;
/* How dark it is, 0 a day .. 1 a night, from sky.js lightLevel. */
export const darkness = (level) => Math.min(1, Math.max(0, Math.log(level) / Math.log(DARKEST)));
/* What the intensifier multiplies that light by. */
export const nightGain = (level) => LOOK.nightGain * level ** -LOOK.nightReach;

const f = (v) => (Number.isInteger(v) ? `${v}.0` : String(v));

/* Rendered brightness of an object of heat 0 and of heat 1 on the thermal
 * picture (thermal.js writes it, the pass below reads it). */
export const HOT_FLOOR = 4;
export const HOT_FULL = 20;

export const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const FRAGMENT = /* glsl */ `
precision highp float;

uniform sampler2D tScene;
uniform vec2 uSource;      /* rendered scene size, pixels */
uniform float uAspect;     /* picture width / height */
uniform float uTime;       /* seconds */
uniform float uFrame;      /* frame counter, for noise that never repeats */
uniform float uStatic;     /* 0 clean signal .. 1 none */
uniform float uScan;       /* scan line depth after the moire guard */
uniform float uLines;      /* lines of the video picture */
uniform float uWeak;       /* 0 strong link .. 1 about to go */
uniform float uThermal;    /* 0 daylight camera, 1 thermal */
uniform float uNight;      /* 1 night vision; never with uThermal */
uniform float uGain;       /* nightGain: what night vision amplifies by */
uniform float uDark;       /* 0 a day .. 1 a night */

varying vec2 vUv;

const float BARREL = ${f(BARREL)};
const float LUMA_SOFT = ${f(LOOK.lumaSoft)};
const float RINGING = ${f(LOOK.ringing)};
const float CROSS = ${f(LOOK.crossColour)};
const float CARRIER = ${f(LOOK.carrier)};
const vec2 THERMAL_COLD = vec2(${LOOK.thermalCold.map(f).join(', ')});
const float HOT_FLOOR = ${f(HOT_FLOOR)};
const float HOT_FULL = ${f(HOT_FULL)};
const int TAPS = 5;
const float CHROMA_SHIFT = ${f(LOOK.chromaShift)};
const float SATURATION = ${f(LOOK.saturation)};
const float BLACK = ${f(LOOK.black)};
const float WHITE = ${f(LOOK.white)};
const float CONTRAST = ${f(LOOK.contrast)};
const vec3 TINT = vec3(${LOOK.tint.map(f).join(', ')});
const float NOISE = ${f(LOOK.noise)};
const float CHROMA_NOISE = ${f(LOOK.chromaNoise)};
const float NOISE_WIDTH = ${f(LOOK.noiseWidth)};
const float JITTER = ${f(LOOK.jitter)};
const float TEAR_CHANCE = ${f(LOOK.tearChance)};
const float TEAR_RATE = ${f(LOOK.tearRate)};
const float TEAR_SHIFT = ${f(LOOK.tearShift)};
const float TEAR_HEIGHT = ${f(LOOK.tearHeight)};
const float BAR = ${f(LOOK.bar)};
const float BAR_HEIGHT = ${f(LOOK.barHeight)};
const float BAR_SPEED = ${f(LOOK.barSpeed)};
const float VIGNETTE = ${f(LOOK.vignette)};
const float SNOW = ${f(LOOK.snow)};
const vec3 LUMA = vec3(0.299, 0.587, 0.114);
const float DARK_NOISE = ${f(LOOK.darkNoise)};
const vec3 NIGHT_SENSE = vec3(${LOOK.nightSense.map(f).join(', ')});
const float BLOOM_FROM = ${f(LOOK.nightBloomFrom)};
const float BLOOM = ${f(LOOK.nightBloom)};
const vec2 NIGHT_NOISE = vec2(${LOOK.nightNoise.map(f).join(', ')});
const float SPARKS = ${f(LOOK.nightSparks)};
const vec3 PHOSPHOR_DIM = vec3(${LOOK.phosphor[0].map(f).join(', ')});
const vec3 PHOSPHOR_BRIGHT = vec3(${LOOK.phosphor[1].map(f).join(', ')});
const vec2 TUBE = vec2(${LOOK.tube.map(f).join(', ')});
const float TUBE_DARK = ${f(LOOK.tubeDark)};

/* Integer hash (after PCG): 0..1, no visible pattern, same on every GPU. */
float hash(float x, float y, float z) {
  uvec3 v = uvec3(uint(x), uint(y), uint(z));
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return float(v.x >> 8u) * (1.0 / 16777216.0);
}

/* Linear light to display values: what the camera hands to the link. */
vec3 tap(vec2 uv) {
  vec3 light = max(textureLod(tScene, uv, 0.0).rgb, 0.0);
  if (uNight > 0.5) {
    float v = dot(light, NIGHT_SENSE) * uGain;
    return vec3(pow(v / (1.0 + v), 1.0 / 2.2));
  }
  vec3 day = pow(min(light, 1.2), vec3(1.0 / 2.2));
  if (uThermal < 0.5) return day;
  float v = max(light.r, max(light.g, light.b));
  float cold = mix(THERMAL_COLD.y, THERMAL_COLD.x, smoothstep(0.08, 1.0, dot(day, LUMA)));
  float hot = clamp((v - HOT_FLOOR) / (HOT_FULL - HOT_FLOOR), 0.0, 1.0);
  /* Heat blooms: a hot edge pixel counts for more than its share. */
  return vec3(mix(cold, 0.24 + 0.82 * pow(hot, 0.8), smoothstep(1.3, HOT_FLOOR, v)));
}

/* What spills over round here, from one mip level of the scene. Four reads
 * askew round the place, or the level's own squares would show; and never more
 * than so much, or a blast would be a disc with a hard edge. */
float spilt(vec2 uv, float level) {
  vec2 texel = exp2(level) / uSource;
  vec2 a = vec2(0.85, 0.35) * texel;
  vec2 b = vec2(-0.35, 0.85) * texel;
  vec3 sum = textureLod(tScene, uv + a, level).rgb + textureLod(tScene, uv - a, level).rgb
    + textureLod(tScene, uv + b, level).rgb + textureLod(tScene, uv - b, level).rgb;
  float over = max(dot(sum, NIGHT_SENSE) * 0.25 * uGain - BLOOM_FROM * (1.0 - 0.5 * uDark), 0.0);
  return over / (1.0 + 0.25 * over);
}

void main() {
  float s = clamp(uStatic, 0.0, 1.0);
  vec2 screen = vUv;

  /* ---- link: sync. A weak signal first wobbles lines, then loses the
   * vertical hold and the picture rolls. ---- */
  float rolling = smoothstep(0.55, 1.0, s);
  float tick = floor(uTime * TEAR_RATE);
  screen.y = fract(screen.y + rolling * (uTime * 0.9 + hash(tick, 11.0, 2.0)));

  float line = floor(screen.y * uLines);
  float lineRand = hash(1.0, line, uFrame) - 0.5;
  /* A weak link comes and goes several times a second. */
  float fade = uWeak * (0.35 + 0.65 * hash(floor(uTime * 9.0), 21.0, 3.0));
  float shift = lineRand * (JITTER + s * s * 0.03 + fade * fade * 0.012);

  /* Two tear bands at random heights; most ticks have none. */
  for (int i = 0; i < 2; i++) {
    float k = float(i) * 17.0;
    float on = step(hash(tick, 3.0 + k, 7.0), TEAR_CHANCE + s * 0.9 + fade * 0.7);
    float at = hash(tick, 5.0 + k, 9.0);
    float d = (screen.y - at) / (TEAR_HEIGHT * (1.0 + 3.0 * s));
    float band = (d > 0.0 && d < 1.0) ? (1.0 - d) * (1.0 - d) : 0.0;
    float pull = (hash(tick, 8.0 + k, 4.0) - 0.5) * 2.0;
    shift += on * band * pull * TEAR_SHIFT * (1.0 + 10.0 * s + 7.0 * fade);
  }
  screen.x += shift;

  /* ---- display: the picture is made of lines. Pull each pixel toward
   * the middle of its line so the lines show a little. ---- */
  float fy = screen.y * uLines;
  float inLine = fract(fy);
  float snap = inLine * inLine * (3.0 - 2.0 * inLine);
  screen.y = (floor(fy) + mix(inLine, snap, 0.6)) / uLines;

  /* ---- lens: barrel distortion, corners held (src/render/lens.js) ---- */
  vec2 p = (screen - 0.5) * 2.0;
  p.x *= uAspect;
  float r2 = dot(p, p);
  float c2 = 1.0 + uAspect * uAspect;
  vec2 q = p * (1.0 + BARREL * r2) / (1.0 + BARREL * c2);
  vec2 uv = vec2(q.x / uAspect, q.y) * 0.5 + 0.5;

  /* ---- link: bandwidth. Brightness keeps about a pixel of detail,
   * colour far less, and it arrives late (shifted right). The same samples,
   * turned by the colour carrier, give the false colour. ---- */
  float px = 1.0 / uSource.x;
  float lag = CHROMA_SHIFT * px;
  float carrierAt = 6.2831853 * (screen.x * CARRIER + line * 0.25 + uFrame * 0.25);
  float perPixel = 6.2831853 * CARRIER / uSource.x;
  /* A thermal sensor has fewer pixels: the same taps, further apart. The
   * intensifier's glass is not sharp either. */
  float spread = px * (1.0 + 0.7 * uThermal + 0.3 * uNight);
  float y = 0.0;
  float yWide = 0.0;
  float ySum = 0.0;
  float wideSum = 0.0;
  vec3 wide = vec3(0.0);
  vec2 cross = vec2(0.0);
  for (int i = -TAPS; i <= TAPS; i++) {
    float d = float(i) * 0.85 * LUMA_SOFT;
    vec3 c = tap(vec2(uv.x + d * spread, uv.y));
    float l = dot(c, LUMA);
    float narrow = exp(-d * d * 0.9);
    float broad = exp(-d * d * 0.09);
    y += l * narrow;
    ySum += narrow;
    yWide += l * broad;
    wideSum += broad;
    float phase = carrierAt + d * perPixel;
    cross += l * broad * vec2(cos(phase), sin(phase));
  }
  for (int i = -2; i <= 2; i++) wide += tap(vec2(uv.x - lag + float(i) * 3.2 * px, uv.y));
  y /= ySum;
  yWide /= wideSum;
  cross /= wideSum;
  /* Long hard edges would turn neon. */
  cross /= 1.0 + 9.0 * length(cross);
  wide /= 5.0;
  y += RINGING * (y - yWide);
  if (uThermal > 0.5) {
    /* Heat spills over to the pixels beside it: a man far off is smaller
     * than a pixel and still a bright dot. A big hot shape gets
     * nothing, or it would wear a halo and lose its folds. */
    float own = texture(tScene, uv).g;
    float glow = own;
    float among = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.7854;
      vec2 way = vec2(cos(a), sin(a)) / uSource;
      glow = max(glow, texture(tScene, uv + way * (mod(float(i), 2.0) < 0.5 ? 1.2 : 0.65)).g);
      among += step(HOT_FLOOR, texture(tScene, uv + way * 4.0).g) / 8.0;
    }
    float spill = 1.0 - smoothstep(0.13, 0.4, among);
    y = max(y, 0.92 * spill * smoothstep(HOT_FLOOR * 0.8, HOT_FLOOR + 0.3 * (HOT_FULL - HOT_FLOOR), glow));
  }
  if (uNight > 0.5) {
    /* In the dark a fire lights up the whole tube, not only its own rim. */
    float spill = BLOOM * (spilt(uv, 2.5) + spilt(uv, 4.5) + uDark * (2.0 * spilt(uv, 5.5) + 4.0 * spilt(uv, 6.5)));
    y += (1.0 - min(y, 1.0)) * spill / (1.0 + spill);
    /* Every photon that arrives is a flash of its own: the darker, the more
     * they are told apart. */
    vec2 at = floor(uv * uSource);
    float spark = hash(at.x, at.y, uFrame + 71.0);
    y += (spark - 0.5) * mix(NIGHT_NOISE.x, NIGHT_NOISE.y, uDark) * (1.0 - 0.5 * y);
    y += 0.4 * uDark * smoothstep(1.0 - SPARKS, 1.0, spark);
  }
  vec3 chroma = wide - dot(wide, LUMA);
  /* Purple against green, and a weaker blue against yellow. */
  chroma += CROSS * (1.0 - 0.6 * uThermal - 0.75 * uNight) * (cross.x * vec3(0.75, -0.62, 0.85) + cross.y * vec3(-0.25, -0.12, 0.8));
  /* Colour is the first thing a weak signal loses. */
  float sat = SATURATION * (1.0 - smoothstep(0.25, 0.85, s)) * (1.0 - 0.9 * smoothstep(0.45, 0.8, fade));
  vec3 col = vec3(y) + chroma * sat;

  /* ---- camera: levels and contrast ---- */
  /* The sensor of a thermal camera has a pattern of its own: columns. */
  col += uThermal * (hash(floor(screen.x * 320.0), 77.0, 1.0) - 0.5) * 0.022;
  col = clamp((col - BLACK) / (WHITE - BLACK), 0.0, 1.0);
  col = mix(col, col * col * (3.0 - 2.0 * col), CONTRAST);
  if (uNight > 0.5) {
    float lit = dot(col, LUMA);
    col = lit * mix(PHOSPHOR_DIM, PHOSPHOR_BRIGHT, lit * lit) + 0.25 * (col - lit);
    col *= 1.0 - TUBE_DARK * smoothstep(TUBE.x, TUBE.y, sqrt(r2));
  } else {
    col *= TINT;
  }

  /* ---- lens: vignette ---- */
  col *= 1.0 - VIGNETTE * pow(r2 / c2, 1.25);

  /* ---- link: noise. Grain is one line tall and a little wider. ---- */
  float nx = floor(vUv.x * uSource.x / NOISE_WIDTH);
  float n = hash(nx, line, uFrame) - 0.5;
  float n2 = hash(nx * 0.5, line + 4096.0, uFrame) - 0.5;
  float blind = uDark * (1.0 - uNight);
  float grain = NOISE + DARK_NOISE * blind + s * 0.35 + fade * fade * 0.55;
  col += n * grain;
  col += vec3(n2, -0.5 * n2, -n2) * (CHROMA_NOISE * (1.0 - s) * (1.0 - 0.6 * uThermal - 0.6 * uNight + blind) * (1.0 + 2.0 * fade));

  /* Rolling interference bar: brighter, noisier, drifting down. */
  float barAt = fract(vUv.y + uTime * BAR_SPEED);
  float inBar = smoothstep(0.0, BAR_HEIGHT * 0.5, barAt) * (1.0 - smoothstep(BAR_HEIGHT * 0.5, BAR_HEIGHT, barAt));
  col += inBar * (BAR + s * 0.22) * (0.6 + n * 2.0);

  /* ---- weak link: sparkles, short dashes a line high, and now and then a
   * band of lines that is lost altogether. ---- */
  float dash = hash(floor(vUv.x * (90.0 - 130.0 * abs(lineRand)) + lineRand * 40.0 + 64.0), line, uFrame + 5.0);
  col = mix(col, vec3(step(0.45, hash(line, uFrame, 31.0))), step(1.0 - 0.13 * fade * fade * fade, dash) * 0.85);
  float lostAt = hash(floor(uTime * 12.0), 41.0, 6.0);
  float lost = step(hash(floor(uTime * 12.0), 43.0, 8.0), fade * 0.8 - 0.2) * step(abs(vUv.y - lostAt), 0.02 + 0.09 * fade);
  col = mix(col, vec3(hash(floor(vUv.x * uSource.x / 5.0), line, uFrame + 9.0)), lost * 0.8);

  /* ---- no signal: snow over the ghost of the picture. Snow is streaky,
   * with dark hum bars rolling through it. ---- */
  float streak = hash(floor(vUv.x * uSource.x / 3.0), line, uFrame + 1.0);
  float fine = hash(floor(vUv.x * uSource.x), line + 8192.0, uFrame);
  float snow = mix(streak, fine, 0.45);
  snow = clamp((snow - 0.5) * 1.5 + 0.47, 0.0, 1.0);
  float hum = 0.82 + 0.18 * sin((vUv.y * 2.3 - uTime * 0.8) * 6.2832);
  col = mix(col, vec3(snow * hum), SNOW * pow(s, 2.2));

  /* ---- display: scan lines ---- */
  col *= 1.0 - uScan * (0.5 + 0.5 * cos(vUv.y * uLines * 6.2832));

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
