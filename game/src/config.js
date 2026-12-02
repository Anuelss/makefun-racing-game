// Every tuning number and colour in one place. The viewport is a fixed
// 1280x720 logical area; the renderer scales it to the window, and a camera
// follows the car around a world much bigger than the screen, so no rule
// below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A race is this many laps; the finish line only counts after every checkpoint. */
export const LAPS = 3;
export const CHECKPOINTS = 8;

/** The circuit's centreline, as control points for a closed Catmull-Rom loop. */
export const TRACK_POINTS = [
  [780, 1845],
  [540, 1230],
  [645, 600],
  [1320, 435],
  [2220, 405],
  [3045, 570],
  [3435, 1140],
  [3210, 1740],
  [2580, 2115],
  [1770, 2205],
  [1230, 2010],
];

export const TRACK = {
  /** Half the drivable width, in world units. */
  halfWidth: 62,
  /** Extra room past the edge before the car is "off track". */
  shoulder: 26,
  /** Ember orbs on the racing line, one per lap. */
  orbsPerLap: 8,
};

export const CAR = {
  length: 46,
  width: 24,
  /** Engine acceleration, world units / s^2. */
  accel: 540,
  /** Extra acceleration while boosting. */
  boostAccel: 520,
  /** Top speed, world units / s (about 220 km/h on the readout). */
  maxSpeed: 580,
  maxBoostSpeed: 780,
  brake: 980,
  /** Top reverse speed. */
  maxReverse: 200,
  /** Steering: radians / s at full lock and full speed. */
  steerRate: 2.9,
  /** How fast sideways slide is pulled back to the heading (grip). */
  grip: 9,
  /** Grip while the handbrake is held: the car slides and charges boost. */
  driftGrip: 1.7,
  /** Off-track drag, per second. */
  offTrackDrag: 1.6,
};

/** Boost: 0..100. Drifting and orbs fill it; Shift burns it. */
export const BOOST = {
  driftRate: 30,
  orbGain: 25,
  drainRate: 55,
  /** Minimum boost to start a burn. */
  minBurn: 12,
};

/** Drift score: points per second of sideways slide, scaled by slide speed. */
export const DRIFT_SCORE_RATE = 0.09;
export const ORB_POINTS = 50;

/** km/h shown for one world unit / s. */
export const KMH_PER_SPEED = 0.36;

export const PALETTE = {
  nightTop: '#0b1026',
  nightMid: '#141b3a',
  nightBottom: '#0a0d1e',
  canyon: '#1a1430',
  canyonRock: '#241c44',
  canyonRock2: '#2e2452',
  cactus: '#2f6b4f',
  asphalt: '#2e3242',
  asphaltEdge: '#454b61',
  trackGlow: '#ffb347',
  trackGlowDim: '#7a5a28',
  curbRed: '#d84a4a',
  curbWhite: '#e8e4d8',
  checkerDark: '#111318',
  checkerLight: '#f2f0e8',
  gateNext: '#4de3ff',
  gateDone: '#3f7d8c',
  carBody: '#ff5a3c',
  carDark: '#b32d1a',
  carGlass: '#9fd8ff',
  carLight: '#ffe9a8',
  brakeLight: '#ff2d2d',
  orb: '#ffb347',
  orbCore: '#fff3c4',
  text: '#f4f7fa',
  muted: '#9aa3b8',
  good: '#7fe08a',
  bad: '#ff7a7a',
  panel: '#10142a',
  panelEdge: '#33406e',
  accent: '#ffb347',
  boost: '#ff9d2e',
  boostFull: '#ffd94d',
  headlight: '#ffe9a8',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total race time is kept between visits (this browser only). */
export const BEST_KEY = 'ember-drift.best-ms';
export const BEST_LAP_KEY = 'ember-drift.best-lap-ms';
