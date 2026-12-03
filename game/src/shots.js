// Ember Ridge Grand Prix: staged states for the screenshots
// (?shot=race|start|duel|finish). Each shot builds the exact screen the
// dossier's cover and pages show, from a fixed world, so every render of
// the same shot looks the same. The screenshots are real renders of the
// game's own code — the shot only chooses where the cars are and what
// the clock says.
import { createWorld } from './world.js';
import { pointAhead } from './track.js';

// Put a car on the racing line at a distance along the lap, at a speed,
// facing down the road.
function placeCar(world, car, distanceAlong, speed, lane = 0) {
  const track = world.track;
  const total = track.totalLength;
  const d = ((distanceAlong % total) + total) % total;
  let lo = 0;
  let hi = track.count;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (track.cumulative[mid] < d) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.max(0, lo - 1);
  const a = track.points[i];
  const b = track.points[(i + 1) % track.count];
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);
  car.x = a.x + nx * lane;
  car.y = a.y + ny * lane;
  car.angle = angle;
  car.vx = Math.cos(angle) * speed;
  car.vy = Math.sin(angle) * speed;
  car.speed = speed;
  car.sampleIndex = i;
  car.distanceAlong = d;
  car.prevFrac = d / total;
}

// Lay a short trail of skid marks behind a car, as if it just drifted
// through the corner.
function laySkids(world, car, count) {
  for (let s = 0; s < count; s++) {
    const back = 24 + s * 16;
    world.skidMarks.push({
      x: car.x - Math.cos(car.angle) * back,
      y: car.y - Math.sin(car.angle) * back,
      angle: car.angle + (s % 3 === 0 ? 0.12 : -0.06),
      life: 1 - s / (count * 1.4),
    });
  }
}

// Stage one of the four screenshot scenes and return the world to show.
export function stageShot(name, seed = 20261203) {
  const world = createWorld(seed);
  const total = world.track.totalLength;
  if (name === 'start') {
    world.screen = 'title';
    return world;
  }
  if (name === 'race') {
    // Lap 2, the player second and closing on Vex down the south
    // straight, flat out at 187 km/h. The cover: track, cars, lap
    // counter, speed and the finish line all in one frame.
    world.screen = 'racing';
    world.raceTime = 74.213;
    world.player.lap = 2;
    world.player.lapStartTime = 38.9;
    world.player.bestLap = 35.912;
    world.player.lastLap = 36.204;
    const cars = world.cars;
    placeCar(world, cars[0], total + total * 0.06, 500, -24); // VEX ahead
    placeCar(world, cars[1], total + total * 0.52, 470, 26); // NOVA mid-pack
    placeCar(world, cars[2], total + total * 0.47, 462, -28); // ROOK mid-pack
    placeCar(world, cars[3], total + total * 0.03, 505, 18); // YOU chasing
    for (const car of cars) {
      car.lap = 2;
      car.progress = (car.lap - 1) * total + car.distanceAlong;
    }
    world.player.position = 2;
    cars[0].position = 1;
    cars[1].position = 3;
    cars[2].position = 4;
    world.camera.x = world.player.x + Math.cos(world.player.angle) * 190;
    world.camera.y = world.player.y + Math.sin(world.player.angle) * 190;
    world.camera.zoom = 1.0;
    return world;
  }
  if (name === 'duel') {
    // Lap 3, the hairpin: the player alongside Nova, both drifting,
    // rubber on the road and the win still open.
    world.screen = 'racing';
    world.raceTime = 108.642;
    world.player.lap = 3;
    world.player.lapStartTime = 74.1;
    world.player.bestLap = 34.481;
    world.player.lastLap = 34.902;
    const hairpin = total * 0.72;
    const cars = world.cars;
    placeCar(world, cars[0], total * 2 + hairpin + 260, 380, -20);
    placeCar(world, cars[1], total * 2 + hairpin + 40, 330, 30);
    placeCar(world, cars[2], total * 2 + hairpin - 320, 350, -26);
    placeCar(world, cars[3], total * 2 + hairpin + 30, 335, -6);
    cars[1].angle += 0.22;
    cars[3].angle += 0.18;
    cars[1].drifting = true;
    cars[3].drifting = true;
    for (const car of cars) {
      car.lap = 3;
      car.progress = (car.lap - 1) * total + car.distanceAlong;
    }
    laySkids(world, cars[1], 9);
    laySkids(world, cars[3], 9);
    world.player.position = 2;
    cars[0].position = 1;
    cars[1].position = 3;
    cars[2].position = 4;
    world.camera.x = world.player.x + Math.cos(world.player.angle) * 150;
    world.camera.y = world.player.y + Math.sin(world.player.angle) * 150;
    world.camera.zoom = 0.95;
    return world;
  }
  if (name === 'finish') {
    // The results: the player took the win on the last lap.
    world.screen = 'finished';
    world.raceTime = 112.847;
    world.results = [
      { name: 'YOU', color: '#ffb020', position: 1, totalTime: 112.847, bestLap: 34.481 },
      { name: 'VEX', color: '#22d3ee', position: 2, totalTime: 113.502, bestLap: 35.104 },
      { name: 'NOVA', color: '#a78bfa', position: 3, totalTime: 114.916, bestLap: 34.902 },
      { name: 'ROOK', color: '#f43f5e', position: 4, totalTime: 116.231, bestLap: 35.877 },
    ];
    world.player.position = 1;
    world.player.lap = 4;
    world.player.bestLap = 34.481;
    world.player.lastLap = 34.481;
    world.message = 'YOU WIN THE GRAND PRIX';
    world.messageTime = 0.5;
    return world;
  }
  world.screen = 'title';
  return world;
}

// The shots the dossier hands in, in order: the cover first.
export const SHOT_LIST = [
  { name: '1-race.jpg', query: '?shot=race&seed=20261203' },
  { name: '2-start.jpg', query: '?shot=start&seed=20261203' },
  { name: '3-duel.jpg', query: '?shot=duel&seed=20261203' },
  { name: '4-finish.jpg', query: '?shot=finish&seed=20261203' },
];
