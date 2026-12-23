// Warga Sukaribut: model bertulang prosedural + animasi prosedural.
import * as THREE from 'three';
import { Geo, mats } from './geo.js';
import { damp, clamp, lerp, R, TAU } from './util.js';

const HIP = .6, NECK = 1.12, HEAD = 1.44, INK = '#2a1230';
const BONES = [[0, HIP, 0, -1], [0, .78, 0, 0], [0, NECK, 0, 1], [.25, 1.02, 0, 1], [.25, .8, 0, 3], [-.25, 1.02, 0, 1], [-.25, .8, 0, 5], [.12, HIP, 0, 0], [.12, .33, 0, 7], [-.12, HIP, 0, 0], [-.12, .33, 0, 9], [0, 1.27, .26, 2], [0, 1.48, .24, 2], [0, 1.6, .26, 2]];
const cylG = new THREE.CylinderGeometry(1, 1, 1, 9, 6, true), cyl2 = (a, b) => { const g = cylG.clone(), P = g.attributes.position; for (let k = 0; k < P.count; k++) { const t = P.getY(k) + .5, r = lerp(b, a, t); P.setX(k, P.getX(k) * r); P.setZ(k, P.getZ(k) * r); } return g; };
const st = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function limb(g, x, y1, y0, r1, r0, c, up, lo, mid, soft = .07, split) {
  g.weightFn = (X, Y) => [up, lo, 1 - st(mid - soft, mid + soft, Y)];
  if (split) { const [ys, c2] = split; g.add(cyl2(r1, lerp(r1, r0, (y1 - ys) / (y1 - y0))), c, x, (y1 + ys) / 2, 0, 1, y1 - ys, 1); g.add(cyl2(lerp(r1, r0, (y1 - ys) / (y1 - y0)) * .86, r0), c2, x, (ys + y0) / 2, 0, 1, ys - y0, 1); }
  else g.add(cyl2(r1, r0), c, x, (y1 + y0) / 2, 0, 1, y1 - y0, 1);
  g.weightFn = null;
}
// spesifikasi -> geometri
function buildBody(s) {
  const g = new Geo({ skin: true }), sk = s.skin, b = s.belly || 1, dark = s.skin2 || sk;
  // kaki
  for (const [x, u, l] of [[.12, 7, 8], [-.12, 9, 10]]) {
    limb(g, x, HIP + .04, .1, .115, .075, s.pants, u, l, .33, .07, s.shorts ? [.36, sk] : null);
    g.bone = l; if (s.sandal) { g.ball(x, .085, .05, .085, .06, .14, sk, 8, 6); g.rbox(x, .03, .05, .19, .06, .34, .03, s.sandal); g.noOl(() => g.box(x, .115, .09, .16, .035, .05, s.sandal2 || '#fff')); } else { g.ball(x, .085, .06, .1, .085, .17, s.shoe || '#3b2f44', 9, 6); g.noOl(() => g.box(x, .025, .06, .19, .05, .32, '#fff4dd')); }
  }
  // badan
  g.weightFn = (x, y) => [0, 1, st(.58, .82, y)];
  const w = .235, prof = [[.001, HIP - .08], [w * .9 * b, HIP - .06], [w * 1.08 * b, .7], [w * 1.05 * lerp(1, b, .7), .84], [w * .95, .98], [w * .72, 1.07], [.09, 1.12], [.001, 1.13]];
  g.lathe(prof, s.shirt, 14, 0, 0, b > 1.1 ? .03 : 0, 1, .82 * (b > 1.1 ? 1.12 : 1), s.shirt2);
  if (s.kemeja) g.noOl(() => { g.box(0, .84, .82 * w * b * 1.12 + .02, .035, .44, .02, s.kemeja, 0, -.1); for (let k = 0; k < 4; k++) g.ball(0, .68 + k * .1, .82 * w * b * 1.15 + .03 - Math.max(0, k - 1) * .016, .016, .016, .01, INK, 6, 4); });
  if (s.saku) g.noOl(() => { for (const q of [-1, 1]) g.rbox(q * .11, .9, .2 * b, .12, .11, .03, .02, s.saku); });
  g.weightFn = null; g.bone = 0; if (s.sabuk) g.lathe([[w * 1.1 * b, .6], [w * 1.12 * b, .63], [w * 1.1 * b, .67]], s.sabuk, 14, 0, 0, b > 1.1 ? .03 : 0, 1, .86 * (b > 1.1 ? 1.1 : 1));
  // rok / sarung
  if (s.rok) {
    const [y0, r0, c1, c2, stripes] = s.rok; const top = .72;
    g.weightFn = (x, y) => y > HIP ? [0, 0, 0] : [0, x > 0 ? 7 : 9, st(HIP, y0, y) * .72 * clamp(Math.abs(x) / .12, .35, 1)];
    const n = stripes || 1; for (let k = 0; k < n; k++) { const a = lerp(y0, top, k / n), bb = lerp(y0, top, (k + 1) / n), ra = lerp(r0, w * 1.06 * b, k / n), rb = lerp(r0, w * 1.06 * b, (k + 1) / n); g.lathe([[ra, a], [rb, bb]], k % 2 ? c2 : c1, 16, 0, 0, b > 1.1 ? .02 : 0, 1, .86); } g.noOl(() => g.lathe([[.001, y0 + .01], [r0 * .98, y0]], c2, 16, 0, 0, 0, 1, .86)); g.weightFn = null;
  }
  // lengan
  for (const [x, u, l] of [[.25, 3, 4], [-.25, 5, 6]]) {
    g.bone = u; g.ball(x * .95, 1.01, 0, .095, .09, .09, s.shirt, 9, 6);
    limb(g, x, 1.03, .6, .08, .058, s.shirt, u, l, .8, .06, s.sleeve === 'panjang' ? null : [s.sleeve === 'buntung' ? 1 : .86, sk]);
    g.bone = l; g.ball(x, .54, .01, .078, .09, .066, sk, 9, 7); g.ball(x - Math.sign(x) * .05, .56, .05, .03, .045, .03, sk, 6, 5);
  }
  if (s.apron) { g.weightFn = (x, y) => [0, 1, st(.58, .82, y)]; g.noOl(() => { g.rbox(0, .72, .2 * b, .36 * b, .5, .06, .03, s.apron); g.box(0, .66, .24 * b, .2, .12, .02, '#fff'); g.box(.1, 1, .17, .035, .16, .03, s.apron); g.box(-.1, 1, .17, .035, .16, .03, s.apron); }); g.weightFn = null; }
  g.bone = 1; s.torso?.(g);
  // kepala
  g.bone = 2; const [hx, hy, hz] = s.head || [.27, .31, .26], jaw = s.jaw || .9;
  g.cyl(0, 1.14, 0, .085, .1, .12, dark, 8); g.ball(0, HEAD + .03, 0, hx, hy, hz, sk, 16, 12); g.ball(0, HEAD - .13, .025, hx * jaw, hy * .56, hz * .94, sk, 14, 9);
  if (!s.hijab) for (const q of [-1, 1]) g.ball(q * hx * .98, HEAD, -.01, .045, .075, .055, dark, 8, 6);
  g.ball(0, HEAD - .045, hz + .045, ...(s.nose || [.075, .065, .075]), s.noseC || dark, 10, 7);
  if (s.pipi !== 0) g.noOl(() => { for (const q of [-1, 1]) g.ball(q * hx * .66, HEAD - .1, hz * .76, .055, .038, .03, s.pipi || '#ff8f7a', 8, 5); });
  const ey = HEAD + .055, ex = s.eyeX || .108;
  g.bone = 12; for (const q of [-1, 1]) { g.useOl = false; g.ball(q * ex, ey, hz * .86, .078, .092, .045, INK, 10, 8); g.ball(q * ex, ey, hz * .86 + .008, .068, .082, .045, '#fff', 10, 8); g.ball(q * ex * .9, ey - .012, hz * .86 + .042, .034, .044, .018, INK, 8, 6); g.ball(q * ex * .9 + .012, ey + .008, hz * .86 + .058, .011, .013, .006, '#fff', 5, 4); g.useOl = true; }
  g.bone = 2; g.noOl(() => { for (const q of [-1, 1]) g.dome(q * ex, ey + .028, hz * .86 + .004, .082, .072, .058, dark, 10, 4, .35); }); // kelopak kantuk
  g.bone = 13; for (const q of [-1, 1]) g.noOl(() => g.rbox(q * ex, HEAD + .175, hz * .9, .13, s.browH || .036, .05, .016, s.brow || INK, 0, 0, -q * .12));
  g.bone = 11; g.noOl(() => { g.ball(0, 1.265, hz * .9 + .012, .085, .045, .03, INK, 10, 6); g.ball(0, 1.25, hz * .9 + .022, .05, .02, .026, '#ff6b7d', 8, 5); g.box(0, 1.288, hz * .9 + .034, .09, .016, .012, '#fff'); });
  g.bone = 2; const H = HEAD;
  if (s.kumis) { g.ball(.06, H - .115, hz + .028, .085, .035, .035, s.kumis, 8, 5, null, 0, 0, -.25); g.ball(-.06, H - .115, hz + .028, .085, .035, .035, s.kumis, 8, 5, null, 0, 0, .25); }
  if (s.janggut) g.ball(0, 1.19, hz * .75, .1, .1, .07, s.janggut, 8, 6);
  if (s.kaca) { g.noOl(() => { for (const q of [-1, 1]) g.tor(q * ex, ey, hz * .86 + .062, .098, .014, s.kaca, 0, 0, 0, 14, 5); g.box(0, ey + .01, hz * .86 + .066, .05, .018, .018, s.kaca); }); }
  if (s.hitam) g.noOl(() => { for (const q of [-1, 1]) g.rbox(q * ex, ey, hz * .86 + .05, .19, .14, .05, .04, '#1c1424'); g.box(0, ey + .03, hz * .9 + .03, .1, .03, .03, '#1c1424'); });
  const h = s.hair || '#241824';
  switch (s.gaya) {
    case 'pendek': g.dome(0, H + .05, -.02, hx * 1.05, hy * .98, hz * 1.08, h, 14, 6, -.22); break;
    case 'jambul': g.dome(0, H + .04, -.02, hx * 1.05, hy * .95, hz * 1.08, h, 14, 6, -.25); for (let k = 0; k < 7; k++) g.cone((k - 3) * .072, H + .36 + (k % 2) * .05, .07 - Math.abs(k - 3) * .03, .085, .26, k % 2 ? (s.hair2 || h) : h, 6, .55, 0, -(k - 3) * .16); break;
    case 'panjang': g.dome(0, H + .05, -.02, hx * 1.08, hy, hz * 1.1, h, 14, 6, -.22); g.rbox(0, H - .1, -.17, .5, .56, .18, .08, h); g.ball(0, H + .3, -.08, .1, .08, .1, s.hair2 || h, 8, 6); break;
    case 'konde': g.dome(0, H + .05, -.02, hx * 1.06, hy, hz * 1.1, h, 14, 6, -.2); g.ball(0, H + .16, -.29, .15, .15, .13, h, 10, 7); g.noOl(() => g.rod([-.18, H + .24, -.3], [.18, H + .1, -.3], .016, '#ffcf3a')); break;
    case 'kribo': for (const [x, y, z, r] of [[0, .24, -.04, .33], [.22, .12, -.05, .22], [-.22, .12, -.05, .22], [0, .1, -.22, .24]]) g.ico(x, H + y, z, r, r * .9, r, h, 1); break;
    case 'botak': g.noOl(() => { for (const q of [-1, 1]) g.ball(q * hx * .93, H + .03, -.08, .06, .12, .13, h, 8, 6); for (let k = -2; k <= 2; k++) g.box(k * .05, H + .335, .0, .012, .02, .34, h, 0, 0, 0); }); break;
  }
  if (s.hijab) { const c = s.hijab, c2 = s.hijab2 || c; g.push(0, 0, -.03); g.dome(0, H + .05, 0, hx * 1.2, hy * 1.12, hz * 1.24, c, 16, 7, -.24); g.pop(); g.ball(0, H - .02, -.11, hx * 1.17, hy * 1.08, hz * .98, c, 14, 10); g.tor(0, H - .0, hz * .42, .268, .075, c, .12, 0, 0, 18, 7); g.ball(0, H - .3, .06, .22, .12, .21, c, 12, 8); g.bone = 1; g.lathe([[.31, .84], [.29, .93], [.2, 1.06], [.12, 1.14]], c, 16, 0, 0, .01, 1, .86, c2); g.noOl(() => g.lathe([[.315, .84], [.312, .87]], c2, 16, 0, 0, .012, 1, .87)); g.bone = 2; }
  switch (s.topi) {
    case 'peci': g.cyl(0, H + .3, -.01, .24, .262, .2, '#1f1a2b', 16, -.06); g.noOl(() => g.cyl(0, H + .215, -.005, .266, .266, .03, '#3f7f5a', 16, -.06)); break;
    case 'hansip': g.dome(0, H + .19, 0, .3, .22, .31, s.topiC || '#3d7a45', 16, 6); g.cyl(0, H + .19, .03, .36, .36, .035, s.topiC || '#3d7a45', 16); g.noOl(() => g.ball(0, H + .29, .285, .045, .05, .02, '#ffcf3a', 6, 5)); break;
    case 'caping': g.cone(0, H + .32, 0, .56, .3, '#e8c779', 18, 0, 0, 0, '#c99b4a'); break;
    case 'bucket': g.cyl(0, H + .27, 0, .22, .285, .2, s.topiC || '#ff9d2e', 14); g.cyl(0, H + .17, 0, .29, .4, .07, s.topiC || '#ff9d2e', 14); break;
    case 'topi': g.dome(0, H + .12, -.01, .29, .24, .29, s.topiC || '#e4402c', 14, 6); g.rbox(0, H + .14, .3, .36, .03, .24, .015, s.topiC2 || '#fff'); break;
    case 'helm': g.dome(0, H + .02, -.01, .33, .37, .34, s.topiC || '#1fa38f', 16, 7); g.cyl(0, H + .02, -.01, .335, .335, .05, '#2a2233', 16); g.noOl(() => g.rbox(0, H + .17, .3, .46, .07, .06, .02, '#2a2233')); break;
    case 'fedora': g.cyl(0, H + .33, 0, .22, .27, .26, s.topiC || '#5b3a86', 14); g.cyl(0, H + .2, 0, .46, .46, .035, s.topiC || '#5b3a86', 18); g.noOl(() => g.cyl(0, H + .24, 0, .278, .278, .07, '#ffcf3a', 14)); break;
  }
  if (s.headset) { g.tor(0, H + .06, 0, .315, .028, s.headset, 0, 0, 0, 16, 6, Math.PI); for (const q of [-1, 1]) g.cyl(q * .31, H + .02, 0, .095, .095, .08, s.headset, 12, 0, 0, Math.PI / 2); }
  s.extra?.(g); return g;
}

