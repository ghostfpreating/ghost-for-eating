// Sammelt Geometrie pro Material und verschmilzt sie zu wenigen Meshes. Quader bekommen echte Fasen.
import * as THREE from 'three';
import { texScale } from './materials.js';
const V = new THREE.Vector3(), M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(1, 1, 1), NM = new THREE.Matrix3();

const BF = []; // Topologie des gefasten Quaders: 24 Ecken (3 je Würfelecke), geteilt von Flächen/Kanten/Ecken
(() => {
  const vi = (c, a) => c * 3 + a; // c: Bits xyz, a: Achse der Flächennormale
  const push = (a, b, c) => BF.push(a, b, c);
  const ax = [[0, 1, 2], [1, 2, 0], [2, 0, 1]];
  for (const [n, u, v] of ax) for (const s of [0, 1]) {
    const c = (p, q) => (s << n) | (p << u) | (q << v), a = vi(c(0, 0), n), b = vi(c(1, 0), n), d = vi(c(1, 1), n), e = vi(c(0, 1), n);
    if (s) { push(a, b, d); push(a, d, e); } else { push(a, d, b); push(a, e, d); }
  }
  for (const [n, u, v] of ax) for (const p of [0, 1]) for (const q of [0, 1]) { // Kante entlang n
    const c0 = (p << u) | (q << v), c1 = c0 | (1 << n), a = vi(c0, u), b = vi(c1, u), c = vi(c1, v), d = vi(c0, v);
    if (p ^ q) { push(a, b, c); push(a, c, d); } else { push(a, c, b); push(a, d, c); }
  }
  for (let c = 0; c < 8; c++) { const o = ((c & 1) + (c >> 1 & 1) + (c >> 2 & 1)) & 1; o ? push(vi(c, 0), vi(c, 1), vi(c, 2)) : push(vi(c, 0), vi(c, 2), vi(c, 1)); }
})();
const BF6 = BF.slice(0, 36);

