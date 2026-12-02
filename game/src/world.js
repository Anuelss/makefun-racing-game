// The race itself: the car, its arcade physics, lap counting through ordered
// checkpoints, drift-charged boost, ember orbs, skid marks and particles.
// All randomness comes from the seeded generator passed in; the same seed
// always gives the same race.
import { BOOST, CAR, CHECKPOINTS, DRIFT_SCORE_RATE, KMH_PER_SPEED, LAPS, ORB_POINTS, STEP, TRACK } from './config.js';
import { createTrack } from './track.js';

export const EVENT_OVER = 1;
export const EVENT_LAP = 2;
export const EVENT_CHECKPOINT = 4;
export const EVENT_ORB = 8;

const TWO_PI = Math.PI * 2;

function wrapAngle(a) {
  while (a > Math.PI) a -= TWO_PI;
  while (a < -Math.PI) a += TWO_PI;
  return a;
}

export function createWorld(random) {
  const track = createTrack();
  const state = {
    track,
    car: { x: 0, y: 0, heading: 0, vx: 0, vy: 0, speed: 0, latSpeed: 0 },
    lap: 1,
    nextCheckpoint: 1,
    checkpointsHit: 0,
    lapTimes: [],
    lapStart: 0,
    elapsed: 0,
    boost: 30,
    boosting: false,
    drifting: false,
    driftScore: 0,
    score: 0,
    orbsCollected: 0,
    orbs: [],
    offTrack: false,
    wrongWay: false,
    wrongWayTime: 0,
    trackIndex: 0,
    prevIndex: 0,
    message: '',
    messageUntil: 0,
    popups: [],
    skids: [],
    particles: [],
    over: false,
    overReason: '',
    totalMs: 0,
    bestLapMs: 0,
  };

  function placeOrbs() {
    state.orbs = [];
    for (let i = 0; i < TRACK.orbsPerLap; i += 1) {
      const progress = (i + 0.5) / TRACK.orbsPerLap;
      const index = Math.floor(progress * track.count);
      const p = track.pointAt(index);
      const h = track.headingAt(index);
      // Alternate sides of the racing line so the orbs pull the car around.
      const side = i % 2 === 0 ? 38 : -38;
      const nx = Math.cos(h + Math.PI / 2);
      const ny = Math.sin(h + Math.PI / 2);
      state.orbs.push({ x: p[0] + nx * side, y: p[1] + ny * side, taken: false });
    }
  }

  function resetCarTo(index) {
    const p = track.pointAt(index);
    const h = track.headingAt(index);
    state.car.x = p[0];
    state.car.y = p[1];
    state.car.heading = h;
    state.car.vx = 0;
    state.car.vy = 0;
    state.car.speed = 0;
    state.car.latSpeed = 0;
    state.trackIndex = index;
    state.prevIndex = index;
  }

  function reset() {
    state.lap = 1;
    state.nextCheckpoint = 1;
    state.checkpointsHit = 0;
    state.lapTimes = [];
    state.lapStart = 0;
    state.elapsed = 0;
    state.boost = 30;
    state.boosting = false;
    state.drifting = false;
    state.driftScore = 0;
    state.score = 0;
    state.orbsCollected = 0;
    state.offTrack = false;
    state.wrongWay = false;
    state.wrongWayTime = 0;
    state.message = '';
    state.messageUntil = 0;
    state.popups = [];
    state.skids = [];
    state.particles = [];
    state.over = false;
    state.overReason = '';
    state.totalMs = 0;
    state.bestLapMs = 0;
    placeOrbs();
    resetCarTo(0);
  }

  function resetToTrack() {
    resetCarTo(state.trackIndex);
    state.message = 'Back on the track';
    state.messageUntil = state.elapsed + 1.5;
  }

  function addPopup(x, y, text, kind) {
    state.popups.push({ x, y, text, kind, life: 1 });
    if (state.popups.length > 8) state.popups.shift();
  }

  function addParticles(x, y, count, color, spread, speed) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * TWO_PI;
      const s = speed * (0.4 + random() * 0.8);
      state.particles.push({
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0.5 + random() * 0.5,
        maxLife: 1,
        color,
        size: 2 + random() * 3,
      });
      if (state.particles.length > 220) state.particles.shift();
    }
    for (const p of state.particles) p.maxLife = Math.max(p.maxLife, p.life);
  }

  function step(dt, input) {
    if (state.over) return 0;
    state.elapsed += dt;
    const car = state.car;
    const fx = Math.cos(car.heading);
    const fy = Math.sin(car.heading);
    let fSpeed = car.vx * fx + car.vy * fy;
    let lx = car.vx - fx * fSpeed;
    let ly = car.vy - fy * fSpeed;
    let latSpeed = Math.hypot(lx, ly);

    // Steering: full lock only once the car is rolling; sharper with the handbrake.
    const speedFactor = Math.min(1, Math.abs(fSpeed) / 200);
    const steerGain = CAR.steerRate * speedFactor * (input.handbrake ? 1.4 : 1);
    car.heading += input.steer * steerGain * dt * (fSpeed >= 0 ? 1 : -1);
    const nfx = Math.cos(car.heading);
    const nfy = Math.sin(car.heading);
    // Re-project the velocity onto the new heading.
    fSpeed = car.vx * nfx + car.vy * nfy;
    lx = car.vx - nfx * fSpeed;
    ly = car.vy - nfy * fSpeed;
    latSpeed = Math.hypot(lx, ly);

    // Boost: Shift burns the meter for extra shove and top speed.
    state.boosting = false;
    let topSpeed = CAR.maxSpeed;
    if (input.boost && state.boost > 0 && fSpeed > 40) {
      state.boosting = true;
      topSpeed = CAR.maxBoostSpeed;
      state.boost = Math.max(0, state.boost - BOOST.drainRate * dt);
    }
    // Engine, brake, reverse.
    let accel = 0;
    if (input.throttle > 0) accel = CAR.accel * input.throttle;
    else if (input.throttle < 0) accel = CAR.brake * input.throttle;
    if (state.boosting) accel += CAR.boostAccel;
    if (state.offTrack) accel *= 0.45;
    fSpeed += accel * dt;
    // Drag, plus a heavy penalty for running wide on the canyon floor.
    let drag = 0.22 + (state.offTrack ? CAR.offTrackDrag : 0);
    if (input.throttle === 0) drag += 0.55;
    fSpeed *= Math.exp(-drag * dt);
    if (fSpeed > topSpeed) fSpeed = topSpeed;
    if (fSpeed < -CAR.maxReverse) fSpeed = -CAR.maxReverse;
    if (input.throttle === 0 && Math.abs(fSpeed) < 4) fSpeed = 0;

    // Grip pulls the slide back to the heading; the handbrake lets it hang out.
    const grip = input.handbrake ? CAR.driftGrip : CAR.grip;
    const keep = Math.exp(-grip * dt);
    lx *= keep;
    ly *= keep;
    car.vx = nfx * fSpeed + lx;
    car.vy = nfy * fSpeed + ly;
    car.speed = fSpeed;
    car.latSpeed = Math.hypot(lx, ly);
    car.x += car.vx * dt;
    car.y += car.vy * dt;

    // Drift: sliding sideways at speed, handbrake held, charges the boost.
    state.drifting = input.handbrake && car.latSpeed > 140 && fSpeed > 200;
    if (state.drifting) {
      const gained = car.latSpeed * dt * DRIFT_SCORE_RATE;
      state.driftScore += gained;
      state.score += gained;
      state.boost = Math.min(100, state.boost + BOOST.driftRate * dt);
      const bx = car.x - nfx * 18;
      const by = car.y - nfy * 18;
      const px = -nfy;
      const py = nfx;
      state.skids.push({ x1: bx + px * 9, y1: by + py * 9, x2: car.x - nfx * 20 + px * 9, y2: car.y - nfy * 20 + py * 9, life: 1 });
      state.skids.push({ x1: bx - px * 9, y1: by - py * 9, x2: car.x - nfx * 20 - px * 9, y2: car.y - nfy * 20 - py * 9, life: 1 });
      if (state.skids.length > 260) state.skids.splice(0, state.skids.length - 260);
      addParticles(car.x - nfx * 20, car.y - nfy * 20, 2, '#ff9d2e', 0, 60);
    }
    if (state.boosting) {
      addParticles(car.x - nfx * 24, car.y - nfy * 24, 3, '#ffd94d', 0, 120);
    }
    if (state.offTrack && fSpeed > 120) {
      addParticles(car.x, car.y, 1, '#8a7a5a', 0, 40);
    }
    for (const s of state.skids) s.life -= dt * 0.12;
    state.skids = state.skids.filter((s) => s.life > 0);
    for (const p of state.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    state.particles = state.particles.filter((p) => p.life > 0);
    for (const p of state.popups) p.life -= dt * 0.7;
    state.popups = state.popups.filter((p) => p.life > 0);

    // Where the car is on the circuit, and which way it is travelling.
    const near = track.nearest(car.x, car.y, state.trackIndex);
    state.prevIndex = state.trackIndex;
    state.trackIndex = near.index;
    state.offTrack = near.dist > track.halfWidth + 6;
    let delta = (state.trackIndex - state.prevIndex + track.count) % track.count;
    if (delta > track.count / 2) delta -= track.count;
    // Wrong way: the car's velocity points against the track direction.
    const tx = Math.cos(track.headingAt(state.trackIndex));
    const ty = Math.sin(track.headingAt(state.trackIndex));
    const along = car.vx * tx + car.vy * ty;
    if (along < -60) {
      state.wrongWayTime += dt;
      if (state.wrongWayTime > 0.8) state.wrongWay = true;
    } else if (along > 60) {
      state.wrongWayTime = 0;
      state.wrongWay = false;
    }

    let events = 0;
    // Gate crossings, in order: gate 0 is the finish line, gates 1..7 the checkpoints.
    if (delta > 0 && delta < track.count / 2) {
      for (let g = 0; g < CHECKPOINTS; g += 1) {
        const gateIndex = track.gates[g];
        const rel = (gateIndex - state.prevIndex + track.count) % track.count;
        if (rel > 0 && rel <= delta) {
          if (g === 0) {
            if (state.nextCheckpoint === 0) {
              events |= finishLap();
            }
          } else if (g === state.nextCheckpoint) {
            state.nextCheckpoint = (state.nextCheckpoint + 1) % CHECKPOINTS;
            state.checkpointsHit += 1;
            events |= EVENT_CHECKPOINT;
            addPopup(car.x, car.y - 40, `CHECKPOINT ${state.checkpointsHit}/${CHECKPOINTS - 1}`, 'good');
          }
        }
      }
    }
    // Ember orbs on the racing line.
    for (const orb of state.orbs) {
      if (orb.taken) continue;
      const dx = orb.x - car.x;
      const dy = orb.y - car.y;
      if (dx * dx + dy * dy < 46 * 46) {
        orb.taken = true;
        state.orbsCollected += 1;
        state.score += ORB_POINTS;
        state.boost = Math.min(100, state.boost + BOOST.orbGain);
        events |= EVENT_ORB;
        addPopup(orb.x, orb.y - 30, `+${ORB_POINTS} EMBER`, 'gold');
        addParticles(orb.x, orb.y, 10, '#ffb347', 0, 140);
      }
    }
    return events;
  }

  function finishLap() {
    const lapMs = Math.round((state.elapsed - state.lapStart) * 1000);
    state.lapTimes.push(lapMs);
    if (state.bestLapMs === 0 || lapMs < state.bestLapMs) state.bestLapMs = lapMs;
    if (state.lap >= LAPS) {
      state.over = true;
      state.overReason = 'finished';
      state.totalMs = Math.round(state.elapsed * 1000);
      state.message = '';
      return EVENT_OVER | EVENT_LAP;
    }
    state.lap += 1;
    state.nextCheckpoint = 1;
    state.checkpointsHit = 0;
    state.lapStart = state.elapsed;
    placeOrbs();
    state.message = `LAP ${state.lap} — ${formatMs(lapMs)}`;
    state.messageUntil = state.elapsed + 2.5;
    return EVENT_LAP;
  }

  function formatMs(ms) {
    const total = Math.max(0, Math.round(ms));
    const m = Math.floor(total / 60000);
    const s = Math.floor((total % 60000) / 1000);
    const c = Math.floor((total % 1000) / 10);
    return `${m}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
  }

  function kmh() {
    return Math.max(0, Math.round(Math.abs(state.car.speed) * KMH_PER_SPEED));
  }

  reset();

  return {
    state,
    track,
    step,
    reset,
    resetToTrack,
    formatMs,
    kmh,
    STEP,
  };
}
