// Sonido sintetizado con WebAudio: no hay archivos de audio.
let ctx = null, master = null, noise = null;
const last = {};
export const audio = { muted: false };

export function startAudio() {
  if (ctx) { ctx.resume?.(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = audio.muted ? 0 : 0.5;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    ambient();
  } catch { ctx = null; }
}

export function setMuted(m) {
  audio.muted = m;
  if (master) master.gain.setTargetAtTime(m ? 0 : 0.5, ctx.currentTime, 0.05);
}

function ambient() {
  const g = ctx.createGain();
  g.gain.value = 0.05;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 320;
  const lfo = ctx.createOscillator(), lg = ctx.createGain();
  lfo.frequency.value = 0.05;
  lg.gain.value = 160;
  lfo.connect(lg).connect(f.frequency);
  lfo.start();
  for (const [hz, det] of [[55, -5], [55, 6], [82.4, 3], [110, -4], [164.8, 5]]) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = hz;
    o.detune.value = det;
    o.connect(f);
    o.start();
  }
  f.connect(g).connect(master);
}

function env(peak, dur, t = ctx.currentTime) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(peak, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(master);
  return g;
}

function tone(type, f0, f1, dur, peak, delay = 0) {
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  o.connect(env(peak, dur, t));
  o.start(t);
  o.stop(t + dur);
}

function burst(freq, dur, peak) {
  const s = ctx.createBufferSource();
  s.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(freq, ctx.currentTime);
  f.frequency.exponentialRampToValueAtTime(40, ctx.currentTime + dur);
  s.connect(f).connect(env(peak, dur));
  s.start(0, Math.random());
  s.stop(ctx.currentTime + dur);
}

// vol: 0..1 según la distancia a la cámara.
export function play(name, vol = 1) {
  if (!ctx || audio.muted || vol < 0.02) return;
  const now = ctx.currentTime;
  const gap = { bolt: 0.05, plasma: 0.05, heavy: 0.08, beam: 0.12, boom: 0.06 }[name] || 0.03;
  if (now - (last[name] || 0) < gap) return;
  last[name] = now;
  const r = 0.9 + Math.random() * 0.2;
  switch (name) {
    case 'bolt': tone('square', 900 * r, 180, 0.09, 0.05 * vol); break;
    case 'plasma': tone('sine', 420 * r, 900, 0.1, 0.08 * vol); break;
    case 'heavy': tone('sawtooth', 220 * r, 40, 0.3, 0.14 * vol); burst(900, 0.2, 0.12 * vol); break;
    case 'beam': tone('sawtooth', 130 * r, 90, 0.6, 0.12 * vol); tone('sine', 1300 * r, 500, 0.5, 0.06 * vol); break;
    case 'boom': burst(1100 * r, 0.8, 0.5 * vol); tone('sine', 110, 28, 0.6, 0.4 * vol); break;
    case 'bigboom': burst(1800, 3, 0.9); tone('sine', 80, 18, 2.8, 0.8); break;
    case 'select': tone('triangle', 660, 880, 0.06, 0.09); break;
    case 'order': tone('triangle', 520, 390, 0.07, 0.1); tone('triangle', 780, 590, 0.07, 0.07, 0.06); break;
    case 'built': tone('sine', 523, 523, 0.14, 0.09); tone('sine', 784, 784, 0.2, 0.09, 0.12); break;
    case 'error': tone('square', 160, 130, 0.16, 0.07); break;
    case 'alert': tone('square', 700, 700, 0.12, 0.05); tone('square', 560, 560, 0.16, 0.05, 0.16); break;
  }
}
