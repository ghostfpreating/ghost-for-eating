// Ich-Perspektive: Bewegung mit Trägheit, Kopfbewegung, Schritte, Treppen, Kollision, Schreckreaktionen, Taschenlampe.
import * as THREE from 'three';
import { settings as C } from './save.js';
const V = THREE.Vector3, ss = (x, k, dt) => 1 - Math.exp(-k * dt);
export class Player {
  constructor(G) { this.G = G; this.p = new V(); this.v = new V(); this.yaw = 0; this.pitch = 0; this.ty = 0; this.tp = 0; this.bob = 0; this.bobA = 0; this.y = 0; this.eye = 1.5; this.shake = 0; this.kick = new THREE.Vector2(); this.kv = new THREE.Vector2(); this.roll = 0; this.fov = 0; this.fovK = 0; this.room = null; this.stam = 1; this.tired = 0; this.lock = 0; this.fear = 0; this.dir = new V(0, 0, -1); this.fd = new V(0, 0, -1); this.stepD = 0; this.push = 0; this.still = 0; this.moved = 0; this.hx = 0; this.lampOn = false; this.flk = 0; }
  spawn(x, z, y, yaw = 0) { this.p.set(x, y, z); this.y = y; this.yaw = this.ty = yaw; this.pitch = this.tp = 0; this.v.set(0, 0, 0); this.room = this.G.W.roomAt(x, z, y, .15); this.cam(0); }
  lookAt(q, k = 6) { const e = this.G.E.cam.position; this.turn = { yaw: Math.atan2(-(q.x - e.x), -(q.z - e.z)), pitch: Math.atan2(q.y - e.y, Math.hypot(q.x - e.x, q.z - e.z)), k, t: 1.1 }; }
  jolt(a = 1) { if (!C.camfx) return; this.kv.x += a * .9; this.kv.y += (Math.random() - .5) * a * 1.4; if (C.shake) this.shake = Math.max(this.shake, a * .35); }
  nod() { this.push = 1; }
  update(dt, i) {
    const G = this.G, W = G.W, free = !this.lock; if (free) { this.ty -= i.lx; this.tp = Math.max(-1.45, Math.min(1.45, this.tp - i.ly)); }
    if (this.turn) { const t = this.turn, d = Math.atan2(Math.sin(t.yaw - this.ty), Math.cos(t.yaw - this.ty)); this.ty += d * ss(0, t.k, dt); this.tp += (t.pitch - this.tp) * ss(0, t.k, dt); if ((t.t -= dt) < 0 || Math.abs(i.lx) + Math.abs(i.ly) > .02) this.turn = null; }
    const ks = 14 + 26 * C.camspeed; this.yaw += (this.ty - this.yaw) * ss(0, ks, dt); this.pitch += (this.tp - this.pitch) * ss(0, ks, dt);
    const want = free ? Math.hypot(i.x, i.z) : 0, run = i.run && want > .3 && this.tired <= 0; this.stam = Math.max(0, Math.min(1, this.stam + dt * (run ? (G.chase ? -.03 : -.09) : .13))); if (this.stam <= 0) this.tired = 3.2; else this.tired -= dt; if (this.tired > 0 && Math.random() < dt * .9) G.A.play('breath', { vol: .16, bus: 'fx' });
    const sp = (run ? 3.7 : 2.15) * (.8 + .2 * C.move) * (C.move < .7 ? .9 : 1), s = Math.sin(this.yaw), c = Math.cos(this.yaw), tx = free ? (i.x * c + i.z * s) * sp : 0, tz = free ? (-i.x * s + i.z * c) * sp : 0, a = ss(0, want > .02 ? 9 : 12, dt); this.v.x += (tx - this.v.x) * a; this.v.z += (tz - this.v.z) * a; const q = this.p, ox = q.x, oz = q.z;
    if (free && this.room) { const n = Math.ceil(Math.hypot(this.v.x, this.v.z) * dt / .12) || 1; for (let k = 0; k < n; k++) { q.x += this.v.x * dt / n; q.z += this.v.z * dt / n; W.collide(q, .25, this.p.y, W.near(this.room)); let r = this.room; const inn = (r, m) => q.x >= r.r[0] - m && q.x <= r.r[2] + m && q.z >= r.r[1] - m && q.z <= r.r[3] + m; if (!inn(r, .1)) { const z = W.near(r).find(o => o !== r && inn(o, .12) && Math.abs(W.floorY(o, q.x, q.z) - this.p.y) < 1); if (z) { const old = r; this.room = r = z; G.onRoom?.(z, old); } else if (!inn(r, .22)) { q.x = ox; q.z = oz; } } this.p.y = W.floorY(r, q.x, q.z); } }
    const d = Math.hypot(q.x - ox, q.z - oz); this.speed = dt > 0 ? d / dt : 0; this.running = run && this.speed > 2.2; this.moved += d; this.still = d > .002 ? 0 : this.still + dt; this.y += (this.p.y - this.y) * ss(0, 13, dt);
    this.stepD += d; const L = this.running ? 1.02 : .72; if (this.stepD > L) { this.stepD = 0; G.A.play('step', { s: this.room?.step || 'wood', run: this.running, vol: (this.running ? .55 : .3) * (.85 + Math.random() * .3) }); G.stat.steps++; G.noise?.(this.running ? 1 : .3); }
    this.bob += d * (Math.PI / L); this.bobA += (Math.min(1, this.speed / 3) - this.bobA) * ss(0, 8, dt); this.cam(dt); this.torch(dt);
  }
  cam(dt) {
    const E = this.G.E, k = C.camfx ? 1 : .25, b = this.bobA * k, cam = E.cam, t = performance.now() / 1000; this.push = Math.max(0, this.push - dt * 3.2); this.kv.x += (-this.kick.x * 60 - this.kv.x * 9) * dt; this.kv.y += (-this.kick.y * 60 - this.kv.y * 9) * dt; this.kick.x += this.kv.x * dt; this.kick.y += this.kv.y * dt; this.shake = Math.max(0, this.shake - dt * .7);
    const sh = C.shake ? this.shake : 0, sx = Math.sin(t * 41) * Math.sin(t * 27) * sh * .035, sy = Math.sin(t * 37 + 2) * Math.sin(t * 31) * sh * .035, br = Math.sin(t * 1.25) * .006 * k * (1 + this.fear), p = Math.sin(this.push * Math.PI) * .07; cam.position.set(this.p.x + Math.cos(this.yaw) * Math.cos(this.bob) * .012 * b - Math.sin(this.yaw) * p, this.y + this.eye + Math.abs(Math.sin(this.bob)) * -.034 * b + br - p * .4, this.p.z - Math.sin(this.yaw) * Math.cos(this.bob) * .012 * b - Math.cos(this.yaw) * p);
    cam.rotation.set(this.pitch + sx + this.kick.x * .1 - p * .25, this.yaw + sy + this.kick.y * .05, Math.cos(this.bob) * .0035 * b + this.roll + sx * .6); this.fov += ((this.running ? 4 : 0) + this.fovK - this.fov) * ss(0, 5, dt); const f = (innerWidth < innerHeight ? 80 : 66) + this.fov; if (Math.abs(cam.fov - f) > .02) { cam.fov = f; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(); this.dir.set(0, 0, -1).applyQuaternion(cam.quaternion);
  }
  torch(dt) {
    const E = this.G.E, S = E.flash, d = this.G.d, cam = E.cam; this.fd.lerp(this.dir, dt ? ss(0, 15, dt) : 1).normalize(); S.position.set(.13, -.16, .06).applyQuaternion(cam.quaternion).add(cam.position); S.target.position.copy(S.position).addScaledVector(this.fd, 4); S.target.updateMatrixWorld();
    if (this.lampOn && d) { d.bat = Math.max(0, d.bat - dt / (this.G.diff?.bat || 480)); if (d.bat < .14 && Math.random() < dt * .7) this.flk = .25; } this.flk -= dt; let l = d?.bat ?? 1; l = l > .2 ? 1 : .17 + l / .2 * .83; if (this.flk > 0) l *= Math.random() < .5 ? .08 : .8; const v = this.lampOn && !this.dead ? 21 * l : 0; S.intensity += (v - S.intensity) * Math.min(1, dt * 30 + (dt ? 0 : 1)); const u = E.dustU; u.fi.value = S.intensity / 21; u.fp.value.copy(S.position); u.fd.value.copy(this.fd);
  }
}
