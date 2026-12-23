// Lapisan "sekali lagi": kombo, pangkat, target harian, orderan dadakan, Rusuh 90 Detik, upgrade & cat mobil.
import { NODES, path, route } from './map.js';
import { L } from './build.js';
import { CARS } from './cars.js';
import { langkahJenis as J, tepi, BAB } from './missions.js';
import { UI, $, el } from './ui.js';
import { S, music } from './audio.js';
import { iklan } from './iklan.js';
import { R, rng, clamp, dist2, rupiah } from './util.js';

let G; const N = v => Number.isFinite(v) ? v : 0;
export const DASAR = () => ({ xp: 0, naik: { mesin: 0, ban: 0, tangki: 0, bodi: 0 }, cat: {}, catPunya: [], harian: null, hari: 0, rekor: { kombo: 0, rusuh: 0 }, order: 0, runtun: 0, tips: 0, getar: true });
// simpanan lama atau rusak tetap aman: hanya isian yang bentuknya benar yang dipakai
export function pulihkan(s) { const d = DASAR(); if (!s || typeof s !== 'object') return d; for (const k of ['xp', 'hari', 'order', 'runtun', 'tips']) d[k] = Math.max(0, N(s[k])); for (const k in d.naik) d.naik[k] = clamp(Math.floor(N(s.naik?.[k])), 0, 3); for (const k in d.rekor) d.rekor[k] = Math.max(0, N(s.rekor?.[k])); if (s.cat && typeof s.cat === 'object') for (const k in s.cat) if (CARS[k] && CAT.some(c => c.w === s.cat[k])) d.cat[k] = s.cat[k]; if (Array.isArray(s.catPunya)) d.catPunya = s.catPunya.filter(w => CAT.some(c => c.w === w)); if (s.getar === false) d.getar = false; if (s.harian && Array.isArray(s.harian.L) && s.harian.L.every(q => TARGET[q.id])) d.harian = s.harian; return d; }

// ---------- pangkat ----------
const PANGKAT = ['Anak Bawang', 'Tukang Parkir', 'Kenek Angkot', 'Sopir Tembak', 'Juragan Bajai', 'Pembalap Gang', 'Penguasa Tikungan', 'Hantu Perempatan', 'Raja Klakson', 'Sesepuh Jalanan', 'Jenderal Aspal', 'Legenda Sukaribut'];
const ambang = l => Math.round(110 * l ** 1.65);
export const pangkat = () => { let l = 0; while (l < PANGKAT.length - 1 && G.sr.xp >= ambang(l + 1)) l++; const a = ambang(l), b = ambang(l + 1), mentok = l === PANGKAT.length - 1; return { l, nama: PANGKAT[l], isi: mentok ? 1 : (G.sr.xp - a) / (b - a), sisa: mentok ? 0 : b - G.sr.xp }; };
export function xp(n) { n = Math.round(n); if (n <= 0) return; const a = pangkat().l; G.sr.xp += n; const p = pangkat(); if (p.l > a) { let h = 0; for (let l = a + 1; l <= p.l; l++) h += 40 * l; G.uang += h; const buka = CAT.filter(c => c.l > a && c.l <= p.l).map(c => c.n); antri(() => { UI.spanduk('Naik pangkat!', `Sekarang kamu ${p.nama}. Hadiah ${h} kerupuk${buka.length ? ', cat ' + buka.join(' dan ') + ' terbuka' : ''}.`, 3400); S.menang(); iklan.senang(); }); } }
const M = () => G.M;
// spanduk bergantian: tunggu yang sedang tampil selesai dan pemain kembali ke permainan
function antri(fn) { const cek = () => { const s = UI.sampai - performance.now(); if (s > 0 || G.state !== 'main') { if (G.state !== 'menu') setTimeout(cek, Math.max(s + 80, 300)); } else fn(); }; setTimeout(cek, 60); }
const barPangkat = () => { const p = pangkat(); return el('div', { className: 'pangkat' }, el('b', {}, p.nama), el('i', {}, (() => { const u = el('u'); u.style.width = Math.round(p.isi * 100) + '%'; return u; })()), el('small', {}, p.sisa ? `${rupiah(p.sisa)} pengalaman lagi untuk naik pangkat` : 'Pangkat tertinggi. Hormat!')); };

