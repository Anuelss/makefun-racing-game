// Keyboard + mouse input. Keys set a direction and queue one-shot actions;
// the mouse starts the game from the title / results screen with a click.
// Space is the handbrake while racing (and confirms on the title screen);
// Shift burns boost; R puts the car back on the track.
import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESET = 8;

export function createInput(canvas) {
  const keys = new Set();
  let queued = 0;
  let mouseX = null;
  let mouseY = null;

  function fieldPos(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const offsetX = (rect.width - FIELD.width * scale) / 2;
    const offsetY = (rect.height - FIELD.height * scale) / 2;
    return [(clientX - rect.left - offsetX) / scale, (clientY - rect.top - offsetY) / scale];
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space' || event.code === 'Enter') {
      queued |= ACTION_CONFIRM;
      event.preventDefault();
    }
    if (event.code === 'KeyP' || event.code === 'Escape') queued |= ACTION_PAUSE;
    if (event.code === 'KeyM') queued |= ACTION_MUTE;
    if (event.code === 'KeyR') queued |= ACTION_RESET;
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });
  canvas.addEventListener('mousemove', (event) => {
    const [x, y] = fieldPos(event.clientX, event.clientY);
    mouseX = x;
    mouseY = y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const [x, y] = fieldPos(event.clientX, event.clientY);
    mouseX = x;
    mouseY = y;
    queued |= ACTION_CONFIRM;
  });
  canvas.addEventListener('touchstart', (event) => {
    const [x, y] = fieldPos(event.touches[0].clientX, event.touches[0].clientY);
    mouseX = x;
    mouseY = y;
    queued |= ACTION_CONFIRM;
    event.preventDefault();
  }, { passive: false });

  return {
    /** -1 left, +1 right (A/D or arrow keys). */
    steer() {
      const left = keys.has('KeyA') || keys.has('ArrowLeft');
      const right = keys.has('KeyD') || keys.has('ArrowRight');
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    /** +1 accelerate, -1 brake/reverse, 0 coast (W/S or arrow keys). */
    throttle() {
      const up = keys.has('KeyW') || keys.has('ArrowUp');
      const down = keys.has('KeyS') || keys.has('ArrowDown');
      return (up ? 1 : 0) - (down ? 1 : 0);
    },
    handbrake() {
      return keys.has('Space');
    },
    boost() {
      return keys.has('ShiftLeft') || keys.has('ShiftRight');
    },
    mouse() {
      return mouseX === null ? null : { x: mouseX, y: mouseY };
    },
    takeActions() {
      const actions = queued;
      queued = 0;
      return actions;
    },
  };
}
