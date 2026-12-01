// Synthesized sound: every effect is an oscillator (or a short noise burst) built
// at call time, so the game needs no audio files. Created lazily on the first user
// gesture; silent until then, and never created at all in screenshot mode.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let pad = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      return ctx;
    } catch {
      return null;
    }
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    try {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ac.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ac.currentTime + dur);
      gain.gain.setValueAtTime(vol, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + dur + 0.02);
    } catch { /* audio is best-effort */ }
  }

  function noise(dur, vol, low) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    try {
      const len = Math.floor(ac.sampleRate * dur);
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ac.createBufferSource();
      src.buffer = buf;
      const filter = ac.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = low ?? 800;
      const gain = ac.createGain();
      gain.gain.value = vol;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      src.start();
    } catch { /* audio is best-effort */ }
  }

  const sfx = {
    gather() { tone(520, 0.09, 'sine', 0.16, 760); },
    craft() { tone(523, 0.12, 'triangle', 0.16); setTimeout(() => tone(784, 0.16, 'triangle', 0.16), 90); },
    build() { tone(392, 0.12, 'triangle', 0.18); setTimeout(() => tone(523, 0.12, 'triangle', 0.18), 100); setTimeout(() => tone(659, 0.2, 'triangle', 0.18), 200); },
    eat() { tone(300, 0.08, 'sine', 0.18, 520); },
    hit() { noise(0.18, 0.3, 500); tone(110, 0.2, 'sawtooth', 0.16, 55); },
    raiderDown() { tone(220, 0.25, 'square', 0.1, 55); },
    night() { tone(98, 0.9, 'sawtooth', 0.1, 65); tone(147, 0.9, 'sine', 0.08, 98); },
    dawn() { tone(392, 0.3, 'sine', 0.12, 523); setTimeout(() => tone(523, 0.4, 'sine', 0.12, 659), 180); },
    bell() { tone(1175, 0.8, 'sine', 0.2); tone(1568, 0.6, 'sine', 0.1); },
    cook() { noise(0.25, 0.14, 2400); },
    win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.16), i * 140)); },
    over() { [330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'sine', 0.14), i * 180)); },
  };

  /** A soft sea-pad that starts after the first gesture. */
  function startPad() {
    const ac = ensure();
    if (!ac || pad || muted) return;
    try {
      pad = ac.createOscillator();
      pad.type = 'sine';
      pad.frequency.value = 55;
      const gain = ac.createGain();
      gain.gain.value = 0.035;
      const lfo = ac.createOscillator();
      lfo.frequency.value = 0.08;
      const lfoGain = ac.createGain();
      lfoGain.gain.value = 0.02;
      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);
      pad.connect(gain);
      gain.connect(ac.destination);
      pad.start();
      lfo.start();
    } catch { pad = null; }
  }

  return {
    ...sfx,
    unlock() { ensure(); startPad(); },
    toggleMute() {
      muted = !muted;
      return muted;
    },
  };
}
