// Netami: die eigene Figur. Sie ist nur in Spiegeln zu sehen und macht jede Bewegung des Spielers mit.
import * as THREE from 'three';
import { TEX } from './textures.js';
import { patch, lightUniforms, NL } from './materials.js';
import { surfaceNets, smin, smax, cap, eli } from './monster.js';
import { hexTint as T } from './mesher.js';
const PI = Math.PI, cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const BN = ['hips', 'spine', 'chest', 'neck', 'head', 'shL', 'elL', 'wrL', 'shR', 'elR', 'wrR', 'hiL', 'knL', 'anL', 'hiR', 'knR', 'anR'], PAR = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15], BI = Object.fromEntries(BN.map((n, i) => [n, i]));
const J = { hips: [0, .87, 0], spine: [0, 1, 0], chest: [0, 1.16, -.005], neck: [0, 1.325, -.02], head: [0, 1.385, -.01], shL: [.15, 1.262, -.015], elL: [.226, 1.02, -.025], wrL: [.284, .795, .005], hiL: [.08, .85, 0], knL: [.09, .465, .01], anL: [.095, .085, -.015] };
for (const n of ['sh', 'el', 'wr', 'hi', 'kn', 'an']) { const p = J[n + 'L']; J[n + 'R'] = [-p[0], p[1], p[2]]; }
const tint = (g, f) => { const p = g.attributes.position, c = g.attributes.color; for (let i = 0; i < p.count; i++) { const t = f(p.getX(i), p.getY(i), p.getZ(i)), k = c.getX(i); c.setXYZ(i, k * t[0], k * t[1], k * t[2]); } return g; };