export class Mesher {
  constructor() { this.b = {}; this.stack = [new THREE.Matrix4()]; this.seed = 1; }
  get top() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, ry = 0, s = 1) { M.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, ry, 0)), S.set(s, s, s)); this.stack.push(this.top.clone().multiply(M)); S.set(1, 1, 1); return this; }
  pop() { this.stack.pop(); return this; }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  buf(mat) { return this.b[mat] || (this.b[mat] = { p: [], n: [], u: [], c: [], i: [], w: [] }); }
  /** roh: Arrays anhängen. wall=1 markiert Bauteile, die weiche Schatten empfangen */
  raw(mat, P, N, U, I, o = {}) {
    const b = this.buf(mat), base = b.p.length / 3, t = o.tint || [1, 1, 1];
    E.set(o.rx || 0, o.ry || 0, o.rz || 0); M.compose(V.set(o.x || 0, o.y || 0, o.z || 0), Q.setFromEuler(E), S.set(1, 1, 1)); M2.multiplyMatrices(this.top, M); NM.getNormalMatrix(M2);
    for (let k = 0; k < P.length; k += 3) {
      V.set(P[k], P[k + 1], P[k + 2]).applyMatrix4(M2); b.p.push(V.x, V.y, V.z);
      V.set(N[k], N[k + 1], N[k + 2]).applyMatrix3(NM).normalize(); b.n.push(V.x, V.y, V.z);
      b.c.push(t[0], t[1], t[2]); b.w.push(o.wall ? 1 : 0);
    }
    for (let k = 0; k < U.length; k++) b.u.push(U[k]);
    for (let k = 0; k < I.length; k++) b.i.push(I[k] + base);
    return this;
  }
  /** flat: ohne Fase, nur die sechs Flächen – für Massenware wie Buchrücken */
  box(mat, w, h, d, x = 0, y = 0, z = 0, o = {}) {
    const L = [w, h, d], bv = o.flat ? 0 : Math.min(o.bev ?? .008, w * .45, h * .45, d * .45), P = [], N = [], U = [], s = 1 / texScale(mat), r1 = this.rnd() * 7, r2 = this.rnd() * 7, long = w >= h && w >= d ? 0 : h >= d ? 1 : 2;
    for (let c = 0; c < 8; c++) for (let a = 0; a < 3; a++) {
      const p = [0, 1, 2].map(k => ((c >> k & 1) ? 1 : -1) * (L[k] / 2 - (k === a ? 0 : bv))); P.push(p[0], p[1], p[2]); N.push(a === 0 ? Math.sign(p[0]) : 0, a === 1 ? Math.sign(p[1]) : 0, a === 2 ? Math.sign(p[2]) : 0);
      let u = (a + 1) % 3, v = (a + 2) % 3; if (v === long || (u !== long && v === 0)) [u, v] = [v, u]; if (a === 1 && long !== 0 && long !== 2) [u, v] = [0, 2];
      U.push(p[u] * s + r1, p[v] * s + r2);
    }
    return this.raw(mat, P, N, U, o.flat ? BF6 : BF, { ...o, x, y, z });
  }
  geo(mat, g, x = 0, y = 0, z = 0, o = {}) {
    const U = Array.from(g.attributes.uv.array), su = o.us ?? 1, sv = o.vs ?? 1; for (let i = 0; i < U.length; i += 2) { U[i] *= su; U[i + 1] *= sv; }
    const n = g.attributes.position.count, I = g.index ? g.index.array : Array.from({ length: n }, (_, i) => i);
    this.raw(mat, g.attributes.position.array, g.attributes.normal.array, U, I, { ...o, x, y, z }); g.dispose(); return this;
  }
  cyl(mat, r1, r0, h, x, y, z, o = {}) { const s = 1 / texScale(mat), r = Math.max(r0, r1); return this.geo(mat, new THREE.CylinderGeometry(r1, r0, h, o.seg || 14, 1, !!o.open), x, y, z, { ...o, us: Math.max(1, Math.round(6.28 * r * s)) , vs: h * s }); }
  lathe(mat, pts, x, y, z, o = {}) { const s = 1 / texScale(mat); return this.geo(mat, new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), o.seg || 14), x, y, z, { ...o, us: o.us ?? 1, vs: o.vs ?? Math.max(.3, s * .5) }); }
  ball(mat, r, x, y, z, o = {}) { const g = new THREE.SphereGeometry(r, o.seg || 14, o.seg2 || 10); if (o.sx || o.sy || o.sz) g.scale(o.sx || 1, o.sy || 1, o.sz || 1); if (o.sx || o.sy || o.sz) g.computeVertexNormals(); return this.geo(mat, g, x, y, z, { ...o, us: 2, vs: 1 }); }
  tube(mat, pts, r, o = {}) { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), !!o.closed, 'catmullrom', o.ten ?? .5); return this.geo(mat, new THREE.TubeGeometry(c, o.n || pts.length * 5, r, o.seg || 7, !!o.closed), 0, 0, 0, { ...o, us: o.n || pts.length, vs: 1 }); }
  torus(mat, R, r, x, y, z, o = {}) { return this.geo(mat, new THREE.TorusGeometry(R, r, o.seg || 8, o.seg2 || 24, o.arc || 6.2832), x, y, z, o); }
  /** Fläche: Ursprung a, Kanten u,v (Arrays), Unterteilung nach Schrittweite – für Wände/Böden/Bilder */
  quad(mat, a, u, v, o = {}) {
    const lu = Math.hypot(...u), lv = Math.hypot(...v), st = o.step || 99, nu = Math.max(1, Math.ceil(lu / st)), nv = Math.max(1, Math.ceil(lv / st)), s = o.fit ? 0 : 1 / texScale(mat);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n), P = [], N = [], U = [], I = [], uo = o.uo || 0, vo = o.vo || 0;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const p = i / nu, q = j / nv; for (let k = 0; k < 3; k++) P.push(a[k] + u[k] * p + v[k] * q); N.push(n[0] / l, n[1] / l, n[2] / l);
      const bend = o.bend ? o.bend(p, q) : 0; if (bend) for (let k = 0; k < 3; k++) P[P.length - 3 + k] += n[k] / l * bend;
      U.push(s ? (p * lu + uo) * s : p, s ? (q * lv + vo) * s : q); if (i < nu && j < nv) { const b = j * (nu + 1) + i; I.push(b, b + 1, b + nu + 2, b, b + nu + 2, b + nu + 1); }
    }
    if (o.bend) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); N.splice(0, N.length, ...g.attributes.normal.array); }
    return this.raw(mat, P, N, U, I, o);
  }
  /** Baut Meshes. bake(px,py,pz,nx,ny,nz,isWall) => [v0..v3, ao] */
  build(mats, bake, castShadow = true) {
    const out = [];
    for (const k in this.b) {
      const b = this.b[k], n = b.p.length / 3; if (!n) continue; const g = new THREE.BufferGeometry(), vis = new Uint8Array(n * 4), ao = new Uint8Array(n);
      if (bake) for (let i = 0; i < n; i++) { const r = bake(b.p[i * 3], b.p[i * 3 + 1], b.p[i * 3 + 2], b.n[i * 3], b.n[i * 3 + 1], b.n[i * 3 + 2], b.w[i]); for (let j = 0; j < 4; j++) vis[i * 4 + j] = r[j] * 255; ao[i] = r[4] * 255; } else { vis.fill(255); ao.fill(255); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
      g.setAttribute('aVis', new THREE.BufferAttribute(vis, 4, true)); g.setAttribute('aAO', new THREE.BufferAttribute(ao, 1, true)); g.setIndex(b.i);
      const m = new THREE.Mesh(g, mats.get(k)); m.castShadow = castShadow && k !== 'glass'; m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); out.push(m);
    }
    this.b = {}; return out;
  }
}
export const hexTint = h => { const f = x => Math.pow(x / 255, 2.2); return [f(h >> 16 & 255), f(h >> 8 & 255), f(h & 255)]; };
