// Sopir otomatis, warga berjalan, ayam, dan hansip.
import { R, clamp, damp, angDiff, dampAng, dist2, sat, TAU } from './util.js';
import { NODES, EDGES, adj, edgePts, lanePos, ground, road, route, terrain, nearSolids, toLocal, WATER, inRiver } from './map.js';
import { Car, CARS, TRAFFIC, overlap } from './cars.js';
import { Char, CROWD, chicken } from './chars.js';
import { S } from './audio.js';

// arahkan mobil ke titik dengan kecepatan sasaran
export function driveTo(c, x, z, v, dt, st) {
  const d = angDiff(c.yaw, Math.atan2(x - c.x, z - c.z)); c.brake = 0; c.hand = 0;
  if (st.rev > 0) { st.rev -= dt; c.throttle = -1; c.steer = -Math.sign(d || 1); return; }
  c.steer = clamp(d * 2.1, -1, 1); const vt = v * (1 - sat((Math.abs(d) - .25) / 1.5) * .62); c.throttle = c.vf < vt ? 1 : 0; if (c.vf > vt + 2.5) { c.throttle = 0; c.brake = 1; }
  if (v > 2 && Math.abs(c.vf) < 1.2 && c.on) { st.stuck = (st.stuck || 0) + dt; if (st.stuck > 1.1) { st.rev = 1.15; st.stuck = 0; } } else st.stuck = 0;
}
// pengikut jalur titik (balapan, buntuti, bos)
export class PathDriver {
  constructor(car, pts, o = {}) { this.c = car; this.p = pts; this.i = o.i || 0; this.loop = o.loop; this.v = o.v || 18; this.off = o.off || 0; this.done = false; this.lap = 0; this.st = {}; }
  step(dt) {
    const c = this.c, n = this.p.length; if (c.stun > 0) { c.stun -= dt; c.throttle = 0; c.steer = 0; return; } let g = 0; while (g++ < 12) { const q = this.p[this.i]; if (dist2(q.x, q.z, c.x, c.z) < 6 + c.speed * .22) { this.i++; if (this.i >= n) { if (this.loop) { this.i = 0; this.lap++; } else { this.i = n - 1; this.done = true; break; } } } else break; }
    const q = this.p[this.i], nx = this.p[Math.min(n - 1, this.i + 1)], dx = nx.x - q.x, dz = nx.z - q.z, l = Math.hypot(dx, dz) || 1; const x = q.x + dz / l * this.off, z = q.z - dx / l * this.off; const a = this.p[Math.min(n - 1, this.i + 6)], turn = Math.abs(angDiff(Math.atan2(q.x - c.x, q.z - c.z), Math.atan2(a.x - q.x, a.z - q.z))); driveTo(c, x, z, this.done ? 0 : this.v * (1 - sat(turn / 1.6) * .42), dt, this.st);
    // macet parah: pindah diam-diam ke jalur
    if (this.i !== this.iL || this.done || this.v < 1) { this.iL = this.i; this.bad = 0; } else if ((this.bad += dt) > 5.5) { c.place(q.x, q.z, Math.atan2(dx, dz)); this.st.rev = 0; this.bad = 0; } if (c.wet > .8) { c.place(q.x, q.z, Math.atan2(dx, dz)); }
  }
  progress() { return this.lap * this.p.length + this.i; }
}