export const CAST = {
  tarjo: { nama: 'Pak Tarjo', skin: '#b9764a', skin2: '#a4633b', belly: 1.32, jaw: 1.06, shirt: '#fff8ea', sleeve: 'buntung', pants: '#a4633b', sandal: '#2f7bbf', sandal2: '#fff', rok: [.16, .3, '#8e2f4d', '#2d6f86', 7], sabuk: '#ffcf3a', kumis: '#2a1a24', topi: 'peci', gaya: 'pendek', nose: [.1, .085, .09], noseC: '#c97a55', browH: .055, h: 1, pitch: 120, extra: g => { g.bone = 1; g.tor(0, .97, .02, .26, .022, '#ff9d2e', 1.0, .5, 0, 16, 5); g.cyl(-.2, .72, .22, .045, .06, .2, '#59606e', 8, .3); } },
  rini: { nama: 'Bu Rini', skin: '#cf9163', skin2: '#bd7d50', belly: 1.14, shirt: '#1f9d8a', shirt2: '#2bb89f', sleeve: 'panjang', pants: '#0e5f5a', sandal: '#ff5d8f', rok: [.1, .32, '#0f7d72', '#ff9d2e', 1], apron: '#ffcf3a', hijab: '#ff5d8f', hijab2: '#ffd0de', kaca: '#5b2a86', nose: [.062, .055, .065], h: .97, pitch: 230, extra: g => { g.bone = 6; g.rod([-.25, .52, .06], [-.25, .56, .5], .018, '#8a5a35'); g.rbox(-.25, .575, .57, .13, .02, .17, .01, '#c9d3da', 0, -.1); } },
  gilang: { nama: 'Gilang', skin: '#a9683f', skin2: '#94572f', head: [.25, .31, .25], jaw: .82, belly: .9, shirt: '#7a3fd0', shirt2: '#9b63ea', sleeve: 'panjang', pants: '#2d3a5e', shorts: 1, shoe: '#ff5d3a', gaya: 'jambul', hair: '#2a1a2e', hair2: '#35d0c0', headset: '#ffcf3a', nose: [.055, .07, .075], h: 1.02, pitch: 185, extra: g => { g.bone = 1; g.ball(0, 1.06, -.15, .2, .12, .12, '#9b63ea', 10, 6); g.noOl(() => { g.rbox(0, .84, .2, .2, .16, .03, .03, '#ffcf3a'); g.box(-.025, .84, .222, .03, .1, .02, '#2a1230'); g.box(.03, .84, .222, .06, .03, .02, '#2a1230', 0, 0, .5); }); } },
  broto: { nama: 'Pak RW Broto', skin: '#c58a5e', belly: 1.5, jaw: 1.16, shirt: '#c9b27c', saku: '#b59d66', kemeja: '#b59d66', pants: '#a8925e', shoe: '#2a2233', gaya: 'botak', kumis: '#777', sabuk: '#3b2f44', nose: [.085, .1, .09], pipi: '#ff7a6a', h: 1.02, pitch: 95 },
  udin: { nama: 'Hansip Udin', skin: '#a5673f', belly: .95, shirt: '#4a8f52', saku: '#3d7a45', kemeja: '#3d7a45', pants: '#3d7a45', shoe: '#1c1424', topi: 'hansip', gaya: 'pendek', sabuk: '#1c1424', kumis: '#1c1424', nose: [.06, .06, .11], h: 1.08, pitch: 150 },
  sari: { nama: 'Mbak Sari', skin: '#d59a6e', shirt: '#ff9d2e', shirt2: '#ffcf3a', pants: '#7a3a6a', sandal: '#1fa38f', rok: [.12, .3, '#c2235c', '#8f1747', 5], gaya: 'konde', apron: '#fff4dd', nose: [.055, .05, .06], pipi: '#ff6f86', h: .96, pitch: 250 },
  codet: { nama: 'Bang Codet', skin: '#8f5733', belly: 1.12, shirt: '#3c57b8', pants: '#33498f', saku: '#2f4692', shoe: '#2a2233', gaya: 'kribo', janggut: '#241824', nose: [.08, .07, .08], h: 1.06, pitch: 105, extra: g => { g.bone = 2; g.noOl(() => g.rbox(.15, 1.36, .235, .12, .05, .02, .01, '#ffe0c2', .4, 0, .4)); } },
  koko: { nama: 'Koko Ruyuk', skin: '#e9d6b8', belly: .92, shirt: '#5b3a86', shirt2: '#7a56b0', sleeve: 'panjang', pants: '#3b2560', shoe: '#ffb52e', rok: [.14, .3, '#5b3a86', '#4b2e72', 1], topi: 'fedora', gaya: null, hitam: 1, nose: [.01, .01, .01], h: 1.34, pitch: 320, pipi: 0, extra: g => { g.bone = 2; g.ball(0, 1.3, .1, .28, .17, .24, '#ffcf3a', 12, 8); g.bone = 1; g.tor(0, 1.13, 0, .2, .09, '#ffcf3a', Math.PI / 2, 0, 0, 14, 7); g.noOl(() => { for (let k = 0; k < 5; k++) g.ball(.0, .65 + k * .1, .22, .022, .022, .014, '#ffcf3a', 6, 4); }); g.box(.33, 1.06, 0, .2, .06, .22, '#ffcf3a'); g.box(-.33, 1.06, 0, .2, .06, .22, '#ffcf3a'); } },
};
// warga umum
export const CROWD = [
  { skin: '#b9764a', shirt: '#e4402c', pants: '#3b4d7a', gaya: 'pendek', sandal: '#fff', shorts: 1 },
  { skin: '#cf9163', shirt: '#4a6bd1', shirt2: '#7f9df0', sleeve: 'panjang', pants: '#2f3f70', hijab: '#ffcf3a', hijab2: '#ff9d2e', rok: [.1, .3, '#4a6bd1', '#37509e', 1], sandal: '#e4402c', nose: [.055, .05, .06] },
  { skin: '#8f5733', belly: 1.3, shirt: '#fff4dd', kemeja: '#e8d9b8', pants: '#6b4b3a', gaya: 'botak', kumis: '#555', shoe: '#3b2f44' },
  { skin: '#a5673f', shirt: '#1fa38f', pants: '#c9b27c', topi: 'caping', sandal: '#8a5a35', gaya: 'pendek', kumis: '#222' },
  { skin: '#d59a6e', shirt: '#ff86b4', shirt2: '#ffc0d8', pants: '#5b4a9c', gaya: 'panjang', shoe: '#fff', nose: [.05, .048, .055] },
  { skin: '#b07045', shirt: '#ffb52e', pants: '#2d7f86', gaya: 'kribo', shoe: '#e4402c', shorts: 1 },
  { skin: '#c58a5e', belly: 1.2, shirt: '#8fd158', shirt2: '#c5ec7d', sleeve: 'panjang', pants: '#3f7f5a', hijab: '#1fa38f', hijab2: '#bff0dc', rok: [.1, .34, '#3f7f5a', '#2f6246', 1], sandal: '#ffcf3a', nose: [.06, .055, .06] },
  { skin: '#96603a', head: [.25, .3, .25], shirt: '#fff', shirt2: '#dfe8f0', pants: '#c2433a', shorts: 1, gaya: 'pendek', topi: 'topi', topiC: '#c2433a', shoe: '#1c1424', h: .74 },
  { skin: '#b9764a', shirt: '#2a2233', pants: '#4a6bd1', gaya: 'jambul', hair2: '#ff5d8f', shoe: '#ffcf3a' },
  { skin: '#c98a5c', shirt: '#ff7a2b', sleeve: 'panjang', pants: '#333c55', topi: 'helm', topiC: '#ff7a2b', gaya: null, shoe: '#2a2233' },
];
const gCache = new Map();
function geos(id, s) { let g = gCache.get(id); if (!g) { const b = buildBody(s); g = [b.build(), b.buildOutline()]; gCache.set(id, g); } return g; }
const MO = mats.outline.clone(); MO.onBeforeCompile = mats.outline.onBeforeCompile; MO.customProgramCacheKey = () => 'olskin';

