// Synthesised sound for Lumen Labyrinth: no audio files, just WebAudio
// oscillators. A low two-note drone hums under the maze, pickups chime,
// gates grind open, sentries sting, and the exit lands with a small
// arpeggio. Everything starts on the first click or key press, as
// browsers require, and M mutes it.

let ctx = null;
let master = null;
let muted = false;
let droneNodes = null;

export function audioMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  startDrone();
}

function startDrone() {
  const gain = ctx.createGain();
  gain.gain.value = 0.035;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  const low = ctx.createOscillator();
  low.type = 'sine';
  low.frequency.value = 110;
  const fifth = ctx.createOscillator();
  fifth.type = 'triangle';
  fifth.frequency.value = 164.8;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 140;
  lfo.connect(lfoGain);
  lfoGain.connect(filter.frequency);
  low.connect(filter);
  fifth.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  low.start();
  fifth.start();
  lfo.start();
  droneNodes = { low, fifth, lfo, gain };
}

function tone(freq, seconds, type, volume, slideTo, delay) {
  if (!ctx || muted) return;
  const start = ctx.currentTime + (delay || 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume || 0.16, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(gain);
  gain.connect(master);
  osc.start(start);
  osc.stop(start + seconds + 0.05);
}

export function sfxStep() { tone(190 + Math.random() * 40, 0.05, 'triangle', 0.025); }
export function sfxBump() { tone(96, 0.09, 'square', 0.05, 70); }
export function sfxShard() { tone(1180, 0.16, 'sine', 0.12, 1760); }
export function sfxKey() { tone(784, 0.14, 'triangle', 0.16); tone(1175, 0.22, 'triangle', 0.16, null, 0.09); }
export function sfxGate() { tone(140, 0.5, 'sawtooth', 0.07, 320); tone(523, 0.3, 'triangle', 0.12, null, 0.18); }
export function sfxHit() { tone(330, 0.32, 'sawtooth', 0.16, 82); }
export function sfxPulse() { tone(520, 0.45, 'sine', 0.1, 1240); }
export function sfxClick() { tone(660, 0.07, 'triangle', 0.1); }
export function sfxHourglass() { tone(990, 0.2, 'sine', 0.12, 660); }
export function sfxWin() {
  [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.34, 'triangle', 0.15, null, i * 0.11));
}
export function sfxLose() {
  [392, 330, 262, 196].forEach((f, i) => tone(f, 0.36, 'triangle', 0.14, null, i * 0.14));
}
