// Pembangun geometri: menumpuk bentuk sederhana ke satu mesh (hemat draw call)
// lengkap dengan warna per-titik, bobot tulang, dan garis tinta luar (outline).
import * as THREE from 'three';

const colCache = new Map();
export function col(hex) {
  let c = colCache.get(hex);
  if (!c) { c = new THREE.Color(hex); colCache.set(hex, c); }
  return c;
}
const V = new THREE.Vector3(), N = new THREE.Vector3(), M3 = new THREE.Matrix3(), MM = new THREE.Matrix4();
const geoCache = new Map();
function cached(key, make) { let g = geoCache.get(key); if (!g) { g = make(); if (!g.index) { const n = g.attributes.position.count; g.setIndex([...Array(n).keys()]); } geoCache.set(key, g); } return g; }

export class Geo {
  constructor(opt = {}) {
    this.p = []; this.n = []; this.c = []; this.i = [];
    this.skin = opt.skin ? [] : null; this.wt = opt.skin ? [] : null;
    this.bone = 0; this.weightFn = null;
    this.mat = new THREE.Matrix4(); this.stack = [];
    this.ol = opt.outline === false ? null : { p: [], n: [], i: [], skin: [], wt: [] };
    this.useOl = true; this.ao = opt.ao || 0;
  }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    this.stack.push(this.mat.clone());
    MM.makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
    MM.scale(V.set(s, s, s)); MM.setPosition(x, y, z);
    this.mat.multiply(MM); return this;
  }
  pop() { this.mat = this.stack.pop(); return this; }
  _skin(x, y, z, out, ow) {
    if (!this.skin) return;
    if (this.weightFn) { const [a, b, w] = this.weightFn(x, y, z); out.push(a, b, 0, 0); ow.push(1 - w, w, 0, 0); }
    else { out.push(this.bone, 0, 0, 0); ow.push(1, 0, 0, 0); }
  }
  // tambahkan BufferGeometry apa pun
  add(g, color, lx = 0, ly = 0, lz = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, color2 = null) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
    m.scale(V.set(sx, sy, sz)); m.setPosition(lx, ly, lz); m.premultiply(this.mat);
    M3.getNormalMatrix(m);
    const P = g.attributes.position, Q = g.attributes.normal, I = g.index.array, base = this.p.length / 3;
    const c = col(color), c2 = color2 ? col(color2) : null;
    let y0 = 1e9, y1 = -1e9;
    if (c2 || this.ao) for (let k = 0; k < P.count; k++) { const y = P.getY(k); if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const flip = m.determinant() < 0;
    for (let k = 0; k < P.count; k++) {
      V.fromBufferAttribute(P, k); const t = (V.y - y0) / (y1 - y0 || 1); V.applyMatrix4(m);
      this.p.push(V.x, V.y, V.z); this._skin(V.x, V.y, V.z, this.skin, this.wt);
      N.fromBufferAttribute(Q, k).applyMatrix3(M3).normalize(); this.n.push(N.x, N.y, N.z);
      const sh = this.ao ? 1 - this.ao * (1 - t) : 1;
      if (c2) this.c.push((c.r + (c2.r - c.r) * t) * sh, (c.g + (c2.g - c.g) * t) * sh, (c.b + (c2.b - c.b) * t) * sh);
      else this.c.push(c.r * sh, c.g * sh, c.b * sh);
    }
    for (let k = 0; k < I.length; k += 3) flip ? this.i.push(base + I[k], base + I[k + 2], base + I[k + 1]) : this.i.push(base + I[k], base + I[k + 1], base + I[k + 2]);
    if (this.ol && this.useOl) this._outline(base, P.count, I, flip);
    return this;
  }
  _outline(base, count, I, flip) {
    const o = this.ol, map = new Map(), rem = new Array(count), ob = o.p.length / 3; let cnt = 0;
    const acc = [];
    for (let k = 0; k < count; k++) {
      const a = (base + k) * 3, x = this.p[a], y = this.p[a + 1], z = this.p[a + 2];
      const key = Math.round(x * 500) + ',' + Math.round(y * 500) + ',' + Math.round(z * 500);
      let id = map.get(key);
      if (id === undefined) { id = cnt++; map.set(key, id); o.p.push(x, y, z); acc.push([0, 0, 0]); this._skin(x, y, z, o.skin, o.wt); }
      rem[k] = id;
      // jumlahkan normal unik saja supaya sudut kotak mekar merata
      const q = acc[id], nx = this.n[a], ny = this.n[a + 1], nz = this.n[a + 2];
      if (!q.l) q.l = [];
      if (!q.l.some(e => e[0] * nx + e[1] * ny + e[2] * nz > .98)) { q.l.push([nx, ny, nz]); q[0] += nx; q[1] += ny; q[2] += nz; }
    }
    for (const q of acc) { const l = Math.hypot(q[0], q[1], q[2]) || 1; o.n.push(q[0] / l, q[1] / l, q[2] / l); }
    for (let k = 0; k < I.length; k += 3) {
      const a = rem[I[k]], b = rem[I[k + 1]], c = rem[I[k + 2]]; if (a === b || b === c || a === c) continue;
      flip ? o.i.push(ob + a, ob + c, ob + b) : o.i.push(ob + a, ob + b, ob + c);
    }
  }
  noOl(fn) { const u = this.useOl; this.useOl = false; fn(this); this.useOl = u; return this; }

  box(x, y, z, w, h, d, c, ry = 0, rx = 0, rz = 0, c2) { return this.add(cached('box', () => new THREE.BoxGeometry(1, 1, 1)), c, x, y, z, w, h, d, rx, ry, rz, c2); }
  // kotak yang alasnya di y
  slab(x, y, z, w, h, d, c, ry = 0, c2) { return this.box(x, y + h / 2, z, w, h, d, c, ry, 0, 0, c2); }
  rbox(x, y, z, w, h, d, r, c, ry = 0, rx = 0, rz = 0, c2) {
    const key = `rb${w.toFixed(2)},${h.toFixed(2)},${d.toFixed(2)},${r.toFixed(2)}`;
    return this.add(cached(key, () => rounded(w, h, d, r)), c, x, y, z, 1, 1, 1, rx, ry, rz, c2);
  }
  cyl(x, y, z, rt, rb, h, c, seg = 10, rx = 0, ry = 0, rz = 0, c2) {
    const k = rt / Math.max(rt, rb, 1e-4), q = rb / Math.max(rt, rb, 1e-4), r = Math.max(rt, rb);
    return this.add(cached(`cy${k.toFixed(2)},${q.toFixed(2)},${seg}`, () => new THREE.CylinderGeometry(k, q, 1, seg)), c, x, y, z, r, h, r, rx, ry, rz, c2);
  }
  cone(x, y, z, r, h, c, seg = 10, rx = 0, ry = 0, rz = 0, c2) { return this.add(cached('co' + seg, () => new THREE.ConeGeometry(1, 1, seg)), c, x, y, z, r, h, r, rx, ry, rz, c2); }
  ball(x, y, z, rx, ry, rz, c, a = 12, b = 8, c2, ex = 0, ey = 0, ez = 0) { return this.add(cached(`sp${a},${b}`, () => new THREE.SphereGeometry(1, a, b)), c, x, y, z, rx, ry, rz, ex, ey, ez, c2); }
  ico(x, y, z, rx, ry, rz, c, det = 1, c2, ex = 0, ey = 0) { return this.add(cached('ic' + det, () => smoothIco(det)), c, x, y, z, rx, ry, rz, ex, ey, 0, c2); }
  dome(x, y, z, rx, ry, rz, c, a = 14, b = 6, ex = 0, ey = 0, ez = 0) { return this.add(cached(`dm${a},${b}`, () => new THREE.SphereGeometry(1, a, b, 0, Math.PI * 2, 0, Math.PI / 2)), c, x, y, z, rx, ry, rz, ex, ey, ez); }
  tor(x, y, z, r, t, c, rx = 0, ry = 0, rz = 0, a = 14, b = 6, arc = Math.PI * 2) { const q = t / r; return this.add(cached(`to${q.toFixed(3)},${a},${b},${arc.toFixed(2)}`, () => new THREE.TorusGeometry(1, q, b, a, arc)), c, x, y, z, r, r, r, rx, ry, rz); }
  lathe(pts, c, seg = 14, x = 0, y = 0, z = 0, sx = 1, sz = 1, c2) { return this.add(cached('la' + seg + JSON.stringify(pts), () => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg)), c, x, y, z, sx, 1, sz, 0, 0, 0, c2); }
  // profil samping (z,y) ditarik selebar w pada sumbu x, dengan sudut tumpul
  side(pts, w, bevel, c, x = 0, c2) {
    const g = cached('ex' + w + '|' + bevel + JSON.stringify(pts), () => {
      const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
      const e = new THREE.ExtrudeGeometry(s, { depth: Math.max(.01, w - bevel * 2), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 6 });
      e.translate(0, 0, -(w - bevel * 2) / 2); e.rotateY(-Math.PI / 2); return e;
    });
    return this.add(g, c, x, 0, 0, 1, 1, 1, 0, 0, 0, c2);
  }
  // batang antara dua titik
  rod(a, b, r, c, seg = 6, r2) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    const e = new THREE.Euler().setFromQuaternion(q, 'YXZ'), m = A.add(B).multiplyScalar(.5);
    return this.cyl(m.x, m.y, m.z, r2 ?? r, r, L, c, seg, e.x, e.y, e.z);
  }
  quad(a, b, c, d, color, color2) { // berlawanan jarum jam
    const base = this.p.length / 3, P = [a, b, c, d].map(q => new THREE.Vector3(...q).applyMatrix4(this.mat));
    const n = P[1].clone().sub(P[0]).cross(P[2].clone().sub(P[0])).normalize(), C = col(color), D = color2 ? col(color2) : C;
    P.forEach((q, k) => { this.p.push(q.x, q.y, q.z); this.n.push(n.x, n.y, n.z); const e = k > 1 ? D : C; this.c.push(e.r, e.g, e.b); this._skin(q.x, q.y, q.z, this.skin, this.wt); });
    this.i.push(base, base + 1, base + 2, base, base + 2, base + 3); return this;
  }
  // atap limas berlapis seperti susunan genteng
  hip(x, y, z, w, d, h, over, c, cDark, layers = 5, ridge = .35, ry = 0) {
    this.push(x, y, z, ry);
    const W = w / 2 + over, D = d / 2 + over, long = W > D;
    const tx = long ? Math.max(.1, (W - D) * 1 + D * ridge * .3) : .12, tz = long ? .12 : Math.max(.1, (D - W) + W * ridge * .3);
    for (let k = 0; k < layers; k++) {
      const a = k / layers, b = (k + 1) / layers, e = .14;
      const w0 = lerp(W, tx, a) + (k ? e : 0), d0 = lerp(D, tz, a) + (k ? e : 0), w1 = lerp(W, tx, b), d1 = lerp(D, tz, b);
      this.frustum(0, h * a, 0, w0, d0, w1, d1, h / layers, k % 2 ? c : cDark || c);
    }
    this.box(0, h, 0, long ? tx * 2 + .3 : .34, .24, long ? .34 : tz * 2 + .3, cDark || c);
    return this.pop();
  }
  frustum(x, y, z, w0, d0, w1, d1, h, c) {
    const g = new THREE.BoxGeometry(2, 1, 2), P = g.attributes.position;
    for (let k = 0; k < P.count; k++) { const up = P.getY(k) > 0; P.setXYZ(k, P.getX(k) * (up ? w1 : w0), up ? h : 0, P.getZ(k) * (up ? d1 : d0)); }
    g.computeVertexNormals(); return this.add(g, c, x, y, z);
  }
  // atap pelana
  gable(x, y, z, w, d, h, over, c, wall, ry = 0, cDark) {
    this.push(x, y, z, ry);
    const W = w / 2 + over, D = d / 2 + over, sl = Math.hypot(W, h), a = Math.atan2(h, W), th = .16;
    for (const s of [-1, 1]) {
      this.box(s * W / 2, h / 2 + .06, 0, sl + .1, th, D * 2, c, 0, 0, -s * a);
      this.noOl(() => { for (let k = 1; k < 5; k++) { const t = k / 5; this.box(s * W * t, h * (1 - t) + .17, 0, .1, .05, D * 2 + .02, cDark || c, 0, 0, -s * a); } });
    }
    this.box(0, h + .14, 0, .4, .2, D * 2 + .1, cDark || c);
    if (wall) for (const s of [-1, 1]) { const zz = s * d / 2; const p = [[-w / 2, 0, zz], [w / 2, 0, zz], [0, h * (w / 2) / W, zz], [0, h * (w / 2) / W, zz]]; s > 0 ? this.quad(p[0], p[1], p[2], p[3], wall) : this.quad(p[1], p[0], p[3], p[2], wall); }
    return this.pop();
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (this.skin) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.skin, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.wt, 4)); }
    g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
  buildOutline() {
    const o = this.ol; if (!o || !o.i.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3));
    if (this.skin) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(o.skin, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(o.wt, 4)); }
    g.setIndex(o.i); g.computeBoundingSphere(); return g;
  }
}
const lerp = (a, b, t) => a + (b - a) * t;

