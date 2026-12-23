// Peta kota Sukaribut: graf jalan, ketinggian tanah, sungai, pantai, dan tabrakan statis.
import * as THREE from 'three';
import { clamp, lerp, sat, smooth, noise, dist2 } from './util.js';
import { Geo, col, mats } from './geo.js';

export const B = { x0: -384, x1: 384, z0: -384, z1: 348 }; // batas grid
export const WATER = -1.9;

// ---------- graf jalan (rancangan tangan) ----------
export const NODES = {
  a1: [-45, -45], a2: [45, -45], a3: [45, 45], a4: [-45, 45],
  b1: [-130, -45], b2: [-130, 45], b3: [130, -45], b4: [130, 45],
  c1: [-45, -130], c2: [45, -130], c3: [-45, 140], c4: [45, 140],
  d1: [-130, -130], d2: [130, -130], d3: [-130, 140], d4: [130, 140],
  w1: [-212, -52], w2: [-206, 52], w3: [-300, -78], w4: [-312, 40], w5: [-262, 128],
  e1: [250, -45], e2: [250, 60], e3: [334, -45], e4: [334, 60], e5: [250, 140], e6: [334, 140], e7: [334, -150], e8: [250, -150],
  h1: [-62, -206], h2: [-150, -262], h3: [-66, -330], h4: [64, -322], h5: [122, -232],
  s1: [-210, 226], s2: [-45, 236], s3: [45, 236], s4: [212, 226], s5: [300, 214],
};
const K = { kota: [5.4, 3.2], utama: [6.6, 3.6], komplek: [4.4, 2.2], desa: [4.2, 0], pesisir: [5.4, 3.2] };
const E = (a, b, type, ...pts) => ({ a, b, type, pts, hw: K[type][0], sw: K[type][1] });
export const EDGES = [
  E('a1', 'a2', 'utama'), E('a2', 'a3', 'utama'), E('a3', 'a4', 'utama'), E('a4', 'a1', 'utama'),
  E('a1', 'b1', 'kota'), E('a4', 'b2', 'kota'), E('a2', 'b3', 'utama'), E('a3', 'b4', 'kota'),
  E('a1', 'c1', 'kota'), E('a2', 'c2', 'kota'), E('a4', 'c3', 'kota'), E('a3', 'c4', 'kota'),
  E('b1', 'b2', 'kota'), E('b3', 'b4', 'kota'), E('c1', 'c2', 'kota'), E('c3', 'c4', 'kota'),
  E('b1', 'd1', 'kota'), E('d1', 'c1', 'kota'), E('b3', 'd2', 'kota'), E('d2', 'c2', 'kota'),
  E('b2', 'd3', 'kota'), E('d3', 'c3', 'kota'), E('b4', 'd4', 'kota'), E('d4', 'c4', 'kota'),
  // perumahan barat: jalan meliuk
  E('b1', 'w1', 'komplek', [-170, -58]), E('b2', 'w2', 'komplek', [-168, 40]), E('w1', 'w2', 'komplek', [-222, 0]),
  E('w1', 'w3', 'komplek', [-258, -58]), E('w3', 'w4', 'komplek', [-338, -20]), E('w4', 'w5', 'komplek', [-304, 92]), E('w2', 'w5', 'komplek', [-222, 98]), E('w2', 'w4', 'komplek', [-262, 26]),
  E('w5', 's1', 'desa', [-252, 184]),
  // industri timur
  E('b3', 'e1', 'utama'), E('e1', 'e3', 'kota'), E('e3', 'e4', 'kota'), E('e1', 'e2', 'kota'), E('e2', 'e4', 'kota'), E('e2', 'e5', 'kota'), E('e4', 'e6', 'kota'), E('e5', 'e6', 'kota'),
  E('e3', 'e7', 'kota'), E('e1', 'e8', 'kota'), E('e7', 'e8', 'kota'), E('d4', 'e5', 'kota'), E('e6', 's5', 'pesisir', [330, 190]),
  // bukit utara
  E('c1', 'h1', 'desa', [-38, -170]), E('h1', 'h2', 'desa', [-112, -214]), E('h2', 'h3', 'desa', [-142, -322]), E('h3', 'h4', 'desa', [-4, -350]), E('h4', 'h5', 'desa', [126, -290]), E('h5', 'd2', 'desa', [112, -180]),
  E('h1', 'h5', 'desa', [-10, -232], [58, -212]), E('d1', 'h2', 'desa', [-176, -176], [-188, -232]),
  // pesisir selatan
  E('s1', 's2', 'pesisir', [-126, 242]), E('s2', 's3', 'pesisir'), E('s3', 's4', 'pesisir', [130, 242]), E('s4', 's5', 'pesisir', [258, 226]),
  E('c3', 's2', 'kota'), E('c4', 's3', 'kota'), E('d3', 's1', 'desa', [-154, 190]),
];

