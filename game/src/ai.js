// AI drivers: each follows the racing line with its own lateral offset and
// courage, brakes for corners it can see coming, and rubber-bands gently so
// the field stays close for a whole race.

import { CENTRE_COUNT, pointAhead, maxCurvatureAhead } from './track.js';

// Per-driver personality: line offset, how late they brake, top-speed nerve.
const PERSONAS = [
  { offset: -34, nerve: 0.98, brake: 1.05 },  // Vex: hugs the inside, late braker
  { offset: 30, nerve: 0.94, brake: 0.95 },   // Mira: wide line, early braker
  { offset: 0, nerve: 0.90, brake: 1.0 },     // Juno: middle of the road
];

export function makeDriver(index) {
  return { persona: PERSONAS[index % PERSONAS.length], wobble: Math.random() * 10 };
}

// Decide throttle / steering for one AI car this step.
// `gapToPlayer` in centreline samples: negative = AI ahead of the player.
export function driveAI(car, driver, dt, gapToPlayer) {
  const spec = car.spec;
  const p = driver.persona;

  // Rubber-band: a car far behind gets a little extra top speed, one far ahead
  // loses a little, so the pack never strings out. Capped at +/-7%.
  const gapUnits = gapToPlayer * 4;
  const band = Math.max(-0.07, Math.min(0.07, gapUnits / 6000));

  // Look ahead: further when fast. Aim at a point on the line, offset sideways.
  const speed = Math.abs(car.speed);
  const look = 90 + speed * 0.42;
  const target = pointAhead(car.sample, look);
  const h = target.heading;
  const tx = target.x + Math.cos(h + Math.PI / 2) * p.offset;
  const ty = target.y + Math.sin(h + Math.PI / 2) * p.offset;

  // Steer toward the target point.
  const want = Math.atan2(ty - car.y, tx - car.x);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Corner speed: the sharper the bend ahead, the slower we want to be.
  const curve = maxCurvatureAhead(car.sample, 260 + speed * 0.5);
  // Curvature ~0.02/sample is a kink, ~0.10 is the hairpin.
  const cornerSpeed = 660 - Math.min(430, curve * 5200);
  const wantSpeed = Math.min(spec.topSpeed * p.nerve * (1 + band), cornerSpeed * p.brake);

  // If we are pointing the wrong way (spun or shunted), reverse out of it.
  let throttle = 1;
  if (Math.abs(diff) > 1.9 && speed < 60) throttle = -0.7;
  else if (speed > wantSpeed) throttle = -0.55; // lift / brake
  else if (speed > wantSpeed * 0.92) throttle = 0.25;

  // Occasional human wobble so the AI line is not a dead-straight rail.
  const wob = Math.sin(performance.now() / 1400 + driver.wobble) * 0.06;

  return { throttle, steer: Math.max(-1, Math.min(1, steer + wob)), drift: false };
}

export function gapSamples(a, b) {
  // Signed distance in samples from b to a along the loop (a ahead = positive).
  let d = a.progress - b.progress;
  const lapLen = CENTRE_COUNT * 3;
  if (d > lapLen / 2) d -= lapLen;
  if (d < -lapLen / 2) d += lapLen;
  return d;
}
