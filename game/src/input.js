// Ember Ridge Grand Prix: keyboard and mouse. The keyboard drives —
// arrows or WASD to steer and pedal, Enter to start, P to pause, M to
// mute, R to restart. The mouse drives too: click the START and pause
// buttons, and hold the left button on the road to steer toward the
// cursor while the car throttles itself.
export function createInput() {
  return {
    keys: { up: false, down: false, left: false, right: false },
    mouse: { x: 0, y: 0, held: false, clicked: false, clickX: 0, clickY: 0 },
    // Edge-triggered actions, consumed once by the main loop.
    pressedStart: false,
    pressedPause: false,
    pressedRestart: false,
    pressedMute: false,
  };
}

const KEY_ACTIONS = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

export function attachInput(input, canvas, onGesture) {
  window.addEventListener('keydown', (event) => {
    const action = KEY_ACTIONS[event.code];
    if (action) {
      input.keys[action] = true;
      event.preventDefault();
    }
    if (event.repeat) return;
    if (event.code === 'Enter' || event.code === 'Space') {
      input.pressedStart = true;
      onGesture();
      event.preventDefault();
    }
    if (event.code === 'KeyP') input.pressedPause = true;
    if (event.code === 'KeyM') input.pressedMute = true;
    if (event.code === 'KeyR') input.pressedRestart = true;
    if (event.code === 'Escape') input.pressedPause = true;
  });
  window.addEventListener('keyup', (event) => {
    const action = KEY_ACTIONS[event.code];
    if (action) input.keys[action] = false;
  });
  window.addEventListener('blur', () => {
    input.keys.up = false;
    input.keys.down = false;
    input.keys.left = false;
    input.keys.right = false;
    input.mouse.held = false;
  });
  const toCanvas = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };
  canvas.addEventListener('mousemove', (event) => {
    const p = toCanvas(event);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = toCanvas(event);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    input.mouse.held = true;
    input.mouse.clicked = true;
    input.mouse.clickX = p.x;
    input.mouse.clickY = p.y;
    onGesture();
  });
  window.addEventListener('mouseup', () => {
    input.mouse.held = false;
  });
}

// Read and clear the edge-triggered actions for this frame.
export function takeCommands(input) {
  const commands = {
    start: input.pressedStart,
    pause: input.pressedPause,
    restart: input.pressedRestart,
    mute: input.pressedMute,
  };
  input.pressedStart = false;
  input.pressedPause = false;
  input.pressedRestart = false;
  input.pressedMute = false;
  return commands;
}

// Read and clear a mouse click for this frame, if any.
export function takeClick(input) {
  if (!input.mouse.clicked) return null;
  input.mouse.clicked = false;
  return { x: input.mouse.clickX, y: input.mouse.clickY };
}
