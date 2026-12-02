// Canvas rendering: a pre-rendered track layer (grass, asphalt, curbs, the
// checkered start/finish line), the cars with distinct silhouettes, skid
// marks, particles, and the minimap. The camera follows the player, unrotated,
// so the track stays readable at a glance.

import { CENTRE, CENTRE_COUNT, TRACK, centreHeading, centreCurvature } from './track.js';

// Deterministic speckles for the grass so the pre-render looks the same twice.
function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawChecker(ctx, x, y, w, h, cells) {
  const cw = w / cells;
  const ch = h / 2;
  for (let i = 0; i < cells; i++) {
    for (let j = 0; j < 2; j++) {
      ctx.fillStyle = (i + j) % 2 === 0 ? '#111' : '#f5f5f5';
      ctx.fillRect(x + i * cw, y + j * ch, cw, ch);
    }
  }
}

// Paint the whole static world once onto an offscreen canvas.
export function prerenderTrack() {
  const c = document.createElement('canvas');
  c.width = TRACK.worldWidth;
  c.height = TRACK.worldHeight;
  const ctx = c.getContext('2d');
  const rnd = mulberry32(20261203);

  // Grass.
  ctx.fillStyle = '#3d7a2e';
  ctx.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 2600; i++) {
    const g = 110 + Math.floor(rnd() * 50);
    ctx.fillStyle = `rgba(20,${g},30,0.25)`;
    const r = 3 + rnd() * 14;
    ctx.beginPath();
    ctx.arc(rnd() * c.width, rnd() * c.height, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // A few trees outside the racing line, kept clear of the track.
  for (let i = 0; i < 90; i++) {
    const x = rnd() * c.width;
    const y = rnd() * c.height;
    let clear = true;
    for (let s = 0; s < CENTRE_COUNT; s += 8) {
      if (Math.hypot(CENTRE[s][0] - x, CENTRE[s][1] - y) < 190) { clear = false; break; }
    }
    if (!clear) continue;
    ctx.fillStyle = '#1d4d1a';
    ctx.beginPath(); ctx.arc(x, y, 16 + rnd() * 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2f7a24';
    ctx.beginPath(); ctx.arc(x - 4, y - 4, 12 + rnd() * 9, 0, Math.PI * 2); ctx.fill();
  }

  // Asphalt: one wide dark stroke along the centreline, then a narrower
  // lighter stroke for the driving surface, then a dashed centre line.
  const path = new Path2D();
  path.moveTo(CENTRE[0][0], CENTRE[0][1]);
  for (let i = 1; i <= CENTRE_COUNT; i++) path.lineTo(CENTRE[i % CENTRE_COUNT][0], CENTRE[i % CENTRE_COUNT][1]);
  path.closePath();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#2b2b2e';
  ctx.lineWidth = TRACK.halfWidth * 2 + 16;
  ctx.stroke(path);
  ctx.strokeStyle = '#3a3a3f';
  ctx.lineWidth = TRACK.halfWidth * 2;
  ctx.stroke(path);
  // Edge lines.
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 4;
  ctx.setLineDash([]);
  ctx.stroke(path);
  // Centre dashes.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 5;
  ctx.setLineDash([26, 34]);
  ctx.stroke(path);
  ctx.setLineDash([]);

  // Red/white curbs on the corners: short ticks across the asphalt edge where
  // the track bends hardest.
  for (let i = 0; i < CENTRE_COUNT; i += 2) {
    if (Math.abs(centreCurvature(i)) < 0.055) continue;
    const h = centreHeading(i);
    const nx = Math.cos(h + Math.PI / 2);
    const ny = Math.sin(h + Math.PI / 2);
    const side = centreCurvature(i) > 0 ? -1 : 1;
    for (let k = 0; k < 3; k++) {
      const t = i + k * 2;
      const cx = CENTRE[t % CENTRE_COUNT][0];
      const cy = CENTRE[t % CENTRE_COUNT][1];
      ctx.fillStyle = k % 2 === 0 ? '#e33' : '#f5f5f5';
      ctx.fillRect(
        cx + nx * side * (TRACK.halfWidth - 10) - 7,
        cy + ny * side * (TRACK.halfWidth - 10) - 7, 14, 14,
      );
    }
  }

  // Checkered start/finish line across the track at sample 0.
  const h0 = centreHeading(0);
  ctx.save();
  ctx.translate(CENTRE[0][0], CENTRE[0][1]);
  ctx.rotate(h0);
  drawChecker(ctx, -TRACK.halfWidth, -14, TRACK.halfWidth * 2, 28, 14);
  ctx.restore();
  // "EMBER RIDGE" painted on the straight just past the line.
  ctx.save();
  ctx.translate(CENTRE[0][0] + Math.cos(h0) * 190, CENTRE[0][1] + Math.sin(h0) * 190);
  ctx.rotate(h0);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = '900 44px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EMBER RIDGE', 0, 15);
  ctx.restore();
  return c;
}

// Draw one car top-down. Body styles differ by silhouette: coupe (wide body),
// open-wheeler (narrow body, big wings, exposed wheels), truck (boxy + bed).
export function drawCar(ctx, car) {
  const s = car.spec;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  const L = 46; const W = 24;
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;

  // Wheels.
  ctx.fillStyle = '#141414';
  const wheel = (wx, wy, ww, wh) => ctx.fillRect(wx - ww / 2, wy - wh / 2, ww, wh);
  if (s.body === 'open') {
    wheel(-14, -17, 12, 8); wheel(-14, 17, 12, 8);
    wheel(14, -17, 12, 8); wheel(14, 17, 12, 8);
  } else {
    wheel(-13, -13, 12, 7); wheel(-13, 13, 12, 7);
    wheel(13, -13, 12, 7); wheel(13, 13, 12, 7);
  }

  // Body.
  ctx.fillStyle = s.color;
  ctx.strokeStyle = s.dark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (s.body === 'open') {
    // Narrow nose + wide rear wing.
    ctx.moveTo(L / 2, 0);
    ctx.lineTo(10, -7); ctx.lineTo(-8, -8); ctx.lineTo(-L / 2 + 4, -11);
    ctx.lineTo(-L / 2, -11); ctx.lineTo(-L / 2, 11); ctx.lineTo(-L / 2 + 4, 11);
    ctx.lineTo(-8, 8); ctx.lineTo(10, 7);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // Front + rear wings.
    ctx.fillStyle = s.dark;
    ctx.fillRect(L / 2 - 4, -13, 5, 26);
    ctx.fillRect(-L / 2 - 1, -14, 5, 28);
  } else if (s.body === 'truck') {
    ctx.rect(-L / 2, -W / 2, L, W);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = s.dark;
    ctx.fillRect(-L / 2 + 4, -W / 2 + 4, 16, W - 8); // cargo bed
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(-L / 2 + 4, -W / 2 + 4, 16, 5);
  } else {
    // Coupe: tapered nose, rounded tail.
    ctx.moveTo(L / 2, 0);
    ctx.lineTo(12, -W / 2 + 2); ctx.lineTo(-L / 2 + 8, -W / 2);
    ctx.quadraticCurveTo(-L / 2, 0, -L / 2 + 8, W / 2);
    ctx.lineTo(12, W / 2 - 2);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  }
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Cockpit / windshield.
  ctx.fillStyle = '#10202e';
  if (s.body === 'open') {
    ctx.beginPath(); ctx.ellipse(2, 0, 9, 6, 0, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.beginPath(); ctx.ellipse(4, 0, 11, 8, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Racing number on the roof.
  ctx.fillStyle = '#fff';
  ctx.font = '900 13px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.number), s.body === 'truck' ? -2 : 2, 0);
  // Headlights.
  ctx.fillStyle = '#fff8c0';
  ctx.fillRect(L / 2 - 2, -8, 3, 4);
  ctx.fillRect(L / 2 - 2, 4, 3, 4);
  ctx.restore();
}

// Skid marks, particles, then the cars, in world space.
export function drawWorld(ctx, cam, trackLayer, cars, particles) {
  ctx.save();
  ctx.translate(cam.x, cam.y);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.drawImage(trackLayer, 0, 0);

  // Skid marks.
  ctx.lineCap = 'round';
  for (const m of particles.marks) {
    ctx.strokeStyle = `rgba(12,12,12,${m.a.toFixed(3)})`;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(m.x1, m.y1); ctx.lineTo(m.x2, m.y2); ctx.stroke();
  }
  // Dust / smoke.
  for (const q of particles.puffs) {
    ctx.fillStyle = `rgba(${q.color},${(q.life / q.max * 0.5).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, Math.PI * 2); ctx.fill();
  }
  // Sparks.
  for (const s of particles.sparks) {
    ctx.fillStyle = `rgba(255,200,60,${(s.life / s.max).toFixed(3)})`;
    ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
  }
  // Cars, slowest first so the leader draws on top.
  const order = [...cars].sort((a, b) => a.progress - b.progress);
  for (const car of order) drawCar(ctx, car);
  // Confetti.
  for (const c of particles.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = `rgba(${c.color},${Math.max(0, c.life / c.max).toFixed(3)})`;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
  ctx.restore();
}

// Minimap: the loop outline + one dot per car, player ringed in white.
export function drawMinimap(canvas, cars, player) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const sx = w / TRACK.worldWidth;
  const sy = h / TRACK.worldHeight;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(CENTRE[0][0] * sx, CENTRE[0][1] * sy);
  for (let i = 1; i <= CENTRE_COUNT; i++) {
    ctx.lineTo(CENTRE[i % CENTRE_COUNT][0] * sx, CENTRE[i % CENTRE_COUNT][1] * sy);
  }
  ctx.closePath();
  ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car.spec.color;
    ctx.beginPath();
    ctx.arc(car.x * sx, car.y * sy, car === player ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    if (car === player) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}