const Q = {}; // kumpulan pose target
const Z14 = () => Array.from({ length: 14 }, () => [0, 0, 0]);
export class Char {
  constructor(id) {
    const s = typeof id === 'number' ? CROWD[id % CROWD.length] : CAST[id]; this.spec = s; this.id = id;
    const [g, o] = geos(id, s); this.bones = BONES.map(() => new THREE.Bone());
    BONES.forEach(([x, y, z, p], k) => { const b = this.bones[k]; if (p >= 0) { const q = BONES[p]; b.position.set(x - q[0], y - q[1], z - q[2]); this.bones[p].add(b); } else b.position.set(x, y, z); });
    this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.root.add(this.tilt); this.tilt.add(this.bones[0]);
    this.tilt.updateMatrixWorld(true); const sk = new THREE.Skeleton(this.bones); this.skel = sk;
    this.mesh = new THREE.SkinnedMesh(g, mats.toon); this.line = new THREE.SkinnedMesh(o, MO);
    for (const m of [this.mesh, this.line]) { this.tilt.add(m); m.bind(sk, new THREE.Matrix4()); m.frustumCulled = false; } this.mesh.castShadow = true;
    this.h = s.h || .94 + R() * .14; this.root.scale.setScalar(this.h); this.P = Z14(); this.C = Z14(); this.phase = R() * 9; this.blink = R() * 4; this.talk = 0; this.mood = 0; this.mouth = .3; this.t = R() * 10; this.hipY = 0; this.squash = 1; this.kickT = 0; this.id = id;
  }
  // mode: idle, jalan, lompat, setir, panik, joget, lambai, tidur, jungkir
  pose(mode, speed, dt) {
    const P = this.P, t = this.t += dt; for (const q of P) q[0] = q[1] = q[2] = 0; let hip = 0, k = 14; const s = Math.sin;
    P[3][2] = .16; P[5][2] = -.16;
    if (mode === 'jalan') {
      const run = clamp((speed - 2.6) / 3.5, 0, 1); this.phase += dt * lerp(5.2, 7.4, run) * clamp(speed / lerp(2, 6, run), .4, 1.5) * 1.25; const a = this.phase, S = s(a), A = lerp(.62, 1.02, run) * clamp(speed / 1.4, 0, 1);
      P[7][0] = -S * A; P[9][0] = S * A; P[8][0] = Math.max(0, s(a - 1.1 + Math.PI) * -1) * lerp(.7, 1.7, run) + .08; P[10][0] = Math.max(0, s(a - 1.1) * -1) * lerp(.7, 1.7, run) + .08;
      P[3][0] = S * A * .95; P[5][0] = -S * A * .95; P[4][0] = -lerp(.3, 1.5, run); P[6][0] = P[4][0]; P[3][2] = lerp(.18, .3, run); P[5][2] = -P[3][2]; P[1][0] = lerp(.05, .24, run); P[1][1] = S * .16; P[1][2] = Math.cos(a) * .05; P[2][0] = -P[1][0] * .7; P[0][2] = Math.cos(a) * .05; hip = -Math.abs(s(a)) * -.05 - .03; k = 26;
    } else if (mode === 'lompat') { P[7][0] = -.9; P[8][0] = 1.2; P[9][0] = .35; P[10][0] = .7; P[3][2] = 1.5 + s(t * 16) * .25; P[5][2] = -P[3][2]; P[4][0] = -.4; P[6][0] = -.4; P[1][0] = .1; this.brow = .5; }
    else if (mode === 'setir') { const v = speed; P[7][0] = P[9][0] = -1.45; P[8][0] = P[10][0] = 1.2; P[3][0] = -1.15; P[5][0] = -1.15; P[4][0] = -.35 + v * .25; P[6][0] = -.35 - v * .25; P[3][2] = .1; P[5][2] = -.1; P[1][0] = -.06; P[1][2] = v * .14; P[2][2] = v * .12; P[2][1] = v * .3; hip = -.3; }
    else if (mode === 'panik') { const S = s(t * 17); P[3][2] = 2.7; P[5][2] = -2.7; P[3][0] = S * .4; P[5][0] = -S * .4; this.phase += dt * 15; const a = this.phase; P[7][0] = -s(a); P[9][0] = s(a); P[8][0] = .8; P[10][0] = .8; P[2][1] = s(t * 9) * .4; k = 26; }
    else if (mode === 'joget') { const S = s(t * 7), q = Math.cos(t * 3.5); P[0][1] = S * .3; P[0][2] = S * .12; P[1][2] = -S * .2; P[3][0] = -1.5 + S * .4; P[5][0] = -1.5 - S * .4; P[3][2] = .5 + q * .3; P[5][2] = -.5 + q * .3; P[4][0] = -.9; P[6][0] = -.9; P[7][0] = -.18 + S * .2; P[9][0] = -.18 - S * .2; P[8][0] = P[10][0] = .35; P[2][2] = S * .16; hip = -.03 + Math.abs(q) * .04; }
    else if (mode === 'lambai') { P[5][2] = -2.5 + s(t * 11) * .3; P[6][2] = s(t * 11) * .4; P[2][2] = .08; P[1][2] = -.05; }
    else if (mode === 'tidur') { P[2][0] = .5 + s(t * 1.5) * .06; P[1][0] = .12 + s(t * 1.5) * .03; P[3][0] = P[5][0] = -.1; }
    else if (mode === 'jungkir') { P[3][2] = 1.6 + s(t * 20) * .5; P[5][2] = -1.6 + s(t * 23) * .5; P[7][0] = s(t * 19) * .9; P[9][0] = -s(t * 17) * .9; P[8][0] = P[10][0] = .7; k = 24; }
    else { const b = s(t * 2); P[1][0] = .02 + b * .02; P[3][2] = .2 + b * .025; P[5][2] = -.2 - b * .025; P[4][0] = P[6][0] = -.18; P[2][1] = s(t * .43) * .3; P[2][2] = s(t * .31) * .05; hip = b * .006; P[7][2] = .05; P[9][2] = -.05; }
    if (this.talk > 0) { const q = s(t * 6.3), w = s(t * 4.1); P[2][0] = q * .09; P[2][2] = w * .09; P[3][0] = -.7 + w * .4; P[4][0] = -1 + q * .35; P[5][0] = -.35 - q * .3; P[6][0] = -.9 - w * .4; }
    if (this.kickT > 0) { this.kickT -= dt * 3.6; const a = Math.sin(clamp(1 - this.kickT, 0, 1) * Math.PI); P[9][0] = -1.9 * a; P[10][0] = (1 - a) * .9; P[1][0] = -.35 * a; P[3][0] = -1 * a; P[5][0] = .9 * a; k = 34; }
    const C = this.C, B = this.bones, f = 1 - Math.exp(-k * dt); for (let i = 0; i < 11; i++) { for (let j = 0; j < 3; j++) C[i][j] += (P[i][j] - C[i][j]) * f; B[i].rotation.set(C[i][0], C[i][1], C[i][2]); }
    this.hipY += (hip - this.hipY) * f; B[0].position.y = HIP + this.hipY; 
    // wajah
    this.blink -= dt; if (this.blink < -.13) this.blink = 1.2 + R() * 3.6; const cl = mode === 'tidur' ? .08 : this.blink < 0 ? .12 : this.mood > .5 || mode === 'panik' || mode === 'jungkir' ? 1.2 : 1; B[12].scale.y = damp(B[12].scale.y, cl, 34, dt);
    const m = this.talk > 0 ? .35 + Math.abs(s(t * 15) * .9 + s(t * 23) * .5) : mode === 'panik' || mode === 'jungkir' || mode === 'lompat' ? 1.7 : mode === 'tidur' ? .8 + s(t * 1.5) * .5 : .34; this.mouth = damp(this.mouth, m, 24, dt); B[11].scale.set(1.12 - this.mouth * .12, this.mouth, 1);
    B[13].position.y = 1.6 - NECK + damp(B[13].position.y - 1.6 + NECK, (this.talk > 0 ? .022 * s(t * 5) : 0) + (mode === 'panik' || mode === 'jungkir' || mode === 'lompat' ? .05 : 0) - this.mood * .02, 14, dt); this.talk -= dt;
    this.squash = damp(this.squash, 1, 12, dt); this.root.scale.set(this.h * (2 - this.squash) ** .5, this.h * this.squash, this.h * (2 - this.squash) ** .5);
  }
}

