// audio.js — every sound is synthesized with WebAudio: no audio files, no
// network, just oscillators and a little noise. Created lazily on the first user
// gesture so browsers never block it.

let ctx = null;
let muted = false;

function audioCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

// One short tone: frequency, duration, shape, and how loud.
function tone(freq, duration, type = 'sine', volume = 0.12, when = 0, slideTo = null) {
  const ac = audioCtx();
  if (!ac || muted) return;
  const t0 = ac.currentTime + when;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

// A soft filtered-noise thud for bumping into a wall.
function thud() {
  const ac = audioCtx();
  if (!ac || muted) return;
  const t0 = ac.currentTime;
  const length = Math.floor(ac.sampleRate * 0.09);
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 320;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.22, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start(t0);
}

export const sounds = {
  // A soft footstep blip, pitched a touch higher on every other step.
  step(alternate) {
    tone(alternate ? 520 : 440, 0.06, 'sine', 0.05);
  },
  bump() {
    thud();
    tone(110, 0.08, 'triangle', 0.08, 0, 70);
  },
  locked() {
    tone(180, 0.1, 'square', 0.05);
    tone(140, 0.12, 'square', 0.05, 0.09);
  },
  key() {
    tone(880, 0.09, 'sine', 0.1);
    tone(1318, 0.14, 'sine', 0.1, 0.08);
  },
  unlock() {
    tone(392, 0.1, 'triangle', 0.1);
    tone(523, 0.1, 'triangle', 0.1, 0.09);
    tone(659, 0.18, 'triangle', 0.1, 0.18);
  },
  breakWall() {
    thud();
    tone(220, 0.16, 'sawtooth', 0.06, 0, 90);
  },
  // The win fanfare: a rising lantern arpeggio.
  fanfare() {
    const notes = [523, 659, 784, 1047, 1319];
    notes.forEach((freq, i) => tone(freq, 0.22, 'triangle', 0.11, i * 0.11));
    tone(1568, 0.5, 'sine', 0.08, 0.55);
  },
  levelStart() {
    tone(330, 0.12, 'triangle', 0.08);
    tone(440, 0.16, 'triangle', 0.08, 0.1);
  },
};
