// Flight model: a forgiving arcade kite-plane with real decisions.
// Throttle feeds speed, pitch trades speed for height, bank turns the nose,
// flaps buy lift at the cost of drag, gear and brake matter on the ground,
// fuel burns with throttle, and hard arrivals bend the airframe.

import { terrainHeight, RUNWAY, clamp } from './world.js';

export function newPlane() {
  return {
    x: 0, y: 9, z: -330,          // on the runway threshold, facing north
    heading: 0, pitch: 0, bank: 0, // radians; pitch up positive
    speed: 0, throttle: 0, vy: 0,
    fuel: 100, damage: 0, gear: true, flaps: 0,
    airborne: false, crashed: false, landed: false, stall: 0,
    prop: 0, shake: 0,
  };
}

const GRAV = 9.81;

export function stepFlight(p, input, dt, wind) {
  if (p.crashed) return;
  p.prop += dt * (4 + p.throttle * 46);
  p.throttle = clamp(p.throttle + input.throttle * dt * 0.55, 0, 1);
  if (p.fuel <= 0) p.throttle = 0;
  p.fuel = Math.max(0, p.fuel - dt * (0.22 + p.throttle * 1.15));

  // Controls answer at every speed, but bite harder with airflow.
  const authority = clamp(p.speed / 42, 0.25, 1.25);
  p.bank += (input.roll * 1.5 * authority - p.bank * 1.9) * dt;
  p.bank = clamp(p.bank, -1.25, 1.25);
  p.pitch += (input.pitch * 0.85 * authority - p.pitch * 1.15) * dt;
  p.pitch = clamp(p.pitch, -0.62, 0.55);

  const turnRate = Math.tan(p.bank) * GRAV / Math.max(p.speed, 18);
  p.heading += (turnRate + input.rudder * 0.22) * dt;

  // Energy: thrust - drag - gravity along the flight path.
  const drag = 0.0016 * p.speed * p.speed * (1 + p.flaps * 0.55 + (p.gear ? 0.16 : 0));
  const thrust = p.throttle * 17.5;
  p.speed += (thrust - drag - GRAV * Math.sin(p.pitch)) * dt;
  p.speed = clamp(p.speed, 0, 118);

  // Lift and stall: below flying speed the nose drops and height bleeds.
  const stallSpeed = 26 - p.flaps * 6;
  const lift = clamp((p.speed - stallSpeed) / 16, 0, 1);
  p.stall = p.airborne && p.speed < stallSpeed + 4 ? 1 : Math.max(0, p.stall - dt * 2);
  const sink = (1 - lift) * 13 + Math.abs(p.bank) * 2.2;
  p.vy = Math.sin(p.pitch) * p.speed * lift - sink + wind.lift;

  const vx = Math.sin(p.heading) * Math.cos(p.pitch) * p.speed + wind.x;
  const vz = Math.cos(p.heading) * Math.cos(p.pitch) * p.speed + wind.z;
  p.x += vx * dt; p.z += vz * dt; p.y += p.vy * dt;

  const ground = terrainHeight(p.x, p.z);
  const onStrip = Math.abs(p.x) < RUNWAY.halfWidth && Math.abs(p.z) < RUNWAY.halfLength;
  const floor = (onStrip ? 6 : ground) + 3.2;

  if (!p.airborne) {
    p.y = floor; p.vy = 0;
    if (input.brake) p.speed = Math.max(0, p.speed - 26 * dt);
    p.speed = Math.max(0, p.speed - 2.2 * dt);          // rolling resistance
    p.pitch = Math.max(p.pitch, 0);
    if (p.speed > stallSpeed + 7 && input.pitch > 0.15) { p.airborne = true; p.landed = false; }
    if (!onStrip && p.speed > 24) bend(p, dt * 14, 'rough ground');
  } else if (p.y <= floor) {
    // Touchdown: judge sink, bank, alignment and gear like a real arrival.
    const aligned = Math.abs(wrapAngle(p.heading)) < 0.35 || Math.abs(wrapAngle(p.heading - Math.PI)) < 0.35;
    const gentle = p.vy > -4.2 && Math.abs(p.bank) < 0.3;
    p.y = floor;
    if (onStrip && aligned && gentle && p.gear) {
      p.airborne = false; p.landed = true; p.pitch = 0; p.bank *= 0.4;
      p.touchdown = { sink: p.vy, speed: p.speed, quality: p.vy > -1.6 ? 'greased' : 'firm' };
    } else if (p.vy < -11 || Math.abs(p.bank) > 0.85 || p.speed > 78) {
      p.crashed = true; p.shake = 1;
      p.crashReason = !p.gear ? 'gear-up arrival' : p.vy < -11 ? 'stalled onto the ground' : 'too fast, too sideways';
    } else {
      bend(p, 16 + Math.abs(p.vy) * 3, onStrip ? 'bounced arrival' : 'field landing');
      p.airborne = false; p.landed = true; p.pitch = 0; p.bank *= 0.4;
      p.touchdown = { sink: p.vy, speed: p.speed, quality: 'rough' };
    }
  }
  if (p.damage >= 100) { p.crashed = true; p.crashReason = 'airframe gave up'; }
  p.shake = Math.max(0, p.shake - dt * 1.6);
}

function bend(p, amount, why) {
  p.damage = Math.min(100, p.damage + amount);
  p.shake = Math.min(1, p.shake + 0.55);
  p.lastBend = why;
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
export function headingDeg(p) {
  return ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
}
