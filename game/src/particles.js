// Particles and skid marks: dust kicked up on the grass, tyre smoke on a
// drift, sparks on a shunt, and confetti when someone takes the flag.

export function makeParticles() {
  return { puffs: [], marks: [], sparks: [], confetti: [] };
}

// A skid mark is a fading dark segment laid by a sliding tyre.
export function addSkidMark(p, x1, y1, x2, y2, strength) {
  p.marks.push({ x1, y1, x2, y2, a: 0.55 * strength });
  if (p.marks.length > 500) p.marks.splice(0, p.marks.length - 500);
}

export function addDust(p, x, y, n) {
  for (let i = 0; i < n; i++) {
    p.puffs.push({
      x: x + (Math.random() - 0.5) * 26, y: y + (Math.random() - 0.5) * 26,
      vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60,
      r: 5 + Math.random() * 9, life: 0.55 + Math.random() * 0.4, max: 0.95,
      color: '200,180,130',
    });
  }
  if (p.puffs.length > 240) p.puffs.splice(0, p.puffs.length - 240);
}

export function addSmoke(p, x, y) {
  p.puffs.push({
    x, y, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30,
    r: 4 + Math.random() * 6, life: 0.5, max: 0.5, color: '235,235,235',
  });
}

export function addSparks(p, x, y) {
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 120 + Math.random() * 220;
    p.sparks.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0.3 + Math.random() * 0.25, max: 0.55,
    });
  }
}

export function addConfetti(p, x, y) {
  const colors = ['255,210,63', '255,90,60', '25,194,230', '182,120,255', '55,214,122'];
  for (let i = 0; i < 90; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
    const sp = 180 + Math.random() * 320;
    p.confetti.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 9,
      life: 1.4 + Math.random() * 0.9, max: 2.3,
      color: colors[i % colors.length], size: 4 + Math.random() * 5,
    });
  }
}

export function stepParticles(p, dt) {
  for (const q of p.puffs) {
    q.x += q.vx * dt; q.y += q.vy * dt; q.r += 14 * dt; q.life -= dt;
  }
  p.puffs = p.puffs.filter((q) => q.life > 0);
  for (const s of p.sparks) {
    s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.92; s.vy *= 0.92; s.life -= dt;
  }
  p.sparks = p.sparks.filter((s) => s.life > 0);
  for (const c of p.confetti) {
    c.vy += 420 * dt; c.x += c.vx * dt; c.y += c.vy * dt;
    c.vx *= 0.985; c.rot += c.vr * dt; c.life -= dt;
  }
  p.confetti = p.confetti.filter((c) => c.life > 0);
  for (const m of p.marks) m.a -= dt * 0.045;
  p.marks = p.marks.filter((m) => m.a > 0.03);
}