function body() {
  const P = [], c = (a, b, r0, r1, bn, sq = 1) => P.push({ a: J[a] || a, b: J[b] || b, r0, r1, bn: BI[bn], sq });
  c('hips', 'spine', .128, .122, 'hips', 1.22); c('spine', 'chest', .122, .135, 'spine', 1.25); c('chest', [0, 1.27, -.012], .135, .085, 'chest', 1.25); c('shL', 'shR', .056, .056, 'chest');
  for (const s of ['L', 'R']) { c('sh' + s, 'el' + s, .054, .046, 'sh' + s); c('el' + s, 'wr' + s, .047, .04, 'el' + s); c('hi' + s, 'kn' + s, .083, .058, 'hi' + s); c('kn' + s, 'an' + s, .057, .052, 'kn' + s); }
  const dist = (p, x, y, z) => cap(x, y, z * p.sq, p.a, p.b, p.r0, p.r1);
  const f = (x, y, z) => { const ax = Math.abs(x); let d = 9; for (const p of P) d = smin(d, dist(p, x, y, z), .028);
    d = smin(d, smax(Math.hypot(x * .92, z * 1.14) - .138, Math.abs(y - .845) - .022, .012), .014); // Bund
    d = smin(d, Math.hypot(Math.hypot(x, z + .028) - .082, y - 1.318 + z * .3) - .02, .024); d = smin(d, eli(x, y, z, [0, 1.285, -.115], [.092, .07, .042]), .03); // Kapuze im Nacken
    d = smin(d, eli(x, y, z, [0, .955, .088], [.1, .06, .03]), .01); // Bauchtasche
    for (const s of [-1, 1]) { const q = J.anL; d = smin(d, smax(eli(x, y, z, [s * q[0], .04, .045], [.045, .058, .122]), .004 - y, .006), .008); } // Turnschuhe
    if (y > .88) d += .0022 * Math.sin(y * 44 + Math.sin(x * 21) * 2.2 + z * 17) * cl((ax - .1) * 10 + .25); else if (y > .1) d += .0022 * Math.sin(y * 60 + z * 20) * cl(1 - Math.abs(y - .47) / .1 + cl(.2 - y) * 6); return d; };
  const g = surfaceNets(f, [-.35, -.02, -.2], [.35, 1.42, .2], .0165), A = g.attributes.position, n = A.count, SI = new Uint16Array(n * 4), SW = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const x = A.getX(i), y = A.getY(i), z = A.getZ(i), w = new Float32Array(BN.length); for (const p of P) w[p.bn] += Math.exp(-Math.max(0, dist(p, x, y, z)) * 62); if (y < .12) { w.fill(0); w[x > 0 ? BI.anL : BI.anR] = 1; } else if (y < .92 && Math.abs(x) < .2) { const h = cl((y - .8) / .1); for (const b of ['shL', 'elL', 'shR', 'elR']) w[BI[b]] = 0; w[BI.hips] += h * 2; } const o = [...w.keys()].sort((a, b) => w[b] - w[a]).slice(0, 4), s = o.reduce((a, b) => a + w[b], 0) || 1; o.forEach((b, q) => { SI[i * 4 + q] = b; SW[i * 4 + q] = w[b] / s; }); }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4)); const red = T(0xa8443a), rib = T(0x8a352d), jean = T(0x4a5f80), shoe = T(0xd8d4c8), sole = T(0x9a968c);
  return tint(g, (x, y, z) => y < .022 ? sole : y < .092 ? shoe : y < .822 && Math.abs(x) < .2 ? jean : y < .87 && Math.abs(x) < .2 ? rib : red);
}
function head() {
  const f = (x, y, z) => { const ax = Math.abs(x); let d = eli(x, y, z, [0, .145, -.01], [.073, .09, .092]); d = smin(d, eli(x, y, z, [0, .082, .022], [.051, .076, .064]), .04); d = smin(d, eli(x, y, z, [0, .02, .055], [.024, .016, .022]), .036); d = smin(d, eli(ax, y, z, [.036, .083, .054], [.021, .019, .021]), .026); d = smin(d, eli(ax, y, z, [.027, .134, .071], [.026, .007, .012]), .018);
    d = smax(d, -eli(ax, y, z, [.0295, .115, .095], [.0185, .0105, .019]), .01); d = smin(d, cap(x, y, z, [0, .124, .079], [0, .086, .099], .006, .0095), .012); d = smin(d, eli(ax, y, z, [.009, .082, .092], [.0068, .0058, .0088]), .006);
    d = smin(d, eli(x, y, z, [0, .057, .083], [.02, .0044, .0062]), .006); d = smin(d, eli(x, y, z, [0, .0475, .081], [.0165, .0052, .0068]), .006); d = smax(d, -eli(x, y, z, [0, .0525, .0895], [.0215, .0011, .006]), .002);
    d = smin(d, smax(eli(ax, y, z, [.074, .108, -.006], [.0085, .029, .018]), -eli(ax, y, z, [.083, .11, .001], [.006, .018, .01]), .004), .008); return smin(d, cap(x, y, z, [0, -.09, -.02], [0, .05, -.016], .043, .042), .024); };
  const lip = T(0xc88a80); return tint(surfaceNets(f, [-.1, -.09, -.12], [.1, .25, .13], .0056), (x, y, z) => { const l = cl(1.3 - Math.hypot(x / .021, (y - .0525) / .0085)) * cl((z - .078) * 200), r = .16 * cl(1 - Math.hypot((Math.abs(x) - .036) / .02, (y - .08) / .018)) * (z > 0 ? 1 : 0); return [1 + (lip[0] * 1.6 - 1) * l * .75, (1 + (lip[1] * 1.5 - 1) * l * .75) * (1 - r), (1 + (lip[2] * 1.5 - 1) * l * .75) * (1 - r)]; });
}
function hair() { // halblang, etwas zerzaust
  const S = [[-.052, .012], [-.03, -.006], [-.008, .01], [.016, -.012], [.036, .004], [.056, .014]];
  const f = (x, y, z) => { const a = Math.atan2(x, z + .02), ax = Math.abs(x); let d = eli(x, y, z, [0, .15, -.02], [.09, .105, .107]); d = smin(d, eli(x, y, z, [0, .07, -.062], [.076, .075, .056]), .03); d = smax(d, -eli(x, y, z, [0, .062, .11], [.075, .092, .112]), .008); d = smax(d, -eli(ax, y, z, [.1, .05, .03], [.04, .072, .036]), .008); d = smax(d, .012 + .012 * Math.sin(a * 13) - y, .006);
    for (const [q, e] of S) d = smin(d, cap(x, y, z, [q * .7, .232, .05], [q * 1.15 + e, .152 - Math.abs(e) * .6, .092 - Math.abs(q) * .42], .017, .0045), .01); return d + .002 * Math.sin(a * 21 + y * 30 + Math.sin(y * 50) * .8) + .0011 * Math.sin(a * 57 - y * 40); };
  return surfaceNets(f, [-.115, -.03, -.15], [.115, .28, .13], .0068);
}
function hand() { const F = []; const fing = (x, a, l, r) => { const s = Math.sin(a); F.push([[x, -.072, .002], [x + s * l * .45, -.072 - l * .46, .012], r, r * .94], [[x + s * l * .45, -.072 - l * .46, .012], [x + s * l * .7, -.072 - l * .82, .034], r * .94, r * .8]); }; fing(-.025, -.12, .072, .0085); fing(-.0085, -.03, .08, .0088); fing(.0085, .05, .076, .0086); fing(.0245, .14, .06, .0076); F.push([[-.024, -.025, .008], [-.044, -.06, .026], .0105, .009], [[-.044, -.06, .026], [-.04, -.09, .04], .009, .0076]);
  const f = (x, y, z) => { let d = smin(eli(x, y, z, [0, -.045, 0], [.036, .044, .0155]), cap(x, y, z, [0, .04, 0], [0, -.02, 0], .025, .024), .02); for (const [a, b, r, q] of F) d = smin(d, cap(x, y, z, a, b, r, q), .006); return d; }; return surfaceNets(f, [-.07, -.17, -.035], [.05, .06, .065], .006); }