// ---------- kombo ----------
const K = { n: 0, v: 0, t: 0, max: 1, nama: '' }; export const kombo = K;
const kali = () => Math.min(10, 1 + Math.floor(K.n / 3)), nilai = () => Math.round(K.v * kali());
export function aksi(p, nama) {
  if (!p || G.state !== 'main' || G.kunci) return; const a = kali(); K.n++; K.v += p * 10; K.max = 3.6 - kali() * .12; K.t = K.max; K.nama = nama; const b = kali(); if (b > a) { S.kombo(b); catat('kombo', b); const e = $('kombo'); e.classList.remove('naik'); void e.offsetWidth; e.classList.add('naik'); }
  if (nama === 'HANCUR') catat('hancur', 1); else if (nama === 'NYARIS') catat('nyaris', 1); else if (nama === 'LOLOS') catat('lolos', 1);
}
export function putus(diam) { if (K.n > 2 && !diam) { UI.popup('KOMBO PUTUS!'); S.putus(); } K.n = K.v = K.t = 0; }
function setor() {
  const v = nilai(), k = kali(); K.n = K.v = K.t = 0; if (!v) return; const d = M().def; if (d?.rusuh) { G.skor += v; if (v >= 400) UI.popup('+' + rupiah(v)); S.bank(k >> 1); tambahWaktu(); } else if (v >= 600) { const h = Math.min(60, Math.floor(v / 400)); G.uang += h; UI.popup(`KOMBO ${rupiah(v)}` + (h ? `  +${h} kerupuk` : '')); S.bank(k >> 1); xp(v / 120); }
  if (v > G.sr.rekor.kombo) { if (G.sr.rekor.kombo && v > 3000 && !d) UI.popup('REKOR KOMBO!'); G.sr.rekor.kombo = v; }
}
let layarK = '';
function gambarKombo() { const e = $('kombo'), ada = K.n > 0 && G.state === 'main'; if (e.hidden === ada) e.hidden = !ada; if (!ada) return; const k = kali(), s = k + '|' + K.v + K.nama; if (s !== layarK) { layarK = s; $('kKali').textContent = 'x' + k; $('kNilai').textContent = rupiah(nilai()); $('kNama').textContent = K.nama; e.style.setProperty('--w', ['#fff', '#ffcf3a', '#ff9d1e', '#ff5d8f', '#ff2f7d'][Math.min(4, k >> 1)]); } $('kBar').style.transform = `scaleX(${clamp(K.t / K.max, 0, 1).toFixed(3)})`; }

// ---------- nyaris nabrak ----------
function nyaris() {
  const c = G.pcar; if (!c || c.dead || c.speed < 12) return; const s = Math.sin(c.yaw), k = Math.cos(c.yaw); for (const o of G.cars) {
    if (o === c || o.dead || Math.abs(o.x - c.x) > 9 || Math.abs(o.z - c.z) > 9) continue; const dx = o.x - c.x, dz = o.z - c.z, u = Math.abs(dx * k - dz * s) - c.hx - Math.max(o.hx, o.hz * Math.abs(Math.sin(o.yaw - c.yaw))), v = Math.abs(dx * s + dz * k) - c.hz - o.hz, rel = Math.hypot(c.vx - o.vx, c.vz - o.vz);
    if (u < 1.15 && u > -.2 && v < 0 && rel > 11) o._ny = G.time; else if (v > .2 && o._ny && G.time - o._ny < .5) { if (G.time - (o._kena ?? -9) > 1 && G.time > (o._nj || 0)) { o._nj = G.time + 4; aksi(11, 'NYARIS'); S.tendang(); G.jamu = Math.min(1, G.jamu + .05); } o._ny = 0; }
  }
}

