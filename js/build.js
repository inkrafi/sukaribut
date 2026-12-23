// Isi kota: rumah, ruko, pasar, pabrik, menara, pantai, sawah, pohon, papan nama.
import * as THREE from 'three';
import { rng, clamp, lerp, TAU, dist2 } from './util.js';
import { Geo, mats } from './geo.js';
import { EDGES, road, terrain, solid, solids, toWorld, inRiver, riverX, WATER, NODES } from './map.js';

const CH = 104;
export const L = { // titik penting untuk misi
  tarjo: [-238, -34], ronda: [-190, -30], rini: [-262, 62], gilang: [-196, 82], balai: [-88, 0], pasar: [88, 92], terminal: [88, 0], monumen: [0, 0],
  sekolah: [-88, -88], futsal: [88, -88], menara: [292, -98], pabrik: [292, 8], gudang: [292, 100], kandang: [0, -278], dermaga: [0, 262], suar: [246, 262], bengkel: [-88, 122], warkop: [20, 62], sawah: [-104, -290],
};
export const lamps = [], spots = { propSites: [], coins: [], npcs: [] };
export const animated = {};

// ---------- atlas papan nama ----------
const AW = 2048, AH = 2048;
class Signs {
  constructor() { this.cv = document.createElement('canvas'); this.cv.width = AW; this.cv.height = AH; this.x = this.cv.getContext('2d'); this.cx = 0; this.cy = 0; this.rh = 0; this.p = []; this.n = []; this.uv = []; this.i = []; this.map = new Map(); }
  cell(text, w, h, st) {
    const id = text + w + h + JSON.stringify(st); if (this.map.has(id)) return this.map.get(id);
    const ph = st.res || 80, pw = Math.min(1000, Math.round(ph * w / h)); if (this.cx + pw + 4 > AW) { this.cx = 0; this.cy += this.rh + 4; this.rh = 0; }
    const X = this.cx, Y = this.cy, c = this.x; this.cx += pw + 4; this.rh = Math.max(this.rh, ph);
    c.save(); c.translate(X, Y); c.beginPath(); c.rect(0, 0, pw, ph); c.clip();
    c.fillStyle = st.bg || '#fff'; c.fillRect(0, 0, pw, ph);
    if (st.kain) { // gaya spanduk pecel lele
      c.fillStyle = '#fffdf2'; c.fillRect(0, 0, pw, ph); c.fillStyle = '#19b36b'; c.fillRect(0, 0, pw, ph * .1); c.fillStyle = '#ff3d8b'; c.fillRect(0, ph * .9, pw, ph * .1);
    }
    if (st.stripe) { c.fillStyle = st.stripe; c.fillRect(0, ph * .8, pw, ph * .2); }
    const lines = text.split('\n'), fh = ph * (st.kain ? .74 : .82) / lines.length; c.textAlign = 'center'; c.textBaseline = 'middle';
    lines.forEach((l, k) => {
      let fs = fh * (k ? st.sub || .8 : .84); const f = st.font || 'Chango'; c.font = `${fs}px ${f}, sans-serif`; const mw = c.measureText(l).width; if (mw > pw * .92) { fs *= pw * .92 / mw; c.font = `${fs}px ${f}, sans-serif`; }
      const ty = ph * (st.kain ? .13 : .09) + fh * (k + .5) + fs * .04;
      if (st.line) { c.lineJoin = 'round'; c.lineWidth = fs * .2; c.strokeStyle = st.line; c.strokeText(l, pw / 2, ty); }
      if (st.kain) { const g = c.createLinearGradient(0, ty - fs / 2, 0, ty + fs / 2); g.addColorStop(0, st.k1 || '#ff2f7d'); g.addColorStop(1, st.k2 || '#ff9d1e'); c.fillStyle = g; } else c.fillStyle = (st.fgs && st.fgs[k]) || st.fg || '#222';
      c.fillText(l, pw / 2, ty);
    });
    c.restore(); const r = [X / AW, 1 - (Y + ph) / AH, (X + pw) / AW, 1 - Y / AH]; this.map.set(id, r); return r;
  }
  // pasang di kerangka lokal geo g, pusat (x,y,z), menghadap ry
  put(g, text, x, y, z, w, h, st = {}, ry = 0, rx = 0) {
    const r = this.cell(text, w, h, st); g.push(x, y, z, ry, rx); const b = this.p.length / 3, v = new THREE.Vector3(), n = new THREE.Vector3(0, 0, 1).transformDirection(g.mat);
    [[-w / 2, -h / 2, r[0], r[1]], [w / 2, -h / 2, r[2], r[1]], [w / 2, h / 2, r[2], r[3]], [-w / 2, h / 2, r[0], r[3]]].forEach(q => { v.set(q[0], q[1], 0).applyMatrix4(g.mat); this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z); this.uv.push(q[2], q[3]); });
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3); g.pop();
  }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setIndex(this.i);
    const t = new THREE.CanvasTexture(this.cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    this.mat = new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .12 }); return new THREE.Mesh(g, this.mat);
  }
}
export let signs;

// ---------- potongan kota ----------
const chunks = new Map();
function chunk(x, z) { const k = Math.floor(x / CH) + ',' + Math.floor(z / CH); let c = chunks.get(k); if (!c) { c = { g: new Geo(), gl: new Geo({ outline: false }) }; chunks.set(k, c); } return c; }
let g, gl, F; // geo aktif & kerangka lokal
function begin(x, y, z, ry = 0) { const c = chunk(x, z); g = c.g; gl = c.gl; g.push(x, y, z, ry); gl.push(x, y, z, ry); F = { x, y, z, c: Math.cos(ry), s: Math.sin(ry), ry }; }
function end() { g.pop(); gl.pop(); }
const W = (u, v) => toWorld(F, u, v);
function sol(u, v, w, d, y0, y1, ry = 0, ex) { const [x, z] = W(u, v); return solid(x, z, w, d, F.ry + ry, F.y + y0, F.y + y1, ex); }
const prop = (t, u, v, ry = 0) => { const [x, z] = W(u, v); spots.propSites.push({ t, x, z, ry: F.ry + ry }); };

// ---------- detail ----------
const GLASS = ['#7fc4d8', '#6fb3cf', '#86cfd9', '#79bcd6', '#90d6de'];
function win(r, x, y, z, w, h, ry = 0, frame = '#fff7e6') {
  g.push(x, y, z, ry); gl.push(x, y, z, ry);
  g.noOl(() => { g.box(0, 0, .02, w + .22, h + .22, .1, frame); g.box(0, -h / 2 - .14, .12, w + .4, .1, .26, frame); });
  gl.box(0, 0, .05, w, h, .1, r.pick(GLASS)); g.noOl(() => { g.box(0, 0, .11, .07, h, .04, frame); g.box(0, h * .15, .11, w, .06, .04, frame); });
  g.pop(); gl.pop();
}
function door(x, z, w, h, c, ry = 0) { g.push(x, 0, z, ry); g.noOl(() => { g.slab(0, 0, .03, w + .24, h + .12, .12, '#fff4dd'); g.slab(0, 0, .07, w, h, .12, c); g.box(w * .36, h * .48, .15, .09, .09, .08, '#ffcf4a'); g.box(0, h * .72, .14, w * .66, h * .2, .03, '#ffffff55'.slice(0, 7)); }); g.pop(); }
function awning(x, y, z, w, d, c1, c2, n = 0) { n ||= Math.round(w / .7); g.noOl(() => { for (let k = 0; k < n; k++) { const x0 = x - w / 2 + w * k / n, x1 = x0 + w / n, c = k % 2 ? c1 : c2; g.quad([x0, y - .5, z + d], [x1, y - .5, z + d], [x1, y, z], [x0, y, z], c); g.quad([x1, y - .5, z + d], [x0, y - .5, z + d], [x0, y, z], [x1, y, z], c); g.quad([x0, y - .8, z + d], [x1, y - .8, z + d], [x1, y - .5, z + d], [x0, y - .5, z + d], c); } }); }
function toren(x, y, z) { for (const [a, b] of [[-.5, -.5], [.5, -.5], [-.5, .5], [.5, .5]]) g.box(x + a, y + .45, z + b, .1, .9, .1, '#6b6472'); g.slab(x, y + .85, z, 1.3, .1, 1.3, '#8c8494'); g.cyl(x, y + 1.6, z, .62, .62, 1.3, '#ff7a2b', 12); g.cone(x, y + 2.4, z, .6, .35, '#e8641b', 12); g.noOl(() => { for (const h of [1.25, 1.6, 1.95]) g.cyl(x, y + h, z, .65, .65, .07, '#ff9a55', 12); }); }
function ac(x, y, z, ry = 0) { g.push(x, y, z, ry); g.box(0, 0, .25, 1, .66, .5, '#e9ecec'); g.noOl(() => g.cyl(-.15, 0, .51, .24, .24, .04, '#5d6670', 10, Math.PI / 2)); g.pop(); }
function pot(x, z, c = '#d2603a', y = 0) { g.cyl(x, y + .22, z, .3, .2, .44, c, 8); g.ico(x, y + .72, z, .42, .5, .42, '#3fa34d', 1, '#8ed36b'); }
function fence(x0, z0, x1, z1, c, c2, h = 1) { const l = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; g.slab(mx, 0, mz, l, h * .62, .2, c, a, c2 || c); g.slab(mx, h * .6, mz, l + .06, .1, .32, '#fff4dd', a); const n = Math.max(1, Math.round(l / 1.6)); for (let k = 0; k <= n; k++) { const t = k / n; g.slab(lerp(x0, x1, t), 0, lerp(z0, z1, t), .3, h, .3, c2 || c); } sol(mx, mz, l, .3, 0, h, a); }