const flat = g => { const n = g.attributes.position.count; g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setAttribute('aVis', new THREE.BufferAttribute(new Uint8Array(n * 4).fill(255), 4, true)); g.setAttribute('aAO', new THREE.BufferAttribute(new Uint8Array(n).fill(225), 1, true)); return g; };
let GEO = null;

export class Self {
  constructor(scene) {
    GEO ||= { b: body(), h: head(), hr: hair(), ha: hand(), ball: flat(new THREE.SphereGeometry(1, 18, 14)), lid: flat(new THREE.SphereGeometry(1, 18, 8, 0, 2 * PI, 0, PI * .5)), cyl: flat(new THREE.CylinderGeometry(1, 1, 1, 18)), brow: flat(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[.013, .1375, .0905], [.029, .1405, .0875], [.046, .1345, .073]].map(p => new THREE.Vector3(...p))), 8, .0025, 5)) };
    const U = this.U = lightUniforms(), mk = (tex, col, rough = 1, o = {}) => patch(new THREE.MeshStandardMaterial({ map: TEX[tex].map, normalMap: TEX[tex].normal, color: col, roughness: rough, vertexColors: true, ...o }), U), N = k => ({ normalScale: new THREE.Vector2(k, k) });
    const cloth = mk('fabric', 0xffffff, 1, N(.6)), skin = mk('plain', 0xd9a988, .8, N(.25)), skinL = mk('plain', 0xd9a988, .8, { ...N(.25), side: THREE.DoubleSide }), dark = mk('plain', 0x2c1b12, 1, N(.4)), white = mk('plain', 0xe9e4da, .35, N(0)), iris = mk('plain', 0x4a2f1a, .25, N(0)), black = mk('plain', 0x060606, .2, N(0)), metal = mk('plain', 0x2c2c30, .5, N(.3)); this.glow = new THREE.MeshBasicMaterial({ color: 0xffffff }); this.mats = [cloth, skin, skinL, dark, white, iris, black, metal, this.glow];
    this.root = new THREE.Group(); this.root.visible = false; scene.add(this.root); this.bones = BN.map((n, i) => { const b = new THREE.Bone(), p = J[n], q = PAR[i] < 0 ? [0, 0, 0] : J[BN[PAR[i]]]; b.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); return b; }); this.bones.forEach((b, i) => PAR[i] >= 0 && this.bones[PAR[i]].add(b)); this.restY = this.bones[0].position.y;
    const m = new THREE.SkinnedMesh(GEO.b, cloth); m.add(this.bones[0]); this.root.add(m); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(this.bones)); m.frustumCulled = false; m.receiveShadow = false;
    const add = (b, g, mt, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) => { const q = new THREE.Mesh(g, mt); q.position.set(x, y, z); q.scale.set(sx, sy, sz); q.frustumCulled = false; this.bones[BI[b]].add(q); return q; };
    add('head', GEO.h, skin); add('head', GEO.hr, dark); this.lids = []; this.eyes = []; for (const s of [-1, 1]) { add('head', GEO.ball, white, s * .0295, .115, .0735, .0128); const e = new THREE.Group(); e.position.set(s * .0295, .115, .0735); this.bones[BI.head].add(e); this.eyes.push(e); const i1 = new THREE.Mesh(GEO.ball, iris), i2 = new THREE.Mesh(GEO.ball, black), i3 = new THREE.Mesh(GEO.ball, this.gl ||= new THREE.MeshBasicMaterial({ color: 0x8a8a8a })); i1.position.z = .0088; i1.scale.set(.0066, .0066, .0046); i2.position.z = .0117; i2.scale.set(.0036, .0036, .002); i3.position.set(.0016, .0018, .0133); i3.scale.setScalar(.0008); for (const q of [i1, i2, i3]) { q.frustumCulled = false; e.add(q); } this.lids.push(add('head', GEO.lid, skin, s * .0295, .115, .0735, .014)); const lo = add('head', GEO.lid, skin, s * .0295, .115, .0735, .0138); lo.rotation.x = PI + .42; const w = add('head', GEO.brow, s < 0 ? (this.dl ||= (() => { const d = mk('plain', 0x3a261a, .7, { side: THREE.DoubleSide }); this.mats.push(d); return d; })()) : dark); w.scale.x = s; }
    this.mats.push(this.gl); for (const s of ['L', 'R']) { const h = add('wr' + s, GEO.ha, s === 'L' ? skinL : skin, 0, .012, 0, s === 'L' ? -1 : 1, 1, 1); h.rotation.y = s === 'L' ? 1.2 : -1.2; }
    for (const s of [-1, 1]) add('chest', GEO.cyl, white, s * .032, .068, .104, .0022, .11, .0022).rotation.x = -.16; // Kordeln
    const t = this.lamp = new THREE.Group(); t.position.set(0, -.075, .034); this.bones[BI.wrR].add(t); const part = (r, l, y, mt) => { const q = new THREE.Mesh(GEO.cyl, mt); q.scale.set(r, l, r); q.position.y = y; q.frustumCulled = false; t.add(q); return q; }; part(.017, .15, 0, metal); part(.028, .045, -.09, metal); part(.0245, .003, -.1135, this.glow);
    this.cur = {}; for (const n of BN) this.cur[n] = [0, 0, 0]; this.by = 0; this.blink = 2; this.cy = 0; this.ps = 0;
  }
  /** Haltung aus dem Zustand des Spielers; mir = der Spiegel, in den man gerade blickt */
  update(dt, G, mir) {
    const P = G.P, R = P.room; if (!R) return; const r = this.root, mv = P.speed > .25, run = P.running, lamp = !!(G.d?.inv?.includes('taschenlampe') && P.lampOn); let d = Math.atan2(Math.sin(P.yaw - this.by), Math.cos(P.yaw - this.by)); this.by += d * Math.min(1, dt * (mv ? 9 : 3)); d = Math.atan2(Math.sin(P.yaw - this.by), Math.cos(P.yaw - this.by)); if (Math.abs(d) > .6) { this.by = P.yaw - Math.sign(d) * .6; d = Math.sign(d) * .6; }
    const f = [-Math.sin(P.yaw), -Math.cos(P.yaw)]; r.position.set(P.p.x - f[0] * .075, P.y, P.p.z - f[1] * .075); r.rotation.y = this.by + PI; const t = performance.now() / 1000, b = Math.sin(t * 1.6) * (1 + P.fear), w = P.bob, s = Math.sin(w), c = Math.cos(w), A = cl(P.speed / 2.1) * (run ? .72 : .42), pi = -P.pitch;
    const p = { spine: [.02 + cl(pi, 0, 1.2) * .16, d * .2, 0], chest: [.02 + b * .012 + cl(pi, 0, 1.2) * .14, d * .2, 0], neck: [cl(pi, -1, 1) * .3, d * .25, 0], head: [cl(pi, -1, 1) * .42, d * .35, P.fear * Math.sin(t * 21) * .012], shL: [s * A * .8 - .03, 0, -.01 + b * .006], shR: [-s * A * .8 - .03, 0, .01 - b * .006], elL: [-.2 - (run ? 1 : A * .5), 0, 0], elR: [-.2 - (run ? 1 : A * .5), 0, 0], hiL: [-s * A, 0, .02], hiR: [s * A, 0, -.02], knL: [Math.max(0, c) * A * 1.7 + .03, 0, 0], knR: [Math.max(0, -c) * A * 1.7 + .03, 0, 0], anL: [s * A * .3, 0, 0], anR: [-s * A * .3, 0, 0] };
    if (lamp) { p.shR = [-.62 + s * A * .08 + pi * .35, -.1, .02]; p.elR = [-1.02 + pi * .45, .2, 0]; } if (P.fear > .45 && !run) { p.shL = [-.75, 0, -.12]; p.elL = [-1.5, -.45, 0]; } // vor Angst zieht man den Arm an
    const k = dt > 0 ? 1 - Math.exp(-dt * 13) : 1; BN.forEach((n, i) => { const e = this.cur[n], q = p[n]; for (let a = 0; a < 3; a++) e[a] += ((q ? q[a] : 0) - e[a]) * k; this.bones[i].rotation.set(e[0], e[1], e[2]); }); this.bones[0].position.y = this.restY - Math.abs(s) * A * .045 - (1.5 - Math.min(1.5, P.eye)) * .3;
    this.blink -= dt; if (this.blink < 0) this.blink = 1.8 + Math.random() * 4; const l = this.blink < .13 ? 1 : 0; for (const q of this.lids) q.rotation.x = -.2 + l * .75 + cl(pi, 0, 1) * .2; for (const e of this.eyes) e.rotation.x = cl(pi, -1, 1) * .2;
    this.lamp.visible = !!G.d?.inv?.includes('taschenlampe') && lamp; this.glow.color.setScalar(.2 + G.E.flash.intensity * .16);
    // Lampen des Raums; der schwächste Platz gehört dem Licht der Taschenlampe, das der Spiegel zurückwirft
    const u = this.U, v = R.U; u.uAmb.value.copy(v.uAmb.value).multiplyScalar(1.5); let lo = 0, lv = 1e9; for (let i = 0; i < NL; i++) { const a = v.uLP.value[i], e = v.uLC.value[i]; u.uLP.value[i].copy(a); u.uLC.value[i].copy(e); const q = (e.r + e.g + e.b) / (.4 + Math.hypot(a.x - P.p.x, a.z - P.p.z) ** 2); if (q < lv) { lv = q; lo = i; } }
    if (mir) { const e = G.E.cam.position, h = Math.max(.15, (e.x - mir.p.x) * mir.n.x + (e.z - mir.p.z) * mir.n.z), hit = Math.max(0, -(P.fd.x * mir.n.x + P.fd.y * mir.n.y + P.fd.z * mir.n.z)), I = G.E.flash.intensity * hit * hit * .2 + .05; u.uLP.value[lo].set(e.x - mir.n.x * h * .9 + .25 * mir.n.z, e.y + .12, e.z - mir.n.z * h * .9 - .25 * mir.n.x, 7); u.uLC.value[lo].setRGB(I, I * .93, I * .8).multiplyScalar(1 + h * h); }
  }
  dispose(scene) { scene.remove(this.root); for (const m of this.mats) m.dispose(); }
}