export const riverX = z => 190 + 13 * Math.sin(z * .013 + .6) + 5 * Math.sin(z * .031);
const hills = (x, z) => {
  const t = smooth(-150, -330, z);
  return t * 23 + t * 7 * (noise(x * .012 + 3, z * .012) - .3) + smooth(-330, -384, z) * 16;
};
function base(x, z) {
  let h = hills(x, z);
  if (z < -175 && z > -345) { // sawah berundak
    const k = smooth(-175, -205, z);
    const st = 2.4, f = h / st, s = Math.floor(f) + smooth(.72, .98, f - Math.floor(f));
    h = lerp(h, s * st, .92 * k);
  }
  h += smooth(-346, -384, x) * 22 + smooth(362, 384, x) * 20; // bukit pagar dunia
  const d = Math.abs(x - riverX(z)); // sungai
  h -= smooth(19, 9, d) * (4.6 + h * .75) * smooth(-384, -300, z - 20);
  h -= smooth(252, 330, z) * 6.2; // pantai
  h += (noise(x * .05, z * .05) - .5) * .5 * smooth(-150, -190, z);
  return h;
}

// ---------- sampel garis tengah jalan ----------
export const segs = [];
const CELL = 16, segGrid = new Map(), key = (i, j) => i * 4096 + j;
function cat(p0, p1, p2, p3, t) { const f = k => { const a = p0[k], b = p1[k], c = p2[k], d = p3[k]; return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); }; return [f(0), f(1)]; }
export const adj = {};
EDGES.forEach((e, ei) => {
  e.id = ei; const P = [NODES[e.a], ...e.pts, NODES[e.b]], raw = [];
  if (P.length === 2) raw.push(P[0], P[1]);
  else {
    const Q = [[2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1]], ...P, [2 * P.at(-1)[0] - P.at(-2)[0], 2 * P.at(-1)[1] - P.at(-2)[1]]];
    for (let k = 1; k < Q.length - 2; k++) for (let s = 0; s < 16; s++) raw.push(cat(Q[k - 1], Q[k], Q[k + 1], Q[k + 2], s / 16));
    raw.push(P.at(-1));
  }
  // jarak antar sampel seragam
  let L = 0; const cum = [0]; for (let k = 1; k < raw.length; k++) { L += Math.hypot(raw[k][0] - raw[k - 1][0], raw[k][1] - raw[k - 1][1]); cum.push(L); }
  const n = Math.max(2, Math.round(L / 3)); e.p = []; let j = 0;
  for (let k = 0; k <= n; k++) { const d = L * k / n; while (j < cum.length - 2 && cum[j + 1] < d) j++; const t = (d - cum[j]) / (cum[j + 1] - cum[j] || 1); e.p.push({ x: lerp(raw[j][0], raw[j + 1][0], t), z: lerp(raw[j][1], raw[j + 1][1], t), y: 0, s: d }); }
  e.len = L;
  for (const p of e.p) { const dr = Math.abs(p.x - riverX(p.z)); p.br = dr < 25 && p.z > -300; p.y = hills(p.x, p.z) + (p.br ? 2.6 * Math.cos(Math.min(1, dr / 25) * Math.PI / 2) ** 1.4 : 0); }
  for (let it = 0; it < 6; it++) for (let k = 1; k < n; k++) if (!e.p[k].br) e.p[k].y = (e.p[k - 1].y + e.p[k].y * 2 + e.p[k + 1].y) / 4;
  e.p.forEach((p, k) => { const a = e.p[Math.max(0, k - 1)], b = e.p[Math.min(n, k + 1)], l = Math.hypot(b.x - a.x, b.z - a.z); p.tx = (b.x - a.x) / l; p.tz = (b.z - a.z) / l; });
  for (let k = 0; k < n; k++) {
    const a = e.p[k], b = e.p[k + 1], s = { a, b, e, k }; segs.push(s);
    const r = e.hw + e.sw + 4;
    for (let i = Math.floor((Math.min(a.x, b.x) - r) / CELL); i <= Math.floor((Math.max(a.x, b.x) + r) / CELL); i++)
      for (let q = Math.floor((Math.min(a.z, b.z) - r) / CELL); q <= Math.floor((Math.max(a.z, b.z) + r) / CELL); q++) { const kk = key(i + 100, q + 100); (segGrid.get(kk) || segGrid.set(kk, []).get(kk)).push(s); }
  }
  (adj[e.a] ||= []).push({ e, to: e.b, dir: 1 }); (adj[e.b] ||= []).push({ e, to: e.a, dir: -1 });
});
export const nodeY = Object.fromEntries(Object.entries(NODES).map(([k, [x, z]]) => [k, hills(x, z)]));