// ---------- ayam ----------
export function chickenGeo(kind = 'betina') {
  const g = new Geo(), J = kind !== 'betina', c = J ? ['#c2512a', '#ffb52e', '#1f6f62', '#e4402c'] : ['#fff6e6', '#f3dcb8', '#e8c79a', '#ff5d5d'];
  g.ball(0, .42, -.02, .22, .2, .3, c[0], 12, 9, J ? '#e88a34' : '#fff'); g.ball(0, .62, .2, .12, .2, .13, c[1], 10, 8); g.ball(0, .84, .25, .125, .125, .13, J ? '#ffcf5a' : '#fff', 10, 8); g.cone(0, .82, .42, .055, .16, '#ff9d1e', 6, Math.PI / 2);
  for (let k = 0; k < 3; k++) g.ball(0, .97 + (k === 1 ? .04 : 0), .33 - k * .085, .028, J ? .1 : .055, .055, c[3], 7, 6); g.ball(.0, .7, .37, .045, J ? .09 : .05, .035, c[3], 7, 6);
  g.noOl(() => { for (const q of [-1, 1]) { g.ball(q * .095, .87, .33, .042, .046, .03, '#fff', 8, 6); g.ball(q * .108, .87, .352, .02, .026, .016, INK, 6, 5); g.box(q * .1, .925, .34, .07, .02, .04, INK, 0, 0, -q * (J ? .5 : 0)); } });
  for (const q of [-1, 1]) { g.ball(q * .2, .44, -.04, .06, .13, .21, J ? '#8f3520' : c[1], 9, 7, null, .2); g.rod([q * .09, .26, 0], [q * .09, .03, .02], .025, '#ff9d1e', 5); g.noOl(() => { for (const w of [-.05, 0, .05]) g.box(q * .09 + w, .02, .07, .025, .03, .13, '#ff9d1e'); }); }
  const n = J ? 6 : 3; for (let k = 0; k < n; k++) { const a = (k - (n - 1) / 2) * (J ? .16 : .3); g.ball(a * .5, J ? .72 + (k % 2) * .06 : .56, -.36 - (J ? .06 : 0), .045, J ? .28 : .15, .1, J ? (k % 2 ? c[2] : '#2f9d8a') : c[1], 8, 6, null, -.75, 0, -a); }
  if (kind === 'jenderal') { g.dome(0, .93, .23, .15, .11, .15, '#3d7a45', 12, 5); g.cyl(0, .94, .25, .17, .17, .02, '#3d7a45', 12); g.noOl(() => g.ball(0, 1, .37, .025, .03, .015, '#ffcf3a', 6, 5)); g.noOl(() => { g.ball(.1, .5, .22, .04, .04, .02, '#ffcf3a', 8, 5); g.box(.1, .56, .22, .05, .06, .02, '#e4402c'); }); }
  if (kind === 'bos') { g.noOl(() => { for (const q of [-1, 1]) g.rbox(q * .075, .87, .37, .13, .085, .03, .025, '#1c1424'); }); g.cyl(0, .99, .22, .13, .16, .12, '#5b3a86', 12); g.cyl(0, .94, .22, .25, .25, .02, '#5b3a86', 14); }
  return [g.build(), g.buildOutline()];
}
const chk = {}; export function chicken(kind) { chk[kind] ||= chickenGeo(kind); const r = new THREE.Group(), a = new THREE.Mesh(chk[kind][0], mats.toon), b = new THREE.Mesh(chk[kind][1], mats.outline); a.castShadow = true; r.add(a, b); return r; }
