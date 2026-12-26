/* ============================================================
   SPARSH HQ v2 — audio.js
   Procedural WebAudio: generative ambient per floor, rain,
   thunder, and synthesized SFX. Zero audio files.
   ============================================================ */

const AudioSys = {
  ctx: null, master: null, musicBus: null, sfxBus: null, rainGain: null,
  muted: false, started: false, retro: false,
  profile: null, timer: null, barCount: 0,

  profiles: {
    P: { root: 45, chords: [[0, 3, 7, 10], [5, 8, 12], [3, 7, 10], [7, 10, 14]], wave: "sawtooth", bar: 3400, cutoff: 650, arp: 0.2 },
    0: { root: 50, chords: [[0, 4, 7, 11], [5, 9, 12], [2, 5, 9], [7, 11, 14]], wave: "triangle", bar: 3200, cutoff: 900, arp: 0.35 },   // continental: warm jazz-ish
    1: { root: 48, chords: [[0, 3, 7], [8, 12, 15], [5, 8, 12], [10, 14, 17]], wave: "sawtooth", bar: 2300, cutoff: 1000, arp: 0.7 },  // engineering: focus pulse
    2: { root: 50, chords: [[0, 4, 7, 9], [5, 9, 12], [3, 7, 10], [7, 10, 14]], wave: "square", bar: 2100, cutoff: 850, arp: 0.8 },    // labs: synth
    3: { root: 55, chords: [[0, 4, 7], [5, 9, 12], [2, 5, 9], [7, 11, 14]], wave: "triangle", bar: 3100, cutoff: 1500, arp: 0.45 },    // hogwarts: bells
    4: { root: 43, chords: [[0, 3, 7], [1, 5, 8], [3, 7, 10], [5, 8, 12]], wave: "sawtooth", bar: 2600, cutoff: 550, arp: 0.5 },       // forge
    5: { root: 52, chords: [[0, 4, 7, 11], [5, 9, 12, 16], [2, 5, 9], [0, 4, 7]], wave: "sine", bar: 3800, cutoff: 1400, arp: 0.25 },  // library: sparse
    6: { root: 47, chords: [[0, 4, 7, 10], [5, 9, 12], [7, 10, 14], [2, 5, 9]], wave: "triangle", bar: 2000, cutoff: 1100, arp: 0.75 },// precinct: upbeat
    7: { root: 50, chords: [[0, 4, 7, 11], [5, 9, 12, 16], [2, 5, 9], [7, 11, 14]], wave: "triangle", bar: 4000, cutoff: 900, arp: 0.2 },// penthouse: slow, Zimmer-ish
  },

  /* opening the sound device takes a while, so it's done behind the splash; browsers keep it silent until the first click */
  init() { AudioSys.open(); if (!AudioSys.ctx || AudioSys.started) return; if (AudioSys.ctx.state === "suspended") AudioSys.ctx.resume().catch(() => 0); AudioSys.started = true; },
  open() {
    if (AudioSys.ctx) return;
    try { AudioSys.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const c = AudioSys.ctx;
    AudioSys.master = c.createGain(); AudioSys.master.gain.value = 0.9; AudioSys.master.connect(c.destination);
    AudioSys.musicBus = c.createGain(); AudioSys.musicBus.gain.value = 0.42; AudioSys.musicBus.connect(AudioSys.master);
    AudioSys.sfxBus = c.createGain(); AudioSys.sfxBus.gain.value = 0.6; AudioSys.sfxBus.connect(AudioSys.master);
    // rain loop
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1300; bp.Q.value = 0.35;
    AudioSys.rainGain = c.createGain(); AudioSys.rainGain.gain.value = 0;
    src.connect(bp); bp.connect(AudioSys.rainGain); AudioSys.rainGain.connect(AudioSys.master);
    src.start();
  },

  midi(n) { return 440 * Math.pow(2, (n - 69) / 12); },

  setFloor(idx) {
    if (!AudioSys.started) return;
    AudioSys.profile = AudioSys.profiles[idx] || AudioSys.profiles[0];
    AudioSys.barCount = 0;
    if (AudioSys.timer) clearInterval(AudioSys.timer);
    AudioSys.playBar();
    AudioSys.timer = setInterval(() => AudioSys.playBar(), AudioSys.profile.bar);
  },

  setRain(level) { // 0..1 — outdoor loudness handled by caller
    if (!AudioSys.started || AudioSys.muted) return;
    AudioSys.rainGain.gain.setTargetAtTime(level * 0.11, AudioSys.ctx.currentTime, 1.5);
  },

  thunder() {
    if (!AudioSys.started || AudioSys.muted) return;
    const c = AudioSys.ctx, t = c.currentTime;
    const len = c.sampleRate * 2.2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.6);
    const s = c.createBufferSource(); s.buffer = buf;
    const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(320, t); f.frequency.exponentialRampToValueAtTime(60, t + 2);
    const g = c.createGain(); g.gain.setValueAtTime(0.22, t);
    s.connect(f); f.connect(g); g.connect(AudioSys.master);
    s.start(t);
  },

  playBar() {
    if (!AudioSys.started || AudioSys.muted || document.hidden || !AudioSys.profile) return;
    const c = AudioSys.ctx, p = AudioSys.profile, t = c.currentTime;
    const retro = AudioSys.retro;
    const chord = p.chords[AudioSys.barCount % p.chords.length];
    AudioSys.barCount++;
    const barSec = p.bar / 1000;
    for (const deg of chord) {
      const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
      o.type = retro ? "square" : p.wave;
      o.frequency.value = AudioSys.midi(p.root + deg);
      o.detune.value = (Math.random() - 0.5) * 12;
      f.type = "lowpass"; f.frequency.value = retro ? 2500 : p.cutoff;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(retro ? 0.02 : 0.032, t + barSec * 0.35);
      g.gain.linearRampToValueAtTime(0.0001, t + barSec * 1.05);
      o.connect(f); f.connect(g); g.connect(AudioSys.musicBus);
      o.start(t); o.stop(t + barSec * 1.1);
    }
    const steps = retro ? 8 : 4;
    for (let i = 0; i < steps; i++) {
      if (Math.random() > p.arp) continue;
      const st = t + (barSec / steps) * i + Math.random() * 0.05;
      const o = c.createOscillator(), g = c.createGain();
      o.type = retro ? "square" : "triangle";
      o.frequency.value = AudioSys.midi(p.root + 12 + U.pick(chord) + (Math.random() < 0.3 ? 12 : 0));
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(retro ? 0.028 : 0.04, st + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.55);
      o.connect(g); g.connect(AudioSys.musicBus);
      o.start(st); o.stop(st + 0.6);
    }
  },

  tone(freq, dur, type = "sine", vol = 0.12, when = 0, slide = 0) {
    if (!AudioSys.started || AudioSys.muted) return;
    const c = AudioSys.ctx, t = c.currentTime + when;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(AudioSys.sfxBus);
    o.start(t); o.stop(t + dur + 0.05);
  },

  /* a struck string: a handful of partials, the high ones dying first */
  piano(midi, vel = 0.8, when = 0, hold = 1) {
    if (!AudioSys.started || AudioSys.muted) return; const c = AudioSys.ctx, t = c.currentTime + when, f = 440 * Math.pow(2, (midi - 69) / 12), ring = U.clamp(3.4 - (midi - 40) * 0.035, 1.2, 3.4);
    if (!AudioSys._string) { const n = 12, re = new Float32Array(n), im = new Float32Array(n); [0, 1, 0.52, 0.3, 0.2, 0.11, 0.08, 0.035, 0.03, 0.018, 0.01, 0.006].forEach((a, i) => { im[i] = a; }); AudioSys._string = c.createPeriodicWave(re, im); }
    const o = c.createOscillator(), o2 = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain(); for (const [q, d] of [[o, -1.6], [o2, 1.9]]) { q.setPeriodicWave(AudioSys._string); q.frequency.value = f; q.detune.value = d; q.connect(lp); q.start(t); q.stop(t + ring + 0.1); }
    lp.type = "lowpass"; lp.frequency.setValueAtTime(Math.min(9000, f * (5 + 4 * vel)), t); lp.frequency.exponentialRampToValueAtTime(Math.max(300, f * 1.6), t + ring * 0.6); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.075 * vel, t + 0.006); g.gain.exponentialRampToValueAtTime(0.03 * vel, t + 0.22); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(ring, hold + 1.1)); lp.connect(g); g.connect(AudioSys.sfxBus);
  },
  /* a crowd getting to its feet */
  crowd(k = 1) { AudioSys.noise(2.4, 0.055 * k, 850); AudioSys.noise(1.7, 0.035 * k, 1700); for (let i = 0; i < 7; i++) AudioSys.tone(260 + Math.random() * 260, 1.1 + Math.random() * 0.7, "sawtooth", 0.006 * k, Math.random() * 0.25, 40); },

  /* a lift motor: two low detuned tones through a soft filter, eased in and out */
  lift(on) {
    const c = AudioSys.ctx; if (!c) return;
    if (on && !AudioSys._lift) {
      const g = c.createGain(), f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 240; g.gain.value = 0; g.connect(AudioSys.master || c.destination); f.connect(g);
      const o = [54, 81.5, 108.6].map((hz, i) => { const n = c.createOscillator(); n.type = i ? "sine" : "sawtooth"; n.frequency.value = hz * 0.8; n.frequency.linearRampToValueAtTime(hz, c.currentTime + 0.9); n.connect(f); n.start(); return n; }); g.gain.linearRampToValueAtTime(0.05, c.currentTime + 0.6); AudioSys._lift = { g, o };
    } else if (!on && AudioSys._lift) { const { g, o } = AudioSys._lift; AudioSys._lift = null; g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(0, c.currentTime, 0.18); for (const n of o) { n.frequency.setTargetAtTime(n.frequency.value * 0.7, c.currentTime, 0.25); n.stop(c.currentTime + 1.2); } }
  },
  noise(dur, vol = 0.1, freq = 2000, when = 0) {
    if (!AudioSys.started || AudioSys.muted) return;
    const c = AudioSys.ctx, t = c.currentTime + when;
    const len = c.sampleRate * dur, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = c.createBufferSource(); s.buffer = buf;
    const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq;
    const g = c.createGain(); g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(AudioSys.sfxBus);
    s.start(t);
  },

  sfx(name) {
    switch (name) {
      case "water": AudioSys.noise(2.3, 0.05, 1400); for (let i = 0; i < 16; i++) AudioSys.tone(520 + Math.random() * 900, 0.05, "sine", 0.012, 0.25 + i * 0.125 + Math.random() * 0.06, 260); break;
      case "roll": AudioSys.noise(0.55, 0.03, 260); break;
      case "sit": AudioSys.noise(0.3, 0.035, 340); break;
      case "thud": AudioSys.tone(95, 0.16, "sine", 0.16, 0, -40); AudioSys.noise(0.06, 0.06, 700); break;
      case "blip": AudioSys.tone(660, 0.08, "sine", 0.06); break;
      case "open": AudioSys.tone(440, 0.12, "sine", 0.05); AudioSys.tone(660, 0.14, "sine", 0.045, 0.06); break;
      case "close": AudioSys.tone(520, 0.1, "sine", 0.04); AudioSys.tone(360, 0.12, "sine", 0.04, 0.05); break;
      case "chime": AudioSys.tone(784, 0.5, "sine", 0.09); AudioSys.tone(1175, 0.6, "sine", 0.06, 0.1); break;
      case "doors": AudioSys.noise(0.7, 0.045, 450); break;
      case "step": AudioSys.noise(0.045, 0.012, 800 + Math.random() * 300); break;
      case "type": AudioSys.noise(0.03, 0.04, 3500); break;
      case "coffee": AudioSys.noise(1.1, 0.05, 2500); AudioSys.tone(160, 0.8, "sine", 0.02, 0.1); break;
      case "confetti": AudioSys.tone(523, 0.15, "triangle", 0.07); AudioSys.tone(659, 0.15, "triangle", 0.07, 0.08); AudioSys.tone(784, 0.2, "triangle", 0.07, 0.16); AudioSys.noise(0.3, 0.04, 4000); break;
      case "died": AudioSys.tone(110, 2.2, "sawtooth", 0.1, 0, -40); AudioSys.tone(55, 2.6, "sine", 0.11, 0.1); break;
      case "secret": AudioSys.tone(392, 0.12, "square", 0.05); AudioSys.tone(523, 0.12, "square", 0.05, 0.1); AudioSys.tone(659, 0.12, "square", 0.05, 0.2); AudioSys.tone(784, 0.25, "square", 0.06, 0.3); break;
      case "whoosh": AudioSys.noise(0.5, 0.05, 700); break;
      case "pop": AudioSys.tone(300, 0.09, "sine", 0.07, 0, 260); break;
      case "page": AudioSys.noise(0.18, 0.035, 1800); break;
    }
  },

  toggleMute() {
    AudioSys.muted = !AudioSys.muted;
    if (AudioSys.started) AudioSys.master.gain.setTargetAtTime(AudioSys.muted ? 0 : 0.9, AudioSys.ctx.currentTime, 0.1);
    return AudioSys.muted;
  },
};