const _r = { d: 1e9, y: 0, e: null, s: 0, side: 0 };
function segDist(s, x, z) { const dx = s.b.x - s.a.x, dz = s.b.z - s.a.z, t = sat(((x - s.a.x) * dx + (z - s.a.z) * dz) / (dx * dx + dz * dz)); return [Math.hypot(x - s.a.x - dx * t, z - s.a.z - dz * t), t, dx, dz]; }
// jalan terdekat (dalam jangkauan sel); o.on = 2 aspal, 1 trotoar, 0 luar
export function road(x, z, o = _r) {
  o.d = 1e9; o.on = 0; o.e = null;
  const L = segGrid.get(key(Math.floor(x / CELL) + 100, Math.floor(z / CELL) + 100)); if (!L) return o;
  let bestM = 1e9;
  for (const s of L) {
    const [d, t] = segDist(s, x, z), m = d - s.e.hw;
    if (m < bestM) { bestM = m; o.d = d; o.y = lerp(s.a.y, s.b.y, t); o.e = s.e; o.s = lerp(s.a.s, s.b.s, t); o.seg = s; o.on = m <= 0 ? 2 : m <= s.e.sw ? 1 : 0; }
  }
  return o;
}

// ---------- grid tanah ----------
const G = 6, NX = Math.round((B.x1 - B.x0) / G), NZ = Math.round((B.z1 - B.z0) / G);
const H = new Float32Array((NX + 1) * (NZ + 1));
{
  // jarak ke jalan untuk meratakan tanah
  const D = new Float32Array(H.length).fill(1e9), Y = new Float32Array(H.length);
  for (const s of segs) {
    if (s.a.br || s.b.br) continue; const r = 30;
    for (let i = Math.max(0, Math.floor((Math.min(s.a.x, s.b.x) - r - B.x0) / G)); i <= Math.min(NX, Math.ceil((Math.max(s.a.x, s.b.x) + r - B.x0) / G)); i++)
      for (let j = Math.max(0, Math.floor((Math.min(s.a.z, s.b.z) - r - B.z0) / G)); j <= Math.min(NZ, Math.ceil((Math.max(s.a.z, s.b.z) + r - B.z0) / G)); j++) {
        const [d, t] = segDist(s, B.x0 + i * G, B.z0 + j * G), m = d - s.e.hw - s.e.sw, q = j * (NX + 1) + i;
        if (m < D[q]) { D[q] = m; Y[q] = lerp(s.a.y, s.b.y, t); }
      }
  }
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const q = j * (NX + 1) + i, h = base(B.x0 + i * G, B.z0 + j * G);
    H[q] = D[q] < 1e8 ? lerp(Y[q] - .1, h, smooth(6, 22, D[q])) : h;
  }
}
export function terrain(x, z) {
  const u = clamp((x - B.x0) / G, 0, NX - 1e-3), v = clamp((z - B.z0) / G, 0, NZ - 1e-3), i = u | 0, j = v | 0, fx = u - i, fz = v - j, q = j * (NX + 1) + i;
  const a = H[q], b = H[q + 1], c = H[q + NX + 1], d = H[q + NX + 2];
  return fx + fz < 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
}

