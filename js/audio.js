// Semua suara disintesis langsung: musik, mesin, efek, dan ocehan warga.
import { R, clamp, damp } from './util.js';
let A = null, master, mus, sfx, nb; const f = m => 440 * 2 ** ((m - 69) / 12);
let bisu = false; export const vol = { musik: .7, efek: .9 };
// iPhone: tanpa ini suara game ikut bisu saat tombol senyap aktif
let senyap = null; function sesi() { try { if (navigator.audioSession) { navigator.audioSession.type = 'playback'; return; } } catch { /* lanjut ke cara lama */ }
  if (!/iP(hone|ad|od)/.test(navigator.userAgent) && !(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return;
  if (!senyap) { const n = 4000, b = new Uint8Array(44 + n).fill(128), v = new DataView(b.buffer), t = (o, s) => [...s].forEach((c, i) => b[o + i] = c.charCodeAt(0)); t(0, 'RIFF'); v.setUint32(4, 36 + n, true); t(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); t(36, 'data'); v.setUint32(40, n, true); senyap = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))); senyap.loop = true; }
  if (senyap.paused) senyap.play().catch(() => { }); }
export const hidup = () => !!A && A.state === 'running';
// sistem HP bisa menghentikan audio kapan saja; sentuhan atau tombol berikutnya menyalakannya lagi
const bangun = () => { if (A && !bisu && !hidup()) start(); }; for (const e of ['touchend', 'pointerup', 'click', 'keydown']) addEventListener(e, bangun, true);
export function start() {
  if (bisu) return; sesi(); if (A) { if (!hidup()) A.resume?.()?.catch?.(() => { }); return; } const X = window.AudioContext || window.webkitAudioContext; if (!X) return; A = new X(); master = A.createDynamicsCompressor(); master.threshold.value = -16; master.connect(A.destination); mus = A.createGain(); sfx = A.createGain(); mus.connect(master); sfx.connect(master); setVol();
  nb = A.createBuffer(1, A.sampleRate * 2, A.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; engineInit(); setInterval(tick, 30);
}
export function setVol() { if (!A) return; mus.gain.value = vol.musik * .5; sfx.gain.value = vol.efek * .8; }
export const suspend = v => { if (!A) return; if (v || bisu) { A.suspend(); senyap?.pause(); } else start(); }; export const diam = v => { bisu = v; suspend(v); };
function env(g, t, a, p, d, s = .0001) { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(p, t + a); g.gain.exponentialRampToValueAtTime(Math.max(s, .0001), t + a + d); }
function osc(type, fr, t, d, p, o = {}) { const q = A.createOscillator(), g = A.createGain(); q.type = type; q.frequency.setValueAtTime(fr, t); if (o.to) q.frequency.exponentialRampToValueAtTime(o.to, t + (o.tt || d)); let n = q; if (o.lp) { const l = A.createBiquadFilter(); l.type = o.ft || 'lowpass'; l.frequency.setValueAtTime(o.lp, t); if (o.lpt) l.frequency.exponentialRampToValueAtTime(o.lpt, t + d); l.Q.value = o.q || 1; q.connect(l); n = l; } n.connect(g); g.connect(o.out || sfx); env(g, t, o.a || .005, p, d); q.start(t); q.stop(t + d + (o.a || .005) + .05); if (o.vib) { const v = A.createOscillator(), vg = A.createGain(); v.frequency.value = o.vf || 5.5; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(fr * o.vib, t + .18); v.connect(vg); vg.connect(q.frequency); v.start(t); v.stop(t + d + .1); } return q; }
function noise(t, d, p, fr, type = 'bandpass', q = 1, o = {}) { const s = A.createBufferSource(), l = A.createBiquadFilter(), g = A.createGain(); s.buffer = nb; s.loop = true; l.type = type; l.frequency.setValueAtTime(fr, t); if (o.to) l.frequency.exponentialRampToValueAtTime(o.to, t + d); l.Q.value = q; s.connect(l); l.connect(g); g.connect(o.out || sfx); env(g, t, o.a || .003, p, d); s.start(t, R() * 1.5); s.stop(t + d + .1); }

// ---------- musik: sekuenser + lagu asli ----------
const NN = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 }, note = s => NN[s.slice(0, -1)] + 12 * (+s.slice(-1) + 1);
const parse = bars => bars.flatMap((b, i) => { let t = i * 16; return b.split(' ').map(k => { const [n, l] = k.split(':'), e = { t, l: +l, n: n === '-' ? null : note(n) }; t += +l; return e; }).filter(e => e.n !== null); });
const CH = { C: [48, 'M'], G: [43, 'M'], Am: [45, 'm'], F: [41, 'M'], Dm: [50, 'm'], E: [40, 'M'], Em: [40, 'm'], A: [45, 'M'], Bb: [46, 'M'], B: [47, 'M'] };
const SONG = {
  pagi: { bpm: 108, lead: 'suling', gaya: 'santai', ch: ['C', 'G', 'Am', 'G', 'F', 'Dm', 'C', 'G'], m: parse(['E5:3 G5:1 A5:2 G5:2 E5:4 D5:2 C5:2', 'D5:3 E5:1 G5:4 -:4 E5:2 D5:2', 'C5:3 D5:1 E5:2 G5:2 A5:4 G5:2 E5:2', 'D5:6 C5:2 B4:4 -:4', 'A5:2 A5:2 C6:3 A5:1 G5:4 E5:4', 'F5:3 E5:1 D5:4 A4:2 C5:2 D5:4', 'E5:2 G5:2 E5:2 D5:2 C5:2 A4:2 C5:4', 'D5:4 B4:4 G4:6 -:2']) },
  sore: { bpm: 130, lead: 'organ', gaya: 'koplo', ch: ['Am', 'E', 'Dm', 'E', 'Am', 'G', 'F', 'E'], m: parse(['A4:2 C5:2 E5:3 D5:1 C5:2 B4:2 A4:4', 'G#4:2 B4:2 D5:3 C5:1 B4:4 -:4', 'F4:2 A4:2 D5:3 E5:1 F5:2 E5:2 D5:4', 'E5:3 D5:1 C5:2 B4:2 G#4:6 -:2', 'E5:2 E5:1 F5:1 E5:2 D5:2 C5:4 A4:4', 'D5:2 D5:1 E5:1 D5:2 C5:2 B4:4 G4:4', 'C5:2 D5:2 E5:2 G#5:2 A5:6 -:2', 'G#5:2 F5:2 E5:2 D5:2 E5:8']) },
  malam: { bpm: 118, lead: 'synth', gaya: 'funk', ch: ['Dm', 'C', 'Bb', 'A'], m: parse(['D5:4 -:2 F5:2 E5:2 D5:2 A4:4', 'C5:4 -:2 E5:2 D5:2 C5:2 G4:4', 'A#4:3 C5:1 D5:4 F5:3 E5:1 D5:4', 'C#5:6 E5:2 A5:6 -:2']) },
  kejar: { bpm: 158, lead: 'terompet', gaya: 'gas', ch: ['Em', 'Em', 'C', 'B'], m: parse(['E5:2 E5:1 G5:1 -:2 A5:2 G5:2 E5:2 D5:2 B4:2', 'E5:2 E5:1 G5:1 -:2 B5:2 A5:2 G5:2 E5:4', 'G5:3 F#5:1 E5:2 C5:2 E5:4 G5:4', 'F#5:2 D#5:2 B4:2 D#5:2 F#5:4 B5:4']) },
};
const DR = { santai: { k: [0, 8], g: [6, 14], s: [4, 12], h: [2, 6, 10, 14], b: [[0, 0], [6, 7], [8, 0], [12, 12]], c: [4, 12] }, koplo: { k: [0, 7, 10], g: [3, 14], s: [2, 4, 6, 8, 11, 12, 13, 15], h: [0, 2, 4, 6, 8, 10, 12, 14], b: [[0, 0], [3, 0], [6, 7], [8, 12], [11, 7], [14, 0]], c: [2, 6, 10, 14] }, funk: { k: [0, 3, 10], g: [], s: [4, 12], h: [0, 2, 3, 4, 6, 8, 10, 11, 12, 14], b: [[0, 0], [3, 0], [5, 12], [8, 0], [10, 10], [14, 7]], c: [2, 7, 10] }, gas: { k: [0, 4, 8, 12], g: [7, 15], s: [4, 12, 14], h: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], b: [[0, 0], [2, 0], [4, 12], [6, 0], [8, 0], [10, 0], [12, 12], [14, 10]], c: [2, 6, 10, 14] } };
let song = null, step = 0, next = 0, want = null, loops = 0;
export function music(k) { want = k; }
function tick() {
  if (!A || A.state !== 'running') return; if (want !== song) { song = want; step = 0; loops = 0; next = A.currentTime + .08; } if (!song) return; const S = SONG[song], sd = 60 / S.bpm / 4; if (next < A.currentTime - .3) next = A.currentTime + .05;
  while (next < A.currentTime + .14) { play(S, step, next, sd); next += sd; step++; if (step >= S.ch.length * 16) { step = 0; loops++; } }
}
const PADS = { M: [0, 4, 7, 12], m: [0, 3, 7, 12] };
function play(S, st, t, sd) {
  const s = st % 16, D = DR[S.gaya], [rt, ty] = CH[S.ch[Math.floor(st / 16)]], o = { out: mus };
  if (D.k.includes(s)) osc('sine', 120, t, .22, .75, { ...o, to: 46, tt: .12 }); if (D.g.includes(s)) osc('sine', 150, t, .26, .5, { ...o, to: 270, tt: .16 }); if (D.s.includes(s)) { const a = s % 4 === 0 ? 1 : .55; osc('triangle', 410, t, .07, .3 * a, { ...o, to: 300 }); noise(t, .07, .22 * a, 2300, 'bandpass', 1.2, o); } if (D.h.includes(s)) noise(t, s % 4 === 2 ? .07 : .03, .1, 8500, 'highpass', .7, o);
  for (const [q, n] of D.b) if (q === s) osc(S.gaya === 'funk' ? 'sawtooth' : 'triangle', f(rt - 12 + n + (rt > 47 ? 0 : 12) - 12), t, sd * 2.1, .5, { ...o, lp: 640, lpt: 240, q: 3 });
  if (D.c.includes(s)) for (const n of PADS[ty]) osc('square', f(rt + 12 + n), t, sd * .9, .045, { ...o, lp: 1700 });
  if (S.gaya === 'santai' && s % 2 === 0) { const n = PADS[ty][(s / 2) % 4]; osc('sine', f(rt + 24 + n), t, .5, .09, { ...o }); osc('sine', f(rt + 24 + n) * 2.76, t, .16, .035, o); }
  if (loops % 4 === 3 && S.gaya !== 'gas' && st < 64) return;
  for (const e of S.m) if (e.t === st) { const d = e.l * sd * .95, q = f(e.n); switch (S.lead) { case 'suling': osc('sine', q, t, d, .26, { ...o, a: .03, vib: .012 }); osc('triangle', q * 2, t, d * .7, .05, { ...o, a: .03 }); noise(t, .06, .05, q * 2, 'bandpass', 4, o); break; case 'organ': osc('square', q, t, d, .085, { ...o, a: .01, lp: 2600, vib: .008, vf: 6.5 }); osc('sawtooth', q * 1.005, t, d, .05, { ...o, a: .01, lp: 2200, vib: .008, vf: 6.5 }); break; case 'synth': osc('sawtooth', q, t, d, .11, { ...o, a: .01, lp: 3200, lpt: 700, q: 5 }); osc('sawtooth', q * .503, t, d, .06, { ...o, lp: 1400 }); break; default: osc('sawtooth', q, t, d, .13, { ...o, a: .015, lp: 900, lpt: 3400, vib: .01 }); osc('square', q * 1.007, t, d, .05, { ...o, a: .015, lp: 2400 }); } }
}

