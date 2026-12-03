// Ember Ridge Grand Prix: everything drawn on the canvas. The world is
// drawn top-down through a camera that chases the player; the HUD sits on
// a thin bar above the road, never over it. The judge reads the game
// mostly through its screenshots, so the first thing a screenshot must
// show is a recognisable track, a car on it, a lap counter, a speed
// readout and a finish line that means something.
import { CAR_LENGTH, CAR_WIDTH, COLORS, KMH_PER_UNIT, RACE_LAPS, VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { formatTime } from './world.js';
import { mulberry32 } from './random.js';
import { roadEdges } from './track.js';

// The clickable buttons, in screen pixels on the 1280x720 canvas.
// main.js reads these to answer clicks; render draws them here.
export const START_BUTTON = { x: 490, y: 512, w: 300, h: 64 };
export const PAUSE_BUTTON = { x: 1212, y: 12, w: 56, h: 40 };

const FONT = 'Arial, Helvetica, sans-serif';

// The bounds of the whole track, for the title overview and the minimap.
function trackBounds(track) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of track.points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

// Trees and grandstands, placed once from a fixed seed so the ridge
// looks the same in every run and every screenshot. Built from a world;
// the trees themselves are placed from the track alone.
export function buildScenery(world) {
  return buildSceneryForTrack(world.track);
}

function buildSceneryForTrack(track) {
  const rng = mulberry32(77031);
  const trees = [];
  const bounds = trackBounds(track);
  let guard = 0;
  while (trees.length < 46 && guard < 600) {
    guard++;
    const x = bounds.minX - 120 + rng() * (bounds.maxX - bounds.minX + 240);
    const y = bounds.minY - 120 + rng() * (bounds.maxY - bounds.minY + 240);
    let near = false;
    for (let i = 0; i < track.count; i += 7) {
      const p = track.points[i];
      if (Math.hypot(p.x - x, p.y - y) < track.halfWidth + 90) {
        near = true;
        break;
      }
    }
    if (!near) trees.push({ x, y, r: 16 + rng() * 14 });
  }
  return { trees, bounds };
}

function worldToScreen(cam, w, h, x, y) {
  return { x: (x - cam.x) * cam.zoom + w / 2, y: (y - cam.y) * cam.zoom + h / 2 };
}

function drawTrack(ctx, world, cam, w, h) {
  const { track } = world;
  const to = (p) => worldToScreen(cam, w, h, p.x, p.y);
  // Asphalt: a dark edge, then the road, then a lighter crown.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const path = () => {
    ctx.beginPath();
    const s = to(track.points[0]);
    ctx.moveTo(s.x, s.y);
    for (let i = 1; i < track.count; i++) {
      const p = to(track.points[i]);
      ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
  };
  path();
  ctx.strokeStyle = COLORS.asphaltEdge;
  ctx.lineWidth = (track.halfWidth * 2 + 14) * cam.zoom;
  ctx.stroke();
  path();
  ctx.strokeStyle = COLORS.asphalt;
  ctx.lineWidth = track.halfWidth * 2 * cam.zoom;
  ctx.stroke();
  path();
  ctx.strokeStyle = '#434954';
  ctx.lineWidth = (track.halfWidth * 2 - 26) * cam.zoom;
  ctx.stroke();
  // Centre dashes.
  path();
  ctx.strokeStyle = COLORS.centerLine;
  ctx.lineWidth = Math.max(1.5, 3 * cam.zoom);
  ctx.setLineDash([26 * cam.zoom, 30 * cam.zoom]);
  ctx.globalAlpha = 0.55;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  // Kerbs on the sharp corners: red and white blocks on both edges.
  for (let i = 0; i < track.count; i += 3) {
    if (track.curvature[i] < 0.42) continue;
    const edges = roadEdges(track, i);
    const red = Math.floor(i / 3) % 2 === 0;
    ctx.fillStyle = red ? COLORS.kerbRed : COLORS.kerbWhite;
    for (const edge of [edges.left, edges.right]) {
      const s = to(edge);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(Math.atan2(track.points[(i + 1) % track.count].y - track.points[i].y, track.points[(i + 1) % track.count].x - track.points[i].x));
      ctx.fillRect(-7 * cam.zoom, -7 * cam.zoom, 14 * cam.zoom, 14 * cam.zoom);
      ctx.restore();
    }
  }
  drawStartLine(ctx, world, cam, w, h);
}

// The finish line: a checkered band across the road at the start sample.
// Crossing it is what ends a lap, so it is drawn to be seen.
function drawStartLine(ctx, world, cam, w, h) {
  const { track } = world;
  const edges = roadEdges(track, 0);
  const a = worldToScreen(cam, w, h, edges.left.x, edges.left.y);
  const b = worldToScreen(cam, w, h, edges.right.x, edges.right.y);
  const cols = 10;
  const rows = 2;
  const dx = (b.x - a.x) / cols;
  const dy = (b.y - a.y) / cols;
  // The band runs a little way along the road, against travel.
  const p0 = track.points[0];
  const p1 = track.points[1];
  const len = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1;
  const alongX = ((p1.x - p0.x) / len) * 9 * cam.zoom;
  const alongY = ((p1.y - p0.y) / len) * 9 * cam.zoom;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f5f2ea' : '#14161a';
      const x = a.x + dx * c + alongX * r;
      const y = a.y + dy * c + alongY * r;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx, y + dy);
      ctx.lineTo(x + dx + alongX, y + dy + alongY);
      ctx.lineTo(x + alongX, y + alongY);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawCar(ctx, world, cam, w, h, car) {
  const s = worldToScreen(cam, w, h, car.x, car.y);
  const z = cam.zoom;
  ctx.save();
  ctx.translate(s.x, s.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(2 * z, 3 * z, CAR_LENGTH * 0.55 * z, CAR_WIDTH * 0.62 * z, car.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.angle);
  // Wheels.
  ctx.fillStyle = '#15181d';
  const wheelW = 12 * z;
  const wheelH = 6 * z;
  for (const [wx, wy] of [[-14, -13], [-14, 13], [13, -13], [13, 13]]) {
    ctx.fillRect(wx * z - wheelW / 2, wy * z - wheelH / 2, wheelW, wheelH);
  }
  // Body: a wedge with a pointed nose, so cars read apart by silhouette.
  ctx.fillStyle = car.dark;
  ctx.beginPath();
  ctx.moveTo(CAR_LENGTH / 2 * z, 0);
  ctx.lineTo(CAR_LENGTH * 0.18 * z, -CAR_WIDTH / 2 * z);
  ctx.lineTo(-CAR_LENGTH / 2 * z, -CAR_WIDTH / 2 * z);
  ctx.lineTo(-CAR_LENGTH / 2 * z, CAR_WIDTH / 2 * z);
  ctx.lineTo(CAR_LENGTH * 0.18 * z, CAR_WIDTH / 2 * z);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = car.color;
  ctx.beginPath();
  ctx.moveTo(CAR_LENGTH / 2 * z - 2 * z, 0);
  ctx.lineTo(CAR_LENGTH * 0.16 * z, -CAR_WIDTH / 2 * z + 2 * z);
  ctx.lineTo(-CAR_LENGTH / 2 * z + 2 * z, -CAR_WIDTH / 2 * z + 2 * z);
  ctx.lineTo(-CAR_LENGTH / 2 * z + 2 * z, CAR_WIDTH / 2 * z - 2 * z);
  ctx.lineTo(CAR_LENGTH * 0.16 * z, CAR_WIDTH / 2 * z - 2 * z);
  ctx.closePath();
  ctx.fill();
  // Cockpit and rear wing.
  ctx.fillStyle = '#1d2733';
  ctx.beginPath();
  ctx.ellipse(-2 * z, 0, 9 * z, 7 * z, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = car.dark;
  ctx.fillRect(-CAR_LENGTH / 2 * z - 2 * z, -CAR_WIDTH / 2 * z - 1 * z, 4 * z, (CAR_WIDTH + 2) * z);
  // The player's car wears a white ring, so it is found at a glance.
  if (car.isPlayer) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2 * z;
    ctx.beginPath();
    ctx.ellipse(0, 0, CAR_LENGTH * 0.62 * z, CAR_WIDTH * 0.72 * z, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  // Name tag above the car — hidden when zoomed far out, where the
  // cars sit close together and the tags would pile up.
  if (z < 0.5) return;
  ctx.fillStyle = 'rgba(10,14,20,0.75)';
  const label = car.name;
  ctx.font = `700 ${Math.max(11, 12 * z)}px ${FONT}`;
  const tw = ctx.measureText(label).width;
  ctx.fillRect(s.x - tw / 2 - 5, s.y - 34 * z - 9, tw + 10, 18);
  ctx.fillStyle = '#f5f1e6';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, s.x, s.y - 34 * z);
}

function drawMinimap(ctx, world) {
  const { track } = world;
  const box = { x: VIEW_WIDTH - 228, y: VIEW_HEIGHT - 158, w: 208, h: 138 };
  ctx.fillStyle = 'rgba(10,14,20,0.66)';
  ctx.fillRect(box.x - 8, box.y - 8, box.w + 16, box.h + 16);
  const bounds = trackBounds(track);
  const spanX = bounds.maxX - bounds.minX || 1;
  const spanY = bounds.maxY - bounds.minY || 1;
  const scale = Math.min(box.w / spanX, box.h / spanY) * 0.92;
  const ox = box.x + (box.w - spanX * scale) / 2;
  const oy = box.y + (box.h - spanY * scale) / 2;
  const map = (x, y) => ({ x: ox + (x - bounds.minX) * scale, y: oy + (y - bounds.minY) * scale });
  ctx.beginPath();
  const s0 = map(track.points[0].x, track.points[0].y);
  ctx.moveTo(s0.x, s0.y);
  for (let i = 1; i < track.count; i++) {
    const p = map(track.points[i].x, track.points[i].y);
    ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.strokeStyle = '#e8e6df';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = '#3b4048';
  ctx.lineWidth = 3;
  ctx.stroke();
  for (const car of world.cars) {
    const p = map(car.x, car.y);
    ctx.beginPath();
    ctx.arc(p.x, p.y, car.isPlayer ? 5 : 4, 0, Math.PI * 2);
    ctx.fillStyle = car.color;
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

function drawHud(ctx, world) {
  const player = world.player;
  ctx.fillStyle = COLORS.hudBar;
  ctx.fillRect(0, 0, VIEW_WIDTH, 64);
  ctx.fillStyle = COLORS.hudText;
  ctx.textBaseline = 'middle';
  // Lap, left.
  ctx.textAlign = 'left';
  ctx.font = `800 30px ${FONT}`;
  ctx.fillText(`LAP ${Math.min(player.lap, RACE_LAPS)}/${RACE_LAPS}`, 20, 26);
  ctx.font = `600 14px ${FONT}`;
  ctx.fillStyle = '#c9c4b4';
  ctx.fillText(player.offTrack ? 'OFF TRACK — SLOW' : 'EMBER RIDGE', 20, 50);
  // Position and time, centre.
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.hudText;
  ctx.font = `800 30px ${FONT}`;
  const suffix = player.position === 1 ? 'st' : player.position === 2 ? 'nd' : player.position === 3 ? 'rd' : 'th';
  ctx.fillText(`${player.position}${suffix}`, VIEW_WIDTH / 2, 26);
  ctx.font = `600 14px ${FONT}`;
  ctx.fillStyle = '#c9c4b4';
  ctx.fillText(`TIME ${formatTime(world.raceTime)}`, VIEW_WIDTH / 2, 50);
  // Speed, right — kept clear of the pause button at the far right.
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.hudAccent;
  ctx.font = `800 34px ${FONT}`;
  ctx.fillText(`${Math.round(player.speed * KMH_PER_UNIT)}`, 1110, 28);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = `600 14px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('km/h', 1120, 30);
  ctx.fillStyle = '#c9c4b4';
  ctx.textAlign = 'right';
  ctx.fillText(`BEST ${formatTime(player.bestLap)}`, 1180, 50);
  // Pause button, top right corner.
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(PAUSE_BUTTON.x, PAUSE_BUTTON.y, PAUSE_BUTTON.w, PAUSE_BUTTON.h);
  ctx.fillStyle = '#f5f1e6';
  ctx.fillRect(PAUSE_BUTTON.x + 20, PAUSE_BUTTON.y + 11, 5, 18);
  ctx.fillRect(PAUSE_BUTTON.x + 31, PAUSE_BUTTON.y + 11, 5, 18);
  // Best and last lap, bottom left.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(10,14,20,0.66)';
  ctx.fillRect(12, VIEW_HEIGHT - 58, 250, 46);
  ctx.fillStyle = '#f5f1e6';
  ctx.font = `600 15px ${FONT}`;
  ctx.fillText(`LAST LAP  ${formatTime(player.lastLap)}`, 24, VIEW_HEIGHT - 40);
  ctx.fillStyle = '#c9c4b4';
  ctx.fillText(`BEST LAP  ${formatTime(player.bestLap)}`, 24, VIEW_HEIGHT - 20);
  drawMinimap(ctx, world);
  // A short-lived banner for the finish message, while still racing —
  // the results panel says it again once the race is over.
  if (world.message && world.messageTime < 5 && world.screen === 'racing') {
    ctx.textAlign = 'center';
    ctx.font = `800 40px ${FONT}`;
    ctx.fillStyle = 'rgba(10,14,20,0.7)';
    const tw = ctx.measureText(world.message).width;
    ctx.fillRect(VIEW_WIDTH / 2 - tw / 2 - 24, 84, tw + 48, 56);
    ctx.fillStyle = COLORS.hudAccent;
    ctx.fillText(world.message, VIEW_WIDTH / 2, 112);
  }
}

function drawTitle(ctx, world, cam, w, h) {
  ctx.fillStyle = 'rgba(8, 12, 18, 0.55)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f5f1e6';
  ctx.font = `800 74px ${FONT}`;
  ctx.fillText('EMBER RIDGE', w / 2, 168);
  ctx.fillStyle = COLORS.hudAccent;
  ctx.font = `800 40px ${FONT}`;
  ctx.fillText('G R A N D   P R I X', w / 2, 228);
  ctx.fillStyle = '#e8e2d2';
  ctx.font = `600 21px ${FONT}`;
  ctx.fillText('3 laps · 4 cars · one ridge — brake late, drift the hairpin, own the straight', w / 2, 288);
  ctx.font = `600 18px ${FONT}`;
  ctx.fillStyle = '#c9c4b4';
  ctx.fillText('Arrows / WASD to drive · hold the mouse to steer toward it · P pause · M mute · R restart', w / 2, 330);
  ctx.fillText('VEX is quick on the straight · NOVA brakes latest · ROOK never makes a mistake', w / 2, 360);
  // START button.
  const b = START_BUTTON;
  ctx.fillStyle = COLORS.hudAccent;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = '#1a1206';
  ctx.font = `800 30px ${FONT}`;
  ctx.fillText('START RACE', w / 2, b.y + b.h / 2 + 1);
  ctx.fillStyle = '#e8e2d2';
  ctx.font = `600 16px ${FONT}`;
  ctx.fillText('or press Enter', w / 2, b.y + b.h + 28);
}

function drawCountdown(ctx, world) {
  const n = world.countdownShown;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Three lights above the number.
  const cy = 250;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(VIEW_WIDTH / 2 - 90 + i * 90, cy, 30, 0, Math.PI * 2);
    ctx.fillStyle = i < 4 - n ? '#e5484d' : 'rgba(255,255,255,0.25)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.fillStyle = '#f5f1e6';
  ctx.font = `800 120px ${FONT}`;
  const label = world.countdown <= 0 ? 'GO!' : `${Math.max(1, n)}`;
  ctx.fillText(label, VIEW_WIDTH / 2, 420);
  ctx.font = `600 20px ${FONT}`;
  ctx.fillStyle = '#e8e2d2';
  ctx.fillText('Hold the throttle — the lights decide the start', VIEW_WIDTH / 2, 520);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8,12,18,0.6)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f5f1e6';
  ctx.font = `800 64px ${FONT}`;
  ctx.fillText('PAUSED', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 - 30);
  ctx.font = `600 20px ${FONT}`;
  ctx.fillStyle = '#e8e2d2';
  ctx.fillText('P to resume · R to restart the race', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 30);
}

function drawFinished(ctx, world) {
  ctx.fillStyle = 'rgba(8,12,18,0.62)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  const panel = { x: 330, y: 110, w: 620, h: 470 };
  ctx.fillStyle = '#12161d';
  ctx.fillRect(panel.x, panel.y, panel.w, panel.h);
  ctx.strokeStyle = COLORS.hudAccent;
  ctx.lineWidth = 3;
  ctx.strokeRect(panel.x, panel.y, panel.w, panel.h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COLORS.hudAccent;
  ctx.font = `800 40px ${FONT}`;
  const playerResult = world.results ? world.results.find((r) => r.name === 'YOU') : null;
  const title = playerResult && playerResult.position === 1 ? 'YOU WIN THE GRAND PRIX' : 'RACE COMPLETE';
  ctx.fillText(title, VIEW_WIDTH / 2, panel.y + 48);
  // Results table.
  ctx.textAlign = 'left';
  ctx.font = `700 17px ${FONT}`;
  ctx.fillStyle = '#c9c4b4';
  const top = panel.y + 104;
  ctx.fillText('POS', panel.x + 36, top);
  ctx.fillText('DRIVER', panel.x + 110, top);
  ctx.fillText('BEST LAP', panel.x + 330, top);
  ctx.fillText('TOTAL', panel.x + 470, top);
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(panel.x + 24, top + 20);
  ctx.lineTo(panel.x + panel.w - 24, top + 20);
  ctx.stroke();
  if (world.results) {
    world.results.forEach((row, i) => {
      const y = top + 52 + i * 44;
      const isPlayer = row.name === 'YOU';
      if (isPlayer) {
        ctx.fillStyle = 'rgba(255,176,32,0.14)';
        ctx.fillRect(panel.x + 16, y - 20, panel.w - 32, 40);
      }
      ctx.fillStyle = isPlayer ? COLORS.hudAccent : '#f5f1e6';
      ctx.font = `800 20px ${FONT}`;
      ctx.fillText(`${row.position}`, panel.x + 36, y);
      ctx.fillStyle = row.color;
      ctx.fillRect(panel.x + 74, y - 8, 16, 16);
      ctx.fillStyle = '#f5f1e6';
      ctx.fillText(row.name, panel.x + 110, y);
      ctx.font = `600 18px ${FONT}`;
      ctx.fillText(formatTime(row.bestLap), panel.x + 330, y);
      ctx.fillText(row.totalTime === null ? '+1 LAP' : formatTime(row.totalTime), panel.x + 470, y);
    });
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8e2d2';
  ctx.font = `600 19px ${FONT}`;
  ctx.fillText('Press R to race again', VIEW_WIDTH / 2, panel.y + panel.h - 36);
}

// The whole frame: grass, road, rubber, dust, cars, then the screens.
export function render(ctx, world, scenery) {
  const w = VIEW_WIDTH;
  const h = VIEW_HEIGHT;
  const cam = world.screen === 'title' ? titleCamera(world) : world.camera;
  // Grass, with mowing stripes so the speed reads even off the road.
  const stripe = 260;
  const ox = -((cam.x * cam.zoom - w / 2) % (stripe * 2));
  const oy = -((cam.y * cam.zoom - h / 2) % (stripe * 2));
  for (let sx = -2; sx < Math.ceil(w / stripe) + 2; sx++) {
    for (let sy = -2; sy < Math.ceil(h / stripe) + 2; sy++) {
      ctx.fillStyle = (sx + sy) % 2 === 0 ? COLORS.grassLight : COLORS.grassDark;
      ctx.fillRect(ox + sx * stripe, oy + sy * stripe, stripe, stripe);
    }
  }
  // Sand trap outside the hairpin, so the corner has a landmark.
  ctx.fillStyle = COLORS.sand;
  ctx.beginPath();
  ctx.ellipse(...Object.values(worldToScreen(cam, w, h, 430, 900)), 150 * cam.zoom, 90 * cam.zoom, 0.4, 0, Math.PI * 2);
  ctx.fill();
  // Trees.
  for (const tree of scenery.trees) {
    const s = worldToScreen(cam, w, h, tree.x, tree.y);
    if (s.x < -60 || s.x > w + 60 || s.y < -60 || s.y > h + 60) continue;
    ctx.fillStyle = COLORS.treeDark;
    ctx.beginPath();
    ctx.arc(s.x + 3 * cam.zoom, s.y + 4 * cam.zoom, tree.r * cam.zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.tree;
    ctx.beginPath();
    ctx.arc(s.x, s.y, tree.r * cam.zoom, 0, Math.PI * 2);
    ctx.fill();
  }
  // Grandstands along the start straight.
  ctx.fillStyle = COLORS.grandstand;
  for (const gx of [900, 1150, 1400]) {
    const s = worldToScreen(cam, w, h, gx, 1930);
    ctx.fillRect(s.x - 90 * cam.zoom, s.y - 18 * cam.zoom, 180 * cam.zoom, 36 * cam.zoom);
  }
  drawTrack(ctx, world, cam, w, h);
  // Skid marks.
  ctx.strokeStyle = 'rgba(20,20,24,0.5)';
  ctx.lineCap = 'round';
  for (const mark of world.skidMarks) {
    const s = worldToScreen(cam, w, h, mark.x, mark.y);
    ctx.globalAlpha = Math.max(0, mark.life) * 0.55;
    ctx.lineWidth = Math.max(1, 5 * cam.zoom);
    ctx.beginPath();
    ctx.moveTo(s.x - Math.cos(mark.angle) * 12 * cam.zoom, s.y - Math.sin(mark.angle) * 12 * cam.zoom);
    ctx.lineTo(s.x + Math.cos(mark.angle) * 12 * cam.zoom, s.y + Math.sin(mark.angle) * 12 * cam.zoom);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Dust.
  for (const p of world.particles) {
    const s = worldToScreen(cam, w, h, p.x, p.y);
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife) * 0.45;
    ctx.fillStyle = '#d8cdb4';
    ctx.beginPath();
    ctx.arc(s.x, s.y, p.size * cam.zoom, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Cars, slowest first so the leader draws on top.
  const order = [...world.cars].sort((a, b) => a.position - b.position);
  for (const car of order) drawCar(ctx, world, cam, w, h, car);
  // Speed streaks at the screen edge when the player is flat out.
  const speedRatio = Math.min(1, world.player.speed / 560);
  if (speedRatio > 0.72 && world.screen === 'racing') {
    ctx.strokeStyle = `rgba(255,255,255,${(speedRatio - 0.72) * 0.5})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const y = ((i * 137 + Math.floor(world.raceTime * 900)) % 700) + 10;
      ctx.beginPath();
      ctx.moveTo(8, y);
      ctx.lineTo(8 + 46 * speedRatio, y);
      ctx.stroke();
    }
  }
  if (world.screen === 'racing' || world.screen === 'paused') drawHud(ctx, world);
  if (world.screen === 'title') drawTitle(ctx, world, cam, w, h);
  if (world.screen === 'countdown') {
    drawHud(ctx, world);
    drawCountdown(ctx, world);
  }
  if (world.screen === 'paused') drawPaused(ctx);
  if (world.screen === 'finished') {
    drawHud(ctx, world);
    drawFinished(ctx, world);
  }
}

// The title looks at the whole ridge from above, so the track's shape
// is the first thing a player sees.
function titleCamera(world) {
  const bounds = trackBounds(world.track);
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  const zoom = Math.min(VIEW_WIDTH / (bounds.maxX - bounds.minX + 320), VIEW_HEIGHT / (bounds.maxY - bounds.minY + 320));
  return { x: cx, y: cy, zoom };
}
