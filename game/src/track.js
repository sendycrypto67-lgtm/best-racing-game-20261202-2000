// Ember Ridge Grand Prix: the track. One closed loop, built from control
// points and smoothed with a Catmull-Rom spline, then sampled into a dense
// centerline. Everything about racing on the track — where a car is, how
// far along a lap it has gone, whether it is on the asphalt, how sharp the
// road ahead is — is answered from that centerline alone.
import { TRACK_HALF_WIDTH, TRACK_SAMPLES_PER_SEGMENT } from './config.js';

// The control points of Ember Ridge, in world units, driven clockwise.
// The shape is the point: a long south straight for the start, a sweeping
// right hander east, an S through the middle, and a tight hairpin west
// that rewards braking early and a clean exit.
export const CONTROL_POINTS = [
  { x: 500, y: 1700 },
  { x: 1500, y: 1760 },
  { x: 2400, y: 1700 },
  { x: 2920, y: 1480 },
  { x: 3060, y: 1100 },
  { x: 2820, y: 740 },
  { x: 2200, y: 640 },
  { x: 1920, y: 920 },
  { x: 1600, y: 640 },
  { x: 1100, y: 600 },
  { x: 700, y: 820 },
  { x: 460, y: 1120 },
  { x: 560, y: 1460 },
];

// One Catmull-Rom step between p1 and p2, guided by p0 and p3.
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

// Sample the closed spline into a dense, evenly ordered centerline.
function sampleCenterline(points, perSegment) {
  const line = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let s = 0; s < perSegment; s++) {
      line.push(catmullRom(p0, p1, p2, p3, s / perSegment));
    }
  }
  return line;
}

// Build the track: the sampled centerline, the distance along it at every
// sample, its total length, and a curvature value per sample (0 on a
// straight, rising toward 1 in the hairpin) for the rivals' braking.
export function buildTrack() {
  const points = sampleCenterline(CONTROL_POINTS, TRACK_SAMPLES_PER_SEGMENT);
  const count = points.length;
  const cumulative = new Float64Array(count + 1);
  for (let i = 0; i < count; i++) {
    const a = points[i];
    const b = points[(i + 1) % count];
    cumulative[i + 1] = cumulative[i] + Math.hypot(b.x - a.x, b.y - a.y);
  }
  const totalLength = cumulative[count];
  const curvature = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const a = points[(i - 6 + count) % count];
    const b = points[i];
    const c = points[(i + 6) % count];
    const ab = Math.atan2(b.y - a.y, b.x - a.x);
    const bc = Math.atan2(c.y - b.y, c.x - b.x);
    let turn = bc - ab;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    curvature[i] = Math.min(1, Math.abs(turn) * 2.4);
  }
  // The start line sits on the first sample, on the south straight, and
  // the grid parks the cars just behind it.
  const start = points[0];
  const next = points[1];
  const startAngle = Math.atan2(next.y - start.y, next.x - start.x);
  const built = {
    points,
    count,
    cumulative,
    totalLength,
    curvature,
    halfWidth: TRACK_HALF_WIDTH,
    startX: start.x,
    startY: start.y,
    startAngle,
  };
  built.gates = buildGates(built);
  return built;
}

// The closest centerline sample to a point, searching a window around a
// previous answer (a car moves a little each frame) and falling back to a
// full scan when the window is wrong, for example after a teleport.
export function nearestSample(track, x, y, hint = -1) {
  const { points, count } = track;
  const dist2 = (i) => {
    const dx = points[i].x - x;
    const dy = points[i].y - y;
    return dx * dx + dy * dy;
  };
  if (hint >= 0 && hint < count) {
    let best = hint;
    let bestD = dist2(hint);
    for (let step = 1; step <= 60; step++) {
      let improved = false;
      for (const dir of [1, -1]) {
        const i = (hint + dir * step + count) % count;
        const d = dist2(i);
        if (d < bestD) {
          bestD = d;
          best = i;
          improved = true;
        }
      }
      if (!improved && step > 8) break;
    }
    // If the window's answer is far away, the hint was stale: scan all.
    if (bestD < 400 * 400) return { index: best, distance: Math.sqrt(bestD) };
  }
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < count; i++) {
    const d = dist2(i);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { index: best, distance: Math.sqrt(bestD) };
}

// Distance along the lap (0..totalLength) of a centerline sample.
export function distanceAt(track, index) {
  return track.cumulative[index];
}

// The sharpest bend in the road ahead of a sample, looking forward, so a
// driver knows how hard to brake before the corner arrives.
export function curvatureAhead(track, index, ahead) {
  let worst = 0;
  for (let s = 0; s <= ahead; s += 6) {
    const c = track.curvature[(index + s) % track.count];
    if (c > worst) worst = c;
  }
  return worst;
}

// A point on the centerline a given distance ahead of a sample, for the
// rivals' racing line and the minimap's look-ahead.
export function pointAhead(track, index, distance) {
  const target = track.cumulative[index] + distance;
  const total = track.totalLength;
  // A negative distance looks behind the sample: wrap it into range
  // instead of letting JavaScript's signed % hand back a negative.
  const t = ((target % total) + total) % total;
  let lo = 0;
  let hi = track.count;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (track.cumulative[mid] < t) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.max(0, lo - 1);
  const segLen = track.cumulative[i + 1] - track.cumulative[i] || 1;
  const f = Math.min(1, Math.max(0, (t - track.cumulative[i]) / segLen));
  const a = track.points[i];
  const b = track.points[(i + 1) % track.count];
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, index: (i + 1) % track.count };
}

// The left and right edges of the road at a sample, for kerbs and the
// start line. The normal points to the left of travel.
export function roadEdges(track, index) {
  const a = track.points[index];
  const b = track.points[(index + 1) % track.count];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const w = track.halfWidth;
  return {
    left: { x: a.x + nx * w, y: a.y + ny * w },
    right: { x: a.x - nx * w, y: a.y - ny * w },
  };
}

// The lap gates: line segments across the road at each quarter of the
// lap, plus the start line itself. A lap counts only when a car drives
// through every gate in order, so cutting across the infield can never
// steal a lap — the gates stand on the road, and the infield never
// crosses them. Each gate is a little wider than the road, so a car
// running wide on the grass at the gate still passes it.
export function buildGates(track) {
  const fractions = [0.25, 0.5, 0.75, 0];
  return fractions.map((fraction) => {
    const index = Math.floor(fraction * track.count) % track.count;
    const edges = roadEdges(track, index);
    const a = track.points[index];
    const b = track.points[(index + 1) % track.count];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    // Widen the gate past both edges by 40 units.
    const nx = -dy / len;
    const ny = dx / len;
    return {
      fraction,
      index,
      dirX: dx / len,
      dirY: dy / len,
      ax: edges.left.x + nx * 40,
      ay: edges.left.y + ny * 40,
      bx: edges.right.x - nx * 40,
      by: edges.right.y - ny * 40,
    };
  });
}

// Do the segments (ax,ay)-(bx,by) and (cx,cy)-(dx,dy) cross?
export function segmentsCross(ax, ay, bx, by, cx, cy, dx, dy) {
  const d1 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
  const d2 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  const d3 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d4 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}
