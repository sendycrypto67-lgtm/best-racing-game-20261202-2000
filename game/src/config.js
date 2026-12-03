// Ember Ridge Grand Prix: every tuning number lives here, so a race can be
// retuned without touching the rules, the physics or the renderer.
export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;

// The race: laps to win, cars on the grid, and the countdown beat.
export const RACE_LAPS = 3;
export const GRID_CARS = 4;
export const COUNTDOWN_SECONDS = 3;

// The track: a closed loop in world units, wide enough for two cars to run
// side by side through a corner and fight over the inside line.
export const TRACK_HALF_WIDTH = 78;
export const TRACK_SAMPLES_PER_SEGMENT = 42;

// The cars: arcade physics. Top speed is in world units per second; the
// speedometer shows km/h, roughly speed * KMH_PER_UNIT.
export const KMH_PER_UNIT = 0.55;
export const PLAYER_TOP_SPEED = 560;
export const PLAYER_ACCEL = 460;
export const PLAYER_BRAKE = 760;
export const PLAYER_REVERSE_TOP = 150;
export const PLAYER_GRIP = 3.1;
export const OFF_TRACK_TOP_SPEED = 190;
export const OFF_TRACK_DRAG = 1.9;
export const CAR_LENGTH = 46;
export const CAR_WIDTH = 24;
export const CAR_HIT_RADIUS = 26;

// Drift: steering hard at speed slides the tail out, lays rubber and costs
// a little pace, which is what makes braking early for a corner pay.
export const DRIFT_STEER = 0.72;
export const DRIFT_MIN_SPEED = 260;
export const DRIFT_SLIDE = 0.9;
export const SKID_MARK_MAX = 420;

// The rivals: three drivers with different characters. Vex is quick on a
// straight, Nova brakes latest into corners, Rook is steady everywhere.
export const RIVALS = [
  { name: 'VEX', color: '#22d3ee', dark: '#0e7490', topSpeed: 566, accel: 452, grip: 3.05, lane: -30, nerve: 1.0 },
  { name: 'NOVA', color: '#a78bfa', dark: '#6d28d9', topSpeed: 552, accel: 470, grip: 3.25, lane: 26, nerve: 1.04 },
  { name: 'ROOK', color: '#f43f5e', dark: '#9f1239', topSpeed: 558, accel: 460, grip: 3.1, lane: 0, nerve: 1.0 },
];
export const PLAYER_COLOR = '#ffb020';
export const PLAYER_DARK = '#b45309';
export const PLAYER_NAME = 'YOU';

// Rubber-banding keeps the field close for a whole race without ever
// handing anyone a free win: a car far behind gains a little, a car far
// ahead gives a little back.
export const RUBBER_BAND_GAP = 420;
export const RUBBER_BAND_BOOST = 0.05;

// The look: a late-afternoon ridge, warm grass, dark asphalt, red and
// white kerbs, and a HUD that sits on a thin bar above the road.
export const COLORS = {
  grassLight: '#7fae4e',
  grassDark: '#79aa47',
  asphalt: '#3b4048',
  asphaltEdge: '#2c3038',
  centerLine: '#e8e6df',
  kerbRed: '#d43d2a',
  kerbWhite: '#f2efe6',
  sand: '#d9c27a',
  tree: '#3f7a34',
  treeDark: '#356b2c',
  grandstand: '#8a6f4d',
  hudBar: 'rgba(10, 14, 20, 0.72)',
  hudText: '#f5f1e6',
  hudAccent: '#ffb020',
};
