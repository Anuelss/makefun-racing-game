// The screenshot scenes behind ?shot=start|play|drift|end. Each one plays the
// real rules forward from a fresh world for a fixed amount of simulated time,
// steered by a simple autopilot (aim at a point ahead on the centreline,
// brake before sharp corners, burn boost on the straights), so the frame is
// what a short game really looks like and the same seed always gives the
// same frame.
import { STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const TWO_PI = Math.PI * 2;

function wrapAngle(a) {
  while (a > Math.PI) a -= TWO_PI;
  while (a < -Math.PI) a += TWO_PI;
  return a;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/** Steer at a lookahead point on the centreline; brake for sharp corners. */
function autopilot(state, track) {
  const car = state.car;
  const speed = Math.abs(car.speed);
  const sampleLen = track.length / track.count;
  const lookDist = 130 + speed * 0.45;
  const ahead = Math.round(lookDist / sampleLen);
  const target = track.pointAt(state.trackIndex + ahead);
  const desired = Math.atan2(target[1] - car.y, target[0] - car.x);
  const diff = wrapAngle(desired - car.heading);
  const steer = clamp(diff * 2.4, -1, 1);
  let maxTurn = 0;
  for (let k = 0; k < 32; k += 4) maxTurn = Math.max(maxTurn, track.turnAt(state.trackIndex + k));
  let throttle = 1;
  if (maxTurn > 0.7 && speed > 430) throttle = -1;
  else if (maxTurn > 0.45 && speed > 400) throttle = 0;
  const boost = state.boost > 60 && maxTurn < 0.2 && speed > 300;
  return { steer, throttle, handbrake: false, boost };
}

/** Step the world with the autopilot; reset to the track if it stalls. */
function drive(world, seconds, forceDrift) {
  const state = world.state;
  const track = world.track;
  let stall = 0;
  let lastProgress = state.trackIndex;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    let input;
    if (forceDrift && forceDrift.until > 0) {
      forceDrift.until -= 1;
      // Keep steering at the racing line while the handbrake is held.
      const pilot = autopilot(state, track);
      input = { steer: pilot.steer, throttle: 1, handbrake: true, boost: false };
    } else {
      input = autopilot(state, track);
    }
    const events = world.step(STEP, input);
    if (events & EVENT_OVER) return true;
    // Stall: no forward progress for 2 simulated seconds — put it back on the road.
    let delta = (state.trackIndex - lastProgress + track.count) % track.count;
    if (delta > track.count / 2) delta -= track.count;
    if (delta <= 0) {
      stall += 1;
      if (stall > 120) {
        world.resetToTrack();
        stall = 0;
      }
    } else {
      stall = 0;
    }
    lastProgress = state.trackIndex;
  }
  return false;
}

/**
 * Set `world` to the named scene (start, play, drift or end; any other name
 * is start) and return the screen to draw over it and the best times to show.
 */
export function stageShot(name, world) {
  const state = world.state;
  const track = world.track;
  world.reset();
  if (name !== 'play' && name !== 'drift' && name !== 'end') {
    for (let i = 0; i < 5 / STEP; i += 1) {
      world.step(STEP, { steer: 0, throttle: 0, handbrake: false, boost: false });
    }
    return { screen: SCREEN_TITLE, bestMs: 0, bestLapMs: 0 };
  }
  if (name === 'play') {
    drive(world, 14);
    return { screen: SCREEN_PLAY, bestMs: 0, bestLapMs: 0 };
  }
  if (name === 'drift') {
    // Drive to the first hard corner at speed, then hold the handbrake
    // through it: the autopilot keeps steering at the racing line while the
    // car slides, so the frame shows real skid marks and a charging boost.
    let guard = 0;
    while (track.turnAt(state.trackIndex) < 0.55 && guard < 60 / STEP) {
      world.step(STEP, autopilot(state, track));
      guard += 1;
    }
    drive(world, 0.9, { steer: 0, until: 54, follow: true });
    return { screen: SCREEN_PLAY, bestMs: 0, bestLapMs: 0 };
  }
  // end: the autopilot races all three laps for real, so the results screen
  // shows genuine lap times, drift score and orbs.
  drive(world, 300);
  const over = state.over;
  return {
    screen: over ? SCREEN_OVER : SCREEN_PLAY,
    bestMs: over ? state.totalMs : 0,
    bestLapMs: over ? state.bestLapMs : 0,
  };
}
