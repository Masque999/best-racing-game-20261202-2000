// Car specs and arcade physics: acceleration, steering with speed-sensitive
// grip, drifting, grass slowdown, and car-to-car nudges. No external assets:
// every car is drawn from its spec (colour, body style, number).

import { CENTRE_COUNT, TRACK, nearestSample, lateralOffset, isOffTrack } from './track.js';

export const CARS = [
  { id: 'comet', name: 'Comet GT', color: '#ffb020', dark: '#8a5a00', body: 'coupe',
    topSpeed: 640, accel: 430, brake: 700, grip: 0.90, steer: 2.55,
    blurb: 'Balanced coupe<br>Top 238 &middot; Grip high' },
  { id: 'falcon', name: 'Falcon Dart', color: '#19c2e6', dark: '#075a6e', body: 'open',
    topSpeed: 705, accel: 360, brake: 640, grip: 0.84, steer: 2.75,
    blurb: 'Open-wheeler<br>Top 262 &middot; Lively rear' },
  { id: 'badger', name: 'Badger Hauler', color: '#ff5a3c', dark: '#7a1e0d', body: 'truck',
    topSpeed: 595, accel: 510, brake: 760, grip: 0.97, steer: 2.35,
    blurb: 'Chunky hauler<br>Top 221 &middot; Plants itself' },
  { id: 'violet', name: 'Violet Wasp', color: '#b678ff', dark: '#4c1d8a', body: 'open',
    topSpeed: 668, accel: 400, brake: 680, grip: 0.88, steer: 2.65,
    blurb: 'Waspish single-seater<br>Top 248 &middot; Darty' },
];

// km/h shown on the HUD for a world speed (world units per second).
export function speedKmh(v) { return Math.round((v / 640) * 238); }

export function makeCar(spec, slot, number) {
  return {
    spec, number,
    x: slot.x, y: slot.y, angle: slot.angle,
    speed: 0,                 // forward speed along heading (can go slightly negative)
    velX: 0, velY: 0,         // actual velocity vector (drifting splits it from heading)
    steer: 0, throttle: 0, braking: false, drifting: false,
    sample: slot.sample, distToCentre: 0, offTrack: false,
    progress: 0,              // laps * CENTRE_COUNT + sample, for ranking
    lap: 1, finished: false, finishTime: null,
    lapTimes: [], lapStartTime: 0, nextCheckpoint: 1,
    skid: 0,                  // 0..1 how hard the tyres are sliding right now
    spin: 0,                  // wobble after a shunt
  };
}

// One physics step. `input` = { throttle: -1..1, steer: -1..1, drift: bool }.
// Returns events the game loop turns into effects: { skidding, onGrass }.
export function stepCar(car, input, dt) {
  const s = car.spec;
  const events = { skidding: false, onGrass: false };

  // --- longitudinal ---
  if (input.throttle > 0) {
    const eff = car.offTrack ? 0.45 : 1;
    car.speed += s.accel * eff * input.throttle * dt;
  } else if (input.throttle < 0) {
    if (car.speed > 12) car.speed += s.brake * input.throttle * dt; // braking
    else car.speed += s.accel * 0.55 * input.throttle * dt;        // reversing
  }
  // drag + rolling resistance
  car.speed -= car.speed * 0.35 * dt;
  if (car.offTrack) car.speed -= car.speed * 0.9 * dt;
  const cap = car.offTrack ? s.topSpeed * 0.42 : s.topSpeed;
  if (car.speed > cap) car.speed = cap;
  if (car.speed < -140) car.speed = -140;
  if (Math.abs(car.speed) < 4 && input.throttle === 0) car.speed = 0;

  // --- steering: sharper at low speed, duller flat-out; drift loosens the rear ---
  const speedFactor = Math.min(1, Math.abs(car.speed) / 260);
  const steerAuthority = s.steer * (1.15 - 0.55 * speedFactor);
  const targetSteer = input.steer * steerAuthority * Math.sign(car.speed || 1);
  car.steer += (targetSteer - car.steer) * Math.min(1, dt * 9);
  car.angle += car.steer * dt * (0.55 + 0.45 * speedFactor);
  if (car.spin !== 0) {
    car.angle += car.spin * dt;
    car.spin *= Math.max(0, 1 - dt * 2.2);
    if (Math.abs(car.spin) < 0.02) car.spin = 0;
  }

  // --- velocity: heading velocity blended toward grip; drift keeps the slide ---
  const grip = input.drift ? s.grip * 0.45 : s.grip;
  const blend = 1 - Math.pow(1 - grip, dt * 60);
  const hx = Math.cos(car.angle);
  const hy = Math.sin(car.angle);
  const wantX = hx * car.speed;
  const wantY = hy * car.speed;
  car.velX += (wantX - car.velX) * blend;
  car.velY += (wantY - car.velY) * blend;
  car.x += car.velX * dt;
  car.y += car.velY * dt;

  // --- how much are we sliding sideways? (drives skid marks + sound) ---
  const fwd = car.velX * hx + car.velY * hy;
  const lat = -car.velX * hy + car.velY * hx;
  car.skid = Math.min(1, Math.abs(lat) / 260);
  events.skidding = car.skid > 0.35 && Math.abs(fwd) > 180;

  // --- track position ---
  const near = nearestSample(car.x, car.y, car.sample);
  car.sample = near.index;
  car.distToCentre = near.dist;
  car.offTrack = isOffTrack(near.dist);
  events.onGrass = car.offTrack && Math.abs(car.speed) > 60;

  // --- lap + checkpoint progress ---
  const q = Math.floor((car.sample / CENTRE_COUNT) * 4);
  if (q === car.nextCheckpoint % 4) car.nextCheckpoint++;
  if (car.sample < CENTRE_COUNT * 0.04 && car.nextCheckpoint >= 4 && !car.finished) {
    const lapTime = car.lapStartTime > 0 ? performance.now() - car.lapStartTime : 0;
    if (car.lapStartTime > 0) car.lapTimes.push(lapTime);
    car.lapStartTime = performance.now();
    car.nextCheckpoint = 1;
    if (car.lap >= TRACK.laps) {
      car.finished = true;
      car.finishTime = performance.now();
    } else {
      car.lap++;
    }
  }
  // Ranking progress: laps completed, then distance along the current lap.
  // A finished car ranks above the field, ordered by its finish time.
  if (car.finished) car.progress = 1000000 - (car.finishTime || 0) / 1000;
  else car.progress = (car.lap - 1) * CENTRE_COUNT + car.sample;
  return events;
}

// Soft circle shove between two cars: push apart, swap a little speed, wobble.
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 44;
  if (d >= min || d === 0) return false;
  const nx = dx / d;
  const ny = dy / d;
  const push = (min - d) / 2;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  const rel = (b.velX - a.velX) * nx + (b.velY - a.velY) * ny;
  if (rel < 0) {
    const imp = -rel * 0.45;
    a.velX -= nx * imp; a.velY -= ny * imp;
    b.velX += nx * imp; b.velY += ny * imp;
    a.speed *= 0.97; b.speed *= 0.97;
    a.spin += (Math.random() - 0.5) * 0.9;
    b.spin += (Math.random() - 0.5) * 0.9;
    return true;
  }
  return false;
}

// Lateral offset from the racing line, for AI and for the minimap.
export function carLateral(car) {
  return lateralOffset(car.x, car.y, car.sample);
}