function smoothIco(det) {
  const g = new THREE.IcosahedronGeometry(1, det); g.deleteAttribute('uv');
  const P = g.attributes.position, n = new Float32Array(P.count * 3);
  for (let k = 0; k < P.count; k++) { V.fromBufferAttribute(P, k).normalize(); n.set([V.x, V.y, V.z], k * 3); }
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); return g;
}
// kotak bersudut bulat ringan
function rounded(w, h, d, r) {
  // kotak 3x3x3 sub-bagian yang sudutnya dinormalkan => bulat halus, 108 segitiga
  const s = 3, g = new THREE.BoxGeometry(w, h, d, s, s, s), P = g.attributes.position, nn = [];
  const q = (v, L) => { const u = v / (L / 2); const S = Math.sign(u), a = Math.abs(u); return S * (a > .9 ? L / 2 : L / 2 - r * .35); };
  for (let k = 0; k < P.count; k++) {
    let x = q(P.getX(k), w), y = q(P.getY(k), h), z = q(P.getZ(k), d);
    const cx = Math.max(-w / 2 + r, Math.min(w / 2 - r, x)), cy = Math.max(-h / 2 + r, Math.min(h / 2 - r, y)), cz = Math.max(-d / 2 + r, Math.min(d / 2 - r, z));
    V.set(x - cx, y - cy, z - cz); const L = V.length() || 1; V.multiplyScalar(1 / L);
    P.setXYZ(k, cx + V.x * r, cy + V.y * r, cz + V.z * r); nn.push(V.x, V.y, V.z);
  }
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); return g;
}

// ---------- material bersama ----------
const ramp = new THREE.DataTexture(new Uint8Array([120, 120, 120, 255, 176, 176, 176, 255, 236, 236, 236, 255, 255, 255, 255, 255]), 4, 1);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
export const mats = {
  toon: new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp }),
  world: new THREE.MeshLambertMaterial({ vertexColors: true }),
  glass: new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0 }),
  lamp: new THREE.MeshBasicMaterial({ vertexColors: true }),
};
// kaca: pancaran cahaya memakai warna titik
mats.glass.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vec3(1.0,.72,.36) * step(.5, fract(vColor.r*37.0+vColor.g*71.0+.13)) ;'); };

export function outlineMat(width = 1, color = 0x2a1230) {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `
      vec4 oP = vec4(position,1.0);
      #ifdef USE_INSTANCING
        oP = instanceMatrix * oP;
      #endif
      float oD = -(modelViewMatrix * oP).z;
      vec3 transformed = position + normal * clamp(oD * .0021, .012, .16) * ${width.toFixed(2)};`);
  };
  m.customProgramCacheKey = () => 'ol' + width;
  return m;
}
mats.outline = outlineMat(1);
mats.outlineWorld = outlineMat(.9, 0x3b2140);