// ---------- pepohonan ----------
function frond(len, drop, w, c1, c2) { const n = 4; let px = 0, py = 0; for (let k = 0; k < n; k++) { const t = (k + 1) / n, x = len * t, y = Math.sin(t * 2.3) * drop * .5 - t * t * drop, w0 = w * Math.sin(Math.PI * (k / n * .85 + .15)), w1 = k === n - 1 ? .02 : w * Math.sin(Math.PI * (t * .85 + .15)); for (const s of [1, -1]) { const A = [px, py, 0], Bb = [x, y, 0], D = [x, y - w1 * .45, s * w1], E = [px, py - w0 * .45, s * w0]; s > 0 ? g.quad(E, D, Bb, A, c1, c2) : g.quad(A, Bb, D, E, c1, c2); s > 0 ? g.quad(A, Bb, D, E, c2) : g.quad(E, D, Bb, A, c2); } px = x; py = y; } }
export const tree = {
  kelapa(r) { const h = r.range(6, 9), lean = r.range(.4, 1.5), a = r() * TAU; g.push(0, 0, 0, a); let p = [0, 0, 0]; for (let k = 1; k <= 5; k++) { const t = k / 5, q = [lean * t * t, h * t, 0]; g.rod(p, q, .26 - .02 * k, k % 2 ? '#a9825b' : '#8f6b49', 7); p = q; } g.push(...p); for (let k = 0; k < 9; k++) { g.push(0, 0, 0, k / 9 * TAU + r() * .3); g.noOl(() => frond(r.range(2.7, 3.5), r.range(1.5, 2.3), .62, '#3f9e3f', '#7fd04c')); g.pop(); } for (let k = 0; k < 4; k++) g.ico(Math.cos(k * 1.6) * .35, -.3, Math.sin(k * 1.6) * .35, .24, .27, .24, '#8a5a2e', 0); g.pop(); g.pop(); sol(0, 0, .6, .6, 0, h); },
  mangga(r) { const h = r.range(2, 3), s = r.range(1.5, 2.3); g.rod([0, 0, 0], [0, h, 0], .3, '#8a6246', 7, .22); g.rod([0, h * .7, 0], [s * .5, h + .6, .2], .15, '#8a6246', 5); const c = r.pick([['#3c9444', '#8fd158'], ['#2f8a55', '#6fcb6a'], ['#5a9c35', '#b7dc50']]); g.ico(0, h + s * .62, 0, s, s * .82, s, c[0], 1, c[1]); g.ico(s * .62, h + s * .3, s * .2, s * .62, s * .52, s * .62, c[0], 1, c[1]); g.ico(-s * .55, h + s * .38, -s * .3, s * .66, s * .56, s * .66, c[0], 1, c[1]); g.noOl(() => { for (let k = 0; k < 5; k++) { const a = r() * TAU; g.ico(Math.cos(a) * s * .82, h + s * r.range(.15, .6), Math.sin(a) * s * .82, .16, .2, .16, r.pick(['#ffb52e', '#ff7f3a', '#e6d63a']), 0); } }); sol(0, 0, .7, .7, 0, h + 1); },
  pisang(r) { const n = r.int(2, 3); for (let q = 0; q < n; q++) { const x = r.range(-.8, .8), z = r.range(-.8, .8), h = r.range(1.6, 2.6); g.cyl(x, h / 2, z, .16, .24, h, '#b5b75a', 7); g.push(x, h, z); for (let k = 0; k < 6; k++) { g.push(0, 0, 0, k / 6 * TAU + q, 0, .5); frond(2, 1.5, .42, '#4fae3e', '#a4dc55'); g.pop(); } g.pop(); } sol(0, 0, .8, .8, 0, 1.6); },
  bambu(r) { for (let k = 0; k < 9; k++) { const a = r() * TAU, d = r() * .9, h = r.range(5, 8), lx = Math.cos(a) * d, lz = Math.sin(a) * d; g.noOl(() => g.rod([lx, 0, lz], [lx * 2.6, h, lz * 2.6], .1, k % 2 ? '#a9bf4a' : '#8aa83c', 5)); g.noOl(() => g.ico(lx * 2.7, h, lz * 2.7, .9, .7, .9, '#5da83c', 0, '#b5da5a')); } sol(0, 0, 1.8, 1.8, 0, 5); },
  semak(r) { const s = r.range(.6, 1.1), c = r.pick([['#3fa34d', '#90d65f'], ['#4b9d3b', '#b4dc58'], ['#c23d7a', '#ff86b4']]); g.ico(0, s * .5, 0, s, s * .72, s, c[0], 1, c[1]); g.ico(s * .8, s * .35, .2, s * .6, s * .5, s * .6, c[0], 1, c[1]); },
  beringin(r) { for (let k = 0; k < 7; k++) { const a = k / 7 * TAU; g.rod([Math.cos(a) * 1.4, 0, Math.sin(a) * 1.4], [Math.cos(a) * .4, 4.6, Math.sin(a) * .4], .42, k % 2 ? '#8b6a4f' : '#77593f', 6, .5); } const c = ['#2f8445', '#7cc653']; for (const [x, y, z, s] of [[0, 7.4, 0, 4], [3.4, 6.2, 1, 2.8], [-3.2, 6.3, 1.4, 2.9], [.6, 6, -3.4, 2.8], [-.4, 6, 3.4, 2.6]]) g.ico(x, y, z, s, s * .72, s, c[0], 1, c[1]); g.noOl(() => { for (let k = 0; k < 14; k++) { const a = r() * TAU, d = r.range(2, 4.6); g.box(Math.cos(a) * d, 4 - .2, Math.sin(a) * d, .06, r.range(1.6, 3), .06, '#6d8b46'); } }); sol(0, 0, 3, 3, 0, 6); },
};
function plant(t, x, z, r) { const y = terrain(x, z); begin(x, y - .05, z, 0); tree[t](r); end(); }