// ---------- target harian ----------
const TARGET = { kombo: ['Capai kombo x5', 5, 1], hancur: ['Hancurkan 40 barang', 40], drift: ['Drift total 20 detik', 20], terbang: ['Terbang total 8 detik', 8], nyaris: ['Nyaris nabrak 10 kali', 10], order: ['Selesaikan 2 orderan dadakan', 2], lolos: ['Lolos dari hansip', 1], kerupuk: ['Kumpulkan 150 kerupuk', 150], rusuh: ['Main Rusuh 90 Detik 2 kali', 2], skor: ['Skor 25.000 di Rusuh 90 Detik', 25000, 1], tendang: ['Tendang 10 kali kena sasaran', 10] };
const hariIni = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
export function harian() { const h = hariIni(); if (!G.sr.harian || G.sr.harian.tgl !== h) { const r = rng(h * 7 + 13), id = Object.keys(TARGET), P = []; while (P.length < 3) { const k = r.pick(id); if (!P.includes(k) && !(k === 'skor' && P.includes('rusuh')) && !(k === 'rusuh' && P.includes('skor'))) P.push(k); } G.sr.harian = { tgl: h, L: P.map(k => ({ id: k, n: 0, ok: false })), semua: false }; } return G.sr.harian; }
export function catat(id, n) { const h = harian(), q = h.L.find(q => q.id === id); if (!q || q.ok) return; const [t, m, puncak] = TARGET[id]; q.n = puncak ? Math.max(q.n, n) : q.n + n; if (q.n < m) return; q.n = m; q.ok = true; G.uang += 60; UI.popup('TARGET BERES! +60'); S.dapat(); xp(60); if (!h.semua && h.L.every(q => q.ok)) { h.semua = true; G.sr.hari++; const b = 150 + 25 * Math.min(6, G.sr.hari - 1); G.uang += b; antri(() => { UI.spanduk('Target harian tuntas!', `Bonus ${b} kerupuk. Target baru besok.`, 3000); S.menang(); }); } G.simpan(); }
export const daftarHarian = () => { const h = harian(); return el('ul', { className: 'target' }, ...h.L.map(q => { const [t, m] = TARGET[q.id], u = el('u'); u.style.width = Math.min(100, q.n / m * 100) + '%'; return el('li', { className: q.ok ? 'ok' : '' }, el('span', {}, t, el('i', {}, u)), el('b', {}, q.ok ? 'Beres' : `${rupiah(q.n)}/${rupiah(m)}`)); })); };
export function panelHarian(kembali) { UI.panel('Target hari ini', el('p', {}, 'Tiap target 60 kerupuk. Beres semua, dapat bonus. Daftarnya ganti tiap hari.'), daftarHarian(), el('h3', {}, 'Pangkatmu'), barPangkat(), el('p', { style: 'margin-top:12px' }, `Rekor Rusuh 90 Detik: ${rupiah(G.sr.rekor.rusuh)}. Kombo terbaik: ${rupiah(G.sr.rekor.kombo)}. Orderan selesai: ${G.sr.order}.`), el('div', { className: 'baris' }, el('button', { className: 'btn utama', on: kembali }, 'Kembali'))); }

