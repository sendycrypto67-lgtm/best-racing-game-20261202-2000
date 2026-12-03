// Ember Ridge Grand Prix: the loop. One animation frame at a time it
// reads the keys and the mouse, steps the race, and draws it. A staged
// screenshot (?shot=race|start|duel|finish) renders one frozen frame
// instead of playing. The debug hook window.__ember exposes a plain
// snapshot of the world for playtests; it changes nothing about the game.
import { createAudio, playCountdownBeep, playFinishFanfare, setMuted, unlockAudio, updateAudio } from './audio.js';
import { VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { angleDiff } from './car.js';
import { attachInput, createInput, takeClick, takeCommands } from './input.js';
import { PAUSE_BUTTON, START_BUTTON, buildScenery, render } from './render.js';
import { stageShot } from './shots.js';
import { createWorld, keyboardDrive, snapshotWorld, updateWorld } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') ?? 20261203) || 20261203;

let world = shotName ? stageShot(shotName, seed) : createWorld(seed);
let scenery = buildScenery(world);
const audio = createAudio();
const input = createInput();
attachInput(input, canvas, () => unlockAudio(audio));

// The player's drive this frame: keys first, and while the mouse button
// is held on the road the car steers toward the cursor and throttles
// itself, so the game is playable with the mouse alone too.
function playerDrive() {
  const drive = keyboardDrive(input.keys);
  if (input.mouse.held && world.screen === 'racing') {
    const cam = world.camera;
    const wx = (input.mouse.x - VIEW_WIDTH / 2) / cam.zoom + cam.x;
    const wy = (input.mouse.y - VIEW_HEIGHT / 2) / cam.zoom + cam.y;
    const want = Math.atan2(wy - world.player.y, wx - world.player.x);
    const diff = angleDiff(want, world.player.angle);
    drive.steer = Math.max(-1, Math.min(1, diff * 2.4));
    drive.throttle = 1;
  }
  return drive;
}

function inside(rect, x, y) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

// Clicks: START on the title, the pause button on the HUD.
function handleClick(click) {
  if (!click) return;
  if (world.screen === 'title' && inside(START_BUTTON, click.x, click.y)) {
    world.__startClicked = true;
  }
  if ((world.screen === 'racing' || world.screen === 'paused') && inside(PAUSE_BUTTON, click.x, click.y)) {
    input.pressedPause = true;
  }
}

let last = performance.now();
let lastCountdownShown = null;
let fanfarePlayed = false;

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  const commands = takeCommands(input);
  handleClick(takeClick(input));
  if (commands.start || world.__startClicked) {
    commands.start = true;
    world.__startClicked = false;
  }
  if (commands.mute) setMuted(audio, !audio.muted);
  if (shotName) {
    // A staged screenshot: one frozen frame, no updates, no sound.
    render(ctx, world, scenery);
    return;
  }
  if (world.screen === 'countdown') {
    const shown = world.countdownShown;
    if (shown !== lastCountdownShown && shown > 0) {
      playCountdownBeep(audio, 'beep');
      lastCountdownShown = shown;
    }
  }
  const prevScreen = world.screen;
  const result = updateWorld(world, playerDrive(), commands, dt);
  if (prevScreen === 'countdown' && world.screen === 'racing') {
    playCountdownBeep(audio, 'go');
    lastCountdownShown = 'go';
  }
  if (result === 'restart') {
    world = createWorld(seed);
    scenery = buildScenery(world);
    lastCountdownShown = null;
    fanfarePlayed = false;
  }
  if (world.screen === 'finished' && !fanfarePlayed) {
    playFinishFanfare(audio);
    fanfarePlayed = true;
  }
  if (world.screen === 'racing') {
    updateAudio(audio, Math.min(1, world.player.speed / 560), world.player.drifting, world.player.offTrack);
  }
  render(ctx, world, scenery);
  window.__ember = snapshotWorld(world);
  requestAnimationFrame(frame);
}

if (shotName) {
  render(ctx, world, scenery);
  window.__ember = snapshotWorld(world);
} else {
  window.__ember = snapshotWorld(world);
  requestAnimationFrame(frame);
}
