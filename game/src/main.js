// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and race over.
//
// ?seed=N fixes the race. ?shot=start|play|drift|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, BEST_LAP_KEY, CAR, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_CHECKPOINT, EVENT_LAP, EVENT_ORB, EVENT_OVER } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESET, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest(key) {
  try {
    return Number.parseInt(window.localStorage.getItem(key) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(key, value) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  // Same diagnostic handle as the live game, so the shot driver can report
  // the staged state (lap, speed, boost, drift score).
  window.__emberdrift = {
    state: () => world.state,
    screen: () => scene.screen,
    world,
    track: world.track,
  };
  let painted = 0;
  function paint() {
    renderer.draw(world.state, world, scene.screen, scene.bestMs, scene.bestLapMs, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let bestMs = readBest(BEST_KEY);
  let bestLapMs = readBest(BEST_LAP_KEY);
  let accumulator = 0;
  let last = performance.now();
  let lastDriftSound = 0;

  // The playtest and screenshot drivers read the live game through this handle.
  window.__emberdrift = {
    state: () => world.state,
    screen: () => screen,
    world,
    track: world.track,
    isMuted: () => audio.isMuted(),
  };

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Racing. Three laps — cross every checkpoint before the finish line counts.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.gameOver();
    const total = world.state.totalMs;
    if (total > 0 && (bestMs === 0 || total < bestMs)) {
      bestMs = total;
      saveBest(BEST_KEY, bestMs);
    }
    const lap = world.state.bestLapMs;
    if (lap > 0 && (bestLapMs === 0 || lap < bestLapMs)) {
      bestLapMs = lap;
      saveBest(BEST_LAP_KEY, bestLapMs);
    }
    announce(`Race complete. Total time ${world.formatMs(total)}. Best ${world.formatMs(bestMs)}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESET && screen === SCREEN_PLAY) {
      world.resetToTrack();
      announce('Back on the track.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { steer: 0, throttle: 0, handbrake: false, boost: false });
      return;
    }
    const checkpointsBefore = world.state.checkpointsHit;
    const lapsBefore = world.state.lap;
    const events = world.step(STEP, {
      steer: input.steer(),
      throttle: input.throttle(),
      handbrake: input.handbrake(),
      boost: input.boost(),
    });
    if (events & EVENT_CHECKPOINT) {
      audio.checkpoint();
      announce(`Checkpoint ${world.state.checkpointsHit} of 7.`);
    }
    if (events & EVENT_ORB) audio.orb();
    if (events & EVENT_LAP && world.state.lap > lapsBefore) {
      audio.lap();
      announce(`Lap ${world.state.lap} of 3.`);
    }
    if (world.state.drifting && world.state.elapsed - lastDriftSound > 0.4) {
      lastDriftSound = world.state.elapsed;
      audio.drift();
    }
    if (events & EVENT_OVER) endGame();
    if (checkpointsBefore !== world.state.checkpointsHit) {
      // (announced above via the event)
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    audio.engine(Math.min(1, Math.abs(world.state.car.speed) / CAR.maxBoostSpeed), screen === SCREEN_PLAY);
    renderer.draw(world.state, world, screen, bestMs, bestLapMs, audio.isMuted());
  }

  // Leaving the tab pauses a running race rather than letting it run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Drift. Press Space or click to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
