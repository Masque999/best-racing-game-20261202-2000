// Ember Ridge Grand Prix — boot, game loop, race state machine, camera, and
// the demo mode the screenshots use (?demo=grid|race|drift|finish stages a
// real race state with the game's own code, no mocks).

import { CARS, makeCar, stepCar, collideCars } from './car.js';
import { CENTRE, CENTRE_COUNT, TRACK, centreHeading, centreCurvature, gridSlot } from './track.js';
import { makeDriver, driveAI, gapSamples } from './ai.js';
import { makeParticles, addSkidMark, addDust, addSmoke, addSparks, addConfetti, stepParticles } from './particles.js';
import { prerenderTrack, drawWorld, drawMinimap } from './render.js';
import { makeInput, bindInput, readDrive, pressed } from './input.js';
import { makeAudio, unlockAudio, countBeep, lapBeep, fanfare, updateEngineSound, silenceEngine } from './audio.js';
import { buildCarPicker, refreshCarPicker, showScreen, updateHUD, showMessage, hideMessage, setLights, hideLights, showResults, formatTime } from './hud.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const minimap = document.getElementById('minimap');

const trackLayer = prerenderTrack();
const input = makeInput();
bindInput(input, canvas);
const audio = makeAudio();
const particles = makeParticles();

const state = {
  mode: 'menu',           // menu | countdown | racing | paused | finished
  cars: [],
  player: null,
  drivers: [],
  selectedSpec: CARS[0],
  raceStart: 0,
  countStep: 0,
  countTimer: 0,
  resultsAt: 0,
  finishShown: false,
  cam: { x: 0, y: 0, zoom: 0.8 },
  lastPlayerLap: 1,
  demo: null,
  demoStart: 0,
  demoDriver: null,
};