// ---------- lalu lintas ----------
export class Traffic {
  constructor(G, n) { this.G = G; this.n = n; this.L = []; this.t = 0; }
  spawn(near) {
    const G = this.G, px = G.px, pz = G.pz; for (let k = 0; k < 24; k++) { const e = R.pick(EDGES), i = R.int(2, e.p.length - 3), p = e.p[i]; if (!p) continue; const d = dist2(p.x, p.z, px, pz); if (d < (near ? 30 : 75) || d > 175) continue; if (!near && G.inView(p.x, p.y + 1, p.z) && d < 120) continue; const dir = R.chance(.5) ? 1 : -1, [x, z] = lanePos(p, dir, e.hw * .48); if (G.cars.some(c => dist2(c.x, c.z, x, z) < 11)) continue; const [kind, colors] = R.pick(TRAFFIC); if (kind === 'truk' && e.type === 'komplek') continue; const c = new Car(G.scene, kind, { colors, driver: R.int(1, 6) }); c.place(x, z, Math.atan2(p.tx * dir, p.tz * dir)); const l = { e, dir, to: dir > 0 ? e.b : e.a }; c.ai = { l, pts: edgePts(l), i: (dir > 0 ? i : e.p.length - 1 - i) + 1, st: {}, v: R.range(8.5, 12.5), honk: R.range(2, 9) }; c.traffic = true; G.cars.push(c); this.L.push(c); return c; }
  }
  step(dt) {
    const G = this.G; this.t -= dt; if (this.t <= 0) { this.t = .5; for (let i = this.L.length - 1; i >= 0; i--) { const c = this.L[i]; if (c === G.pcar || !c.traffic) { this.L.splice(i, 1); continue; } const d = dist2(c.x, c.z, G.px, G.pz); if (d > 205 || (c.wet > 2) || (c.dead && c.deadT > 8 && d > 40) || (c.lost > 12 && d > 60)) { G.drop(c); this.L.splice(i, 1); } } if (this.L.length < this.n) this.spawn(); }
    for (const c of this.L) {
      if (c === G.pcar || c.dead) { c.throttle = 0; c.steer = 0; continue; } const a = c.ai; if (c.stun > 0) { c.stun -= dt; c.throttle = 0; c.steer = 0; c.brake = 1; continue; } let g = 0; while (g++ < 6) { const p = a.pts[a.i], [x, z] = lanePos(p, a.l.dir, a.l.e.hw * .48); if (dist2(x, z, c.x, c.z) > 5.4) break; if (++a.i >= a.pts.length) { const o = adj[a.l.to].filter(q => q.e !== a.l.e); a.l = o.length ? R.pick(o) : adj[a.l.to][0]; a.pts = edgePts(a.l); a.i = Math.min(2, a.pts.length - 1); } }
      const p = a.pts[a.i], [x, z] = lanePos(p, a.l.dir, a.l.e.hw * .48); let v = a.v * (a.l.e.type === 'utama' ? 1.15 : a.l.e.type === 'komplek' ? .8 : 1); const left = a.pts.length - a.i; if (left < 5) v *= .62;
      // rem kalau ada halangan di depan
      const s = Math.sin(c.yaw), k = Math.cos(c.yaw); let stop = false; const see = (ox, oz, r) => { const dx = ox - c.x, dz = oz - c.z, f = dx * s + dz * k, q = Math.abs(dx * k - dz * s); return f > 0 && f < c.hz + 2.6 + c.vf * .62 && q < c.hx + r; }; for (const o of G.cars) if (o !== c && Math.abs(o.x - c.x) + Math.abs(o.z - c.z) < 26 && see(o.x, o.z, .75)) { const h = Math.cos(angDiff(o.yaw, c.yaw)); if (h > -.3 || o.speed < 3) stop = true; } if (!G.pcar && see(G.px, G.pz, .8)) stop = true; for (const q of G.peds.L) if (q.road && see(q.x, q.z, .5)) stop = true;
      if (stop) { a.wait = (a.wait || 0) + dt; if (a.wait > 5) { stop = false; if (a.wait > 7.5) a.wait = 0; } a.honk -= dt; if (a.honk < 0) { a.honk = R.range(2, 6); if (dist2(c.x, c.z, G.px, G.pz) < 45) { S.klakson(c.kind); if (R.chance(.5)) G.say(c, R.pick(['Woy, jalan!', 'Minggir dikit, Bos!', 'Tin! Tiiin!', 'Ini jalan apa parkiran?', 'Cicilan saya jalan terus nih!']), 1.8, c.S.H + .4); } } } else a.wait = 0; driveTo(c, x, z, stop ? 0 : v, dt, a.st); if (stop) { c.throttle = 0; c.brake = 1; }
      c.lost = dist2(x, z, c.x, c.z) > 22 ? (c.lost || 0) + dt : 0; if (c.lost > 3) { const b = a.pts.reduce((m, q, i) => dist2(q.x, q.z, c.x, c.z) < m[0] ? [dist2(q.x, q.z, c.x, c.z), i] : m, [1e9, 0]); a.i = Math.min(a.pts.length - 1, b[1] + 2); c.lost = c.lost > 11 ? c.lost : .1; }
    }
  }
}

