/*
 * flight.js: one drone's flight, stepped at 1 kHz. It owns everything that
 * must happen per physics step: feeding sticks at the radio rate, re-aiming
 * the ground plane, stepping, keeping the two states the renderer
 * interpolates between, and turning what the craft touched into contact
 * events. The men and the vehicle go on in the same steps, so they are
 * solid where they are drawn. Pure: no DOM, no Three.js, so missions can be
 * tested under Bun.
 *
 *   const flight = createFlight(sim);
 *   flight.load(terrain, vehicles, people);   upload the world; vehicles is
 *                                             placeHunt's, people createPeople's
 *   flight.load(terrain, vehicles, people, { target });
 *                                          target: { type: 'washer', x, y, z,
 *                                          heading } or null, a washing
 *                                          machine standing at z, solid
 *   flight.spawn({ x, y, yaw }, { keepWorld, air });
 *                                          a new bird, parked, disarmed; or
 *                                          with air, { altitude } in metres,
 *                                          hanging level over that point with
 *                                          its motors running. The
 *                                          vehicle goes back to its start;
 *                                          with keepWorld it and the men go
 *                                          on from where they are. The men
 *                                          are never rewound: a retry makes
 *                                          new ones and loads again.
 *   flight.advance(steps, sticks, onContact);
 *   flight.coast(ms);                      the world goes on with no bird up
 *   flight.trigger();                      the player's own detonation: the
 *                                          next advance reports it and stops
 *                                          being asked. False with the motors
 *                                          off, the charge is not live yet
 *   flight.stopVehicle(slot);              it stands where it is from now on.
 *                                          Done here by itself when a man
 *                                          jumps off or it is struck
 *
 * The men are stepped every TICK_MS of world time, whether by advance or by
 * coast, and take the physics slots after the vehicles. A dead man is not
 * solid. The washing machine takes the slot after the men. A hunt has at most
 * one vehicle, and stopping it stops the vehicle
 * clock for good.
 *
 * CONTACT EVENTS, passed to onContact(event); return true to stop stepping
 * at once (the rest of the frame's steps are dropped):
 *   {
 *     type: 'contact',
 *     kind,       'ground' | 'tree' | 'house' | 'vehicle' | 'person'
 *                 | 'washer'   the washing machine
 *                 | 'shot'     a bullet has brought the bird down
 *                 | 'trigger'  the player set it off
 *     speed,      m/s. Ground: the craft's speed before the touch. Tree or
 *                 house: closing speed. Vehicle: speed relative to the
 *                 vehicle's surface where it touched. Person: relative
 *                 to him. Shot and trigger: the craft's speed.
 *     crash,      true when speed >= CRASH_SPEED; always true for a
 *                 vehicle, a person, the washing machine, a shot and
 *                 the trigger
 *     time,       seconds since spawn
 *     pos,        { x, y, z } of the craft
 *     index,      tree or house: its index in terrain.trees / .houses
 *     person,     person: whom it struck; shot: who fired
 *     vehicle,    vehicle: its slot (index in the hunt's vehicles)
 *     part,       vehicle: 0 hull, 1 camera lens, 2 propeller
 *     point,      vehicle: { x, y, z } world contact point
 *     local,      vehicle: { along, across, up } the point in the vehicle's
 *                 own frame, metres: along + toward its nose, across + to
 *                 its left, up from the road under its centre
 *   }
 * An event fires when a contact BEGINS, not for every step it lasts.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { STATE_DOUBLES, ST } from './sim.js';
import { makeVehiclePoses, readVehiclePoses, readContacts, makeContactReport, readVehicleContacts, setVehicleClock, setMover, clearSlot } from './world.js';
import { uploadWorld, seatVehicle } from './upload.js';
import { createGroundAimer } from './ground.js';
import { eulerFromQuat, quatFromYaw } from './attitude.js';
import { bodyBox } from '../targets/body.js';
import { VEHICLE_LAYOUT } from '../targets/layout.js';
import { GRAVITY_SCALE, AIR_SCALE, RC_HZ, PARKED_HEIGHT, CRASH_SPEED, ARM_THROTTLE_LOW, ARM_THROTTLE_START } from '../config/flight.js';

const RC_EVERY = Math.round(1000 / RC_HZ);
/* The men are stepped this often, and their boxes moved. */
export const TICK_MS = 20;
/* Any kind of contact that is the end whatever its speed. */
const ALWAYS_CRASH = new Set(['vehicle', 'person', 'washer', 'shot', 'trigger']);
/* The slowest the module drives a vehicle. A standing one is seated at this
 * speed and its clock held, so it keeps its heading and its solid box. */
const STANDING_SPEED = 0.1;
/* The washing machine, metres: half its width, and its height. The box is
 * upright and axis aligned, whatever its heading. */