// ---------- tabrakan statis: kotak berputar dalam kisi ----------
export const solids = []; const SC = 14, solGrid = new Map();
// o: {x,z,w,d,ry,y0,y1, ramp?}
export function solid(x, z, w, d, ry = 0, y0 = -50, y1 = 50, extra) {
  const s = { x, z, hx: w / 2, hz: d / 2, c: Math.cos(ry), s: Math.sin(ry), y0, y1, ry, ...extra }; solids.push(s);
  const r = Math.hypot(w, d) / 2;
  for (let i = Math.floor((x - r) / SC); i <= Math.floor((x + r) / SC); i++) for (let j = Math.floor((z - r) / SC); j <= Math.floor((z + r) / SC); j++) { const k = key(i + 200, j + 200); (solGrid.get(k) || solGrid.set(k, []).get(k)).push(s); }
  return s;
}
let stamp = 0;
export function nearSolids(x, z, r, fn) {
  stamp++;
  for (let i = Math.floor((x - r) / SC); i <= Math.floor((x + r) / SC); i++) for (let j = Math.floor((z - r) / SC); j <= Math.floor((z + r) / SC); j++) { const L = solGrid.get(key(i + 200, j + 200)); if (L) for (const s of L) if (s.m !== stamp) { s.m = stamp; fn(s); } }
}
export const toLocal = (s, x, z) => { const dx = x - s.x, dz = z - s.z; return [dx * s.c - dz * s.s, dx * s.s + dz * s.c]; };
export const toWorld = (s, u, v) => [s.x + u * s.c + v * s.s, s.z - u * s.s + v * s.c];

// tinggi pijakan: jalan/trotoar/tanah, lalu puncak kotak & ramp yang bisa dinaiki dari ketinggian y
const _g = {};
export function ground(x, z, y = 1e9, step = .5) {
  const r = road(x, z, _g); let h = terrain(x, z);
  if (r.on === 2) h = r.y; else if (r.on === 1) h = r.y + .15; else if (r.e && r.d < r.e.hw + 1.2 && !r.e.sw) h = Math.max(h, r.y - .1);
  const L = solGrid.get(key(Math.floor(x / SC) + 200, Math.floor(z / SC) + 200));
  if (L) for (const s of L) {
    const [u, v] = toLocal(s, x, z); if (Math.abs(u) > s.hx || Math.abs(v) > s.hz) continue;
    const top = s.ramp ? lerp(s.y0, s.y1, (v + s.hz) / (2 * s.hz)) : s.y1;
    if (top > h && top <= y + step) h = top;
  }
  return h;
}
export const inRiver = (x, z) => terrain(x, z) < WATER - .3;