function resize() {
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

// Put a car at a centreline sample on a given lap, with speed and a lateral offset.
function placeCarAt(car, sample, lap, speed, lateral) {
  const i = ((sample % CENTRE_COUNT) + CENTRE_COUNT) % CENTRE_COUNT;
  const h = centreHeading(i);
  const nx = Math.cos(h + Math.PI / 2);
  const ny = Math.sin(h + Math.PI / 2);
  car.x = CENTRE[i][0] + nx * lateral;
  car.y = CENTRE[i][1] + ny * lateral;
  car.angle = h;
  car.speed = speed;
  car.velX = Math.cos(h) * speed;
  car.velY = Math.sin(h) * speed;
  car.sample = i;
  car.lap = lap;
  car.nextCheckpoint = Math.floor((i / CENTRE_COUNT) * 4) + 1;
  car.lapStartTime = performance.now() - 42000;
  car.raceStart = state.raceStart;
  car.distToCentre = Math.abs(lateral);
  car.offTrack = false;
  car.finished = false;
  car.finishTime = null;
  car.lapTimes = [];
  car.progress = (lap - 1) * CENTRE_COUNT + i;
}

function setupRace() {
  const order = [state.selectedSpec, ...CARS.filter((c) => c.id !== state.selectedSpec.id)];
  state.cars = order.map((spec, i) => makeCar(spec, gridSlot(i), i + 1));
  state.player = state.cars[0];
  // Player starts last so there is a field to fight through.
  const tmp = state.cars[0];
  state.cars[0] = state.cars[3];
  state.cars[3] = tmp;
  state.cars.forEach((car, i) => {
    const slot = gridSlot(i);
    car.x = slot.x; car.y = slot.y; car.angle = slot.angle; car.sample = slot.sample;
    car.number = i + 1;
  });
  state.player = state.cars[3];
  state.drivers = state.cars.map((car, i) => (car === state.player ? null : makeDriver(i)));
  state.lastPlayerLap = 1;
  state.finishShown = false;
  state.raceStart = 0;
}

function startCountdown() {
  setupRace();
  state.mode = 'countdown';
  state.countStep = 0;
  state.countTimer = 0;
  hideMessage();
  showScreen(null);
  setLights(1, false);
  countBeep(audio, 0);
  unlockAudio(audio);
}

function goRace() {
  state.mode = 'racing';
  state.raceStart = performance.now();
  for (const car of state.cars) {
    car.lapStartTime = state.raceStart;
    car.raceStart = state.raceStart;
  }
  hideLights();
  setLights(0, true);
  window.setTimeout(hideLights, 900);
  countBeep(audio, 3);
  showMessage('GO!', '', 900);
}

function finishRace() {
  state.mode = 'finished';
  state.resultsAt = performance.now();
  fanfare(audio);
  addConfetti(particles, state.player.x, state.player.y - 40);
  silenceEngine(audio);
  window.setTimeout(() => showResults(state.cars, state.player), 1600);
}

function restartRace() {
  startCountdown();
}

function togglePause() {
  if (state.mode === 'racing') {
    state.mode = 'paused';
    showScreen('paused');
    silenceEngine(audio);
  } else if (state.mode === 'paused') {
    state.mode = 'racing';
    showScreen(null);
  }
}

// --- demo mode: stage a genuine race state for screenshots -----------------
function hairpinSample() {
  let best = 0;
  let bestC = 0;
  for (let i = 0; i < CENTRE_COUNT; i++) {
    const c = Math.abs(centreCurvature(i));
    if (c > bestC) { bestC = c; best = i; }
  }
  return best;
}

function setupDemo(kind) {
  state.demo = kind;
  state.demoStart = performance.now();
  state.demoDriver = makeDriver(2);
  setupRace();
  state.mode = 'racing';
  state.raceStart = performance.now() - 95000;
  for (const car of state.cars) {
    car.lapStartTime = state.raceStart;
    car.raceStart = state.raceStart;
  }
  showScreen(null);
  hideLights();
  if (kind === 'grid') {
    state.mode = 'countdown';
    state.countStep = 3;
    setLights(3, false);
    return;
  }
  if (kind === 'race') {
    // Cover shot: lap 3, player 2nd, flat out down the long home straight
    // at over 200 km/h with the leader just ahead. (The finish line itself
    // is the star of the grid and drift shots; this one sells the speed.)
    // NOTE: placeCarAt takes a sample index; one sample is 4 world units.
    // The home straight runs ~1000 units past the line; stage the pack
    // mid-straight so the shot is three cars on the straight, not in the bend.
    const S = (units) => Math.round(units / 4);
    placeCarAt(state.player, S(600), 3, 600, -14);
    placeCarAt(state.cars[0], S(760), 3, 610, 26);
    placeCarAt(state.cars[1], S(280), 3, 590, -40);
    placeCarAt(state.cars[2], CENTRE_COUNT - S(200), 2, 560, 10);
    state.player.lapTimes = [48230, 46110];
    state.lastPlayerLap = 3;
    return;
  }
  if (kind === 'drift') {
    const hp = hairpinSample();
    placeCarAt(state.player, hp - 160, 2, 440, 10);
    state.player.angle = centreHeading(hp - 160) + 0.3; // already sliding
    state.player.velX = Math.cos(centreHeading(hp - 160)) * 440;
    state.player.velY = Math.sin(centreHeading(hp - 160)) * 440;
    placeCarAt(state.cars[0], hp + 120, 2, 430, -35);
    placeCarAt(state.cars[1], hp - 260, 2, 440, 45);
    placeCarAt(state.cars[2], Math.floor(CENTRE_COUNT * 0.3), 1, 480, 0);
    // Lay a few skid marks into the corner so the drift reads at once.
    for (let k = 0; k < 26; k++) {
      const i = (hp - 90 + k * 3 + CENTRE_COUNT) % CENTRE_COUNT;
      const h = centreHeading(i);
      const nx = Math.cos(h + Math.PI / 2);
      const ny = Math.sin(h + Math.PI / 2);
      addSkidMark(particles,
        CENTRE[i][0] + nx * 24, CENTRE[i][1] + ny * 24,
        CENTRE[(i + 2) % CENTRE_COUNT][0] + nx * 24, CENTRE[(i + 2) % CENTRE_COUNT][1] + ny * 24,
        0.8);
    }
    state.player.lapTimes = [47880, 46110];
    state.lastPlayerLap = 2;
    return;
  }
  if (kind === 'finish') {
    placeCarAt(state.player, 120, TRACK.laps, 120, 0);
    state.player.finished = true;
    state.player.finishTime = performance.now() - 1500;
    state.player.lapTimes = [48230, 46110, 44980];
    state.cars[0].finished = true;
    state.cars[0].finishTime = performance.now() - 400;
    state.cars[0].lapTimes = [49100, 47200, 45800];
    state.cars[1].lap = 3;
    state.cars[1].sample = Math.floor(CENTRE_COUNT * 0.6);
    state.cars[2].lap = 3;
    state.cars[2].sample = Math.floor(CENTRE_COUNT * 0.3);
    state.mode = 'finished';
    state.resultsAt = performance.now();
    addConfetti(particles, state.player.x, state.player.y - 40);
    showResults(state.cars, state.player);
  }
}

function demoDrive(car, dt) {
  // Scripted hands for the demo shots: the player still drives with the real
  // physics. In the race shot the AI line keeps it on the road at full pace;
  // in the drift shot it slides into the hairpin for the first second, then
  // the AI gathers it up again.
  const elapsed = (performance.now() - state.demoStart) / 1000;
  if (state.demo === 'drift' && elapsed < 1.0) {
    return { throttle: 0.8, steer: -0.7, drift: true };
  }
  const drive = driveAI(car, state.demoDriver, dt, 0);
  if (state.demo === 'drift') drive.drift = true;
  return drive;
}

// --- main loop ---------------------------------------------------------------
let last = performance.now();

function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  // Global keys.
  if (pressed(input, 'm')) { audio.enabled = !audio.enabled; input.keys.delete('m'); }
  if (state.mode === 'menu' && pressed(input, 'enter')) { startCountdown(); input.keys.delete('enter'); }
  if ((state.mode === 'racing' || state.mode === 'paused') && pressed(input, 'p', 'escape')) {
    togglePause(); input.keys.delete('p'); input.keys.delete('escape');
  }
  if ((state.mode === 'racing' || state.mode === 'paused' || state.mode === 'finished') && pressed(input, 'r')) {
    restartRace(); input.keys.delete('r');
  }
  if (state.mode === 'finished' && pressed(input, 'enter')) { restartRace(); input.keys.delete('enter'); }

  if (state.mode === 'countdown' && state.demo !== 'grid') {
    state.countTimer += dt;
    const step = Math.floor(state.countTimer);
    if (step !== state.countStep && step <= 3) {
      state.countStep = step;
      if (step < 3) { setLights(step + 1, false); countBeep(audio, step); }
    }
    if (state.countTimer >= 3) goRace();
  }

  if (state.mode === 'racing') {
    const p = state.player;
    const playerInput = state.demo ? demoDrive(p, dt) : readDrive(input, window.innerWidth);
    input.mouseSteer = state.mode === 'racing' && !state.demo;

    for (const car of state.cars) {
      let drive;
      if (car === p) drive = playerInput;
      else {
        const drv = state.drivers[state.cars.indexOf(car)];
        drive = driveAI(car, drv, dt, gapSamples(car, p));
      }
      const before = { x: car.x, y: car.y };
      const events = stepCar(car, drive, dt);
      if (events.skidding) {
        const h = car.angle;
        const bx = car.x - Math.cos(h) * 16;
        const by = car.y - Math.sin(h) * 16;
        addSkidMark(particles, before.x, before.y, bx, by, car.skid);
        if (Math.random() < 0.5) addSmoke(particles, bx, by);
      }
      if (events.onGrass && Math.random() < 0.6) addDust(particles, car.x, car.y, 1);
    }
    // Car-to-car shunts.
    for (let i = 0; i < state.cars.length; i++) {
      for (let j = i + 1; j < state.cars.length; j++) {
        if (collideCars(state.cars[i], state.cars[j])) {
          addSparks(particles, (state.cars[i].x + state.cars[j].x) / 2, (state.cars[i].y + state.cars[j].y) / 2);
        }
      }
    }
    // Lap / finish announcements for the player.
    if (p.lap !== state.lastPlayerLap) {
      state.lastPlayerLap = p.lap;
      if (!p.finished) {
        lapBeep(audio);
        showMessage(`LAP ${p.lap}/${TRACK.laps}`, p.lap === TRACK.laps ? 'Final lap — make it count' : '', 1600);
      }
    }
    if (p.finished && !state.finishShown) {
      state.finishShown = true;
      showMessage('FINISH!', `Your time ${formatTime(p.finishTime - state.raceStart)}`, 2200);
      window.setTimeout(finishRace, 1400);
    }
    updateEngineSound(audio, p.speed, p.spec.topSpeed, playerInput.throttle, p.skid);
    updateHUD(p, state.cars, now - state.raceStart);
  }

  if (state.mode === 'finished') {
    // The field keeps cruising behind the results card.
    for (const car of state.cars) {
      if (!car.finished) stepCar(car, { throttle: 0.4, steer: 0, drift: false }, dt);
    }
    updateHUD(state.player, state.cars, state.player.finishTime - state.raceStart);
  }

  stepParticles(particles, dt);

  // Camera: follow the player, zoomed to show a good chunk of track, and
  // clamped so the view never leaves the world (no empty void at the edges).
  const target = state.player || { x: TRACK.worldWidth / 2, y: TRACK.worldHeight / 2 };
  const zoom = Math.max(0.55, Math.min(0.85, Math.min(window.innerWidth / 1500, window.innerHeight / 950)));
  state.cam.zoom += (zoom - state.cam.zoom) * Math.min(1, dt * 4);
  const vw = window.innerWidth / state.cam.zoom;
  const vh = window.innerHeight / state.cam.zoom;
  const tx = vw >= TRACK.worldWidth ? TRACK.worldWidth / 2
    : Math.min(Math.max(target.x, vw / 2), TRACK.worldWidth - vw / 2);
  const ty = vh >= TRACK.worldHeight ? TRACK.worldHeight / 2
    : Math.min(Math.max(target.y, vh / 2), TRACK.worldHeight - vh / 2);
  const cx = window.innerWidth / 2 - tx * state.cam.zoom;
  const cy = window.innerHeight / 2 - ty * state.cam.zoom;
  state.cam.x += (cx - state.cam.x) * Math.min(1, dt * 5);
  state.cam.y += (cy - state.cam.y) * Math.min(1, dt * 5);

  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  if (state.cars.length) {
    drawWorld(ctx, state.cam, trackLayer, state.cars, particles);
    drawMinimap(minimap, state.cars, state.player);
  } else {
    // Menu backdrop: the empty track, slowly panning.
    const t = now / 1000;
    const bx = window.innerWidth / 2 - (TRACK.worldWidth / 2 + Math.cos(t * 0.05) * 500) * 0.42;
    const by = window.innerHeight / 2 - (TRACK.worldHeight / 2 + Math.sin(t * 0.05) * 300) * 0.42;
    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(0.42, 0.42);
    ctx.drawImage(trackLayer, 0, 0);
    ctx.restore();
  }
}

function init() {
  buildCarPicker((spec) => {
    state.selectedSpec = spec;
    refreshCarPicker(spec.id);
    unlockAudio(audio);
  }, state.selectedSpec.id);

  document.getElementById('btn-start').addEventListener('click', () => { unlockAudio(audio); startCountdown(); });
  document.getElementById('btn-again').addEventListener('click', () => restartRace());
  document.getElementById('btn-resume').addEventListener('click', () => togglePause());
  canvas.addEventListener('mousedown', () => unlockAudio(audio));

  const params = new URLSearchParams(window.location.search);
  const demo = params.get('demo');
  if (demo) {
    setupDemo(demo);
    // In demo mode the mouse never steers; the scripted foot drives.
    input.mouseSteer = false;
  }
  requestAnimationFrame(frame);
}

init();
