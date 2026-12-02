// The circuit: a closed Catmull-Rom loop through the config's control
// points, sampled into a dense centreline with cumulative distance, so the
// car, the checkpoints and the renderer all share one notion of "progress".
import { CHECKPOINTS, TRACK, TRACK_POINTS } from './config.js';

const SAMPLES_PER_SEGMENT = 48;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function createTrack() {
  const n = TRACK_POINTS.length;
  const points = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = TRACK_POINTS[(i - 1 + n) % n];
    const p1 = TRACK_POINTS[i];
    const p2 = TRACK_POINTS[(i + 1) % n];
    const p3 = TRACK_POINTS[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      points.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  const count = points.length;
  // Cumulative distance along the loop, and the heading at each sample.
  const dist = new Float64Array(count + 1);
  const heading = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % count];
    dist[i + 1] = dist[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const length = dist[count];
  for (let i = 0; i < count; i += 1) {
    const a = points[(i - 1 + count) % count];
    const b = points[(i + 1) % count];
    heading[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
  }
  // Curvature ahead: how much the heading turns over the next stretch, used
  // by the autopilot to brake before corners (and by the renderer for curbs).
  const turn = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    let d = heading[(i + 24) % count] - heading[i];
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    turn[i] = Math.abs(d);
  }
  // Checkpoints: evenly spaced samples around the loop (gate 0 is the finish).
  const gates = [];
  for (let g = 0; g < CHECKPOINTS; g += 1) {
    gates.push(Math.floor((g * count) / CHECKPOINTS));
  }
  // World bounds, for the background and the camera.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p[0]);
    minY = Math.min(minY, p[1]);
    maxX = Math.max(maxX, p[0]);
    maxY = Math.max(maxY, p[1]);
  }

  /** Nearest centreline sample to (x, y), searching near `hint` first. */
  function nearest(x, y, hint) {
    let best = hint ?? 0;
    let bestD = Infinity;
    const span = 40;
    for (let k = -span; k <= span; k += 1) {
      const i = (((hint ?? 0) + k) % count + count) % count;
      const dx = points[i][0] - x;
      const dy = points[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    // If the hint was far off (teleport, reset), fall back to a full scan.
    if (bestD > 400 * 400) {
      for (let i = 0; i < count; i += 1) {
        const dx = points[i][0] - x;
        const dy = points[i][1] - y;
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
    }
    return { index: best, dist: Math.sqrt(bestD) };
  }

  /** Distance along the loop to sample i, as a 0..1 progress value. */
  function progressOf(index) {
    return dist[index] / length;
  }

  return {
    points,
    count,
    length,
    heading,
    turn,
    gates,
    bounds: { minX, minY, maxX, maxY },
    halfWidth: TRACK.halfWidth,
    nearest,
    progressOf,
    pointAt(index) {
      return points[((index % count) + count) % count];
    },
    headingAt(index) {
      return heading[((index % count) + count) % count];
    },
    turnAt(index) {
      return turn[((index % count) + count) % count];
    },
  };
}
