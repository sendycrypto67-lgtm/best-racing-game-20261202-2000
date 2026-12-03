// Ember Ridge Grand Prix: one car. Arcade physics with a real drift: the
// car has a heading and a velocity, and when the driver steers hard at
// speed the velocity lags behind the heading, the tail slides, rubber is
// laid and pace is lost. Grass drags, walls do not exist — the ridge is
// open — but the grass is slow enough that the road is always faster.
import {
  CAR_HIT_RADIUS,
  DRIFT_MIN_SPEED,
  DRIFT_SLIDE,
  DRIFT_STEER,
  OFF_TRACK_DRAG,
  OFF_TRACK_TOP_SPEED,
  PLAYER_ACCEL,
  PLAYER_BRAKE,
  PLAYER_GRIP,
  PLAYER_REVERSE_TOP,
  PLAYER_TOP_SPEED,
} from './config.js';
import { nearestSample, segmentsCross } from './track.js';

export function createCar(spec) {
  return {
    name: spec.name,
    color: spec.color,
    dark: spec.dark,
    isPlayer: !!spec.isPlayer,
    x: spec.x,
    y: spec.y,
    angle: spec.angle,
    // Velocity is kept as a vector so a drift can slide sideways.
    vx: 0,
    vy: 0,
    steer: 0,
    throttle: 0,
    brake: false,
    topSpeed: spec.topSpeed ?? PLAYER_TOP_SPEED,
    accel: spec.accel ?? PLAYER_ACCEL,
    grip: spec.grip ?? PLAYER_GRIP,
    lane: spec.lane ?? 0,
    nerve: spec.nerve ?? 1,
    speed: 0,
    offTrack: false,
    drifting: false,
    sampleIndex: spec.sampleIndex ?? 0,
    distanceAlong: 0,
    // Laps are 1-based: the car starts its first lap on the grid.
    lap: 1,
    // The next lap gate the car must drive through (0..3). Gates are
    // crossed in order; crossing one out of order restarts the count.
    gateIndex: 0,
    finished: false,
    finishTime: null,
    bestLap: null,
    lastLap: null,
    lapStartTime: 0,
    position: 4,
    progress: 0,
  };
}

// Wrap an angle to (-PI, PI].
export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

// One physics step. `drive` carries steer (-1..1), throttle (0..1) and
// brake (true/false). Returns the events the frame cares about: whether
// the car drifted, and whether it left the road.
export function stepCar(car, drive, track, dt) {
  const prevX = car.x;
  const prevY = car.y;
  car.steer = drive.steer;
  car.throttle = drive.throttle;
  car.brake = drive.brake;

  const speed = Math.hypot(car.vx, car.vy);
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const forwardSpeed = car.vx * forwardX + car.vy * forwardY;
  const lateralSpeed = -car.vx * forwardY + car.vy * forwardX;

  // Steering bites harder the slower the car goes, and fades near top
  // speed, so the car feels nimble in the hairpin and steady on the
  // straight. Steering does nothing at a standstill.
  const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 90);
  const turnRate = car.steer * (2.7 - Math.min(1.4, Math.abs(forwardSpeed) / car.topSpeed) * 1.5) * speedFactor;
  car.angle += turnRate * dt * (forwardSpeed < -1 ? -1 : 1);

  // Throttle, brake and reverse.
  let newForward = forwardSpeed;
  if (drive.throttle > 0) newForward += car.accel * drive.throttle * dt;
  if (drive.brake) {
    if (forwardSpeed > 8) newForward -= PLAYER_BRAKE * dt;
    else newForward -= car.accel * 0.55 * dt;
  }
  // Rolling drag, and a firm grip that pulls the velocity back behind
  // the heading — except when the driver is drifting, when the slide
  // is allowed to live a little longer.
  const drifting = Math.abs(car.steer) > DRIFT_STEER && Math.abs(forwardSpeed) > DRIFT_MIN_SPEED;
  const gripRate = drifting ? car.grip * DRIFT_SLIDE * 0.55 : car.grip;
  const newLateral = lateralSpeed * Math.max(0, 1 - gripRate * dt);
  car.drifting = drifting && Math.abs(newLateral) > 26;

  // Where the car is on the track decides its speed limit: the grass
  // caps the pace hard. The cap is a clamp, never a suggestion: the
  // throttle may not push the car past it, or the speed runs away with
  // the pedal held down. Off the road the car is dragged down toward
  // the grass cap instead of stopping dead.
  const near = nearestSample(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  car.distanceAlong = track.cumulative[near.index];
  car.offTrack = near.distance > track.halfWidth;
  const cap = car.offTrack ? OFF_TRACK_TOP_SPEED : car.topSpeed;
  if (newForward > cap) {
    newForward = car.offTrack ? Math.max(cap, newForward - OFF_TRACK_DRAG * 260 * dt) : cap;
  }
  if (newForward < -PLAYER_REVERSE_TOP) newForward = -PLAYER_REVERSE_TOP;

  const nx = Math.cos(car.angle);
  const ny = Math.sin(car.angle);
  car.vx = nx * newForward - ny * newLateral;
  car.vy = ny * newForward + nx * newLateral;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);

  // Lap bookkeeping through the gates: the car must drive through
  // each gate across the road in order, and the start line only counts
  // once every gate has been swept. A chord across the infield never
  // crosses a gate segment, so it can never steal a lap. Only a
  // forward crossing counts, so reversing over a line does nothing.
  let crossed = false;
  const gates = track.gates;
  const moveX = car.x - prevX;
  const moveY = car.y - prevY;
  for (let g = 0; g < gates.length; g++) {
    const gate = gates[g];
    const forward = moveX * gate.dirX + moveY * gate.dirY;
    if (forward <= 0) continue;
    if (!segmentsCross(prevX, prevY, car.x, car.y, gate.ax, gate.ay, gate.bx, gate.by)) continue;
    if (g === car.gateIndex) {
      car.gateIndex += 1;
      if (car.gateIndex === gates.length) {
        crossed = true;
        car.gateIndex = 0;
      }
    } else {
      // A gate out of order means the road was skipped: start over.
      car.gateIndex = 0;
    }
    break;
  }
  return { crossed, offTrack: car.offTrack, drifting: car.drifting };
}

// Push two overlapping cars apart and trade a little of their speed, so
// a bump costs both drivers instead of passing through.
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = CAR_HIT_RADIUS * 2;
  if (dist >= min || dist === 0) return;
  const nx = dx / dist;
  const ny = dy / dist;
  const push = (min - dist) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const aAlong = a.vx * nx + a.vy * ny;
  const bAlong = b.vx * nx + b.vy * ny;
  const swap = (aAlong - bAlong) * 0.4;
  a.vx -= nx * swap;
  a.vy -= ny * swap;
  b.vx += nx * swap;
  b.vy += ny * swap;
}