// ---------- bangunan ----------
const WALL = ['#ffd9b0', '#bfe6d8', '#ffc3c9', '#cfe3a8', '#f9e3a2', '#c9d3f2', '#ffb48f', '#a7dbe0', '#f3c1e0'];
const ROOF = [['#d1573a', '#b0422e'], ['#b8503f', '#963b34'], ['#3f8d8a', '#2f6f73'], ['#5b6fae', '#47568f'], ['#c76a34', '#a35126']];
function rumah(r, w, d) {
  const c = r.pick(WALL), rf = r.pick(ROOF), two = r.chance(.3), H = two ? 5.8 : 3.1, trim = '#fff7e6', bw = w - 3.4, bd = d - 5.5, z0 = -1.7, fz = z0 + bd / 2, dc = r.pick(['#8c4a2c', '#2d7f86', '#b43f4a', '#5b4a9c']);
  g.slab(0, 0, z0, bw + .5, .3, bd + .5, '#b9ab9b'); g.ao = .16; g.slab(0, .2, z0, bw, H, bd, c); g.ao = 0; g.noOl(() => g.slab(0, .2, z0, bw + .1, .55, bd + .1, r.pick(['#8fa3a8', '#c98d6a', '#7f8fb5'])));
  if (r.chance(.62)) g.hip(0, H + .2, z0, bw, bd, 2.1, .7, rf[0], rf[1]); else g.gable(0, H + .2, z0, bw, bd, 2, .6, rf[0], c, 0, rf[1]);
  if (two) { g.slab(0, 3, fz + .7, bw * .7, .2, 1.6, trim); g.noOl(() => { for (let k = -4; k <= 4; k++) g.box(k * bw * .08, 3.6, fz + 1.4, .08, .8, .08, trim); }); g.box(0, 4.05, fz + 1.4, bw * .7, .1, .14, dc); win(r, -bw * .28, 4.5, fz, 1.4, 1.3); win(r, bw * .28, 4.5, fz, 1.4, 1.3); }
  const s = r.chance(.5) ? 1 : -1; door(s * bw * .2, fz, 1.15, 2.2, dc); win(r, -s * bw * .24, 1.75, fz, 1.9, 1.35);
  win(r, bw / 2, 1.8, z0, 1.4, 1.2, Math.PI / 2); win(r, -bw / 2, 1.8, z0, 1.4, 1.2, -Math.PI / 2);
  if (!two) { g.push(s * bw * .2, 2.6, fz + 1.1); g.gable(0, 0, 0, 3, 2.2, .9, .2, rf[0], c, 0, rf[1]); g.pop(); for (const q of [-1.3, 1.3]) { g.cyl(s * bw * .2 + q, 1.35, fz + 1.9, .13, .17, 2.6, trim, 8); } }
  if (r.chance(.6)) toren(-s * bw * .3, H + .9, z0 - bd * .32);
  if (r.chance(.5)) g.noOl(() => { g.box(s * bw * .35, H + 2.8, z0, .07, 3, .07, '#6b6472'); for (const q of [0, .4, .8]) g.box(s * bw * .35, H + 3.5 + q, z0, 1.5 - q, .05, .05, '#6b6472'); });
  const fc = r.pick(['#e88f6a', '#7fb8a8', '#e6c25e', '#a7a0c9', '#d77f8e']), f = d / 2 - .35; fence(-w / 2 + .4, f, s * bw * .2 - 1.8, f, fc); fence(s * bw * .2 + 1.8, f, w / 2 - .4, f, fc); fence(-w / 2 + .4, f, -w / 2 + .4, -d / 2 + 1, fc, null, 1.3); 
  pot(-s * bw * .24 - 1.4, fz + .8, r.pick(['#d2603a', '#3b8ea5', '#e3b23c'])); pot(-s * bw * .24 + 1.4, fz + .8);
  if (r.chance(.45)) { begin2(-s * (w / 2 - 1.6), d / 2 - 2.4, () => tree[r.pick(['mangga', 'pisang', 'semak'])](r)); }
  if (r.chance(.3)) prop('jemuran', -s * bw * .3, fz + 2.2); if (r.chance(.4)) prop('galon', s * bw * .2 + 1.1, fz + .7);
  sol(0, z0, bw, bd, 0, H + 1.2);
}
function begin2(u, v, fn) { const [x, z] = W(u, v), o = F; const y = F.y; end(); begin(x, y, z, o.ry); fn(); end(); begin(o.x, o.y, o.z, o.ry); }
const TOKO = ['WARTEG BAHAGIA', 'KONTER PULSA\nSINYAL KUAT-KUATAN', 'BENGKEL\nPASTI BALIK LAGI', 'FOTOKOPI BURAM', 'SALON CANTIK\nSEMENTARA', 'APOTEK\nMASUK ANGIN', 'DUKUN WIFI\nsinyal lancar 3 hari', 'GYM NIAT DOANG', 'OPTIK SAMAR', 'BAKSO SEBESAR\nBOLA BASKET', 'LAUNDRY\nHILANG SEBELAH', 'KURSUS NYETIR\nNYARIS', 'BIRO JODOH &\nTAMBAL BAN', 'KOPI ANTI TIDUR', 'TOKO KADO MANTAN', 'KREDIT PANCI ABADI', 'TOKO BANGUNAN\nRUNTUH JAYA', 'AYAM GEPREK GEMPAR', 'PIJAT KAGET', 'WARUNG SERBA\nAGAK ADA', 'PANGKAS RAMBUT\nTERLANJUR', 'ES TEH JUMBO\nSEKALI', 'RENTAL PS\nLUPA PULANG', 'NOTARIS KILAT', 'PERCETAKAN\nTYPOO'];
let tokoI = 0; const SGN = [{ bg: '#e4402c', fg: '#fff', line: '#7c1420' }, { bg: '#1f9d8a', fg: '#fff6d8', line: '#0c4a48' }, { bg: '#ffcf3a', fg: '#c2235c', line: '#fff' }, { bg: '#3c57b8', fg: '#fff', line: '#1a2763' }, { bg: '#fff', fg: '#e4402c', stripe: '#e4402c' }, { kain: 1 }, { kain: 1, k1: '#0d9b57', k2: '#2a7de0' }, { bg: '#e94f8a', fg: '#fff', line: '#7d1846' }, { bg: '#fff', fg: '#20704d', stripe: '#ffb52e' }];
function ruko(r, w, d) {
  const fl = r.int(2, 3), H = 3.7 + (fl - 1) * 3, n = Math.max(1, Math.round(w / 6.4)), uw = w / n, bd = d - 1.2, z0 = -.6, fz = z0 + bd / 2;
  for (let k = 0; k < n; k++) {
    const x = -w / 2 + uw * (k + .5), c = r.pick(WALL), a = r.pick([['#ff6b57', '#fff4dd'], ['#1fa38f', '#fff4dd'], ['#ffb52e', '#e4402c'], ['#4a6bd1', '#fff4dd'], ['#ff5d8f', '#fff4dd']]), h = H + (k % 2 ? .5 : 0);
    g.ao = .14; g.slab(x, 0, z0, uw - .06, h, bd, c); g.ao = 0; g.slab(x, h, z0, uw + .1, .35, bd + .3, '#fff4dd'); g.slab(x, h + .3, fz - .1, uw * .7, .7, .3, c); g.slab(x, h + .95, fz - .1, uw * .74, .14, .4, a[0]);
    g.noOl(() => { g.slab(x, 0, fz + .02, uw * .8, 2.7, .12, '#59606e'); const open = r.chance(.6), sc = r.pick(['#8ea6b4', '#b9c3c9', '#7fa99b']); if (!open) for (let q = 0; q < 9; q++) g.box(x, .16 + q * .29, fz + .1, uw * .76, .24, .08, q % 2 ? sc : '#dfe5e6'); else { g.slab(x, 0, fz + .06, uw * .74, 2.5, .08, '#f7d794'); g.slab(x - uw * .2, 0, fz + .2, uw * .3, .95, .5, '#a5673f'); g.slab(x - uw * .2, .95, fz + .2, uw * .34, .08, .6, '#ffe9bd'); for (let q = 0; q < 4; q++) g.slab(x - uw * .32 + q * .42, 1.03, fz + .2, .26, .34, .26, r.pick(['#e4402c', '#1fa38f', '#ffcf3a', '#ff5d8f'])); g.slab(x + uw * .2, .6, fz + .1, uw * .26, 1.6, .06, '#c98d5a'); for (let q = 0; q < 6; q++) g.slab(x + uw * (.11 + (q % 3) * .09), .85 + Math.floor(q / 3) * .7, fz + .18, .3, .4, .16, r.pick(['#4a6bd1', '#ff7a2b', '#7fc043', '#fff'])); } });
    awning(x, 3.35, fz, uw * .92, 1.5, a[0], a[1]); const st = SGN[(tokoI * 5 + k) % SGN.length]; g.box(x, 3.95, fz + .12, uw * .9, 1.02, .2, '#4b3a52'); signs.put(g, TOKO[tokoI++ % TOKO.length], x, 3.95, fz + .24, uw * .86, .92, st);
    for (let q = 1; q < fl; q++) { const y = 3.7 + (q - .45) * 3 + .45; win(r, x - uw * .2, y, fz, uw * .26, 1.4); win(r, x + uw * .2, y, fz, uw * .26, 1.4); if (r.chance(.6)) ac(x + (r.chance(.5) ? .1 : uw * .42) - .1, y - 1.15, fz); }
    if (r.chance(.5)) toren(x, h + .35, z0 - bd * .25); if (r.chance(.4)) g.noOl(() => { g.box(x + uw * .3, h + 1.6, z0, .07, 2.6, .07, '#6b6472'); g.dome(x + uw * .3, h + 1.4, z0 + .3, .6, .25, .6, '#e6e1da', 10, 4, 1.1); });
  }
  sol(0, z0, w, bd, 0, H + .4);
}
function rusun(r, w, d) {
  const fl = r.int(4, 5), H = fl * 3 + .6, c = r.pick(['#f6c98f', '#9fd2c9', '#f3a7a0', '#b6c4ea']), c2 = r.pick(['#e4705a', '#2f8f8c', '#c9528a']), bd = d - 3, z0 = -1; g.ao = .12; g.slab(0, 0, z0, w - .5, H, bd, c); g.ao = 0; g.slab(0, H, z0, w - .1, .4, bd + .4, '#fff4dd'); toren(-w * .25, H + .4, z0); toren(w * .2, H + .4, z0 - 2);
  const fz = z0 + bd / 2, n = Math.round(w / 3.6); g.slab(0, 0, fz + .1, w - .5, .7, .2, c2);
  for (let f = 0; f < fl; f++) for (let k = 0; k < n; k++) { const x = -w / 2 + w * (k + .5) / n, y = f * 3 + 1.9; if (f === 0 && k === (n >> 1)) { door(x, fz, 1.6, 2.4, c2); continue; } win(r, x, y, fz, 1.5, 1.4); if (f) { g.slab(x, y - 1.25, fz + .5, 2.2, .14, 1, '#fff4dd'); g.noOl(() => { g.box(x, y - .55, fz + .96, 2.2, .1, .1, c2); for (let q = -2; q <= 2; q++) g.box(x + q * .5, y - .85, fz + .96, .06, .6, .06, c2); if (r.chance(.6)) for (let q = 0; q < 3; q++) g.box(x - .7 + q * .7, y - .8, fz + 1.04, .5, .65, .04, r.pick(['#ff5d8f', '#4a6bd1', '#fff', '#ffcf3a', '#1fa38f'])); }); } }
  sol(0, z0, w - .5, bd, 0, H + .4);
}
function gudang(r, w, d) {
  const H = r.range(5.5, 7), c = r.pick(['#8fb4bd', '#d98f5f', '#a9b26c', '#b59bc9', '#c97a72']), bd = d - 2, z0 = -1, fz = z0 + bd / 2; g.ao = .15; g.slab(0, 0, z0, w - 1, H, bd, c); g.ao = 0;
  g.noOl(() => { for (let k = -Math.floor(w / 2.4); k <= w / 2.4; k++) { g.slab(k * 1.1, 0, fz + .03, .18, H, .1, '#ffffff'); } }); const n = Math.max(2, Math.round((w - 1) / 6)), sw = (w - 1) / n;
  for (let k = 0; k < n; k++) { const x = -(w - 1) / 2 + sw * (k + .5); g.push(x, H, z0, Math.PI / 2); g.side([[-sw / 2, 0], [sw / 2, 0], [-sw / 2, 2.1]], bd, 0, k % 2 ? '#e3ded4' : '#cfc9bf'); g.pop(); }
  g.noOl(() => { g.slab(-w * .18, 0, fz + .1, 5, 4.2, .14, '#fff4dd'); for (let q = 0; q < 10; q++) g.box(-w * .18, .22 + q * .4, fz + .2, 4.6, .34, .1, q % 2 ? '#5d7f8a' : '#6f95a1'); }); door(w * .26, fz, 1.2, 2.2, '#c2433a'); win(r, w * .26, 4, fz, 2, 1);
  signs.put(g, r.pick(['GUDANG GALAU', 'PT MAJU MUNDUR\nJAYA ABADI', 'CV TIBA-TIBA\nBANGKRUT', 'EKSPEDISI\nNYASAR LAGI', 'PABRIK KARET\nJAM TANGAN KARET']), w * .1, H - 1, fz + .12, 6, 1.3, r.pick(SGN)); sol(0, z0, w - 1, bd, 0, H + 1); prop('peti', w * .1, fz + 1.6); prop('peti', w * .1 + 1.2, fz + 1.4, .4); prop('tong', w * .38, fz + 1.2);
}
function gubuk(r, w, d) {
  const c = r.pick(['#d9a866', '#c98e55', '#e2be7e']), rf = r.pick([['#a8683c', '#8a5230'], ['#c9a55a', '#a88544']]), bw = Math.min(7, w - 2), bd = 6; for (const a of [-1, 0, 1]) for (const b of [-1, 1]) g.slab(a * (bw / 2 - .3), 0, b * (bd / 2 - .3), .28, .8, .28, '#7a5638');
  g.slab(0, .7, 0, bw + .6, .2, bd + 1.6, '#a5733f'); g.slab(0, .9, -.3, bw, 2.5, bd - .8, c); g.noOl(() => { for (let k = 0; k < 6; k++) g.box(0, 1.15 + k * .4, -.3, bw + .06, .06, bd - .74, '#a5733f'); }); g.gable(0, 3.3, -.1, bd + .4, bw, 2.2, .7, rf[0], c, Math.PI / 2, rf[1]); door(0, bd / 2 - .72, 1.1, 2, '#6b4429', 0); g.push(0, .9, 0); g.pop(); win(r, -bw * .3, 2.2, bd / 2 - .7, 1, .9, 0, '#6b4429'); win(r, bw * .3, 2.2, bd / 2 - .7, 1, .9, 0, '#6b4429'); for (let k = 0; k < 2; k++) g.slab(0, 0 + k * .3, bd / 2 + 1.5 - k * .4, 1.6, .35, .5, '#8d6743'); sol(0, 0, bw + .4, bd + .8, 0, 4.4); if (r.chance(.5)) prop('kerupuk', bw / 2 + 1, bd / 2);
}
function tenda(r, w, d) { // warung tenda spanduk
  const cs = r.pick([['#1fa38f', '#fff4dd'], ['#ff5d8f', '#fff4dd'], ['#4a6bd1', '#ffcf3a'], ['#ff7a2b', '#fff4dd']]), bw = Math.min(8, w - 1), h = 2.7; for (const a of [-1, 1]) for (const b of [-1, 1]) g.cyl(a * bw / 2, h / 2, b * 2, .07, .07, h, '#d8d2c8', 6);
  const n = 8; g.noOl(() => { for (let k = 0; k < n; k++) { const x0 = -bw / 2 - .3 + (bw + .6) * k / n, x1 = x0 + (bw + .6) / n, c = cs[k % 2]; for (const s of [-1, 1]) { const a = [x0, h - .2, s * 2.5], b = [x1, h - .2, s * 2.5], e = [x1, h + .9, 0], f = [x0, h + .9, 0]; s > 0 ? (g.quad(a, b, e, f, c), g.quad(b, a, f, e, c)) : (g.quad(b, a, f, e, c), g.quad(a, b, e, f, c)); } } });
  signs.put(g, r.pick(['PECEL LELE\nMAS BOY', 'SEAFOOD\nIKAN KABUR', 'NASI GORENG\nGILA BENERAN', 'SATE MANTAP\nTUSUKNYA AWET', 'SOTO KESIANGAN', 'KELAPA MUDA\nJIWA TUA']), 0, 1.5, 2.12, bw, 1.7, r.pick([{ kain: 1 }, { kain: 1, k1: '#1b8f4b', k2: '#2a7de0' }, { kain: 1, k1: '#e0247a', k2: '#7a2ad0' }])); g.slab(0, 0, -.4, bw * .7, .85, 1, '#a5673f'); g.slab(0, .85, -.4, bw * .74, .08, 1.1, '#ffe9bd'); g.noOl(() => { for (let k = 0; k < 5; k++) g.slab(-bw * .3 + k * bw * .15, .93, -.4, .4, .35, .4, r.pick(['#e4402c', '#ffcf3a', '#7fc043', '#fff'])); }); sol(0, -.2, bw, 4.2, 0, 2.7); prop('bangku', -bw * .35, 3.2); prop('bangku', 0, 3.4); prop('bangku', bw * .35, 3.2);
}

