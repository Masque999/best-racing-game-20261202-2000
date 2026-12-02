// Ember Ridge track: a closed-loop centreline sampled from a Catmull-Rom spline
// through hand-placed control points, plus the geometry every other module needs:
// nearest-sample lookup, lap/checkpoint progress, and off-track tests.

export const TRACK = {
  worldWidth: 3400,
  worldHeight: 2200,
  halfWidth: 112,
  laps: 3,
};

// Hand-drawn loop: long start straight along the bottom, a tight hairpin on the
// right, a fast top straight, then an S-bend back down the left side.
const CONTROL_POINTS = [
  [520, 1720], [1150, 1760], [1850, 1710], [2520, 1650],
  [3000, 1460], [3160, 1060], [2960, 700], [2500, 560],
  [1900, 480], [1400, 560], [1100, 860], [920, 1160],
  [620, 1320], [430, 1520],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the closed spline into evenly spaced centreline points (about 4 units apart).
function sampleCentreline() {
  const n = CONTROL_POINTS.length;
  const raw = [];
  const STEPS = 26;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL_POINTS[(i - 1 + n) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let s = 0; s < STEPS; s++) raw.push(catmullRom(p0, p1, p2, p3, s / STEPS));
  }
  // Resample to even spacing so "progress" is proportional to distance.
  const pts = [];
  let acc = 0;
  const target = 4;
  let prev = raw[0];
  for (let i = 1; i <= raw.length; i++) {
    const cur = raw[i % raw.length];
    const dx = cur[0] - prev[0];
    const dy = cur[1] - prev[1];
    const d = Math.hypot(dx, dy);
    acc += d;
    while (acc >= target) {
      const f = 1 - (acc - target) / d;
      pts.push([prev[0] + dx * f, prev[1] + dy * f]);
      acc -= target;
    }
    prev = cur;
  }
  return pts;
}

export const CENTRE = rotateToStart(sampleCentreline());
export const CENTRE_COUNT = CENTRE.length;

// Rotate the loop so sample 0 (the start/finish line) sits in the middle of
// the long home straight: the grid forms on a straight, and the first corner
// is a thousand units up the road instead of on top of the start line.
function rotateToStart(pts) {
  const anchor = [1500, 1745];
  let start = 0;
  let best = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const d = (pts[i][0] - anchor[0]) ** 2 + (pts[i][1] - anchor[1]) ** 2;
    if (d < best) { best = d; start = i; }
  }
  return [...pts.slice(start), ...pts.slice(0, start)];
}

// Heading (radians) of the centreline at sample i, and curvature (signed turn rate).
const HEADINGS = [];
const CURVATURE = [];
for (let i = 0; i < CENTRE_COUNT; i++) {
  const a = CENTRE[(i - 2 + CENTRE_COUNT) % CENTRE_COUNT];
  const b = CENTRE[(i + 2) % CENTRE_COUNT];
  HEADINGS.push(Math.atan2(b[1] - a[1], b[0] - a[0]));
}
for (let i = 0; i < CENTRE_COUNT; i++) {
  let d = HEADINGS[(i + 1) % CENTRE_COUNT] - HEADINGS[(i - 1 + CENTRE_COUNT) % CENTRE_COUNT];
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  CURVATURE.push(d);
}
export function centreHeading(i) { return HEADINGS[((i % CENTRE_COUNT) + CENTRE_COUNT) % CENTRE_COUNT]; }
export function centreCurvature(i) { return CURVATURE[((i % CENTRE_COUNT) + CENTRE_COUNT) % CENTRE_COUNT]; }

// Total loop length in world units.
export const LAP_LENGTH = CENTRE_COUNT * 4;

// Nearest centreline sample to (x, y), searching locally around a hint index so
// the lookup stays cheap and never jumps across the loop.
export function nearestSample(x, y, hint) {
  const WINDOW = 60;
  let best = hint;
  let bestD = Infinity;
  for (let k = -WINDOW; k <= WINDOW; k++) {
    const i = (((hint + k) % CENTRE_COUNT) + CENTRE_COUNT) % CENTRE_COUNT;
    const dx = CENTRE[i][0] - x;
    const dy = CENTRE[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  // If the hint was stale (car teleported, e.g. race reset), fall back to a full scan.
  if (bestD > 260 * 260) {
    for (let i = 0; i < CENTRE_COUNT; i++) {
      const dx = CENTRE[i][0] - x;
      const dy = CENTRE[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

// Signed lateral offset from the centreline at sample i (positive = left of travel).
export function lateralOffset(x, y, i) {
  const h = HEADINGS[i];
  const dx = x - CENTRE[i][0];
  const dy = y - CENTRE[i][1];
  return -Math.sin(h) * dx + Math.cos(h) * dy;
}

export function isOffTrack(dist) { return dist > TRACK.halfWidth - 6; }

// Point on the centreline `ahead` units in front of sample i, plus its heading.
export function pointAhead(i, ahead) {
  const steps = Math.round(ahead / 4);
  const j = (((i + steps) % CENTRE_COUNT) + CENTRE_COUNT) % CENTRE_COUNT;
  return { x: CENTRE[j][0], y: CENTRE[j][1], heading: HEADINGS[j], index: j };
}

// Sharpest curvature in the next `ahead` units: the AI brakes for this.
export function maxCurvatureAhead(i, ahead) {
  const steps = Math.round(ahead / 4);
  let m = 0;
  for (let s = 0; s <= steps; s++) {
    const c = Math.abs(CURVATURE[((i + s) % CENTRE_COUNT + CENTRE_COUNT) % CENTRE_COUNT]);
    if (c > m) m = c;
  }
  return m;
}

// Grid slot for starting position p (0 = pole): two cars per row behind the line.
export function gridSlot(p) {
  const row = Math.floor(p / 2);
  const side = p % 2 === 0 ? -52 : 52;
  const back = 26 + row * 62;
  const i = (((Math.round(-back / 4)) % CENTRE_COUNT) + CENTRE_COUNT) % CENTRE_COUNT;
  const h = HEADINGS[i];
  const cx = CENTRE[i][0];
  const cy = CENTRE[i][1];
  return {
    x: cx + Math.cos(h + Math.PI / 2) * side,
    y: cy + Math.sin(h + Math.PI / 2) * side,
    angle: h,
    sample: i,
  };
}