// ---------- rute (Dijkstra) ----------
export function nearestNode(x, z) { let b = null, bd = 1e9; for (const k in NODES) { const d = dist2(x, z, ...NODES[k]); if (d < bd) { bd = d; b = k; } } return b; }
export function edgePts(l) { return l.dir > 0 ? l.e.p : [...l.e.p].reverse(); }
function onRoad(x, z) { let r = 0, best = null, bd = 1e9; for (const s of segs) { const d = Math.hypot(s.a.x - x, s.a.z - z); if (d < bd) { bd = d; best = s; } } return best; }
export function route(ax, az, bx, bz) {
  const A = onRoad(ax, az), Z = onRoad(bx, bz);
  if (A.e === Z.e) { const p = A.e.p, i = A.k, j = Z.k; return i <= j ? p.slice(i, j + 2) : p.slice(j, i + 2).reverse(); }
  const D = {}, prev = {}, Q = new Set(Object.keys(NODES)); for (const k of Q) D[k] = 1e9;
  D[A.e.a] = A.a.s; D[A.e.b] = A.e.len - A.a.s;
  while (Q.size) {
    let u = null; for (const k of Q) if (u === null || D[k] < D[u]) u = k; Q.delete(u);
    for (const l of adj[u]) { const nd = D[u] + l.e.len; if (nd < D[l.to]) { D[l.to] = nd; prev[l.to] = { from: u, l }; } }
  }
  const ea = D[Z.e.a] + Z.a.s, eb = D[Z.e.b] + Z.e.len - Z.a.s; let end = ea < eb ? Z.e.a : Z.e.b, out = [];
  const tail = ea < eb ? Z.e.p.slice(0, Z.k + 2) : Z.e.p.slice(Z.k).reverse();
  let n = end; const legs = []; while (prev[n]) { legs.unshift(prev[n].l); n = prev[n].from; }
  const head = n === A.e.a ? A.e.p.slice(0, A.k + 1).reverse() : A.e.p.slice(A.k);
  out = [...head]; for (const l of legs) out.push(...edgePts(l).slice(1)); out.push(...tail.slice(1)); return out;
}
// jalur melalui daftar simpul (untuk balapan)
export function path(ids) { const out = []; for (let k = 0; k < ids.length - 1; k++) { const l = adj[ids[k]].find(q => q.to === ids[k + 1]); if (!l) throw new Error('jalur putus ' + ids[k] + '>' + ids[k + 1]); out.push(...edgePts(l).slice(k ? 1 : 0)); } return out; }
export function lanePos(p, dir, off) { return [p.x + p.tz * off * dir, p.z - p.tx * off * dir]; } // Indonesia: lajur kiri