// ---------- upgrade & cat ----------
const NAIK = { mesin: ['Mesin', 'Lebih kencang dan lebih galak'], ban: ['Ban', 'Lebih lengket di tikungan'], tangki: ['Tangki jamu', 'Jamu lebih awet'], bodi: ['Bodi', 'Lebih tahan tabrakan'] }, HARGA = [150, 350, 700];
const CAT = [{ n: 'Merah Cabai', w: '#e4402c' }, { n: 'Hijau Pandan', w: '#2f9d4f' }, { n: 'Biru Galon', w: '#3c78c9' }, { n: 'Kuning Kunyit', w: '#ffc21f' }, { n: 'Jambu', w: '#ff6fa5' }, { n: 'Toska', w: '#1fb5a6' }, { n: 'Putih Nasi', w: '#f3efe6' }, { n: 'Hitam Arang', w: '#3b3346' }, { n: 'Ungu Terong', w: '#7a3fd0', l: 2 }, { n: 'Oranye Senja', w: '#ff7a2b', l: 4 }, { n: 'Emas Kondangan', w: '#e0a92a', l: 7 }, { n: 'Tembaga Jenderal', w: '#b5532a', l: 10 }];
export const spek = s => { const u = G.sr.naik; return { top: s.top * (1 + .05 * u.mesin), acc: s.acc * (1 + .09 * u.mesin), grip: s.grip * (1 + .08 * u.ban), hp: Math.round(s.hp * (1 + .2 * u.bodi)) }; };
export const irit = () => 1 / (1 + .3 * G.sr.naik.tangki);
export const warna = k => G.sr.cat[k] ? [G.sr.cat[k]] : undefined;
const pasang = () => { const c = G.mycar; if (!c || c.gone) return; Object.assign(c.S, spek(CARS[c.kind])); c.hp = c.S.hp; c.colors = warna(c.kind); c.setDriver(c.driver); };
export function tabUpgrade(segar) { const u = G.sr.naik; return el('ul', {}, ...Object.entries(NAIK).map(([k, [n, ket]]) => { const l = u[k], h = HARGA[l], b = el('button', { className: 'btn', disabled: h == null || G.uang < h, on() { if (h == null || G.uang < h) return; G.uang -= h; u[k]++; pasang(); S.dapat(); G.simpan(); segar(); } }, h == null ? 'Mentok' : rupiah(h)); return el('li', {}, el('span', {}, `${n} `, el('em', { className: 'bintang' }, '●'.repeat(l) + '○'.repeat(3 - l)), el('small', {}, ket)), b); })); }
export function tabCat(segar) { const k = G.pakai || BAB[G.bab].mobil, kini = G.sr.cat[k], lv = pangkat().l, pilih = w => { if (w) G.sr.cat[k] = w; else delete G.sr.cat[k]; pasang(); G.simpan(); segar(); }; return el('div', {}, el('p', {}, `Mengecat ${CARS[k].nama}. Cat yang sudah dibeli bisa dipakai di semua mobil.`), el('div', { className: 'cat' }, el('button', { className: kini ? '' : 'on', on: () => pilih(null) }, el('i', { style: 'background:repeating-linear-gradient(45deg,#fff 0 6px,#ddd 6px 12px)' }), 'Asli'), ...CAT.map(c => { const punya = G.sr.catPunya.includes(c.w), kunci = c.l && lv < c.l, on = kini === c.w; return el('button', { className: on ? 'on' : '', disabled: kunci || (!punya && G.uang < 120), on() { if (!punya) { if (G.uang < 120) return; G.uang -= 120; G.sr.catPunya.push(c.w); S.dapat(); } pilih(c.w); } }, el('i', { style: 'background:' + c.w }), c.n, el('small', {}, on ? 'Dipakai' : punya ? 'Pakai' : kunci ? 'Pangkat ' + PANGKAT[c.l] : '120')); }))); }

