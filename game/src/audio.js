// Tiny WebAudio synth: every sound is a short oscillator blip, made up on
// the spot — no audio files, no network. The engine hum is one oscillator
// whose pitch follows the car's speed. M toggles it; it starts on the first
// user gesture, as browsers require.
export function createAudio() {
  let context = null;
  let muted = false;
  let engine = null;
  let engineGain = null;

  function ensure() {
    if (context === null) {
      try {
        const AudioContext = window.AudioContext ?? window.webkitAudioContext;
        context = new AudioContext();
      } catch {
        context = undefined;
      }
    }
    if (context && context.state === 'suspended') context.resume();
    return context ?? null;
  }

  function blip(frequency, duration, type, gain) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    const oscillator = ctx.createOscillator();
    const amp = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    oscillator.connect(amp);
    amp.connect(ctx.destination);
    oscillator.start();
    oscillator.stop(ctx.currentTime + duration);
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = muted ? 0 : 0.05;
      return muted;
    },
    isMuted() { return muted; },
    /** Call every frame with the car's speed (0..1) and whether it races. */
    engine(speed01, racing) {
      if (muted || !racing) {
        if (engineGain) engineGain.gain.value = 0;
        return;
      }
      const ctx = ensure();
      if (!ctx) return;
      if (!engine) {
        engine = ctx.createOscillator();
        engine.type = 'sawtooth';
        engineGain = ctx.createGain();
        engineGain.gain.value = 0;
        engine.connect(engineGain);
        engineGain.connect(ctx.destination);
        engine.start();
      }
      engine.frequency.value = 55 + speed01 * 165;
      engineGain.gain.value = 0.028 + speed01 * 0.035;
    },
    checkpoint() {
      blip(660, 0.1, 'sine', 0.12);
      blip(990, 0.16, 'sine', 0.1);
    },
    lap() {
      blip(523, 0.12, 'triangle', 0.14);
      blip(659, 0.12, 'triangle', 0.14);
      blip(784, 0.24, 'triangle', 0.14);
    },
    orb() {
      blip(880, 0.1, 'sine', 0.1);
      blip(1320, 0.14, 'sine', 0.08);
    },
    drift() {
      blip(140, 0.2, 'sawtooth', 0.05);
    },
    gameOver() {
      blip(392, 0.2, 'triangle', 0.12);
      blip(523, 0.2, 'triangle', 0.12);
      blip(659, 0.2, 'triangle', 0.12);
      blip(784, 0.45, 'triangle', 0.12);
    },
  };
}