// ---------- hansip ----------
export class Patrol {
  constructor(G) { this.G = G; this.L = []; this.near = 1e9; this.grab = 0; }
  spawn() { const G = this.G; for (let k = 0; k < 40; k++) { const e = R.pick(EDGES), p = R.pick(e.p), d = dist2(p.x, p.z, G.px, G.pz); if (d < 45 || d > 110 || (G.inView(p.x, p.y + 1, p.z) && k < 30)) continue; const c = new Car(G.scene, 'hansip', { driver: 4 }); c.place(p.x, p.z, Math.atan2(G.px - p.x, G.pz - p.z)); c.topMul = 1.04; c.accMul = 1.1; c.hansip = true; c.st0 = {}; c.rt = 0; G.cars.push(c); this.L.push(c); return; } }
  clear() { for (const c of this.L) { c.hansip = false; c.bye = 6; c.traffic = true; c.ai = null; this.G.drop(c); } this.L = []; this.near = 1e9; }
  step(dt, want) {
    const G = this.G; this.sp = (this.sp || 0) - dt; if (this.L.length < want && this.sp <= 0) { this.spawn(); this.sp = 2.2; } this.near = 1e9; let grab = false;
    for (let i = this.L.length - 1; i >= 0; i--) { const c = this.L[i]; const d = dist2(c.x, c.z, G.px, G.pz); this.near = Math.min(this.near, d); if (c.wet > 1.5 || d > 190 || c.dead) { G.drop(c); this.L.splice(i, 1); continue; } if (c.stun > 0) { c.stun -= dt; c.throttle = 0; continue; } c.topMul = d > 45 ? 1.2 : 1.03; if (d < 34) { const t = clamp(d / 28, 0, .8); driveTo(c, G.px + G.pvx * t, G.pz + G.pvz * t, G.pcar ? 34 : 13, dt, c.st0); } else { c.rt -= dt; if (c.rt <= 0 || !c.path) { c.rt = 1.6; c.path = route(c.x, c.z, G.px, G.pz); c.pi = 1; } while (c.pi < c.path.length - 1 && dist2(c.path[c.pi].x, c.path[c.pi].z, c.x, c.z) < 9) c.pi++; const q = c.path[Math.min(c.pi, c.path.length - 1)]; driveTo(c, q.x, q.z, 30, dt, c.st0); } if (d < 5.6 && G.pspeed < 3.2) grab = true; if (R.chance(dt * .16) && d < 50) G.say(c, R.pick(['Berhenti! Demi ketertiban!', 'Mau ke mana, hah?!', 'KTP mana KTP!', 'Saya baru gajian, jangan bikin repot!', 'Lapor! Lapor siapa ya?']), 2, 2.8); }
    this.grab = grab ? this.grab + dt : Math.max(0, this.grab - dt * 2); return this.grab > 2.1;
  }
}

