// Ember Ridge Grand Prix: the race itself. No DOM here, so the rules can
// be simulated headlessly: screens, the countdown, laps, positions, the
// finish and the results, plus the skid marks and dust the race leaves
// behind. Rendering and input live in their own files.
import {
  CAR_LENGTH,
  COUNTDOWN_SECONDS,
  GRID_CARS,
  KMH_PER_UNIT,
  PLAYER_COLOR,
  PLAYER_DARK,
  PLAYER_NAME,
  RACE_LAPS,
  RIVALS,
  SKID_MARK_MAX,
  VIEW_HEIGHT,
  VIEW_WIDTH,
} from './config.js';
import { collideCars, createCar, stepCar } from './car.js';
import { mulberry32 } from './random.js';
import { driveRival } from './rivals.js';
import { buildTrack, pointAhead } from './track.js';

// A time in seconds as M:SS.mmm, the way a timing screen shows it.
export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

export function createWorld(seed = 20261203) {
  const rng = mulberry32(seed);
  const track = buildTrack();
  const cars = [];
  // The grid: Vex on pole, then Nova, Rook, and the player last, so the
  // race is won by overtaking rather than by defending.
  const grid = [
    { ...RIVALS[0], isPlayer: false },
    { ...RIVALS[1], isPlayer: false },
    { ...RIVALS[2], isPlayer: false },
    { name: PLAYER_NAME, color: PLAYER_COLOR, dark: PLAYER_DARK, isPlayer: true },
  ];
  for (let i = 0; i < GRID_CARS; i++) {
    const spec = grid[i];
    const back = 70 + Math.floor(i / 2) * 85;
    const lane = i % 2 === 0 ? -34 : 34;
    const spot = pointAhead(track, 0, -back);
    const ahead = pointAhead(track, 0, -back + 10);
    const angle = Math.atan2(ahead.y - spot.y, ahead.x - spot.x);
    const dx = ahead.x - spot.x;
    const dy = ahead.y - spot.y;
    const len = Math.hypot(dx, dy) || 1;
    const car = createCar({
      ...spec,
      x: spot.x + (-dy / len) * lane,
      y: spot.y + (dx / len) * lane,
      angle,
      sampleIndex: 0,
    });
    car.distanceAlong = track.totalLength - back;
    cars.push(car);
  }
  // A whisper of seeded difference per driver, so no two races drive
  // exactly alike — and the same seed still replays exactly.
  for (const car of cars) {
    if (car.isPlayer) continue;
    car.topSpeed *= 1 + (rng() - 0.5) * 0.02;
    car.accel *= 1 + (rng() - 0.5) * 0.02;
    car.grip *= 1 + (rng() - 0.5) * 0.02;
  }
  const player = cars.find((c) => c.isPlayer);
  return {
    seed,
    rng,
    track,
    cars,
    player,
    screen: 'title',
    countdown: COUNTDOWN_SECONDS,
    countdownShown: COUNTDOWN_SECONDS,
    raceTime: 0,
    lap: 1,
    results: null,
    skidMarks: [],
    particles: [],
    camera: { x: player.x, y: player.y, zoom: 0.85 },
    message: null,
    messageTime: 0,
    pausedFrom: null,
    viewWidth: VIEW_WIDTH,
    viewHeight: VIEW_HEIGHT,
  };
}

// The player's drive from the keys: arrows or WASD, throttle, brake and
// reverse on the same pedal the road gives you.
export function keyboardDrive(keys) {
  const steer = (keys.left ? -1 : 0) + (keys.right ? 1 : 0);
  const throttle = keys.up ? 1 : 0;
  const brake = !!keys.down;
  return { steer, throttle, brake };
}

