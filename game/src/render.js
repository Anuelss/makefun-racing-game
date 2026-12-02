// Everything the player sees: the night canyon, the glowing circuit, the car
// and its headlight, and the four screens (title, play, paused, results).
// The camera follows the car; the HUD and minimap are drawn in screen space.
// All text is drawn big enough to read when the screenshot is shrunk.
import { CHECKPOINTS, FIELD, FONT, LAPS, PALETTE, TRACK } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TWO_PI = Math.PI * 2;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  // Where the 1280x720 field sits inside the window: scaled to fit, centred.
  const view = { scale: 1, x: 0, y: 0 };
  // The camera: world point at the centre of the field, smoothed in draw().
  const camera = { x: 0, y: 0, zoom: 1 };
  let cameraSet = false;

  function fit() {
    // The canvas fills the window (CSS: fixed inset 0, 100% x 100%), so the
    // window size — not the canvas's own size — decides the scale. Reading
    // the canvas's client size here would shrink the field on every frame.
    const width = Math.round(window.innerWidth);
    const height = Math.round(window.innerHeight);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(str, x, y, size, color, align = 'center', weight = 700) {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /** Deterministic decoration: canyon rocks and cacti from a tiny hash. */
  function drawCanyon(state) {
    const grad = ctx.createLinearGradient(0, 0, 0, 1800);
    grad.addColorStop(0, PALETTE.nightTop);
    grad.addColorStop(0.55, PALETTE.nightMid);
    grad.addColorStop(1, PALETTE.nightBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(-4000, -4000, 12000, 12000);
    // Stars.
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 90; i += 1) {
      const x = camera.x - FIELD.width / 2 + ((i * 197.3) % FIELD.width);
      const y = camera.y - FIELD.height / 2 + ((i * 89.7) % 320);
      ctx.beginPath();
      ctx.arc(x, y, 1 + (i % 3) * 0.6, 0, TWO_PI);
      ctx.fill();
    }
    // Rocks: fixed world positions from a hash, drawn only near the camera.
    for (let i = 0; i < 160; i += 1) {
      const x = ((i * 613.7) % 3900) + 100;
      const y = ((i * 941.3) % 2550) + 60;
      if (Math.abs(x - camera.x) > 900 || Math.abs(y - camera.y) > 700) continue;
      const r = 14 + (i % 5) * 9;
      ctx.fillStyle = i % 2 === 0 ? PALETTE.canyonRock : PALETTE.canyonRock2;
      ctx.beginPath();
      ctx.moveTo(x - r, y + r * 0.5);
      ctx.lineTo(x - r * 0.4, y - r * 0.8);
      ctx.lineTo(x + r * 0.6, y - r * 0.6);
      ctx.lineTo(x + r, y + r * 0.4);
      ctx.closePath();
      ctx.fill();
      if (i % 7 === 0) {
        // A cactus, for scale.
        ctx.strokeStyle = PALETTE.cactus;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(x, y - r);
        ctx.lineTo(x, y - r - 26);
        ctx.moveTo(x, y - r - 14);
        ctx.lineTo(x - 12, y - r - 14);
        ctx.lineTo(x - 12, y - r - 24);
        ctx.moveTo(x, y - r - 18);
        ctx.lineTo(x + 12, y - r - 18);
        ctx.lineTo(x + 12, y - r - 28);
        ctx.stroke();
      }
    }
  }

  function drawTrack(state, world) {
    const track = world.track;
    const pts = track.points;
    // Asphalt: one thick stroke along the centreline.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = TRACK.halfWidth * 2;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.stroke();
    // Edge glow: two amber lines along the track edges.
    ctx.strokeStyle = PALETTE.trackGlow;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 4;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 1) {
        const h = track.headingAt(i);
        const nx = Math.cos(h + Math.PI / 2) * side * (TRACK.halfWidth - 4);
        const ny = Math.sin(h + Math.PI / 2) * side * (TRACK.halfWidth - 4);
        if (i === 0) ctx.moveTo(pts[i][0] + nx, pts[i][1] + ny);
        else ctx.lineTo(pts[i][0] + nx, pts[i][1] + ny);
      }
      ctx.closePath();
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Centre dashes.
    ctx.strokeStyle = 'rgba(232,228,216,0.35)';
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 34]);
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    // Red/white curbs where the road turns hard.
    for (let i = 0; i < pts.length; i += 12) {
      if (track.turnAt(i) < 0.55) continue;
      const h = track.headingAt(i);
      const nx = Math.cos(h + Math.PI / 2);
      const ny = Math.sin(h + Math.PI / 2);
      for (const side of [-1, 1]) {
        const cx = pts[i][0] + nx * side * (TRACK.halfWidth + 8);
        const cy = pts[i][1] + ny * side * (TRACK.halfWidth + 8);
        ctx.fillStyle = (Math.floor(i / 12) % 2 === 0) ? PALETTE.curbRed : PALETTE.curbWhite;
        ctx.beginPath();
        ctx.arc(cx, cy, 7, 0, TWO_PI);
        ctx.fill();
      }
    }
    // Checkpoint gates: glowing lines across the road.
    for (let g = 1; g < CHECKPOINTS; g += 1) {
      const idx = track.gates[g];
      const p = track.pointAt(idx);
      const h = track.headingAt(idx);
      const nx = Math.cos(h + Math.PI / 2);
      const ny = Math.sin(h + Math.PI / 2);
      const done = g < state.nextCheckpoint || (state.nextCheckpoint === 0 && g < CHECKPOINTS);
      const isNext = g === state.nextCheckpoint;
      ctx.strokeStyle = isNext ? PALETTE.gateNext : PALETTE.gateDone;
      ctx.globalAlpha = isNext ? 0.95 : 0.4;
      ctx.lineWidth = isNext ? 6 : 4;
      ctx.beginPath();
      ctx.moveTo(p[0] - nx * TRACK.halfWidth, p[1] - ny * TRACK.halfWidth);
      ctx.lineTo(p[0] + nx * TRACK.halfWidth, p[1] + ny * TRACK.halfWidth);
      ctx.stroke();
      ctx.globalAlpha = 1;
      if (isNext) {
        ctx.fillStyle = PALETTE.gateNext;
        ctx.font = `800 20px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`▼ ${g}`, p[0], p[1] - TRACK.halfWidth - 26);
      }
    }
    // The start/finish line: a checkered band across the road.
    const f = track.pointAt(0);
    const fh = track.headingAt(0);
    const fx = Math.cos(fh);
    const fy = Math.sin(fh);
    const nx = Math.cos(fh + Math.PI / 2);
    const ny = Math.sin(fh + Math.PI / 2);
    for (let s = 0; s < 8; s += 1) {
      for (let t = 0; t < 2; t += 1) {
        ctx.fillStyle = (s + t) % 2 === 0 ? PALETTE.checkerLight : PALETTE.checkerDark;
        const cx = f[0] - fx * 8 + fx * t * 8 + nx * (-TRACK.halfWidth + s * (TRACK.halfWidth * 2 / 8));
        const cy = f[1] - fy * 8 + fy * t * 8 + ny * (-TRACK.halfWidth + s * (TRACK.halfWidth * 2 / 8));
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(fh);
        ctx.fillRect(-8, -TRACK.halfWidth / 8, 16, TRACK.halfWidth * 2 / 8);
        ctx.restore();
      }
    }
    // Skid marks, fading.
    ctx.strokeStyle = '#0c0a08';
    ctx.lineCap = 'round';
    for (const s of state.skids) {
      ctx.globalAlpha = Math.max(0, s.life) * 0.55;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Ember orbs.
    for (const orb of state.orbs) {
      if (orb.taken) continue;
      const pulse = 1 + 0.18 * Math.sin(state.elapsed * 5 + orb.x);
      ctx.fillStyle = 'rgba(255,179,71,0.25)';
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, 26 * pulse, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = PALETTE.orb;
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, 13 * pulse, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = PALETTE.orbCore;
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, 6 * pulse, 0, TWO_PI);
      ctx.fill();
    }
    // Particles (embers, dust, boost flame).
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2));
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, TWO_PI);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawCar(state) {
    const car = state.car;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.heading);
    // Headlight cone, drawn under the car body.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const cone = ctx.createRadialGradient(20, 0, 10, 120, 0, 260);
    cone.addColorStop(0, 'rgba(255,233,168,0.20)');
    cone.addColorStop(1, 'rgba(255,233,168,0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(18, -8);
    ctx.lineTo(240, -95);
    ctx.lineTo(240, 95);
    ctx.lineTo(18, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // Boost flame.
    if (state.boosting) {
      ctx.fillStyle = '#ff9d2e';
      ctx.beginPath();
      ctx.moveTo(-22, -8);
      ctx.lineTo(-44, -4);
      ctx.lineTo(-44, 4);
      ctx.lineTo(-22, 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath();
      ctx.moveTo(-22, -5);
      ctx.lineTo(-36, 0);
      ctx.lineTo(-22, 5);
      ctx.closePath();
      ctx.fill();
    }
    // Shadow + body.
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(2, 4, 26, 15, 0, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = PALETTE.carBody;
    roundRect(-23, -12, 46, 24, 8);
    ctx.fill();
    ctx.strokeStyle = PALETTE.carDark;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Cabin + windshield.
    ctx.fillStyle = PALETTE.carGlass;
    roundRect(-6, -9, 16, 18, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(20,30,50,0.55)';
    roundRect(6, -9, 6, 18, 3);
    ctx.fill();
    // Headlights and brake lights.
    ctx.fillStyle = PALETTE.carLight;
    ctx.beginPath();
    ctx.arc(22, -8, 3, 0, TWO_PI);
    ctx.arc(22, 8, 3, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = PALETTE.brakeLight;
    ctx.beginPath();
    ctx.arc(-22, -8, 3, 0, TWO_PI);
    ctx.arc(-22, 8, 3, 0, TWO_PI);
    ctx.fill();
    // Racing stripe.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(-23, -2, 46, 4);
    ctx.restore();
  }

  function drawPopups(state) {
    for (const popup of state.popups) {
      ctx.globalAlpha = Math.max(0, Math.min(1, popup.life));
      const color = popup.kind === 'bad' ? PALETTE.bad
        : popup.kind === 'gold' ? PALETTE.orb : PALETTE.good;
      text(popup.text, popup.x, popup.y, 22, color, 'center', 800);
    }
    ctx.globalAlpha = 1;
  }

  function drawWorld(state, world) {
    drawCanyon(state);
    drawTrack(state, world);
    drawCar(state);
    drawPopups(state);
  }

  function fmtMs(ms, world) {
    return world.formatMs(ms);
  }

  function drawHud(state, world, bestMs, bestLapMs) {
    const car = state.car;
    const kmh = world.kmh();
    // Lap, top left.
    text('LAP', 28, 26, 15, PALETTE.muted, 'left', 800);
    text(`${state.lap}/${LAPS}`, 28, 60, 42, PALETTE.text, 'left', 800);
    // Checkpoint dots under the lap.
    for (let g = 1; g < CHECKPOINTS; g += 1) {
      const done = g < state.nextCheckpoint || state.nextCheckpoint === 0;
      ctx.fillStyle = done ? PALETTE.gateNext : 'rgba(154,163,184,0.35)';
      ctx.beginPath();
      ctx.arc(36 + (g - 1) * 22, 96, 6, 0, TWO_PI);
      ctx.fill();
    }
    text(`ORBS ${state.orbsCollected}   ·   DRIFT ${Math.round(state.driftScore)}`,
      28, 122, 15, PALETTE.muted, 'left', 700);
    // Speed, top right — the biggest number on the screen.
    text('SPEED', FIELD.width - 28, 26, 15, PALETTE.muted, 'right', 800);
    text(String(kmh), FIELD.width - 28, 66, 56,
      state.boosting ? PALETTE.boostFull : PALETTE.text, 'right', 900);
    text('km/h', FIELD.width - 28, 106, 15, PALETTE.muted, 'right', 700);
    // Lap times, right under the speed.
    const lapMs = Math.round((state.elapsed - state.lapStart) * 1000);
    text(`LAP ${fmtMs(lapMs, world)}`, FIELD.width - 28, 136, 16, PALETTE.text, 'right', 700);
    const lastMs = state.lapTimes[state.lapTimes.length - 1];
    text(`LAST ${lastMs ? fmtMs(lastMs, world) : '—:--.--'}`, FIELD.width - 28, 160, 16, PALETTE.muted, 'right', 600);
    text(`BEST ${bestLapMs ? fmtMs(bestLapMs, world) : '—:--.--'}`, FIELD.width - 28, 184, 16, PALETTE.muted, 'right', 600);
    // Boost bar, bottom left.
    const barW = 260;
    const barX = 28;
    const barY = FIELD.height - 52;
    text('BOOST — drift to charge, SHIFT to burn', barX, barY - 16, 13, PALETTE.muted, 'left', 800);
    ctx.fillStyle = 'rgba(16,20,42,0.85)';
    roundRect(barX, barY, barW, 18, 9);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
    if (state.boost > 0) {
      const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      grad.addColorStop(0, PALETTE.boost);
      grad.addColorStop(1, PALETTE.boostFull);
      ctx.fillStyle = grad;
      roundRect(barX + 2, barY + 2, Math.max(14, (barW - 4) * state.boost / 100), 14, 7);
      ctx.fill();
    }
    text(state.drifting ? 'DRIFTING!' : (state.boosting ? 'BOOST!' : `${Math.round(state.boost)}%`),
      barX + barW + 14, barY + 9, 16,
      state.drifting ? PALETTE.boostFull : PALETTE.text, 'left', 800);
    // Warnings, centre top.
    if (state.wrongWay) {
      ctx.fillStyle = 'rgba(120,20,20,0.85)';
      roundRect(FIELD.width / 2 - 130, 20, 260, 44, 12);
      ctx.fill();
      text('⚠ WRONG WAY', FIELD.width / 2, 43, 24, '#ffffff', 'center', 900);
    } else if (state.offTrack) {
      text('OFF TRACK — SLOW', FIELD.width / 2, 40, 20, PALETTE.bad, 'center', 800);
    }
    // Feedback message, centre.
    if (state.message && state.elapsed < state.messageUntil) {
      ctx.fillStyle = 'rgba(8,14,32,0.78)';
      roundRect(FIELD.width / 2 - 220, 78, 440, 40, 20);
      ctx.fill();
      text(state.message, FIELD.width / 2, 99, 19, PALETTE.text, 'center', 700);
    }
    drawMinimap(state, world);
  }

  function drawMinimap(state, world) {
    const track = world.track;
    const b = track.bounds;
    const w = 220;
    const h = 150;
    const x0 = FIELD.width - w - 24;
    const y0 = FIELD.height - h - 24;
    const scale = Math.min(w / (b.maxX - b.minX), h / (b.maxY - b.minY));
    const ox = x0 + (w - (b.maxX - b.minX) * scale) / 2;
    const oy = y0 + (h - (b.maxY - b.minY) * scale) / 2;
    ctx.fillStyle = 'rgba(10,14,32,0.8)';
    roundRect(x0 - 8, y0 - 8, w + 16, h + 16, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
    const px = (x) => ox + (x - b.minX) * scale;
    const py = (y) => oy + (y - b.minY) * scale;
    ctx.strokeStyle = PALETTE.trackGlow;
    ctx.lineWidth = 3;
    ctx.beginPath();
    track.points.forEach((p, i) => {
      if (i === 0) ctx.moveTo(px(p[0]), py(p[1]));
      else ctx.lineTo(px(p[0]), py(p[1]));
    });
    ctx.closePath();
    ctx.stroke();
    // Finish marker.
    const f = track.pointAt(0);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px(f[0]), py(f[1]), 4, 0, TWO_PI);
    ctx.fill();
    // Car dot.
    ctx.fillStyle = PALETTE.carBody;
    ctx.beginPath();
    ctx.arc(px(state.car.x), py(state.car.y), 6, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    text('TRACK', x0 + w / 2, y0 - 20, 12, PALETTE.muted, 'center', 800);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(6,10,26,0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text('PAUSED', FIELD.width / 2, 330, 56, PALETTE.text, 'center', 900);
    text('Press P or Space to keep racing', FIELD.width / 2, 392, 22, PALETTE.muted, 'center', 600);
  }

  function drawOver(state, world, bestMs, bestLapMs) {
    ctx.fillStyle = 'rgba(6,10,26,0.82)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text('🏁 RACE COMPLETE', FIELD.width / 2, 150, 52, PALETTE.accent, 'center', 900);
    text('TOTAL TIME', FIELD.width / 2, 216, 16, PALETTE.muted, 'center', 800);
    text(fmtMs(state.totalMs, world), FIELD.width / 2, 268, 68, PALETTE.text, 'center', 900);
    const bestLapIndex = state.lapTimes.findIndex((ms) => ms === state.bestLapMs);
    const lines = state.lapTimes.map((ms, i) => `Lap ${i + 1}   ${fmtMs(ms, world)}${i === bestLapIndex ? '   ★ best' : ''}`);
    lines.forEach((line, i) => {
      text(line, FIELD.width / 2, 344 + i * 34, 22, PALETTE.text, 'center', 600);
    });
    const y = 344 + state.lapTimes.length * 34 + 16;
    text(`Drift score ${Math.round(state.driftScore)}   ·   Ember orbs ${state.orbsCollected}   ·   Score ${Math.round(state.score)}`,
      FIELD.width / 2, y, 20, PALETTE.muted, 'center', 600);
    if (bestMs > 0) text(`Best race ${fmtMs(bestMs, world)}`, FIELD.width / 2, y + 34, 18, PALETTE.good, 'center', 700);
    text('Press SPACE or click to race again', FIELD.width / 2, y + 84, 26, PALETTE.good, 'center', 800);
  }

  function draw(state, world, screen, bestMs, bestLapMs, muted) {
    fit();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.nightBottom;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (screen === SCREEN_TITLE) {
      ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
      // Title draws its own world view (zoomed out) below.
      ctx.save();
      const track = world.track;
      const b = track.bounds;
      const scale = Math.min(FIELD.width / (b.maxX - b.minX + 260), FIELD.height / (b.maxY - b.minY + 260));
      const cx = (b.minX + b.maxX) / 2;
      const cy = (b.minY + b.maxY) / 2;
      camera.x = cx;
      camera.y = cy;
      camera.zoom = scale;
      cameraSet = false; // snap back to the car when the race starts
      ctx.translate(FIELD.width / 2, FIELD.height / 2);
      ctx.scale(scale, scale);
      ctx.translate(-cx, -cy);
      drawWorld(state, world);
      ctx.restore();
      // Panel in screen space.
      ctx.fillStyle = 'rgba(6,10,26,0.72)';
      roundRect(190, 70, 900, 580, 24);
      ctx.fill();
      ctx.strokeStyle = PALETTE.panelEdge;
      ctx.lineWidth = 2;
      ctx.stroke();
      text('EMBER DRIFT', FIELD.width / 2, 140, 78, PALETTE.accent, 'center', 900);
      text('A night rally through the glowing canyon.', FIELD.width / 2, 192, 24, PALETTE.text, 'center', 600);
      const rules = [
        'Race 3 laps of the canyon circuit. Cross every checkpoint',
        '(the glowing gates) before the finish line counts a lap.',
        'Hold SPACE through a corner to DRIFT — sliding charges',
        'your BOOST. Tap SHIFT to burn it for a surge of speed.',
        'Drive through ember orbs for +50 and instant boost.',
        'Off the track you crawl. Wrong way and the lap is lost.',
      ];
      rules.forEach((line, i) => {
        text(line, FIELD.width / 2, 240 + i * 28, 20, PALETTE.text, 'center', 500);
      });
      text('HOW TO PLAY', FIELD.width / 2, 218, 13, PALETTE.accent, 'center', 800);
      text('Drive  W / ↑  ·  Brake  S / ↓  ·  Steer  A D / ← →',
        FIELD.width / 2, 428, 19, PALETTE.muted, 'center', 700);
      text('Drift  SPACE  ·  Boost  SHIFT  ·  Back on track  R  ·  Pause  P  ·  Mute  M',
        FIELD.width / 2, 458, 19, PALETTE.muted, 'center', 700);
      text('Press SPACE or click to race', FIELD.width / 2, 522, 26, PALETTE.good, 'center', 800);
      if (bestMs > 0) {
        text(`Best race ${fmtMs(bestMs, world)}   ·   Best lap ${fmtMs(bestLapMs, world)}`,
          FIELD.width / 2, 566, 18, PALETTE.muted, 'center', 600);
      } else {
        text('3 laps · 8 checkpoints · best lap wins the bragging rights',
          FIELD.width / 2, 566, 18, PALETTE.muted, 'center', 600);
      }
      ctx.fillStyle = PALETTE.accent;
      roundRect(FIELD.width / 2 - 110, 592, 220, 44, 12);
      ctx.fill();
      text('START RACE', FIELD.width / 2, 615, 22, '#1a1206', 'center', 900);
      return;
    }
    // Play / paused / over: camera follows the car, with a little lookahead.
    const car = state.car;
    const lookX = car.x + car.vx * 0.22;
    const lookY = car.y + car.vy * 0.22;
    if (!cameraSet) {
      camera.x = lookX;
      camera.y = lookY;
      cameraSet = true;
    }
    camera.x += (lookX - camera.x) * 0.12;
    camera.y += (lookY - camera.y) * 0.12;
    camera.zoom = 1;
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    ctx.save();
    ctx.translate(FIELD.width / 2, FIELD.height / 2);
    ctx.translate(-camera.x, -camera.y);
    drawWorld(state, world);
    ctx.restore();
    drawHud(state, world, bestMs, bestLapMs);
    if (muted) text('MUTED (M)', FIELD.width - 28, 214, 14, PALETTE.muted, 'right', 600);
    if (screen === SCREEN_PAUSED) drawPaused();
    if (screen === SCREEN_OVER) drawOver(state, world, bestMs, bestLapMs);
  }

  return { draw };
}