// ---------- landmark ----------
function kerupukBesar(x, y, z, R0, c = '#fff2d6') { // kerupuk uyel raksasa
  for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; g.tor(x + Math.cos(a) * R0 * .5, y + Math.sin(a) * R0 * .5, z, R0 * .42, R0 * .13, k % 2 ? c : '#ffe3b5', 0, 0, a, 12, 6); } g.tor(x, y, z, R0 * .28, R0 * .13, c, 0, 0, 0, 12, 6); g.tor(x, y, z, R0 * .86, R0 * .13, '#ffe9c4', 0, 0, 0, 20, 6);
}
function alunAlun(r) {
  begin(0, 0, 0); g.slab(0, 0, 0, 74, .16, 74, '#8fc95a'); g.noOl(() => { g.slab(0, .1, 0, 7, .1, 74, '#e7d6b5'); g.slab(0, .1, 0, 74, .1, 7, '#e7d6b5'); g.cyl(0, .14, 0, 14, 14, .16, '#f0dfbd', 28); g.cyl(0, .17, 0, 11, 11, .16, '#e58f6a', 28); g.cyl(0, .2, 0, 10, 10, .16, '#f0dfbd', 28); });
  // gawang lomba makan kerupuk raksasa
  g.cyl(0, .5, 0, 6, 6.6, .9, '#d9cdb8', 20); g.cyl(0, 1.2, 0, 4.6, 5, .7, '#f3efe6', 20);
  for (const s of [-1, 1]) for (let k = 0; k < 6; k++) g.cyl(s * 5.4, 1 + 2 * k + 1, 0, .5, .5, 2, k % 2 ? '#fff' : '#e4402c', 10); g.box(0, 13.4, 0, 12.6, .9, .9, '#e4402c'); g.box(0, 14, 0, 9, .5, .7, '#fff'); g.noOl(() => g.cyl(0, 11.4, 0, .09, .09, 3.4, '#c9a66a', 6));
  kerupukBesar(0, 7, 0, 2.9); g.box(0, 1.9, 4.6, 4.6, 1.1, .3, '#4b3a52'); signs.put(g, 'MONUMEN KERUPUK\ndilarang menggigit', 0, 1.9, 4.77, 4.4, 1, { bg: '#fff4dd', fg: '#c2235c' }); sol(0, 0, 9, 9, 0, 1.5); sol(-5.4, 0, 1.1, 1.1, 0, 14); sol(5.4, 0, 1.1, 1.1, 0, 14);
  end(); for (const [x, z] of [[-24, -24], [24, 24]]) { begin(x, .1, z); g.cyl(0, .3, 0, 3.6, 3.8, .6, '#f3efe6', 16); tree.beringin(r); end(); }
  for (const [x, z] of [[24, -24], [-24, 24]]) { begin(x, .15, z); g.cyl(0, .35, 0, 5, 5.2, .7, '#f3efe6', 20); gl.cyl(0, .62, 0, 4.5, 4.5, .2, '#5fc7d8', 20); g.cyl(0, 1, 0, .5, .9, 1.4, '#ff9d2e', 10); g.dome(0, 1.6, 0, 1.4, .5, 1.4, '#ff9d2e', 12, 4, Math.PI); sol(0, 0, 8.4, 8.4, 0, .7); end(); }
  for (let k = 0; k < 16; k++) { const a = k / 16 * TAU + .2; plant(k % 2 ? 'semak' : 'kelapa', Math.cos(a) * 31, Math.sin(a) * 31, r); }
  begin(0, .1, 0); for (const [u, v, q] of [[-12, 6, 0], [12, 6, 0], [-12, -6, 0], [12, -6, 0], [6, 14, 1], [-6, 14, 1], [6, -14, 1], [-6, -14, 1]]) prop('bangkutaman', u, v, q ? 0 : Math.PI / 2); for (const [u, v] of [[-18, 4], [18, -4], [-15, 25], [-5, -24]]) prop('gerobak', u, v, u ? 1.57 : 0); for (const [u, v] of [[-9, 9], [9, 9], [-9, -9], [9, -9]]) prop('kerupuk', u, v); for (let k = -3; k <= 3; k++) { prop('umbul', k * 9 + 3, 35.4); prop('umbul', k * 9 + 3, -35.4); } end();
}
function joglo(x, z, w, d, ry, H = 3.4, c = '#a5673f') { begin(x, 0, z, ry); g.slab(0, 0, 0, w + 2, .5, d + 2, '#cfc3b4'); g.slab(0, .4, 0, w + 1.2, .3, d + 1.2, '#e58f6a'); for (let a = 0; a < 4; a++) for (let b = 0; b < 3; b++) if (a % 3 === 0 || b !== 1) { const px = -w / 2 + .6 + (w - 1.2) * a / 3, pz = -d / 2 + .6 + (d - 1.2) * b / 2; g.slab(px, .7, pz, .4, H - .7, .4, c); g.slab(px, .7, pz, .6, .4, .6, '#fff4dd'); sol(px, pz, .5, .5, 0, H); } g.frustum(0, H, 0, w / 2 + 2, d / 2 + 2, w / 4, d / 4, 1.6, '#c2593b'); g.frustum(0, H + 1.55, 0, w / 4 + .3, d / 4 + .3, w / 6, .3, 3, '#a8462f'); g.box(0, H + 4.6, 0, w / 3 + .8, .4, .5, '#7f3224'); sol(0, 0, w + 1.6, d + 1.6, -1, .7); return end; }
function landmarks(r) {
  alunAlun(r);
  // Balai RW
  joglo(-96, 0, 16, 12, Math.PI / 2); signs.put(g, 'BALAI RW 05\nrapat dulu, solusi kapan-kapan', 0, 3.2, 8.1, 7, 1.2, { bg: '#fff4dd', fg: '#1b7f6d' }); end();
  begin(-70, 0, 16, Math.PI / 2); prop('bangkutaman', 0, 2); prop('gerobak', 6, 3); prop('pot', -3, 4); end();
  // Pos ronda
  begin(...[L.ronda[0], 0, L.ronda[1]], 0); g.slab(0, 0, 0, 5, .7, 4, '#a5733f'); for (const a of [-1, 1]) for (const b of [-1, 1]) g.slab(a * 2.2, .7, b * 1.7, .22, 2.3, .22, '#8a5a35'); g.slab(0, .7, -1.7, 4.6, 1.1, .14, '#1fa38f'); g.slab(-2.2, .7, 0, .14, 1, 3.4, '#1fa38f'); g.hip(0, 3, 0, 4.6, 3.8, 1.5, .7, '#d1573a', '#b0422e', 4); g.box(0, 2.75, 2.1, 3.6, .7, .12, '#4b3a52'); signs.put(g, 'POS RONDA RT 05', 0, 2.75, 2.18, 3.4, .6, { kain: 1 }); g.cyl(1.7, 2, 2, .2, .2, 1, '#c9964f', 8); g.noOl(() => g.box(1.7, 2, 2.2, .06, .7, .04, '#3b2140')); sol(0, 0, 5, 4, 0, .7); sol(0, -1.7, 5, .3, 0, 2); prop('kerupuk', 3.4, 1.2); prop('bangku', -3.4, 1.4); end();
  // Pasar
  begin(...[L.pasar[0], 0, L.pasar[1]], 0); g.slab(0, 0, 0, 62, .12, 72, '#c7b89f'); for (const [cx, cz] of [[-15, -17], [15, -17], [-15, 17], [15, 17]]) { for (const a of [-1, 0, 1]) for (const b of [-1, 1]) { g.slab(cx + a * 10, 0, cz + b * 10, .5, 5, .5, '#2f8f8c'); sol(cx + a * 10, cz + b * 10, .5, .5, 0, 5); } g.gable(cx, 5, cz, 20, 21, 3, .8, cz > 0 ? '#e4705a' : '#f2a63b', '#fff4dd', 0, cz > 0 ? '#c9553f' : '#d88a26'); for (let k = 0; k < 4; k++) for (const s of [-1, 1]) { const u = cx + s * 5.5, v = cz - 7.5 + k * 5; g.slab(u, 0, v, 3, .8, 3.2, r.pick(['#a5673f', '#8d6743', '#b57d4b'])); g.noOl(() => { for (let q = 0; q < 6; q++) { const fx = u - .9 + (q % 3) * .9, fz = v - .7 + Math.floor(q / 3) * 1.4, c = r.pick(['#e4402c', '#ff9d2e', '#7fc043', '#ffcf3a', '#8a4fb0', '#f3efe6']); g.slab(fx, .8, fz, .8, .2, 1.1, '#d8a868'); for (let m = 0; m < 3; m++) g.ico(fx + (m - 1) * .22, 1.12, fz + (m % 2 - .5) * .4, .22, .2, .22, c, 0); } }); sol(u, v, 3, 3.2, 0, 1); } }
  g.slab(0, 0, 37.5, .1, .1, .1, '#fff'); for (const s of [-1, 1]) { g.slab(s * 6, 0, 35, 1.2, 6, 1.2, '#2f8f8c'); sol(s * 6, 35, 1.3, 1.3, 0, 6); } g.box(0, 6.6, 35, 14, 1.8, .8, '#e4402c'); signs.put(g, 'PASAR SUKARIBUT\nharga pas, timbangan kira-kira', 0, 6.6, 35.42, 13.4, 1.6, { bg: '#ffcf3a', fg: '#b01d4d', line: '#fff' }); signs.put(g, 'KELUAR PASAR\ndompet sudah tipis?', 0, 6.6, 34.58, 13.4, 1.6, { bg: '#1fa38f', fg: '#fff' }, Math.PI); for (let k = 0; k < 14; k++) prop(r.pick(['peti', 'peti', 'keranjang', 'galon', 'tong']), r.range(-28, 28), r.chance(.5) ? r.range(-3, 3) : r.range(29, 33)); for (const [u, v] of [[-29, -30], [29, 30], [0, 0], [-29, 8]]) prop('kerupuk', u, v); prop('gerobak', -6, 4); prop('gerobak', 8, -4, 1); end();
  // Terminal angkot
  begin(...[L.terminal[0], 0, L.terminal[1]], 0); g.slab(0, 0, 0, 66, .1, 66, '#8d8794'); g.noOl(() => { for (let k = -4; k <= 4; k++) g.slab(k * 6, .1, -14, .2, .03, 12, '#fff4d8'); }); for (const z of [-24, 14]) { for (let k = -3; k <= 3; k++) { g.cyl(k * 7, 2.4, z, .25, .3, 4.8, '#ff7a2b', 8); sol(k * 7, z, .6, .6, 0, 4.8); } g.push(0, 4.8, z); g.side([[-4.4, .9], [0, .1], [4.4, .9], [4.4, 1.2], [0, .45], [-4.4, 1.2]], 46, 0, '#fff4dd'); g.pop(); g.slab(0, 0, z, 42, .35, 2.6, '#cfc3b4'); sol(0, z, 42, 2.6, 0, .35); } g.box(0, 6.8, 14, 20, 1.6, .4, '#1f4e8c'); signs.put(g, 'TERMINAL ANGKOT SUKARIBUT\nberangkat kalau penuh. atau besok.', 0, 6.8, 14.22, 19.4, 1.4, { bg: '#2457a0', fg: '#fff', fgs: ['#ffd84a', '#fff'] }); for (let k = -2; k <= 2; k++) prop('bangkutaman', k * 8, 17); prop('kerupuk', 24, 16); prop('gerobak', -24, 20); end();
  // Sekolah
  begin(...[L.sekolah[0], 0, L.sekolah[1]], 0); g.slab(0, 0, 6, 56, .1, 44, '#c8a37a'); for (const [u, v, w, d, q] of [[0, -22, 50, 10, 0], [-24, 4, 34, 9, Math.PI / 2]]) { g.push(u, 0, v, q); gl.push(u, 0, v, q); g.slab(0, 0, 0, w, .4, d + 3, '#cfc3b4'); g.ao = .12; g.slab(0, .3, 0, w, 3.4, d, '#fff0c9'); g.ao = 0; g.noOl(() => g.slab(0, .3, 0, w + .1, 1, d + .1, '#c2433a')); g.hip(0, 3.7, 0, w, d + 2, 2.4, .6, '#c2433a', '#a03430', 4); for (let k = 0; k < Math.floor(w / 6); k++) { const x = -w / 2 + 3.4 + k * 6; k % 2 ? door(x, d / 2, 1.3, 2.4, '#2d7f86') : win(r, x, 2.2, d / 2, 3, 1.3); g.cyl(x + 3, 1.9, d / 2 + 1.7, .12, .12, 3.4, '#fff', 6); } g.pop(); gl.pop(); sol(u, v, w, d, 0, 5, q); } g.cyl(8, 5, 6, .08, .1, 10, '#f3efe6', 6); g.slab(8, 0, 6, 1.6, .5, 1.6, '#f3efe6'); g.noOl(() => { g.box(9.3, 9.4, 6, 2.5, .8, .06, '#e4402c'); g.box(9.3, 8.6, 6, 2.5, .8, .06, '#fff'); }); sol(8, 6, 1.6, 1.6, 0, .5); signs.put(g, 'SDN 05 SUKARIBUT\nmasuk jam 7 (kalau bangun)', 0, 3.3, -15.4, 9, 1.2, { bg: '#c2433a', fg: '#fff', fgs: ['#ffd84a', '#fff'] }); for (let k = 0; k < 4; k++) prop('pot', -4 + k * 4, -13); prop('kerupuk', 24, -12); prop('gerobak', 22, 24); prop('gerobak', 12, 25); end();
  // Lapangan futsal
  begin(...[L.futsal[0], 0, L.futsal[1]], 0); g.slab(-6, 0, -4, 46, .14, 28, '#2f9d6b'); g.noOl(() => { const l = (x, z, w, d) => g.slab(x, .14, z, w, .02, d, '#fff'); l(-6, -4, .2, 26); l(-28, -4, .2, 26); l(16, -4, .2, 26); l(-6, -17, 44, .2); l(-6, 9, 44, .2); g.tor(-6, .15, -4, 4, .12, '#fff', Math.PI / 2, 0, 0, 24, 4); }); for (const s of [-1, 1]) { const x = -6 + s * 22; g.cyl(x, 1.2, -7, .1, .1, 2.4, '#fff', 6); g.cyl(x, 1.2, -1, .1, .1, 2.4, '#fff', 6); g.box(x, 2.4, -4, .2, .2, 6.2, '#fff'); } for (let k = 0; k < 3; k++) { g.slab(-6, k * .6, 16 + k * 1.3, 34, .6, 1.4, ['#ff7a2b', '#ffcf3a', '#1fa38f'][k]); sol(-6, 16 + k * 1.3, 34, 1.4, 0, (k + 1) * .6); } prop('kerupuk', 22, 8); prop('kerupuk', 22, -14); prop('cone', -8, 2); prop('cone', -4, -8); end();
  menara(r); pabrik(r); kandang(r); pantai(r);
  // bengkel Bang Codet di blok barat daya
  begin(L.bengkel[0], 0, L.bengkel[1], 0); g.ao = .1; g.slab(0, 0, -3, 16, 4.6, 9, '#ffb48f'); g.ao = 0; g.noOl(() => { g.slab(-2, 0, 1.55, 9, 3.6, .1, '#3b3444'); g.slab(-2, 3.4, 1.7, 9.4, .4, .3, '#ffcf3a'); }); door(5.6, 1.5, 1.2, 2.3, '#2d7f86'); g.slab(0, 4.6, -3, 16.6, .4, 9.6, '#e4402c'); g.box(0, 5.9, 1.2, 13, 1.8, .3, '#4b3a52'); signs.put(g, 'BENGKEL BANG CODET\nmasuk mobil, keluar cerita', 0, 5.9, 1.38, 12.6, 1.6, { bg: '#ffcf3a', fg: '#c2235c', line: '#fff' }); for (let k = 0; k < 4; k++) g.tor(7.2, .25 + k * .36, 2.4, .5, .2, '#3b3444', Math.PI / 2, 0, 0, 12, 6); sol(0, -3, 16, 9, 0, 5); prop('tong', -7.4, 2.4); prop('kerupuk', 9.4, 2); end();
  // gapura
  for (const [x, z, ry, t] of [[-150, -52.5, Math.PI / 2 + .1, 'GRIYA RIBUT PERMAI\ntenang itu mitos']]) { const y = 0; begin(x, y, z, ry); for (const s of [-1, 1]) { g.slab(s * 7.6, 0, 0, 1.8, 6, 1.8, '#e4402c'); g.slab(s * 7.6, 0, 0, 2.3, .8, 2.3, '#fff4dd'); g.slab(s * 7.6, 6, 0, 2.3, .5, 2.3, '#fff4dd'); g.cone(s * 7.6, 7.4, 0, 1.2, 1.8, '#ffcf3a', 4, 0, Math.PI / 4); sol(s * 7.6, 0, 1.9, 1.9, 0, 6); } g.box(0, 6.7, 0, 13.6, 1.9, .7, '#fff4dd'); g.box(0, 7.9, 0, 14.4, .4, 1.1, '#e4402c'); signs.put(g, t, 0, 6.7, .37, 13, 1.7, { kain: 1 }); signs.put(g, 'HATI-HATI DI JALAN\nkami tidak tanggung jawab', 0, 6.7, -.37, 13, 1.7, { kain: 1, k1: '#1b8f4b', k2: '#2a7de0' }, Math.PI); end(); }
}
function menara() {
  const [x, z] = L.menara; begin(x, 0, z, 0); g.slab(0, 0, 0, 66, .14, 74, '#d8d2dd'); g.noOl(() => { for (let k = -5; k <= 5; k++) g.slab(k * 6, .13, 0, .2, .03, 72, '#b9afc4'); g.cyl(0, .15, 22, 9, 9, .06, '#8a5fd0', 28); g.cyl(0, .17, 22, 7.6, 7.6, .06, '#d8d2dd', 28); });
  // badan menara: tumpukan kotak kaca ungu yang makin kecil
  const T = [[22, 12, '#7a56c2'], [18, 12, '#8a66d4'], [14, 12, '#9d79e4']]; let y = 0; g.slab(0, 0, 0, 25, 1, 25, '#4b3a72'); y = 1;
  T.forEach(([w, h, c], k) => { g.slab(0, y, 0, w, h, w, c); for (const q of [0, 1, 2, 3]) { g.push(0, y, 0, q * Math.PI / 2); gl.push(0, y, 0, q * Math.PI / 2); for (let f = 0; f < 4; f++) for (let m = 0; m < 5; m++) gl.box(-w / 2 + w * (m + .5) / 5, f * 3 + 1.6, w / 2 + .04, w / 5 * .78, 2.1, .12, (m + f + k) % 3 ? '#8fdcea' : '#b7eef0'); g.pop(); gl.pop(); } g.slab(0, y + h - .2, 0, w + 1, .6, w + 1, '#fff'); y += h + .3; });
  // jam weker raksasa
  g.cyl(0, y + 1, 0, 2, 3, 2, '#4b3a72', 12); g.push(0, y + 9, 0); for (const q of [0, Math.PI]) { g.push(0, 0, 0, q); gl.push(0, 0, 0, q); g.cyl(0, 0, 1.4, 7, 7, 1.6, '#ff5d8f', 28, Math.PI / 2); g.noOl(() => { g.cyl(0, 0, 2.25, 6, 6, .1, '#fffbe9', 28, Math.PI / 2); for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; g.box(Math.sin(a) * 5, Math.cos(a) * 5, 2.35, k % 3 ? .3 : .6, k % 3 ? .3 : 1.1, .1, '#4b3a72', 0, 0, -a); } g.box(0, 1.6, 2.4, .5, 3.6, .1, '#4b3a72'); g.box(1.1, -.5, 2.45, .4, 2.8, .1, '#e4402c', 0, 0, 1.15); g.cyl(0, 0, 2.5, .5, .5, .2, '#ffcf3a', 12, Math.PI / 2); }); g.pop(); gl.pop(); } for (const s of [-1, 1]) { g.dome(s * 4.2, 7, 0, 2.8, 2.4, 2.8, '#ffcf3a', 16, 6, 0, 0, -s * .5); g.cyl(s * 3.7, 6, 0, .4, .4, 2, '#4b3a72', 8, 0, 0, -s * .5); g.rod([s * 3.6, -5.4, 0], [s * 5.4, -8.6, 0], .7, '#4b3a72', 8); } g.cyl(0, 8.3, 0, .35, .35, 2.8, '#4b3a72', 8); g.ico(0, 9.9, 0, 1, .8, 1, '#ff5d8f', 1); g.pop();
  g.box(0, 5.2, 13.6, 16, 3.2, .5, '#fff'); signs.put(g, 'BANGUN+\nTidur gratis. Bangunnya bayar.', 0, 5.2, 13.88, 15.4, 2.9, { bg: '#ffffff', fgs: ['#7a3fd0', '#ff3d7f'], res: 150, sub: .42 }); g.box(-7.4, 2.4, 13.4, .4, 4, .4, '#4b3a72'); g.box(7.4, 2.4, 13.4, .4, 4, .4, '#4b3a72'); g.noOl(() => gl.box(0, 2.2, 11.1, 9, 3.4, .2, '#b7eef0'));
  sol(0, 0, 25, 25, 0, 38); for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { prop('pot', s * 14, 14 + k * 5); prop('lampu', s * 20, -26 + k * 16, s > 0 ? Math.PI / 2 : -Math.PI / 2); } prop('kerupuk', -28, 30); prop('kerupuk', 28, -30); end();
}
function pabrik(r) {
  const [x, z] = L.pabrik; begin(x, 0, z, Math.PI); g.slab(0, 0, 0, 64, .1, 84, '#a59c8d'); g.push(-6, 0, -16); gl.push(-6, 0, -16); const F0 = F; g.ao = .14; g.slab(0, 0, 0, 40, 8, 24, '#e58f6a'); g.ao = 0; g.noOl(() => g.slab(0, 0, 0, 40.1, 1.2, 24.1, '#8d4b3c')); for (let k = 0; k < 5; k++) { g.push(-16 + k * 8, 8, 0, Math.PI / 2); g.side([[-4, 0], [4, 0], [-4, 3]], 24, 0, k % 2 ? '#8fc6c4' : '#79b3b3'); g.pop(); } for (let k = 0; k < 6; k++) win(r, -16 + k * 6.4, 5, 12, 3.6, 2); g.slab(-10, 0, 12.1, 6, 4.4, .3, '#5d7f8a'); g.pop(); gl.pop(); sol(-6, -16, 40, 24, 0, 9);
  // silo kaleng kerupuk raksasa
  for (const [u, v, c, e] of [[20, -20, '#3c6fc4', '#fff'], [20, -6, '#e4402c', '#fff4dd']]) { g.cyl(u, 6, v, 5, 5, 12, c, 20); g.cyl(u, 12.4, v, 5.3, 5.3, .9, e, 20); g.cyl(u, 13.4, v, 3.6, 4.6, 1.2, c, 20); g.cyl(u, .5, v, 5.3, 5.3, 1, e, 20); gl.cyl(u, 6.4, v, 5.05, 5.05, 5, '#ffe9bd', 20); g.noOl(() => { for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; g.box(u + Math.sin(a) * 5.05, 6.4, v + Math.cos(a) * 5.05, .4, 5.2, .4, c, a); } }); sol(u, v, 9, 9, 0, 13); }
  for (const u of [-20, -13]) { g.cyl(u, 12, -30, 1.2, 1.7, 24, '#d8d2c8', 12); g.noOl(() => { for (const h of [21, 23]) g.cyl(u, h, -30, 1.4, 1.4, 1, '#e4402c', 12); }); sol(u, -30, 3, 3, 0, 24); (animated.chimneys ||= []).push([...W(u, -30), 24.5]); }
  g.box(-6, 9.6, -3.6, 22, 2.4, .4, '#4b3a52'); signs.put(g, 'PABRIK KERUPUK KRIUK KOTA', -6, 9.6, -3.38, 21.4, 2.1, { bg: '#fff4dd', fg: '#e4402c', line: '#ffcf3a', res: 110 }); for (let k = 0; k < 9; k++) prop(r.pick(['peti', 'kerupuk', 'kerupuk', 'tong']), r.range(-26, 12), r.range(6, 30)); end();
  // peti kemas
  begin(L.gudang[0], 0, L.gudang[1], 0); g.slab(0, 0, 0, 66, .1, 62, '#9a9183'); const cc = ['#e4705a', '#2f8f8c', '#f2a63b', '#4a6bd1', '#8a66d4']; for (const [u, v, q, n] of [[-20, -18, 0, 2], [-20, -10, 0, 1], [-6, -20, Math.PI / 2, 3], [14, -16, 0, 2], [22, 6, Math.PI / 2, 2], [-22, 14, Math.PI / 2, 1], [2, 16, 0, 2], [-6, 2, .5, 1]]) for (let k = 0; k < n; k++) { const c = r.pick(cc); g.push(u, k * 2.7, v, q); g.slab(0, 0, 0, 12, 2.6, 2.6, c); g.noOl(() => { for (let m = -5; m <= 5; m++) { g.slab(m * 1.05, .2, 1.32, .3, 2.2, .06, '#ffffff'); g.slab(m * 1.05, .2, -1.32, .3, 2.2, .06, '#3b2140'); } }); g.pop(); if (!k) sol(u, v, 12, 2.6, 0, n * 2.7, q); } for (let k = 0; k < 8; k++) prop(r.pick(['peti', 'tong', 'cone']), r.range(-26, 26), r.range(20, 27)); prop('kerupuk', 0, -8); end();
}
function kandang(r) {
  const [x, z] = L.kandang, y = terrain(x, z); 
  for (const [u, v] of [[-22, -8], [22, -14]]) { const yy = terrain(x + u, z + v); begin(x + u, yy, z + v, u > 0 ? -.3 : .3); g.slab(0, -1.5, 0, 22, 1.9, 9, '#9a8a72'); g.slab(0, .4, -3.6, 22, 2.6, .3, '#c98e55'); g.noOl(() => { for (let k = -10; k <= 10; k++) g.slab(k, .4, 3.6, .1, 2.4, .1, '#f3efe6'); for (let k = 0; k < 4; k++) g.box(0, .8 + k * .6, 3.6, 21, .07, .07, '#f3efe6'); for (let k = 0; k < 7; k++) { g.slab(-9 + k * 3, 1.4, -2.6, 2.4, .7, 1.4, '#a5733f'); g.ico(-9 + k * 3, 2.15, -2.6, .9, .25, .6, '#ffcf6a', 0); } }); g.gable(0, 3, 0, 9.6, 22, 2.4, .7, '#c76a34', '#d9a866', Math.PI / 2, '#a35126'); sol(0, 0, 22, 8, -2, 4.6); end(); }
  begin(x + 2, terrain(x + 2, z - 22), z - 22, 0); g.cyl(0, 4, 0, 2.6, 2.6, 9, '#ffcf6a', 16); g.dome(0, 8.5, 0, 2.7, 1.8, 2.7, '#e4705a', 16); signs.put(g, 'JAGUNG\n(jangan dimakan ayam)', 0, 4.8, 2.66, 3.4, 1.6, { bg: '#fff4dd', fg: '#c2235c' }); sol(0, 0, 4.6, 4.6, -2, 10); end();
  begin(x, y, z + 20, 0); for (const s of [-1, 1]) { g.slab(s * 5, -1, 0, .6, 6, .6, '#8a5a35'); sol(s * 5, 0, .7, .7, -1, 5); } g.box(0, 5, 0, 12, 1.7, .3, '#a5733f'); signs.put(g, 'PETERNAKAN JAGO SEJAHTERA\n(sejahtera menurut manajemen)', 0, 5, .17, 11.4, 1.5, { bg: '#fff0c9', fg: '#7a3b1e' }); signs.put(g, 'SAMPAI JUMPA\nTELURNYA JANGAN LUPA', 0, 5, -.17, 11.4, 1.5, { bg: '#fff0c9', fg: '#7a3b1e' }, Math.PI); prop('kerupuk', 7, 1); prop('peti', -7, 1); end();
}
function pantai(r) {
  const seaY = WATER; begin(0, 0, 250, 0); // dermaga
  const n = 16; for (let k = 0; k < n; k++) { g.slab(0, -.35, 6 + k * 4, 8, .3, 3.8, k % 2 ? '#b57d4b' : '#a5703f'); if (k % 2) for (const s of [-1, 1]) { g.cyl(s * 3.8, -2.4, 6 + k * 4, .3, .3, 5.4, '#7a5638', 7); } } sol(0, 4 + n * 2, 8, n * 4, -3, -.05); g.slab(0, -.35, 74, 22, .3, 14, '#b57d4b'); sol(0, 74, 22, 14, -3, -.05); for (const [u, v] of [[-10, 69], [10, 69], [-10, 80], [10, 80]]) g.cyl(u, -3, v, .4, .4, 6, '#7a5638', 7);
  g.push(0, -.05, 76); for (const a of [-1, 1]) for (const b of [-1, 1]) g.slab(a * 5, 0, b * 3, .3, 3.2, .3, '#fff'); g.hip(0, 3.2, 0, 10, 6, 2.2, 1, '#2f8f8c', '#256f70', 4); g.pop(); signs.put(g, 'DERMAGA GALAU\nmancing keributan', 0, 2.8, 72.8, 6, 1, { kain: 1 }, Math.PI); prop('kerupuk', 8, 72); prop('kerupuk', -8, 72); end();
  // mercusuar
  const [lx, lz] = L.suar; begin(lx, terrain(lx, lz) - .5, lz, 0); g.cyl(0, 1, 0, 6, 7, 2.4, '#8a7c6d', 10); for (let k = 0; k < 6; k++) g.cyl(0, 3.6 + k * 3, 0, 2.7 - k * .22, 2.92 - k * .22, 3, k % 2 ? '#fff' : '#e4402c', 14); g.cyl(0, 20.4, 0, 2.6, 2.6, .5, '#4b3a52', 14); gl.cyl(0, 21.8, 0, 1.2, 1.2, 2.4, '#ffe9a0', 10); g.dome(0, 23, 0, 1.8, 1.5, 1.8, '#e4402c', 12); sol(0, 0, 10, 10, -3, 2.2); sol(0, 0, 5, 5, 0, 24); end();
  // perahu cadik
  for (const [bx, bz, q] of [[-60, 272, .4], [-92, 276, -.3], [64, 274, .2], [118, 276, 2.8], [150, 272, .5]]) { begin(bx, terrain(bx, bz) + .1, bz, q); const c = r.pick(['#e4705a', '#2f8f8c', '#f2a63b', '#4a6bd1']); g.push(0, .5, 0); g.side([[-3.6, .7], [-2.6, -.3], [2.6, -.3], [3.8, 1.1], [2.6, .4], [-2.6, .4]], 1.3, .1, c); g.pop(); g.noOl(() => g.slab(0, .75, 0, 1, .1, 5, '#fff4dd')); for (const s of [-1, 1]) { g.rod([0, 1, s * 1.4], [2.6, .4, s * 1.4], .07, '#a5733f'); g.rod([0, 1, s * 1.4], [-2.6, .4, s * 1.4], .07, '#a5733f'); g.rod([s * 2.6, .35, -3], [s * 2.6, .35, 3], .13, '#d9b36a'); } g.cyl(0, 2.4, .6, .06, .08, 4, '#a5733f', 5); g.noOl(() => { g.quad([0, .9, .7], [0, .9, 3], [0, 4.3, .7], [0, 4.3, .7], '#fff4dd'); g.quad([0, .9, 3], [0, .9, .7], [0, 4.3, .7], [0, 4.3, .7], '#ffcf6a'); }); sol(0, 0, 1.6, 7, -.5, 1.2); end(); }
  // panggung
  begin(-128, terrain(-128, 262), 262, Math.PI); g.slab(0, -.5, 0, 14, 1.6, 8, '#4b3a52'); g.noOl(() => g.slab(0, 1.1, 0, 13.6, .06, 7.6, '#a5733f')); g.slab(0, 1, -3.8, 14, 5.4, .3, '#c2235c'); signs.put(g, 'PENTAS DANGDUT\nSUKARIBUT BERGOYANG', 0, 4.4, -3.6, 12, 2.4, { bg: '#7a2ad0', fg: '#fff', fgs: ['#ffd84a', '#ff9ec4'], line: '#3b0f66' }); for (const s of [-1, 1]) { g.slab(s * 5.6, 1.1, -1, 2, 3.4, 1.6, '#2a2233'); g.noOl(() => { g.cyl(s * 5.6, 3.4, -.18, .6, .6, .1, '#777', 12, Math.PI / 2); g.cyl(s * 5.6, 2, -.18, .8, .8, .1, '#777', 12, Math.PI / 2); }); } g.box(0, 6.6, 3.4, 14.6, .4, .4, '#d8d2c8'); for (const s of [-1, 1]) g.box(s * 7.1, 3, 3.4, .35, 7, .35, '#d8d2c8'); sol(0, 0, 14, 8, -1, 1.12); end();
}