// ---------- Rusuh 90 Detik ----------
const TAMBAH = [4000, 12000, 25000, 45000, 70000, 100000, 140000, 190000, 250000]; let tahap = 0;
function tambahWaktu() { while (tahap < TAMBAH.length && G.skor >= TAMBAH[tahap]) { tahap++; M().t += 8; UI.popup('+8 DETIK!'); S.dapat(); } }
const babak = { judul: 'Rusuh 90 Detik', rusuh: 1, hadiah: 0, di: () => tepi(L.monumen[0], L.monumen[1] + 42), langkah: () => [{
  begin(M) { if (!G.pcar) { G.masuk(G.mycar || G.panggil(true)); } const a = path(R.pick([['a1', 'a2'], ['a3', 'a4'], ['a2', 'a3'], ['b1', 'a1'], ['b4', 'a3']])), p = a[4], q = a[6], y = Math.atan2(q.x - p.x, q.z - p.z); G.pcar.place(p.x, p.z, y); G.cyaw = y; G.pcar.hp = G.pcar.S.hp; G.jamu = 1; G.skor = 0; tahap = 0; putus(true); this.cd = 3.4; M.t = null; M.target = null; G.kunci = true; music('kejar'); UI.tugas('Rangkai kombo: tabrak, drift, lompat!');
    for (const e of [['a1', 'a2'], ['a2', 'a3'], ['a3', 'a4'], ['a4', 'a1'], ['a1', 'c1'], ['a2', 'b3'], ['a3', 'b4'], ['a4', 'b2'], ['a3', 'c4'], ['a2', 'c2']]) { const r = path(e), m = R.int(5, Math.max(5, r.length - 9)), t = R.pick(['peti', 'tong', 'keranjang', 'cone', 'galon']), o = R.range(-2, 2); for (let i = 0; i < 4; i++) { const w = r[m + i]; if (w && dist2(w.x, w.z, p.x, p.z) > 14) G.props.add(t, w.x + (w.tz || 0) * o, w.z - (w.tx || 0) * o, 0, 'misi'); } } },
  tick(M, dt) { if (this.cd > 0) { const o = Math.ceil(this.cd - .4); this.cd -= dt; const n = Math.ceil(this.cd - .4); if (n !== o) { UI.popup(n > 0 ? String(n) : 'GAS!'); n > 0 ? S.tik() : S.peluit(); } if (this.cd <= .4 && G.kunci) { G.kunci = false; M.t = 90; } UI.hitung(''); return; } UI.hitung(rupiah(G.skor + nilai())); if (!G.pcar) { this.w = (this.w || 0) + dt; if (this.w > 9 && !G.buron) G.masuk(G.mycar || G.panggil(true)); } else this.w = 0; },
  end() { G.kunci = false; UI.hitung(''); } }] };
export function mulaiRusuh() { if (M().def) return; tolak(); const w = R.pick(['pagi', 'sore', 'malam']); G.dunia.set(w); M().mulai(babak, { ulang: 1, sepi: 1 }); }
const MEDALI = [[100000, 'Kerupuk Emas', '#e0a92a'], [45000, 'Kerupuk Perak', '#9aa3b5'], [15000, 'Kerupuk Tembaga', '#b5732a']];
export function akhirRusuh(kenapa) {
  const v = nilai(); K.n = K.v = K.t = 0; G.skor += v; const s = G.skor, lama = G.sr.rekor.rusuh, rekor = s > lama; if (rekor) G.sr.rekor.rusuh = s; const h = Math.min(250, Math.floor(s / 250)), x = Math.min(400, s / 130); G.uang += h; catat('rusuh', 1); catat('skor', s); xp(x); G.simpan(); G.state = 'jeda'; if (rekor) { S.menang(); iklan.senang(); } else S.kalah(); const md = MEDALI.find(m => s >= m[0]), lanjutMd = [...MEDALI].reverse().find(m => s < m[0]);
  const info = el('p', {}, `Dapat ${h} kerupuk.`), ganda = iklan.ada && h ? el('button', { className: 'btn', async on() { ganda.disabled = true; if (await iklan.putar('rewarded')) { G.uang += h; info.textContent = `Dapat ${h * 2} kerupuk.`; G.simpan(); ganda.remove(); } else ganda.textContent = 'Iklan belum tersedia'; } }, 'Tonton iklan, kerupuk x2') : '';
  const bagi = el('button', { className: 'btn', async on() { const t = `Aku dapat ${rupiah(s)} di Rusuh 90 Detik, Sukaribut: Gas Pol! Berani lawan?`; if (navigator.share && UI.touch) try { await navigator.share({ text: t }); return; } catch (e) { if (e?.name === 'AbortError') return; } /* halaman tertanam menolak berbagi: salin saja */ try { await navigator.clipboard.writeText(t); bagi.textContent = 'Teks disalin'; } catch { bagi.textContent = 'Gagal menyalin'; } } }, 'Bagikan skor');
  UI.panel(kenapa, el('div', { className: 'skor' }, el('b', { className: 'huruf' }, rupiah(s)), el('span', {}, rekor ? 'Rekor baru!' : `Rekormu ${rupiah(lama)}`)), md ? el('p', { className: 'medali' }, el('i', { style: 'background:' + md[2] }), md[1]) : '', lanjutMd ? el('p', {}, `${rupiah(lanjutMd[0] - s)} lagi untuk ${lanjutMd[1]}.`) : '', info, barPangkat(), el('div', { className: 'baris', style: 'margin-top:14px' }, el('button', { className: 'btn utama', on() { G.lanjut(); mulaiRusuh(); } }, 'Lagi!'), ganda, el('button', { className: 'btn', on() { G.bengkel(() => akhirUlang()); } }, 'Upgrade mobil'), bagi, el('button', { className: 'btn', on: selesai }, 'Selesai')));
  const panel = $('layar').firstChild; const akhirUlang = () => { UI.layar(panel); G.state = 'jeda'; };
}
function selesai() { G.dunia.set(G.tamat ? 'pagi' : BAB[G.bab].waktu); G.lanjut(); G.bebas(); iklan.putar('midgame'); }