// ---------- mesh dunia dasar ----------
const C = c => col(c);
export function buildGround(scene) {
  // tanah, dipotong per petak agar bisa di-cull
  const TS = 32;
  const cg = [C('#7dbb52'), C('#93c95a'), C('#6aa84a')], sand = C('#f1d9a0'), wet = C('#cdae78'), rock = C('#8a7c6d'), pad = C('#a8d84e'), pad2 = C('#7fc043'), mud = C('#7a5c3e'), town = C('#c9bd9b'), town2 = C('#b9c17e');
  const tmp = new THREE.Color();
  for (let tj = 0; tj < NZ; tj += TS) for (let ti = 0; ti < NX; ti += TS) {
    const p = [], c = [], idx = [], w = Math.min(TS, NX - ti), h = Math.min(TS, NZ - tj);
    for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) {
      const gi = ti + i, gj = tj + j, x = B.x0 + gi * G, z = B.z0 + gj * G, y = H[gj * (NX + 1) + gi]; p.push(x, y, z);
      const n = noise(x * .06, z * .06), n2 = noise(x * .21 + 9, z * .21);
      tmp.copy(cg[0]).lerp(n > .5 ? cg[1] : cg[2], Math.abs(n - .5) * 1.7);
      if (z > -150 && z < 205 && Math.abs(x) < 150) tmp.lerp(n2 > .5 ? town : town2, .55);
      if (x > 205 && z > -170) tmp.lerp(C('#b7ab93'), .75);
      if (z < -190 && y > 2) { const f = (y / 2.4) % 1; tmp.lerp(f > .72 && f < .98 ? mud : n2 > .45 ? pad : pad2, .8); }
      if (z > 238) tmp.lerp(sand, smooth(238, 256, z));
      if (y < WATER + .7) tmp.lerp(wet, sat((WATER + .7 - y) * 1.3));
      if (y > 26 || x < -352 || x > 366) tmp.lerp(C('#5f9147'), .6); if (y > 36) tmp.lerp(rock, sat((y - 36) / 10));
      c.push(tmp.r, tmp.g, tmp.b);
    }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = j * (w + 1) + i, b = a + 1, d = a + w + 1, e = d + 1; idx.push(a, d, b, b, d, e); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mats.world); m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m);
  }
  buildRoads(scene);
}
function buildRoads(scene) {
  const asphalt = new Geo({ outline: false }), walk = new Geo({ outline: false }), mark = new Geo({ outline: false });
  const other = (x, z, e, m) => { const L = segGrid.get(key(Math.floor(x / CELL) + 100, Math.floor(z / CELL) + 100)); if (!L) return false; for (const s of L) if (s.e !== e && segDist(s, x, z)[0] < s.e.hw + m) return true; return false; };
  const colR = { kota: '#5a5560', utama: '#524d59', komplek: '#6d6570', desa: '#8b7a68', pesisir: '#5f5a66' };
  const colW = ['#d9cdb8', '#c9bba4'];
  for (const e of EDGES) {
    const P = e.p, off = (p, o, y) => [p.x + p.tz * o, p.y + y, p.z - p.tx * o];
    let dash = 0;
    for (let k = 0; k < P.length - 1; k++) {
      const a = P[k], b = P[k + 1], w = e.hw;
      asphalt.quad(off(a, w, .02), off(b, w, .02), off(b, 0, .05), off(a, 0, .05), colR[e.type]); asphalt.quad(off(a, 0, .05), off(b, 0, .05), off(b, -w, .02), off(a, -w, .02), colR[e.type]);
      if (e.type === 'desa') { for (const s of [1, -1]) { const q = [off(a, s * w, .0), off(b, s * w, .0), off(b, s * (w + 1.2), -.16), off(a, s * (w + 1.2), -.16)]; s > 0 ? asphalt.quad(q[3], q[2], q[1], q[0], '#a89268') : asphalt.quad(...q, '#a89268'); } }
      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, inter = other(mx, mz, e, 1.5);
      if (!inter && !(k % 2) && e.type !== 'desa' && e.type !== 'komplek') { const t = .16, c = '#fff4d8'; const a2 = { ...a }, b2 = { x: lerp(a.x, b.x, .85), y: lerp(a.y, b.y, .85), z: lerp(a.z, b.z, .85), tx: b.tx, tz: b.tz }; mark.quad(off(a2, t, .08), off(b2, t, .08), off(b2, -t, .08), off(a2, -t, .08), c); }
      if (!inter && e.type === 'utama') for (const s of [w - .5, -w + .5]) mark.quad(off(a, s + .09, .07), off(b, s + .09, .07), off(b, s - .09, .07), off(a, s - .09, .07), '#ffd24a');
      if (!inter && e.type === 'desa' && k % 3 === 0) for (const s of [1, -1]) mark.quad(off(a, s * (w - .25) + .1, .06), off(b, s * (w - .25) + .1, .06), off(b, s * (w - .25) - .1, .06), off(a, s * (w - .25) - .1, .06), '#efe6cf');
      if (e.sw && !a.br && !b.br) {
        // trotoar berkeramik, dipotong di persimpangan
        for (const s of [1, -1]) for (let q = 0; q < 2; q++) {
          const A = { x: lerp(a.x, b.x, q / 2), y: lerp(a.y, b.y, q / 2), z: lerp(a.z, b.z, q / 2), tx: a.tx, tz: a.tz }, D = { x: lerp(a.x, b.x, (q + 1) / 2), y: lerp(a.y, b.y, (q + 1) / 2), z: lerp(a.z, b.z, (q + 1) / 2), tx: b.tx, tz: b.tz };
          const cx = (A.x + D.x) / 2, cz = (A.z + D.z) / 2, tx = (a.tx + b.tx) / 2, tz = (a.tz + b.tz) / 2;
          if (other(cx + tz * s * (w + .4), cz - tx * s * (w + .4), e, .05) || other(cx + tz * s * (w + e.sw - .3), cz - tx * s * (w + e.sw - .3), e, .05)) continue;
          const i = s * w, j = s * (w + .35), o = s * (w + e.sw), cc = colW[(k * 2 + q) % 2], kerb = (k + q) % 2 ? '#f3efe6' : '#3f3b46';
          const T = (u, v, m, n, c) => s > 0 ? walk.quad(n, m, v, u, c) : walk.quad(u, v, m, n, c);
          T(off(A, i, .16), off(D, i, .16), off(D, j, .16), off(A, j, .16), kerb); T(off(A, j, .16), off(D, j, .16), off(D, o, .16), off(A, o, .16), cc);
          T(off(A, i, -.05), off(D, i, -.05), off(D, i, .16), off(A, i, .16), kerb); T(off(A, o, .16), off(D, o, .16), off(D, o, -.3), off(A, o, -.3), '#a3957e');
        }
      }
    }
  }
  // tambalan persimpangan + zebra cross
  for (const k in NODES) {
    const [x, z] = NODES[k], L = adj[k], w = Math.max(...L.map(l => l.e.hw)), t = L.find(l => l.e.hw === w).e.type, y = nodeY[k];
    const n = 20; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2; const r = w * 1.02; asphalt.quad([x, y + .055, z], [x + Math.cos(b) * r, y + .045, z + Math.sin(b) * r], [x + Math.cos(a) * r, y + .045, z + Math.sin(a) * r], [x, y + .055, z], colR[t]); }
    if (L.length > 2 && t !== 'desa' && t !== 'komplek') for (const l of L) {
      if (l.e.type === 'desa' || l.e.type === 'komplek') continue; const P = edgePts(l), p = P[Math.min(P.length - 1, 4)], dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), ux = dx / d, uz = dz / d, s = w + 3.4;
      if (d < w) continue; for (let i = -3; i <= 3; i++) { const o = i * l.e.hw / 3.7, cx = x + ux * s - uz * o, cz = z + uz * s + ux * o, hw = .42, hl = 1.5, py = y + .085; mark.quad([cx + ux * hl + uz * hw, py, cz + uz * hl - ux * hw], [cx - ux * hl + uz * hw, py, cz - uz * hl - ux * hw], [cx - ux * hl - uz * hw, py, cz - uz * hl + ux * hw], [cx + ux * hl - uz * hw, py, cz + uz * hl + ux * hw], '#f6eeda'); }
    }
  }
  const layer = (g, f) => { const mt = mats.world.clone(); mt.polygonOffset = true; mt.polygonOffsetFactor = f; mt.polygonOffsetUnits = f * 2; mt.side = THREE.DoubleSide; const m = new THREE.Mesh(g.build(), mt); m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); return m; };
  layer(walk, 0); layer(asphalt, -1); layer(mark, -3);
}
// pecahan jarak (0..1) sampai garis kamera menabrak bangunan
export function sight(ax, ay, az, bx, by, bz) {
  let best = 1; const mx = (ax + bx) / 2, mz = (az + bz) / 2, r = Math.hypot(bx - ax, bz - az) / 2 + .5;
  nearSolids(mx, mz, r, s => {
    if (s.ramp || s.low || (s.hx < .6 && s.hz < .6)) return; const [u0, v0] = toLocal(s, ax, az), [u1, v1] = toLocal(s, bx, bz); let t0 = 0, t1 = 1;
    for (const [a, b, h, l] of [[u0, u1, s.hx + .25, -s.hx - .25], [v0, v1, s.hz + .25, -s.hz - .25], [ay, by, s.y1 + .2, s.y0 - .2]]) { const d = b - a; if (Math.abs(d) < 1e-6) { if (a > h || a < l) return; continue; } let p = (l - a) / d, q = (h - a) / d; if (p > q) [p, q] = [q, p]; t0 = Math.max(t0, p); t1 = Math.min(t1, q); if (t0 > t1) return; }
    if (t0 > 0 && t0 < best) best = t0;
  });
  for (let k = 1; k <= 5; k++) { const t = k / 5; if (t > best) break; if (terrain(ax + (bx - ax) * t, az + (bz - az) * t) > ay + (by - ay) * t - .2) { best = Math.max(.1, (k - 1) / 5); break; } }
  return best;
}