// Rank the field: finishers first by their finish time, then everyone
// else by how far along the race they are.
export function rankCars(world) {
  const order = [...world.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  order.forEach((car, i) => {
    car.position = i + 1;
  });
  return order;
}

function lapCrossed(world, car, now) {
  const lapTime = now - car.lapStartTime;
  car.lastLap = lapTime;
  if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
  car.lap += 1;
  car.lapStartTime = now;
  if (car.lap > RACE_LAPS) {
    car.finished = true;
    car.finishTime = now;
    if (car.isPlayer) {
      world.message = car.position === 1 ? 'YOU WIN THE GRAND PRIX' : `P${car.position} — RACE COMPLETE`;
      world.messageTime = 0;
    }
  }
}

function addSkid(world, car) {
  const rearX = car.x - Math.cos(car.angle) * (CAR_LENGTH / 2 - 6);
  const rearY = car.y - Math.sin(car.angle) * (CAR_LENGTH / 2 - 6);
  const px = -Math.sin(car.angle);
  const py = Math.cos(car.angle);
  for (const side of [-1, 1]) {
    world.skidMarks.push({
      x: rearX + px * 9 * side,
      y: rearY + py * 9 * side,
      angle: car.angle,
      life: 1,
    });
  }
  if (world.skidMarks.length > SKID_MARK_MAX) {
    world.skidMarks.splice(0, world.skidMarks.length - SKID_MARK_MAX);
  }
}

function addDust(world, car) {
  if (world.particles.length > 220) return;
  world.particles.push({
    x: car.x - Math.cos(car.angle) * 16 + (world.rng() - 0.5) * 20,
    y: car.y - Math.sin(car.angle) * 16 + (world.rng() - 0.5) * 20,
    vx: (world.rng() - 0.5) * 30,
    vy: (world.rng() - 0.5) * 30,
    life: 0.7,
    maxLife: 0.7,
    size: 5 + world.rng() * 7,
  });
}

function stepRace(world, playerDrive, dt) {
  world.raceTime += dt;
  const player = world.player;
  for (const car of world.cars) {
    // Once the player has finished, an autopilot brings their car home
    // while the rest of the field is given time to finish too, so the
    // results table shows real times instead of blanks.
    const drive = car.isPlayer
      ? (player.finished ? driveRival(car, world.track, player, dt) : playerDrive)
      : driveRival(car, world.track, player, dt);
    const events = stepCar(car, drive, world.track, dt);
    car.progress = (car.lap - 1) * world.track.totalLength + car.distanceAlong;
    if (events.crossed && !car.finished) lapCrossed(world, car, world.raceTime);
    if (events.drifting) addSkid(world, car);
    if (events.offTrack && car.speed > 120) addDust(world, car);
  }
  // Bumps: every pair of cars, once.
  for (let i = 0; i < world.cars.length; i++) {
    for (let j = i + 1; j < world.cars.length; j++) {
      collideCars(world.cars[i], world.cars[j]);
    }
  }
  rankCars(world);
  if (player.finished && world.screen === 'racing') {
    const allDone = world.cars.every((c) => c.finished);
    const waitedTooLong = world.raceTime - player.finishTime > 25;
    if (allDone || waitedTooLong) {
      world.screen = 'finished';
      world.results = rankCars(world).map((car) => ({
        name: car.name,
        color: car.color,
        position: car.position,
        totalTime: car.finishTime,
        bestLap: car.bestLap,
      }));
    }
  }
  // Fade old rubber and dust.
  for (const mark of world.skidMarks) mark.life -= dt * 0.12;
  world.skidMarks = world.skidMarks.filter((m) => m.life > 0);
  for (const p of world.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  if (world.message) world.messageTime += dt;
}

// The camera chases the player with a little look-ahead, and pulls back
// as the speed rises so the road ahead stays in view.
function updateCamera(world, dt) {
  const p = world.player;
  const speedRatio = Math.min(1, p.speed / 560);
  const zoom = 0.92 - speedRatio * 0.18;
  const lookX = p.x + Math.cos(p.angle) * 90 * speedRatio;
  const lookY = p.y + Math.sin(p.angle) * 90 * speedRatio;
  const k = Math.min(1, dt * 4.5);
  world.camera.x += (lookX - world.camera.x) * k;
  world.camera.y += (lookY - world.camera.y) * k;
  world.camera.zoom += (zoom - world.camera.zoom) * Math.min(1, dt * 2);
}

// One frame of the race. `playerDrive` is {steer, throttle, brake}.
// `commands` carries the edge-triggered actions: start, pause, restart.
export function updateWorld(world, playerDrive, commands, dt) {
  if (world.screen === 'title') {
    if (commands.start) {
      world.screen = 'countdown';
      world.countdown = COUNTDOWN_SECONDS;
      world.countdownShown = COUNTDOWN_SECONDS;
    }
    updateCamera(world, dt);
    return;
  }
  if (world.screen === 'countdown') {
    world.countdown -= dt;
    world.countdownShown = Math.ceil(world.countdown);
    if (world.countdown <= 0) {
      world.screen = 'racing';
      world.raceTime = 0;
      for (const car of world.cars) {
        car.lapStartTime = 0;
      }
    }
    updateCamera(world, dt);
    return;
  }
  if (world.screen === 'paused') {
    if (commands.pause) world.screen = world.pausedFrom || 'racing';
    if (commands.restart) return 'restart';
    return;
  }
  if (world.screen === 'finished') {
    if (commands.restart) return 'restart';
    updateCamera(world, dt);
    return;
  }
  // Racing.
  if (commands.pause) {
    world.pausedFrom = 'racing';
    world.screen = 'paused';
    return;
  }
  if (commands.restart) return 'restart';
  stepRace(world, playerDrive, dt);
  updateCamera(world, dt);
}

// A small plain snapshot for tests and the debug hook: no functions, no
// cycles, safe to send over CDP.
export function snapshotWorld(world) {
  return {
    screen: world.screen,
    raceTime: +world.raceTime.toFixed(3),
    lap: world.player.lap,
    position: world.player.position,
    speedKmh: Math.round(world.player.speed * KMH_PER_UNIT),
    playerX: Math.round(world.player.x),
    playerY: Math.round(world.player.y),
    playerProgress: Math.round(world.player.progress),
    playerGate: world.player.gateIndex,
    playerDistanceAlong: Math.round(world.player.distanceAlong),
    playerOffTrack: world.player.offTrack,
    cars: world.cars.map((c) => ({
      name: c.name,
      lap: c.lap,
      position: c.position,
      progress: Math.round(c.progress),
      finished: c.finished,
      finishTime: c.finishTime === null ? null : +c.finishTime.toFixed(3),
      bestLap: c.bestLap,
    })),
    results: world.results,
  };
}