const WASHER_HALF = 0.3;
const WASHER_HEIGHT = 0.85;
const FLAT = { size: 0, heightAt: () => 0, roads: [], trees: [], houses: [] };

export function makeTelemetry() {
  return {
    time: 0, armed: false, armState: 'wait-low', mode: 'ACRO',
    throttle: 0, speed: 0, climb: 0, altitude: 0,
    roll: 0, pitch: 0, heading: 0,
    volts: 0, amps: 0,
    pos: { x: 0, y: 0, z: 0 },
    vel: { x: 0, y: 0, z: 0 },
  };
}

export function createFlight(sim) {
  sim.setGravity(GRAVITY_SCALE);
  sim.setAir(AIR_SCALE);

  let terrain = FLAT;
  let world = { shapes: [], roads: 0, vehicles: 0 };
  let ground = createGroundAimer(sim, terrain);
  let step = 0;
  let onGround = true;
  let touching = false;
  let touchingVehicle = false;
  let touchingPerson = false;
  let touchingWasher = false;
  let throttle = 0;
  let vehicles = [];
  let people = null;
  /* The washing machine, and the slot its box is in, or null and -1. */
  let washer = null;
  let washerSlot = -1;
  /* World time in steps since load, and the vehicles' clock, which stops
   * when one of them does. */
  let worldStep = 0;
  let clock = 0;
  const standing = new Set();
  let pulled = false;
  let shotBy = null;
  const drone = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, armed: false };
  const box = {};
  let angleMode = false;
  const report = makeContactReport();
  const euler = { roll: 0, pitch: 0, heading: 0 };

  const flight = {
    /* The state before and after the latest step: raw 20-double blocks
     * (offsets in sim.js ST). The renderer interpolates prev -> curr. */
    prev: new Float64Array(STATE_DOUBLES),
    curr: new Float64Array(STATE_DOUBLES),
    /* Slot i is vehicle i. Refreshed by advance, coast and spawn. A
     * vehicle that stands has speed 0. */
    vehiclePoses: makeVehiclePoses(),
    /* 'wait-low': throttle must come down first. 'ready': raise throttle or
     * call arm(). 'armed': motors live. */
    armState: 'wait-low',

    get armed() { return flight.armState === 'armed'; },
    get angleMode() { return angleMode; },
    get terrain() { return terrain; },

    /* Upload a map and who is on it. Call spawn after. */
    load(nextTerrain, nextVehicles = [], nextPeople = null, { target = null } = {}) {
      terrain = nextTerrain;
      vehicles = nextVehicles;
      people = nextPeople;
      world = uploadWorld(sim, terrain, vehicles);
      ground = createGroundAimer(sim, terrain);
      washer = target;
      washerSlot = target ? world.vehicles + (people ? people.list.length : 0) : -1;
      if (target) placeWasher();
      worldStep = 0;
      clock = 0;
      standing.clear();
    },

    /* Park on the terrain at (x, y) facing yaw, motors held; or in the air
     * over it. The module takes a pose but no velocity and starts its motors
     * from rest, so a bird in the air sags about 0.4 m while they catch. */
    spawn({ x = 0, y = 0, yaw = 0 } = {}, { keepWorld = false, air = null } = {}) {
      sim.reset();
      if (!keepWorld) {
        for (const slot of standing) seatVehicle(sim, slot, vehicles[slot]);
        standing.clear();
        worldStep = 0;
        clock = 0;
        setVehicleClock(sim, 0);
      }
      const q = quatFromYaw(yaw);
      sim.setPose(x, y, terrain.heightAt(x, y) + (air ? air.altitude : PARKED_HEIGHT), q[0], q[1], q[2], q[3], true);
      ground.aim(x, y, true);
      sim.holdMotors(!air);
      readContacts(sim, report);
      step = 0;
      onGround = !air;
      touching = false;
      touchingVehicle = false;
      touchingPerson = false;
      touchingWasher = false;
      pulled = false;
      shotBy = null;
      throttle = 0;
      flight.armState = air ? 'armed' : 'wait-low';
      sim.readInto(flight.curr);
      flight.prev.set(flight.curr);
      readPoses();
      placeMen();
    },

    /* Start the motors now. Refused (false) unless the throttle is low. */
    arm() {
      if (flight.armState !== 'ready') return false;
      flight.armState = 'armed';
      sim.holdMotors(false);
      return true;
    },

    /* Stop the motors. The throttle must come down before the next arm. */
    disarm() {
      flight.armState = 'wait-low';
      sim.holdMotors(true);
    },

    trigger() {
      if (!flight.armed) return false;
      pulled = true;
      return true;
    },

    stopVehicle(slot) {
      if (standing.has(slot) || !vehicles[slot]) return;
      readVehiclePoses(sim, flight.vehiclePoses);
      seatVehicle(sim, slot, vehicles[slot], flight.vehiclePoses[slot].distance, STANDING_SPEED);
      standing.add(slot);
      clock = 0;
      setVehicleClock(sim, 0);
      readPoses();
    },

    coast(ms) {
      for (let left = ms; left > 0;) {
        const step = Math.min(left, TICK_MS - (worldStep % TICK_MS));
        worldStep += step;
        if (standing.size === 0) clock += step;
        left -= step;
        if (worldStep % TICK_MS === 0) {
          setVehicleClock(sim, clock);
          tick(null);
        }
      }
      setVehicleClock(sim, clock);
      readPoses();
      if (people) people.ride(flight.vehiclePoses);
    },

    setAngleMode(on) {
      angleMode = Boolean(on);
      sim.setAngleMode(angleMode);
    },

    /*
     * Advance `steps` milliseconds with these sticks ({ roll, pitch, yaw }
     * -1..+1, throttle 0..1) held for all of them. Returns the steps taken.
     */
    advance(steps, sticks, onContact) {
      throttle = sticks.throttle;
      if (flight.armState === 'wait-low' && throttle < ARM_THROTTLE_LOW) flight.armState = 'ready';
      if (flight.armState === 'ready' && throttle > ARM_THROTTLE_START) flight.arm();
      const watchWorld = world.shapes.length > 0 || world.vehicles > 0 || people !== null || washer !== null;
      let taken = 0;
      while (taken < steps) {
        if (step % RC_EVERY === 0) {
          sim.input(step / 1000, sticks.roll, sticks.pitch, sticks.yaw, throttle);
        }
        const curr = flight.prev;
        flight.prev = flight.curr;
        flight.curr = curr;
        ground.aim(flight.prev[ST.X], flight.prev[ST.Y]);
        sim.step(1);
        sim.readInto(curr);
        step += 1;
        taken += 1;
        worldStep += 1;
        if (standing.size === 0) clock += 1;
        if (worldStep % TICK_MS === 0) {
          drone.x = curr[ST.X]; drone.y = curr[ST.Y]; drone.z = curr[ST.Z];
          drone.vx = curr[ST.VX]; drone.vy = curr[ST.VY]; drone.vz = curr[ST.VZ];
          drone.armed = flight.armed;
          tick(drone);
        }
        if (detectContacts(curr, watchWorld, onContact)) break;
      }
      readPoses();
      if (people) people.ride(flight.vehiclePoses);
      return taken;
    },

    /* Numbers for the display, from the latest state. */
    telemetry(out = makeTelemetry()) {
      const s = flight.curr;
      eulerFromQuat(s[ST.QW], s[ST.QX], s[ST.QY], s[ST.QZ], euler);
      out.time = s[ST.T];
      out.armed = flight.armed;
      out.armState = flight.armState;
      out.mode = angleMode ? 'ANGLE' : 'ACRO';
      out.throttle = throttle;
      out.speed = Math.hypot(s[ST.VX], s[ST.VY], s[ST.VZ]);
      out.climb = s[ST.VZ];
      /* The parked craft settles 2 mm into the surface; do not show -0.0. */
      out.altitude = Math.max(0, s[ST.Z] - terrain.heightAt(s[ST.X], s[ST.Y]) - PARKED_HEIGHT);
      out.roll = euler.roll;
      out.pitch = euler.pitch;
      out.heading = euler.heading;
      out.volts = s[ST.VOLTS];
      out.amps = s[ST.AMPS];
      out.pos.x = s[ST.X]; out.pos.y = s[ST.Y]; out.pos.z = s[ST.Z];
      out.vel.x = s[ST.VX]; out.vel.y = s[ST.VY]; out.vel.z = s[ST.VZ];
      return out;
    },
  };

  function readPoses() {
    if (world.vehicles === 0) return;
    readVehiclePoses(sim, flight.vehiclePoses);
    for (const slot of standing) {
      const pose = flight.vehiclePoses[slot];
      pose.speed = 0; pose.vx = 0; pose.vy = 0; pose.vz = 0; pose.yawRate = 0;
    }
  }

  /* TICK_MS of the men's lives, then their boxes. */
  function tick(bird) {
    if (standing.size > 0) setVehicleClock(sim, 0);
    if (!people) return;
    readPoses();
    const shooter = people.step(TICK_MS / 1000, bird, flight.vehiclePoses);
    if (shooter !== null) shotBy = shooter;
    placeMen();
  }

  function placeWasher() {
    const { x, y, z } = washer;
    setMover(sim, washerSlot, {
      x0: x - WASHER_HALF, y0: y - WASHER_HALF, z0: z, x1: x + WASHER_HALF, y1: y + WASHER_HALF, z1: z + WASHER_HEIGHT,
    });
  }

  function placeMen() {
    if (!people) return;
    people.vehicles.forEach((v, slot) => {
      if (v.stopped) flight.stopVehicle(slot);
    });
    people.list.forEach((p) => {
      const slot = world.vehicles + p.id;
      /* A man inside a vehicle's own box has none of his own. */
      const inside = p.vehicle !== null && !VEHICLE_LAYOUT[vehicles[p.vehicle].type].open;
      if (p.health === 'dead' || inside) clearSlot(sim, slot);
      else setMover(sim, slot, bodyBox(p, box), p.speed * Math.cos(p.heading), p.speed * Math.sin(p.heading));
    });
  }

  function baseEvent(kind, speed, s) {
    return {
      type: 'contact', kind, speed, crash: ALWAYS_CRASH.has(kind) || speed >= CRASH_SPEED,
      time: s[ST.T], pos: { x: s[ST.X], y: s[ST.Y], z: s[ST.Z] },
    };
  }

  /* True when the consumer asked to stop. */
  function detectContacts(s, watchWorld, onContact) {
    let stop = false;
    const before = flight.prev;
    let roofKind = null;
    let roofIndex = -1;

    if (pulled || shotBy !== null) {
      const event = baseEvent(pulled ? 'trigger' : 'shot', Math.hypot(s[ST.VX], s[ST.VY], s[ST.VZ]), s);
      if (!pulled) event.person = shotBy;
      pulled = false;
      shotBy = null;
      if (onContact && onContact(event) === true) return true;
    }
    if (watchWorld) {
      if (world.vehicles > 0) {
        const hits = readVehicleContacts(sim);
        if (hits.length > 0 && !touchingVehicle && onContact) {
          stop = onContact(vehicleEvent(hits[0], before, s)) === true || stop;
        }
        touchingVehicle = hits.length > 0;
      }
      readContacts(sim, report);
      const washed = washer !== null && report.steps > 0 && report.vehicle === washerSlot;
      if (washed && !touchingWasher && onContact) {
        const speed = Math.hypot(before[ST.VX], before[ST.VY], before[ST.VZ]);
        stop = onContact(baseEvent('washer', speed, s)) === true || stop;
      }
      touchingWasher = washed;
      const struck = !washed && report.steps > 0 && report.vehicle >= world.vehicles ? report.vehicle - world.vehicles : -1;
      if (struck >= 0 && !touchingPerson && onContact) {
        stop = onContact(personEvent(people.list[struck], before, s)) === true || stop;
      }
      touchingPerson = struck >= 0;
      if (report.steps > 0 && report.shape >= 0) {
        const shape = world.shapes[report.shape];
        if (!touching && onContact) {
          const event = baseEvent(shape.kind, report.closingSpeed, s);
          event.index = shape.index;
          stop = onContact(event) === true || stop;
        }
        touching = true;
      } else {
        touching = false;
      }
      if (report.support >= 0) {
        roofKind = world.shapes[report.support].kind;
        roofIndex = world.shapes[report.support].index;
      }
    }

    /* The ground plane, or a roof standing in for it. */
    const down = sim.groundContacts() > 0;
    if (down && !onGround && onContact) {
      const speed = Math.hypot(before[ST.VX], before[ST.VY], before[ST.VZ]);
      const event = baseEvent(roofKind ?? 'ground', speed, s);
      if (roofKind) event.index = roofIndex;
      stop = onContact(event) === true || stop;
    }
    onGround = down;
    return stop;
  }

  function personEvent(p, before, s) {
    const vx = p.speed * Math.cos(p.heading);
    const vy = p.speed * Math.sin(p.heading);
    const event = baseEvent('person', Math.hypot(before[ST.VX] - vx, before[ST.VY] - vy, before[ST.VZ]), s);
    event.person = p.id;
    return event;
  }

  function vehicleEvent(hit, before, s) {
    readPoses();
    const pose = flight.vehiclePoses[hit.slot];
    const stands = standing.has(hit.slot);
    const speed = Math.hypot(before[ST.VX] - (stands ? 0 : hit.vx), before[ST.VY] - (stands ? 0 : hit.vy), before[ST.VZ] - (stands ? 0 : hit.vz));
    const event = baseEvent('vehicle', speed, s);
    const dx = hit.x - pose.x;
    const dy = hit.y - pose.y;
    event.vehicle = hit.slot;
    event.part = hit.part;
    event.point = { x: hit.x, y: hit.y, z: hit.z };
    event.local = { along: dx * pose.hx + dy * pose.hy, across: dy * pose.hx - dx * pose.hy, up: hit.z - pose.z };
    return event;
  }

  flight.spawn();
  return flight;
}