// ---------- mesin ----------
let eng, scr, sir; function engineInit() {
  const g = A.createGain(), l = A.createBiquadFilter(), a = A.createOscillator(), b = A.createOscillator(), c = A.createOscillator(); a.type = 'sawtooth'; b.type = 'square'; c.type = 'triangle'; l.type = 'lowpass'; l.frequency.value = 500; g.gain.value = 0; [a, b, c].forEach(o => { o.connect(l); o.start(); }); l.connect(g); g.connect(sfx); eng = { g, l, a, b, c, r: 0 };
  const s = A.createBufferSource(), sl = A.createBiquadFilter(), sg = A.createGain(); s.buffer = nb; s.loop = true; sl.type = 'bandpass'; sl.frequency.value = 1500; sl.Q.value = 6; sg.gain.value = 0; s.connect(sl); sl.connect(sg); sg.connect(sfx); s.start(); scr = { g: sg, l: sl };
  const q = A.createOscillator(), qg = A.createGain(), qf = A.createBiquadFilter(), lf = A.createOscillator(), lg = A.createGain(); q.type = 'square'; q.frequency.value = 760; lf.type = 'triangle'; lf.frequency.value = 1.4; lg.gain.value = 260; lf.connect(lg); lg.connect(q.frequency); qf.frequency.value = 1500; q.connect(qf); qf.connect(qg); qg.gain.value = 0; qg.connect(sfx); q.start(); lf.start(); sir = qg;
}
export function engine(on, speed, thr, kind, boost, skid, siren, dt) {
  if (!A || !eng) return; boost = boost ? 1 : 0; skid = skid || 0; const T = A.currentTime, base = { bentor: 74, bajaj: 88, truk: 34, odong: 60, hatch: 62, limo: 42 }[kind] || 50, gear = Math.min(4, Math.floor(speed / 8)), r = .25 + ((speed / 8) % 1) * .6 + gear * .12 + thr * .12 + boost * .35; eng.r = damp(eng.r, r, 9, dt); const q = base * (1 + eng.r * 1.7); eng.a.frequency.setTargetAtTime(q, T, .03); eng.b.frequency.setTargetAtTime(q * .5, T, .03); eng.c.frequency.setTargetAtTime(q * 1.51, T, .03); eng.l.frequency.setTargetAtTime(280 + eng.r * 900 + thr * 260, T, .05); eng.g.gain.setTargetAtTime(on ? .075 + thr * .05 : 0, T, .06); scr.g.gain.setTargetAtTime(on ? clamp(skid, 0, 1) * .42 : 0, T, .04); scr.l.frequency.setTargetAtTime(1150 + skid * 500, T, .05); sir.gain.setTargetAtTime(siren * .07, T, .1);
}
// ---------- efek ----------
const now = () => A.currentTime; const wrap = fn => (...a) => { if (A && A.state === 'running') fn(...a); };
export const S = {
  kerupuk: wrap(() => { const t = now(); noise(t, .06, .28, 3400, 'bandpass', 2); osc('square', 1175, t, .05, .06); osc('square', 1760, t + .05, .1, .06); }),
  tabrak: wrap(v => { const t = now(), p = clamp(v / 22, .2, 1); noise(t, .16 + p * .3, .8 * p, 900, 'lowpass', 1, { to: 160 }); osc('square', 180, t, .14, .3 * p, { to: 50 }); for (let i = 0; i < 3; i++) osc('triangle', R.range(500, 1900), t + i * .03, .16, .1 * p); }),
  hancur: wrap(k => { const t = now(); noise(t, .18, .4, k === 'hidran' || k === 'galon' ? 900 : 2300, 'bandpass', .8); osc('triangle', R.range(260, 520), t, .12, .28, { to: 120 }); if (k === 'kerupuk') for (let i = 0; i < 5; i++) noise(t + i * .035, .04, .4, R.range(2500, 5000), 'bandpass', 3); if (k === 'lampu') osc('sine', 900, t, .5, .14, { to: 640 }); }),
  tendang: wrap(() => { const t = now(); noise(t, .1, .28, 700, 'bandpass', 1, { to: 1800 }); }), buk: wrap(() => { const t = now(); osc('sine', 190, t, .14, .6, { to: 60 }); noise(t, .06, .3, 1500); }),
  lompat: wrap(() => osc('square', 260, now(), .16, .1, { to: 620, lp: 1800 })), mendarat: wrap(v => { const t = now(); osc('sine', 110, t, .2, clamp(v / 14, .15, .7), { to: 45 }); noise(t, .12, .22, 500, 'lowpass'); }),
  boing: wrap(() => osc('sine', 180, now(), .5, .4, { to: 620, vib: .12, vf: 18 })), byur: wrap(() => { const t = now(); noise(t, .9, .7, 1400, 'lowpass', 1, { to: 300 }); noise(t + .1, .6, .3, 3500, 'highpass'); }),
  klakson: wrap(k => { const t = now(), q = { bentor: [620, 780], truk: [190, 240], odong: [523, 659], bajaj: [520, 655], angkot: [430, 540] }[k] || [370, 466]; const n = k === 'odong' ? [0, .16, .32] : [0]; n.forEach((d, i) => q.forEach(h => osc('square', h * (1 + i * .19), t + d, k === 'odong' ? .15 : .34, .11, { lp: 2200 }))); }),
  klik: wrap(() => osc('square', 700, now(), .05, .1, { to: 1000 })), pilih: wrap(() => { const t = now(); osc('triangle', 587, t, .1, .25); osc('triangle', 880, t + .07, .16, .25); }), tik: wrap(() => osc('square', 1200, now(), .04, .12)),
  jamu: wrap(() => { const t = now(); noise(t, .8, .3, 500, 'bandpass', 2, { to: 3200 }); osc('sawtooth', 90, t, .6, .16, { to: 320, lp: 900 }); }),
  dapat: wrap(() => { const t = now();[659, 784, 988, 1319].forEach((q, i) => osc('triangle', q, t + i * .06, .22, .24)); }),
  menang: wrap(() => { const t = now();[[0, 67], [.12, 67], [.24, 67], [.36, 72], [.6, 71], [.72, 72], [.84, 76]].forEach(([d, n]) => { osc('sawtooth', f(n), t + d, d > .8 ? .8 : .16, .15, { lp: 2600 }); osc('square', f(n - 12), t + d, d > .8 ? .8 : .16, .09, { lp: 1600 }); }); }),
  kalah: wrap(() => { const t = now();[[0, 64], [.22, 63], [.44, 62], [.66, 57]].forEach(([d, n]) => osc('sawtooth', f(n - 5), t + d, d > .6 ? .9 : .2, .2, { lp: 1200, vib: d > .6 ? .04 : 0 })); }),
  kukuruyuk: wrap((p = 1, v = 1) => { const t = now();[[0, .13, 620, 700], [.17, .13, 700, 760], [.33, .2, 760, 1050], [.55, .75, 1100, 480]].forEach(([d, l, a, b]) => { osc('sawtooth', a * p, t + d, l, .22 * v, { to: b * p, lp: 2600, q: 4, a: .02, vib: .03, vf: 26 }); osc('square', a * p * 1.5, t + d, l, .05 * v, { to: b * p * 1.5, lp: 3000 }); }); }),
  kentong: wrap(() => { const t = now();[0, .13, .26, .5, .63].forEach(d => { osc('triangle', 330, t + d, .12, .5, { to: 280 }); noise(t + d, .03, .2, 1500); }); }), alarm: wrap(() => { const t = now(); for (let i = 0; i < 8; i++) osc('square', i % 2 ? 1500 : 1900, t + i * .05, .05, .09); }), petok: wrap(() => { const t = now(); for (let i = 0; i < 3; i++) osc('sawtooth', 520 + i * 60, t + i * .09, .07, .12, { to: 380, lp: 2200, q: 5 }); }), peluit: wrap(() => { const t = now(); osc('sine', 2500, t, .3, .2, { vib: .05, vf: 32 }); }),
  kombo: wrap(n => { const t = now(), q = f(69 + [0, 2, 4, 7, 9][n % 5] + 12 * Math.min(2, Math.floor(n / 5))); osc('square', q, t, .07, .09, { lp: 3200 }); osc('triangle', q * 2, t + .02, .12, .12); }), bank: wrap(b => { const t = now(); [0, 4, 7, 12, 16].slice(0, 2 + Math.min(3, b)).forEach((n, i) => osc('triangle', f(72 + n), t + i * .055, .2, .22)); }), putus: wrap(() => osc('sawtooth', 300, now(), .35, .16, { to: 70, lp: 1200 })),
  ledak: wrap(() => { const t = now(); noise(t, 1.1, 1, 700, 'lowpass', 1, { to: 60 }); osc('sine', 130, t, .7, .8, { to: 28 }); }),
  suara: wrap((pitch, ch) => { const t = now(), v = 'aiueo'.indexOf(ch), F = [[800, 1200], [320, 2300], [350, 800], [480, 1900], [480, 900]][v < 0 ? 0 : v], p = pitch * R.range(.92, 1.14); for (const [i, q] of F.entries()) osc('sawtooth', p, t, .085, i ? .16 : .3, { lp: q, ft: 'bandpass', q: 7, to: p * R.range(.88, 1.1) }); }),
};