// ---------- ramp lompatan ----------
export const ramps = [];
function ramp(x, z, ry, w = 5, l = 8, h = 2) { const y = Math.max(terrain(x, z), road(x, z).on ? road(x, z).y : -99); begin(x, y, z, ry); g.push(0, 0, 0); g.side([[-l / 2, 0], [l / 2, 0], [l / 2, h]], w, 0, '#f2a63b'); g.pop(); const a = Math.atan2(h, l), hl = Math.hypot(l, h); g.noOl(() => { for (let k = 0; k < 4; k++) { const t = (k + .5) / 4; g.box(0, h * t + .03, -l / 2 + l * t, w * .86, .05, hl / 9, k % 2 ? '#fff4dd' : '#e4402c', 0, -a); } }); const s = sol(0, 0, w, l, 0, h, 0, { ramp: true }); ramps.push(s); sol(0, l / 2 + .15, w, .25, 0, h - .5, 0, { low: true }); end(); }

// ---------- isi otomatis tiap petak tepi jalan ----------
const placed = [];
function reserve(x, z, w, d, ry = 0) { placed.push({ x, z, hx: w / 2, hz: d / 2, c: Math.cos(ry), s: Math.sin(ry), r: Math.hypot(w, d) / 2 }); }
function overlaps(a) { for (const b of placed) { const dx = b.x - a.x, dz = b.z - a.z; if (Math.hypot(dx, dz) > a.r + b.r) continue; let sep = false; for (const [ux, uz] of [[a.c, -a.s], [a.s, a.c], [b.c, -b.s], [b.s, b.c]]) { const p = Math.abs(dx * ux + dz * uz), ra = a.hx * Math.abs(a.c * ux - a.s * uz) + a.hz * Math.abs(a.s * ux + a.c * uz), rb = b.hx * Math.abs(b.c * ux - b.s * uz) + b.hz * Math.abs(b.s * ux + b.c * uz); if (p > ra + rb) { sep = true; break; } } if (!sep) return true; } return false; }
function clearOfRoad(b, m) { for (let i = -1; i <= 1; i += .5) for (let j = -1; j <= 1; j += .5) { const [x, z] = toWorld(b, i * b.hx, j * b.hz), q = road(x, z); if (q.e && q.d < q.e.hw + q.e.sw + m) return false; } return true; }
function district(x, z) { if (z < -150) return 'desa'; if (x > 212) return 'industri'; if (z > 200) return 'pantai'; if (x < -140) return 'komplek'; if (x < -40 && z > 40) return 'kampung'; return 'pusat'; }
const KIND = { komplek: [[rumah, 12.5, 15]], kampung: [[rumah, 11.5, 14], [rumah, 12, 14], [ruko, 13, 11]], pusat: [[ruko, 13, 12], [ruko, 19.5, 12], [rusun, 17, 13], [ruko, 13, 12]], industri: [[gudang, 20, 18], [gudang, 26, 20]], pantai: [[tenda, 10, 7], [rumah, 12, 14], [tenda, 10, 7]], desa: [[gubuk, 9, 9]] };
function lots(r) {
  for (const e of EDGES) for (const s of [1, -1]) for (let t = 9; t < e.len - 6;) {
    const k = clamp(Math.round(t / 3), 0, e.p.length - 1), p = e.p[k], D = district(p.x, p.z); if (p.br) { t += 6; continue; }
    if (D === 'desa' && !r.chance(.3)) { t += 12; continue; } const [fn, w, d] = r.pick(KIND[D]); let ok = false;
    for (const back of D === 'desa' ? [3, 6] : [.4, 1.6]) {
      const o = e.hw + e.sw + back + d / 2, x = p.x + p.tz * s * o, z = p.z - p.tx * s * o, ry = Math.atan2(-p.tz * s, p.tx * s), b = { x, z, hx: w / 2, hz: d / 2, c: Math.cos(ry), s: Math.sin(ry), r: Math.hypot(w, d) / 2 };
      if (z > 262 || Math.abs(x - riverX(z)) < 15 + w / 2 || x < -350 || x > 362 || overlaps(b) || !clearOfRoad(b, .1)) continue;
      const y = Math.min(terrain(x, z), D === 'desa' ? 1e9 : p.y + .12); reserve(x, z, w + .5, d + .5, ry); begin(x, D === 'desa' ? terrain(x, z) : Math.max(y, terrain(x, z)), z, ry); fn(r, w, d); end(); ok = true; break;
    }
    t += ok ? w + r.range(.8, 3) : 3.5;
  }
}
function roadside(r) { // lampu, tiang, tong, dll. di trotoar
  let n = 0; for (const e of EDGES) for (let t = 10; t < e.len - 8; t += 3) {
    const p = e.p[Math.round(t / 3)]; if (!p || p.br && e.type !== 'utama') continue; n++; const put = (ty, s, o, ry = 0) => { const q = e.hw + o, x = p.x + p.tz * s * q, z = p.z - p.tx * s * q, c = road(x, z); if (c.on === 2 || (c.e !== e && c.on)) return; spots.propSites.push({ t: ty, x, z, ry: Math.atan2(-p.tz * s, p.tx * s) + ry }); };
    const s = n % 2 ? 1 : -1; if (e.type === 'desa') { if (n % 8 === 0) put('lampu', s, 1.6); if (n % 5 === 2) put('patok', -s, 1.1); if (n % 26 === 4) put('kerupuk', s, 2.4); continue; }
    if (n % 7 === 0) put('lampu', s, .7); else if (n % 11 === 3) put('tong', s, .9); else if (n % 19 === 5) put('kerupuk', s, e.sw - .8); else if (n % 9 === 4) put('pot', -s, .7); else if (n % 23 === 9) put('gerobak', s, 1.7); else if (n % 17 === 12) put('bangku', s, 2); else if (n % 29 === 14) put('hidran', s, .8); else if (n % 31 === 20) put('kotakpos', s, .9); else if (n % 13 === 8 && e.type !== 'komplek') put('umbul', s, .6); else if (n % 37 === 25) put('cone', s, .5);
  }
}
function billboards(r) { const T = [['BANGUN+\nTidur gratis. Bangunnya bayar.', { bg: '#7a3fd0', fgs: ['#fff', '#ffd84a'], sub: .5, res: 120 }], ['PILIH PAK RW BROTO\nBaru 4 periode kok', { bg: '#fff', fgs: ['#e4402c', '#2457a0'], stripe: '#e4402c', res: 120 }], ['DIJUAL TANAH\nberikut masalahnya', { bg: '#ffcf3a', fg: '#3b2140', res: 120 }], ['AWAS TIKUNGAN\nkemarin belum ada', { bg: '#1fa38f', fg: '#fff', res: 120 }], ['KERUPUK KRIUK KOTA\n98% angin, 2% kenangan', { bg: '#e4402c', fgs: ['#ffd84a', '#fff'], res: 120 }]]; [[-60, -60, .8], [60, 62, -2.4], [150, -62, -.4], [-150, 62, 2.4], [150, 128, -1.9], [-60, 158, .5], [232, -66, .8], [70, -150, .3], [-140, 214, .4], [108, 214, -.3]].forEach(([x, z, ry], k) => { const b = { x, z, hx: 5, hz: .6, c: Math.cos(ry), s: Math.sin(ry), r: 5 }; for (const q of [0, 6, -6, 12]) { b.x = x + q; if (!overlaps(b) && clearOfRoad(b, .2)) break; } if (overlaps(b) || !clearOfRoad(b, .2)) return; reserve(b.x, z, 10, 2, ry); begin(b.x, terrain(b.x, z), z, ry); for (const s of [-1, 1]) { g.cyl(s * 3.4, 3, 0, .22, .26, 6, '#6b6472', 8); sol(s * 3.4, 0, .5, .5, 0, 6); } g.box(0, 7.6, 0, 10, 4, .5, '#4b3a52'); const [t, st] = T[k % T.length]; signs.put(g, t, 0, 7.6, .27, 9.6, 3.6, st); const [t2, s2] = T[(k + 2) % T.length]; signs.put(g, t2, 0, 7.6, -.27, 9.6, 3.6, s2, Math.PI); end(); }); }
function nature(r) {
  const free = (x, z, m) => { const q = road(x, z); if (q.e && q.d < q.e.hw + q.e.sw + m) return false; return !overlaps({ x, z, hx: m, hz: m, c: 1, s: 0, r: m }); };
  let n = 0; for (let k = 0; k < 9000 && n < 640; k++) { const x = r.range(-376, 374), z = r.range(-376, 268); if (Math.abs(x - riverX(z)) < 12 || !free(x, z, 1.5)) continue; const D = district(x, z), y = terrain(x, z); if (y < -.9) continue; let t; if (z > 236) t = r.chance(.8) ? 'kelapa' : 'semak'; else if (x < -346 || x > 360 || z < -345) t = r.pick(['mangga', 'bambu', 'mangga']); else if (D === 'desa') { if (r.chance(.45)) continue; t = r.pick(['pisang', 'kelapa', 'bambu', 'mangga', 'semak']); } else if (D === 'industri') { if (r.chance(.5)) continue; t = r.pick(['semak', 'mangga', 'kelapa']); } else t = r.pick(['mangga', 'mangga', 'pisang', 'semak', 'kelapa', 'semak']); plant(t, x, z, r); reserve(x, z, 2, 2); n++; }
  // orang-orangan sawah & gubuk
  for (const [x, z] of [[-104, -270], [-90, -300], [40, -270], [76, -286]]) if (free(x, z, 2)) { begin(x, terrain(x, z), z, r() * 6); g.slab(0, 0, 0, .12, 2.2, .12, '#8a5a35'); g.box(0, 1.6, 0, 1.8, .12, .12, '#8a5a35'); g.slab(0, 1, 0, .8, .9, .35, '#e4705a'); g.ico(0, 2.3, 0, .32, .34, .32, '#f0dfa8', 1); g.cone(0, 2.7, 0, .7, .4, '#d9b36a', 10); end(); }
}
function river(r) { // pagar jembatan + batu sungai
  for (const e of EDGES) { const br = e.p.filter(p => p.br); if (br.length < 3) continue; for (let k = 0; k < e.p.length - 1; k++) { const a = e.p[k], b = e.p[k + 1]; if (!a.br || !b.br) continue; for (const s of [1, -1]) { const o = e.hw + e.sw * .5, ax = a.x + a.tz * s * o, az = a.z - a.tx * s * o, bx = b.x + b.tz * s * o, bz = b.z - b.tx * s * o; begin((ax + bx) / 2, 0, (az + bz) / 2, 0); g.pop(); gl.pop(); g.push(); gl.push(); g.rod([ax, a.y + 1, az], [bx, b.y + 1, bz], .16, k % 2 ? '#e4402c' : '#fff4dd', 6); g.slab(ax, a.y - .6, az, .4, 1.7, .4, '#fff4dd'); g.noOl(() => { const n = a.tz * s, m = -a.tx * s, h = e.sw * .5 + .5; const q = [[a.x + a.tz * s * e.hw, a.y + .02, a.z - a.tx * s * e.hw], [b.x + b.tz * s * e.hw, b.y + .02, b.z - b.tx * s * e.hw], [bx + n * h, b.y + .02, bz + m * h], [ax + n * h, a.y + .02, az + m * h]]; g.quad(...(s > 0 ? [q[3], q[2], q[1], q[0]] : q), '#cfc3b4'); g.quad(...(s > 0 ? [[q[3][0], a.y - 1.2, q[3][2]], [q[2][0], b.y - 1.2, q[2][2]], q[2], q[3]] : [q[3], q[2], [q[2][0], b.y - 1.2, q[2][2]], [q[3][0], a.y - 1.2, q[3][2]]]), '#a3957e'); }); end(); const l = Math.hypot(bx - ax, bz - az); solid((ax + bx) / 2, (az + bz) / 2, l, .3, Math.atan2(-(bz - az), bx - ax), a.y - 1, a.y + 1.1); } if (k % 3 === 0) { begin(a.x, 0, a.z, 0); g.pop(); gl.pop(); g.push(); gl.push(); g.slab(a.x, -6, a.z, a.tx ? .8 : e.hw * 2, 6 + a.y - .5, a.tx ? e.hw * 2 : .8, '#b9ab9b'); end(); } } }
  for (let k = 0; k < 60; k++) { const z = r.range(-300, 250), x = riverX(z) + r.pick([-1, 1]) * r.range(8, 14), y = terrain(x, z); if (road(x, z).on) continue; begin(x, y, z, r() * 6); const s = r.range(.5, 1.5); g.ico(0, .1, 0, s, s * .7, s * .9, '#8f8796', 0, '#c5bcc4'); end(); }
}
export function buildCity(scene) {
  const r = rng(20505); signs = new Signs();
  for (const [x, z, w, d, ry] of [[0, 0, 76, 76], [-94, 0, 26, 24], [L.ronda[0], L.ronda[1], 8, 8], [L.pasar[0], L.pasar[1], 64, 74], [88, 0, 68, 68], [-88, -86, 58, 58], [86, -86, 58, 50], [292, -98, 68, 78], [292, 8, 66, 86], [292, 100, 68, 64], [0, -278, 80, 70], [-88, 120, 26, 20], [L.suar[0], L.suar[1], 18, 18], [-128, 262, 18, 14], [0, 262, 14, 30], [-60, 272, 8, 9], [64, 274, 8, 9]]) reserve(x, z, w, d, ry);
  landmarks(r);
  // rumah tokoh
  for (const [n, ry, col] of [['tarjo', 1.75], ['rini', -.6], ['gilang', 1.2]]) { const [x, z] = L[n]; void col; reserveHouse(n, x, z, ry, r); }
  lots(r);
  [[-20, 45, Math.PI / 2, 0], [22, -45, -Math.PI / 2], [-88, -130, Math.PI / 2], [-292, -16, .3], [-160, 47, -1.5], [296, 140, Math.PI / 2], [-90, 238, Math.PI / 2], [100, 242, -Math.PI / 2], [250, -100, Math.PI], [334, 20, 0], [-130, 96, 0]].forEach(([x, z, ry], k) => { const q = road(x, z); if (!q.e) return; const o = q.e.hw - .9; ramp(x + Math.cos(ry) * o, z - Math.sin(ry) * o, ry, 4.4, 7, 1.7 + (k % 3) * .3); });
  river(r); billboards(r); nature(r); roadside(r);
  for (const c of chunks.values()) {
    const add = (geo, m, sh) => { if (!geo) return; const q = new THREE.Mesh(geo, m); q.matrixAutoUpdate = false; q.castShadow = !!sh; q.receiveShadow = !!sh; scene.add(q); return q; };
    add(c.g.build(), mats.world, true); const o = add(c.g.buildOutline(), mats.outlineWorld); if (o) (animated.outlines ||= []).push(o); if (c.gl.p.length) add(c.gl.build(), mats.glass);
  }
  const sm = signs.build(); sm.matrixAutoUpdate = false; scene.add(sm); for (const p of spots.propSites) if (p.t === 'lampu') lamps.push(p); chunks.clear();
}
function reserveHouse(n, x, z, ry, r) { // cari titik yang bebas jalan di sekitar rancangan
  for (let k = 0; k < 60; k++) { const a = k * 2.4, d = k * .5, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d, q = nearestDir(X, Z), b = { x: X, z: Z, hx: 6.5, hz: 7.6, c: Math.cos(q), s: Math.sin(q), r: 10 }; if (overlaps(b) || !clearOfRoad(b, .2)) continue; reserve(X, Z, 13, 15.4, q); begin(X, terrain(X, Z), Z, q); rumah(r, 12.5, 15); end(); const [fx, fz] = toWorld({ x: X, z: Z, c: b.c, s: b.s }, 0, 9.2); L[n] = [fx, fz]; L[n + 'Ry'] = q; return; }
}
function nearestDir(x, z) { let best = 1e9, ry = 0; for (const e of EDGES) for (const p of e.p) { const d = dist2(p.x, p.z, x, z); if (d < best) { best = d; ry = Math.atan2(p.x - x, p.z - z); } } return ry; }