// ---------- warga ----------
const TERIAK = ['Woy!', 'Astaga!', 'Mata dipake, Pak!', 'Gorengan saya!', 'Ini trotoar, Bos!', 'Lapor RT nih!', 'Aduh, encok!', 'Nyaris jadi perkedel!', 'SIM nembak ya?!'], OBROL = ['Jam berapa sih ini?', 'Kok belum subuh juga?', 'Ngantuk banget...', 'Ayam pada ke mana, ya?', 'Alarmku nagih lagi.', 'Langganan BANGUN+ mahal!', 'Bakso apa seblak, ya?', 'Tetangga beli motor lagi.', 'Aku tuh capek, Mas.', 'Katanya ada diskon di pasar.'];
export class Peds {
  constructor(G, n) { this.G = G; this.n = n; this.L = []; this.pool = []; this.t = 0; this.id = 0; }
  spot(p, e, s) { const o = e.hw + (e.sw ? e.sw * .62 : 1.3); return [p.x + p.tz * s * o, p.z - p.tx * s * o]; }
  spawn(near) { const G = this.G; for (let k = 0; k < 20; k++) { const e = R.pick(EDGES), i = R.int(1, e.p.length - 2), p = e.p[i], d = dist2(p.x, p.z, G.px, G.pz); if (d > 85 || d < (near ? 8 : 42) || (!near && G.inView(p.x, p.y + 1, p.z) && d < 70) || p.br) continue; const s = R.chance(.5) ? 1 : -1, [x, z] = this.spot(p, e, s); if (road(x, z).on === 2) continue; const ch = this.pool.pop() || new Char(this.id++ % CROWD.length); G.scene.add(ch.root); const q = { ch, x, z, y: ground(x, z, 1e9, 0), yaw: 0, e, s, i, dir: R.chance(.5) ? 1 : -1, v: R.range(1.1, 1.9), st: 'jalan', t: R.range(3, 14), vx: 0, vy: 0, vz: 0, chat: R.range(1, 14) }; this.L.push(q); return q; } }
  kill(i) { const q = this.L[i]; this.G.scene.remove(q.ch.root); q.ch.tilt.rotation.set(0, 0, 0); q.ch.tilt.position.set(0, 0, 0); this.pool.push(q.ch); this.L.splice(i, 1); }
  fling(q, vx, vz, pow = 1) { q.st = 'terbang'; q.t = 0; q.vx = vx * .7; q.vz = vz * .7; q.vy = clamp(4 + Math.hypot(vx, vz) * .28, 4, 11) * pow; q.spin = R.range(6, 12) * (R.chance(.5) ? 1 : -1); q.rx = 0; q.y += .3; this.G.say(q, R.pick(TERIAK), 1.6); S.boing(); this.G.fx.burst(q.x, q.y + 1, q.z, 6, { cols: ['#ffcf3a', '#fff'], s: .14, v: 4 }); }
  step(dt) {
    const G = this.G; this.t -= dt; if (this.t < 0) { this.t = .4; for (let i = this.L.length - 1; i >= 0; i--) if (dist2(this.L[i].x, this.L[i].z, G.px, G.pz) > 98) this.kill(i); if (this.L.length < this.n) this.spawn(); }
    for (const q of this.L) {
      const d = dist2(q.x, q.z, G.px, G.pz); let mode = 'idle', sp = 0; q.t -= q.st === 'terbang' || q.st === 'jatuh' ? 0 : dt; q.road = false;
      if (q.st === 'terbang') { q.t += dt; q.vy -= 20 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.rx += q.spin * dt; const g = ground(q.x, q.z, q.y + .5); if (q.y <= g) { q.y = g; if (q.vy < -5) { q.vy *= -.4; q.vx *= .55; q.vz *= .55; q.spin *= .5; G.fx.puff(q.x, q.y, q.z, 3); S.buk(); } else { q.st = 'jatuh'; q.t = 1.5; } } mode = 'jungkir'; q.ch.tilt.rotation.x = q.rx; q.ch.tilt.position.y = .7 * Math.abs(Math.sin(q.rx / 2)); }
      else if (q.st === 'jatuh') { q.t -= dt; q.ch.tilt.rotation.x = dampAng(q.ch.tilt.rotation.x, q.t > .4 ? -Math.PI / 2 : 0, 10, dt); q.ch.tilt.position.y = damp(q.ch.tilt.position.y, q.t > .4 ? .25 : 0, 10, dt); mode = 'idle'; if (q.t < 0) { q.st = 'marah'; q.t = 2.2; q.ch.tilt.rotation.x = 0; q.ch.tilt.position.y = 0; G.say(q, R.pick(['Awas ya, saya hafal platnya!', 'Untung saya karet!', 'Ganti rugi! Dua rebu!', 'Dasar!']), 2); } }
      else if (q.st === 'marah') { mode = 'panik'; q.yaw = dampAng(q.yaw, Math.atan2(G.px - q.x, G.pz - q.z), 8, dt); if (q.t < 0) { q.st = 'jalan'; q.t = R.range(5, 12); } }
      else if (q.st === 'lari') { mode = 'panik'; q.x += q.vx * dt; q.z += q.vz * dt; q.yaw = dampAng(q.yaw, Math.atan2(q.vx, q.vz), 12, dt); if (q.t < 0) { q.st = 'jalan'; q.t = R.range(5, 12); } }
      else if (q.st === 'joget') { mode = 'joget'; if (q.t < 0) { q.st = 'jalan'; q.t = 6; } }
      else if (q.st === 'diam') { q.chat -= dt; mode = q.nap ? 'tidur' : 'idle'; if (d < 9) { q.nap = false; q.yaw = dampAng(q.yaw, Math.atan2(G.px - q.x, G.pz - q.z), 5, dt); } if (q.t < 0) { q.st = 'jalan'; q.t = R.range(6, 16); } }
      else { const [x, z] = this.spot(q.e.p[q.i], q.e, q.s), a = Math.atan2(x - q.x, z - q.z); if (dist2(x, z, q.x, q.z) < 1.2) { q.i += q.dir; if (q.i < 1 || q.i > q.e.p.length - 2) { const nd = q.dir > 0 ? q.e.b : q.e.a, o = adj[nd].filter(w => w.e !== q.e && !w.e.p[1].br); if (o.length && R.chance(.6)) { const w = R.pick(o); q.e = w.e; q.dir = w.dir; q.i = w.dir > 0 ? 2 : w.e.p.length - 3; const f = [1, -1].map(s => { const [X, Z] = this.spot(q.e.p[q.i], q.e, s); return dist2(X, Z, q.x, q.z); }); q.s = f[0] < f[1] ? 1 : -1; } else { q.dir *= -1; q.i = clamp(q.i, 1, q.e.p.length - 2); } } } q.yaw = dampAng(q.yaw, a, 6, dt); sp = q.v; q.x += Math.sin(q.yaw) * sp * dt; q.z += Math.cos(q.yaw) * sp * dt; mode = 'jalan'; if (road(q.x, q.z).on === 2) q.road = true; if (q.t < 0) { q.st = 'diam'; q.t = R.range(2, 6); q.nap = G.ch === 1 && R.chance(.4); } }
      if (q.st !== 'terbang') q.y = damp(q.y, ground(q.x, q.z, q.y + .6), 14, dt);
      if (q.st !== 'terbang' && q.st !== 'jatuh') { q.chat -= dt; if (q.chat < 0) { q.chat = R.range(8, 22); if (d < 16) { G.say(q, R.pick(OBROL), 2.4); q.ch.talk = 1.6; } }
        for (const c of G.cars) { const dx = q.x - c.x, dz = q.z - c.z, dd = dx * dx + dz * dz; if (dd > 130) continue; const v = c.speed; if (v > 3 && dd < 30) { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), f = Math.abs(dx * s + dz * k), l = Math.abs(dx * k - dz * s); if (f < c.hz + .3 && l < c.hx + .3 && Math.abs(q.y - c.y) < 1.6) { this.fling(q, c.vx, c.vz); if (c === G.pcar) { G.ribut(12); G.drop1(q.x, q.y, q.z, 3); G.stunt?.(40, 'WARGA TERPENTAL'); } break; } } if (v > 7 && q.st !== 'lari') { const f = (dx * c.vx + dz * c.vz) / v, l = (dx * c.vz - dz * c.vx) / v; if (f > 0 && f < v * .55 + 2 && Math.abs(l) < 2.1) { const sd = Math.sign(l) || 1; q.st = 'lari'; q.t = .75; q.vx = c.vz / v * sd * 5.4; q.vz = -c.vx / v * sd * 5.4; q.ch.squash = .75; if (R.chance(.35) && d < 25) G.say(q, R.pick(TERIAK), 1.3); } } } }
      q.ch.root.visible = d < 92; if (!q.ch.root.visible) continue; q.ch.line.visible = d < 40; q.ch.root.position.set(q.x, q.y, q.z); q.ch.root.rotation.y = q.yaw; if (d < 55 || (q.sk = !q.sk)) q.ch.pose(mode, sp, d < 55 ? dt : dt * 2);
    }
  }
}
// ---------- ayam betina ----------
export class Hens {
  constructor(G, n = 9) { this.G = G; this.L = Array.from({ length: n }, () => { const m = chicken('betina'); m.scale.setScalar(.85); m.visible = false; G.scene.add(m); return { m, x: 1e4, z: 0, y: 0, yaw: 0, t: 0, v: 0, vy: 0, h: 0 }; }); }
  step(dt) {
    const G = this.G; for (const q of this.L) { const d = dist2(q.x, q.z, G.px, G.pz); if (d > 75) { q.m.visible = false; if (R.chance(dt * .8)) { const a = R() * TAU, r = R.range(35, 65), x = G.px + Math.cos(a) * r, z = G.pz + Math.sin(a) * r; if ((x < -140 || z < -150 || (x < -40 && z > 40)) && terrain(x, z) > -1 && road(x, z).on !== 2) { q.x = x; q.z = z; q.y = ground(x, z, 1e9, 0); q.m.visible = true; } } continue; }
      q.t -= dt; let run = false; const near = (x, z, v) => { const D = dist2(q.x, q.z, x, z); if (D < 5 + v * .3) { run = true; q.yaw = dampAng(q.yaw, Math.atan2(q.x - x, q.z - z) + Math.sin(performance.now() * .01 + q.x) * .7, 12, dt); if (D < 1.9 && q.h <= .05) { q.vy = 7; S.petok(); G.fx.burst(q.x, q.y + .5, q.z, 9, { cols: ['#fff', '#fff6e6'], s: .12, v: 3, up: 4, grav: 4, flat: 1, life: 1.2 }); } } }; near(G.px, G.pz, G.pspeed); if (!run && q.t < 0) { q.t = R.range(.6, 2.6); q.v = R.chance(.5) ? R.range(.5, 1.2) : 0; q.yaw += R.range(-1.6, 1.6); } const v = run ? 5.2 : q.v; q.x += Math.sin(q.yaw) * v * dt; q.z += Math.cos(q.yaw) * v * dt; q.vy -= 14 * dt; q.h = Math.max(0, q.h + q.vy * dt); if (!q.h) q.vy = 0; q.y = damp(q.y, ground(q.x, q.z, q.y + .6), 12, dt); const b = Math.abs(Math.sin(performance.now() * .001 * (run ? 18 : 9) + q.x)) * (v ? .08 : 0); q.m.position.set(q.x, q.y + q.h + b, q.z); q.m.rotation.set(!v ? Math.max(0, Math.sin(performance.now() * .004 + q.yaw * 9)) * .5 : 0, q.yaw, Math.sin(performance.now() * .02) * (v ? .1 : 0)); }
  }
}