// ---------- orderan dadakan ----------
const TUJUAN = { pasar: ['pasar', 0, 44], sekolah: ['sekolah', 0, 40], terminal: ['terminal', 0, 40], gudang: ['gudang', -40, 0], bengkel: ['bengkel', 0, 14], 'balai warga': ['balai', 0, 0], menara: ['menara', 0, 46], 'pos ronda': ['ronda', 0, 6], 'warung kopi': ['warkop', 0, 0], dermaga: ['dermaga', 0, -20], kandang: ['kandang', 0, 40] };
const LOOP = [['c3', 'a4', 'a1', 'b1', 'd1', 'c1', 'c2', 'd2', 'b3', 'b4', 'd4', 'c4', 'c3'], ['a1', 'a2', 'b3', 'b4', 'a3', 'c4', 'c3', 'a4', 'b2', 'b1', 'a1'], ['d3', 's1', 's2', 's3', 's4', 's5', 'e6', 'e5', 'd4', 'c4', 'c3', 'd3'], ['d1', 'h2', 'h3', 'h4', 'h5', 'd2', 'c2', 'c1', 'd1'], ['b2', 'w2', 'w4', 'w3', 'w1', 'b1', 'b2']];
const panjang = p => { let d = 0; for (let i = 1; i < p.length; i++) d += dist2(p[i].x, p[i].z, p[i - 1].x, p[i - 1].z); return d; };
const jarakKe = q => panjang([{ x: G.px, z: G.pz }, ...route(G.px, G.pz, q.x, q.z)]);
const ketat = () => Math.max(.74, 1 - G.sr.order * .012);
const BUAT = {
  antar() { const L2 = Object.entries(TUJUAN).map(([n, [k, x, z]]) => ({ n, q: tepi(L[k][0] + x, L[k][1] + z) })).filter(o => { const d = dist2(o.q.x, o.q.z, G.px, G.pz); return d > 110 && d < 380; }); if (!L2.length) return null; const o = R.pick(L2), rapuh = R.chance(.35), d = jarakKe(o.q), b = R.pick(rapuh ? [['Kue ultah Pak RW', 'Kue', 'Kuenya jadi bubur!'], ['Telur satu tray', 'Telur', 'Telurnya jadi dadar!'], ['Kerupuk satu karung', 'Kerupuk', 'Kerupuknya jadi remah!']] : [['Bakso keburu dingin'], ['Galon darurat'], ['Kunci rumah ketinggalan'], ['Kipas angin buat hajatan']]); return { judul: b[0], ket: `Antar ke ${o.n}`, hadiah: 35 + d / 9, langkah: () => [J.naik(), J.pergi(() => o.q, `Antar ke ${o.n}`, Math.round((d / (rapuh ? 11.5 : 14) + 14) * ketat()), rapuh ? { muatan: 1, isi: b[1], pecah: b[2] } : {})] }; },
  kejar() { let b = null; for (const ids of LOOP) { const p = path(ids); p.forEach((q, i) => { if (i > p.length - 12) return; const d = dist2(q.x, q.z, G.px, G.pz); if (d > 42 && d < 130 && (!b || d < b.d)) b = { ids, i, d }; }); } if (!b) return null; const [judul, ket, kind, o] = R.pick([['Kurir curang!', 'Tabrak vannya 3 kali', 'vanbangun', {}], ['Jagung curian!', 'Tabrak truknya 3 kali', 'truk', { jatuh: 'jagung', bunyi: ['JAGUNGNYA!', 'POPCORN!', 'TUMPAH!'], mobil: { opt: { jagung: 1 } } }], ['Bajai kabur belum bayar!', 'Tabrak bajainya 3 kali', 'bajaj', {}]]); return { judul, ket, hadiah: 70, langkah: () => [J.naik(), J.kejar(kind, b.ids, 3, ket, Math.round(75 * ketat()), { mulai: b.i, v: 14.5, ...o })] }; },
  kumpul() { const n = R.pick(Object.keys(NODES)), [x, z] = NODES[n], d = dist2(x, z, G.px, G.pz); if (d < 130 || d > 300) return null; const r = route(G.px, G.pz, x, z); if (r.length < 24) return null; const jl = panjang(r), k = Math.min(9, Math.floor(jl / 26)), P = Array.from({ length: k }, (_, i) => r[Math.round(5 + i * (r.length - 8) / k)]); return { judul: 'Belanjaan tercecer', ket: `Pungut ${k} belanjaan di jalan`, hadiah: 30 + k * 5, langkah: () => [J.naik(), J.ambil(['cabai', 'bawang', 'kelapa', 'tempe', 'jagung'], () => P, 'Pungut belanjaan yang tercecer', Math.round((jl / 12.5 + 16) * ketat()))] }; },
  razia() { const P = Object.values(NODES).map(([x, z]) => ({ x, z, d: dist2(x, z, G.px, G.pz) })).filter(q => q.d > 22).sort((a, b) => a.d - b.d).slice(0, 4); if (P[3].d > 230) return null; return { judul: 'Razia pajangan', ket: 'Hancurkan 4 weker BANGUN+', hadiah: 65, langkah: () => [J.naik(), J.hancurkan('standee', () => P.map(q => tepi(q.x + 15, q.z + 15, .4)), 'Hancurkan pajangan weker', Math.round((P[3].d / 6 + 42) * ketat()))] }; },
  siaran() { return { judul: 'Siaran langsung!', ket: 'Hibur penonton 50 detik', hadiah: 60, langkah: () => [J.naik(), J.aksi(Math.min(150, 90 + G.sr.order * 3), 'Drift, loncat, hancurkan barang!', 50)] }; },
};
const kartu = v => { if ($('order').hidden === v) { $('order').hidden = !v; document.body.classList.toggle('tawar', v); } };
const O = { t: 16, tawar: null, sisa: 0, akhir: '' };
function tawarkan() { const ids = Object.keys(BUAT).filter(k => k !== O.akhir); for (let i = 0; i < 9; i++) { const k = R.pick(ids), d = BUAT[k](); if (!d) continue; O.akhir = k; const bonus = 1 + .1 * Math.min(10, G.sr.runtun); d.hadiah = Math.round(d.hadiah * bonus / 5) * 5; d.order = 1; d.di = () => tepi(G.px, G.pz); O.tawar = d; O.sisa = 15; $('oJudul').textContent = d.judul; $('oKet').textContent = `${d.ket}. ${d.hadiah} kerupuk.`; kartu(true); S.pilih(); setTimeout(() => S.pilih(), 220); return; } O.t = 6; }
export const tolak = () => { O.tawar = null; O.t = R.range(...(G.tamat ? [16, 28] : [34, 58])); kartu(false); };
export function terima() { const d = O.tawar; if (!d || G.state !== 'main' || M().def || G.buron) return; tolak(); M().mulai(d, { ulang: 1 }); }
export function orderBeres(d) { G.sr.order++; G.sr.runtun++; G.uang += d.hadiah; catat('order', 1); UI.spanduk('Orderan beres!', `${d.hadiah} kerupuk` + (G.sr.runtun > 1 ? `. ${G.sr.runtun} beruntun, bayaran berikutnya naik.` : '.'), 2200); S.menang(); xp(70); G.simpan(); O.t = Math.min(O.t, 22); }
export function orderGagal(kenapa) { G.sr.runtun = 0; UI.popup(kenapa); UI.popup('ORDERAN BATAL'); }
function order(dt) { const bisa = G.state === 'main' && !M().def && !G.buron && (G.tamat || G.bab > 0 || G.misi > 0); if (!bisa) { if (O.tawar && G.state !== 'jeda') tolak(); kartu(!!O.tawar && G.state === 'main'); return; } if (O.tawar) { kartu(true); O.sisa -= dt; $('oBar').style.transform = `scaleX(${clamp(O.sisa / 15, 0, 1).toFixed(3)})`; if (O.sisa <= 0) tolak(); } else if ((O.t -= dt) <= 0) tawarkan(); }

