/*
 * ground.js: keep the module's single ground plane on the terrain under the
 * drone. The module has one infinite plane; the map has hills. Each step
 * the plane is re-aimed to the tangent of the terrain below the craft,
 * which costs three heightAt calls and one trivial module call
 * (docs/physics-notes.md, "Ground under hills").
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { GROUND_MU, GROUND_E, GROUND_MAX_SLOPE } from '../config/flight.js';

/* Finite-difference span for the slope, metres. */
const EPS = 0.5;
/* The plane is kept until the craft has moved this far in plan, metres. */
const REAIM_DISTANCE = 0.1;

function clampSlope(s) {
  return s > GROUND_MAX_SLOPE ? GROUND_MAX_SLOPE : s < -GROUND_MAX_SLOPE ? -GROUND_MAX_SLOPE : s;
}

/*
 * createGroundAimer(sim, terrain) -> {
 *   aim(x, y, force)   re-aim the plane under physics point (x, y)
 *   height             terrain height at the last aimed point, metres
 * }
 * sim.reset() switches the plane off, so call aim(x, y, true) after it.
 */
export function createGroundAimer(sim, terrain) {
  let lastX = NaN;
  let lastY = NaN;
  const aimer = {
    height: 0,
    aim(x, y, force = false) {
      const dx = x - lastX;
      const dy = y - lastY;
      if (!force && dx * dx + dy * dy < REAIM_DISTANCE * REAIM_DISTANCE) return;
      const h = terrain.heightAt(x, y);
      const sx = clampSlope((terrain.heightAt(x + EPS, y) - h) / EPS);
      const sy = clampSlope((terrain.heightAt(x, y + EPS) - h) / EPS);
      /* Math.sqrt is exact in IEEE 754, so this stays deterministic. */
      const inv = 1 / Math.sqrt(sx * sx + sy * sy + 1);
      sim.setGround(-sx * inv, -sy * inv, inv, x, y, h, GROUND_MU, GROUND_E);
      lastX = x;
      lastY = y;
      aimer.height = h;
    },
  };
  return aimer;
}