// ---------- petunjuk pemula ----------
const h = (a, b) => () => UI.touch ? a : b; let jalan = 0, tahan = 0;
const TIPS = [
  [h('Geser stik kiri untuk jalan', 'W A S D untuk jalan'), () => jalan > 4 || !!G.pcar], [h('Temui warga bertanda seru, lalu tekan BICARA', 'Temui warga bertanda seru, lalu tekan E'), () => !!M().def || !!G.pcar], [h('Dekati mobilmu, lalu tekan NAIK', 'Dekati mobilmu, lalu tekan E'), () => !!G.pcar],
  [h('Tahan GAS, belok pakai stik kiri', 'Tahan W untuk gas, A dan D untuk belok'), () => G.pcar && G.pcar.speed > 11], [h('Tahan JAMU untuk melesat', 'Tahan Shift untuk minum jamu dan melesat'), () => G.pcar?.boost], [h('Tahan DRIFT sambil belok', 'Tahan Spasi sambil belok untuk drift'), () => G.pcar?.hand && G.pcar.speed > 8], [h('Rangkai tabrakan, drift, dan lompatan jadi KOMBO', 'Rangkai tabrakan, drift, dan lompatan jadi KOMBO'), () => K.n > 2],
];
function tips(dt) { const e = $('tips'), i = G.sr.tips; if (i >= TIPS.length || G.state !== 'main' || G.kunci) { e.hidden = true; return; } if (!G.pcar) jalan += G.pspeed * dt; tahan += dt; const [t, ok] = TIPS[i]; if (ok() || (i === 6 && tahan > 14)) { G.sr.tips++; tahan = 0; if (G.sr.tips >= TIPS.length) G.simpan(); return; } if (i > 2 && !G.pcar) { e.hidden = true; return; } if (e._t !== t()) { e._t = t(); e.textContent = e._t; } e.hidden = tahan < .5; }

// ---------- putaran ----------
let simpanT = 0;
export function step(dt) {
  if (G.state === 'main') { const c = G.pcar; if (K.n) { if (!(c && (!c.on || (c.speed > 9 && Math.abs(c.vl) > 4.5)))) K.t -= dt; if (K.t <= 0) setor(); } nyaris(); if ((simpanT += dt) > 15) { simpanT = 0; G.simpan(); } } order(dt); tips(dt); gambarKombo(); iklan.bermain(G.state === 'main' || G.state === 'bicara');
}
export const kotakPangkat = barPangkat;
export function pasangSeru(g) { G = g; $('oYa').onclick = () => { S.klik(); terima(); }; $('oTidak').onclick = () => { S.klik(); tolak(); }; }
