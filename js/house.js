// Erzeugt aus dem Bauplan (rooms.js) die 3D-Welt: Wände mit Türöffnungen, Möbel, Lichtbake, Kollision, Türen, Sichtbarkeit.
import * as THREE from 'three';
import { Mesher, hexTint } from './mesher.js';
import { MatSet, lightUniforms, patch, NL } from './materials.js';
import { F, DEPTH } from './furniture.js';
import { ROOMS, DOORS, LH } from './rooms.js';
import { tr } from './i18n.js';
import { art } from './art.js';
import { TEX } from './textures.js';
const PI = Math.PI, V = new THREE.Vector3(), cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const artMats = new Map(), FR = new THREE.Frustum(), PM = new THREE.Matrix4(), SP = new THREE.Sphere();

export class World {
  constructor(scene) { this.scene = scene; this.rooms = {}; this.lights = {}; this.ext = {}; this.doors = {}; this.acts = []; this.screens = {}; this.images = {}; this.mirrors = []; this.containers = {}; this.hides = []; this.dyn = {}; this.flags = {}; this.detail = true; this.nav = {}; this.onContainer = null; }
  floorY(r, x, z) { if (!r.stair) return r.y; const s = r.stair, t = cl((z - s.z0) / (s.z1 - s.z0)); return r.y + s.y0 + (s.y1 - s.y0) * t; }
  /** Raum an Position; y = Fußhöhe */
  roomAt(x, z, y, pad = 0) { for (const k in this.rooms) { const r = this.rooms[k], q = r.r; if (x >= q[0] - pad && x <= q[2] + pad && z >= q[1] - pad && z <= q[3] + pad && Math.abs(this.floorY(r, x, z) - y) < 1.3) return r; } return null; }

  buildRoom(id) {
    if (this.rooms[id]) return this.rooms[id];
    const d = ROOMS[id], r = { ...d, y: d.lvl * LH, U: lightUniforms(), lamps: [], windows: [], block: [], cols: [], slots: {}, doors: [], detailMeshes: [], imgs: {}, power: 1 };
    this.rooms[id] = this.lights[id] = r; for (const it of r.f) for (const k of (it[3]?.see || [])) if (k !== 'garten') this.buildExt(k); r.mats = new MatSet(r.U); r.group = new THREE.Group(); r.group.name = id; this.scene.add(r.group);
    const m = new Mesher(), dm = new Mesher(); m.seed = dm.seed = [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 99991, 7) + 1;
    r.openings = DOORS.filter(o => o.a === id || o.b === id);
    m.push(0, r.y, 0); dm.push(0, r.y, 0);
    if (r.outside) this.outside(r, m, dm); else this.shell(r, m);
    const [x0, z0, x1, z1] = r.r;
    r.f.forEach((it, i) => {
      let [w, a, b] = it, type, o, x, z, ry;
      if (w === 'c') { x = x0 + a; z = z0 + b; ry = it[3]; type = it[4]; o = it[5] || {}; }
      else { type = b; o = it[3] || {}; const dp = DEPTH[type] / 2 + .012; if (w === 'n') { x = x0 + a; z = z0 + dp; ry = 0; } else if (w === 's') { x = x0 + a; z = z1 - dp; ry = PI; } else if (w === 'w') { x = x0 + dp; z = z0 + a; ry = PI / 2; } else { x = x1 - dp; z = z0 + a; ry = -PI / 2; } }
      if (!F[type]) throw new Error('Möbel fehlt: ' + type);
      m.push(x, 0, z, ry); dm.push(x, 0, z, ry); F[type](this.ctx(r, m, dm, type, o, i), o); m.pop(); dm.pop();
    });
    if (r.wall === 'brick' || r.lvl < 0 || r.lvl > 1) this.cobwebs(r, dm);
    const bk = this.baker(r);
    for (const me of m.build(r.mats, bk)) { if (me.material.name === 'siding') me.castShadow = false; r.group.add(me); }
    for (const me of dm.build(r.mats, bk, false)) { r.group.add(me); r.detailMeshes.push(me); me.visible = this.detail; }
    this.lampUniforms(r); r.group.visible = false; return r;
  }
  cobwebs() { }

  // ---------- Rohbau ----------
  shell(r, m) {
    const [x0, z0, x1, z1] = r.r, yt = r.h, yb = r.stair ? Math.min(0, r.stair.y1) : 0, W = x1 - x0, D = z1 - z0;
    if (r.stair) this.stairs(r, m); else m.quad(r.floor, [x0, 0, z1], [W, 0, 0], [0, 0, -D], { step: .28, wall: 1, uo: x0, vo: -z1 });
    m.quad(r.ceil, [x0, yt, z0], [W, 0, 0], [0, 0, D], { step: .5, wall: 1 });
    // Wände: Startpunkt, Laufrichtung, Länge, Achse
    const walls = [['n', x0, z0, 1, 0, W], ['e', x1, z0, 0, 1, D], ['s', x1, z1, -1, 0, W], ['w', x0, z1, 0, -1, D]];
    for (const [w, sx, sz, ux, uz, L] of walls) {
      const holes = []; for (const o of r.openings) {
        const [ox, oz] = o.at, side = o.ax === 'z' ? (Math.abs(oz - z0) < .15 ? 'n' : 's') : (Math.abs(ox - x0) < .15 ? 'w' : 'e'); if (side !== w) continue;
        const t = (ox - sx) * ux + (oz - sz) * uz, y = o.lvl * LH - r.y; holes.push({ t0: t - o.w / 2, t1: t + o.w / 2, y0: y, y1: y + o.h, o });
      }
      for (const f of r.f) if (f[0] === w && f[2] === 'window' && f[3]?.see) { const q = f[3], t = w === 'n' || w === 'e' ? f[1] : L - f[1], b = (q.w || 1.1) / 2, y = q.y ?? .85; holes.push({ t0: t - b, t1: t + b, y0: y, y1: y + (q.h || 1.4), win: 1 }); }
      holes.sort((a, b) => a.t0 - b.t0); const nx = -uz, nz = ux; // Innennormale
      const wh = r.stair ? 0 : (r.wains ? r.wh || .95 : 0), hasW = !!wh;
      const panel = (t0, t1, a, b) => { // Wandstück
        if (t1 - t0 < .001 || b - a < .001) return; const seg = (mat, p, q) => q > p + .001 && m.quad(mat, [sx + ux * t0, p, sz + uz * t0], [ux * (t1 - t0), 0, uz * (t1 - t0)], [0, q - p, 0], { step: .42, wall: 1, uo: t0 + (w.charCodeAt(0)), vo: p, tint: null });
        if (hasW && a < wh) { seg(r.wains, a, Math.min(b, wh)); seg(r.wall, wh, b); } else seg(r.wall, a, b);
        r.cols.push(box2(sx + ux * t0, sz + uz * t0, sx + ux * t1 - nx * .1, sz + uz * t1 - nz * .1, r.y + a, r.y + b));
      };
      const trim = (t0, t1) => { const l = t1 - t0; if (l < .03) return; const cx = sx + ux * (t0 + l / 2), cz = sz + uz * (t0 + l / 2), ry = Math.atan2(nx, nz);
        const sk = r.wall === 'brick' || r.wall === 'concrete' || r.wall === 'stone' ? null : r.wall === 'plaster' ? 'wood_white' : 'wood_dark'; if (sk && !r.stair) m.box(sk, l, .13, .022, cx + nx * .011, .065, cz + nz * .011, { ry, bev: .006 });
        if (hasW) { const tile = r.wains.startsWith('tile'), wm = tile ? 'porcelain' : r.wains; m.box(wm, l, tile ? .03 : .05, tile ? .014 : .04, cx + nx * .02, wh, cz + nz * .02, { ry, bev: .01 }); if (!tile) { const n = Math.max(1, Math.round(l / .62)), pw = l / n; for (let i = 0; i < n; i++) { const c = t0 + (i + .5) * pw, px = sx + ux * c, pz = sz + uz * c; m.box(wm, pw * .74, wh - .36, .016, px + nx * .006, .13 + (wh - .13) / 2, pz + nz * .006, { ry, bev: .012 }); } } } };
      let t = 0, tr = 0; for (const h of holes) { panel(t, h.t0, yb, yt); panel(h.t0, h.t1, yb, h.y0); panel(h.t0, h.t1, h.y1, yt); t = h.t1; if (h.win) { r.cols.push(box2(sx + ux * h.t0, sz + uz * h.t0, sx + ux * h.t1 - nx * .1, sz + uz * h.t1 - nz * .1, r.y + h.y0, r.y + h.y1)); continue; } trim(tr, h.t0); tr = h.t1; this.frame(r, m, h, sx, sz, ux, uz, nx, nz); } panel(t, L, yb, yt); trim(tr, L);
      if (!['brick', 'concrete', 'stone'].includes(r.wall)) { const cx = sx + ux * L / 2, cz = sz + uz * L / 2, ry = Math.atan2(nx, nz), cm = r.wall === 'paper_kid' || r.wall === 'plaster' ? 'wood_white' : 'plaster'; if (r.lvl < 2) { m.box(cm, L, .07, .05, cx + nx * .025, yt - .035, cz + nz * .025, { ry, bev: .02 }); m.box(cm, L, .03, .085, cx + nx * .04, yt - .015, cz + nz * .04, { ry, bev: .008 }); } }
    }
  }
  frame(r, m, h, sx, sz, ux, uz, nx, nz) {
    const o = h.o, mat = o.k === 'hidden' ? null : o.mat, ry = Math.atan2(nx, nz), P = (t, y, n) => [sx + ux * t + nx * n, y, sz + uz * t + nz * n];
    const jm = mat || (r.wall === 'brick' ? 'brick' : 'plaster'), mid = (h.t0 + h.t1) / 2, w = h.t1 - h.t0;
    // Laibung (halbe Wandstärke) und Schwelle
    for (const [t, s] of [[h.t0, 1], [h.t1, -1]]) { const p = P(t + s * -.012, (h.y0 + h.y1) / 2, -.05); m.box(jm, .024, h.y1 - h.y0, .102, ...p, { ry, bev: .002 }); }
    m.box(jm, w, .024, .102, ...P(mid, h.y1 + .012, -.05), { ry, bev: .002 }); m.box('wood_dark', w + .04, .012, .104, ...P(mid, h.y0 + .001, -.05), { ry, bev: .002 });
    if (mat) { for (const t of [h.t0 - .045, h.t1 + .045]) m.box(mat, .09, h.y1 - h.y0 + .05, .03, ...P(t, (h.y0 + h.y1) / 2 + .025, .012), { ry, bev: .01 }); m.box(mat, w + .22, .1, .036, ...P(mid, h.y1 + .06, .014), { ry, bev: .01 }); m.box(mat, w + .28, .03, .06, ...P(mid, h.y1 + .12, .02), { ry, bev: .01 }); }
    if (r.outside) return; if (o.k === 'arch') for (const s of [-1, 1]) m.box(mat, .16, .16, .1, ...P(mid + s * (w / 2 - .05), h.y1 - .05, -.05), { ry, rz: .78, bev: .01 });
  }
  stairs(r, m) {
    const s = r.stair, [x0, zN, x1, zS] = r.r, W = x1 - x0, cx = (x0 + x1) / 2, n = 17, dz = (s.z1 - s.z0) / n, dy = (s.y1 - s.y0) / n, mat = r.floor === 'stone' ? 'stone' : 'wood_dark';
    m.quad(r.floor, [x0, s.y0, zS], [W, 0, 0], [0, 0, s.z0 - zS], { step: .3, wall: 1 }); m.quad(r.floor, [x0, s.y1, s.z1], [W, 0, 0], [0, 0, zN - s.z1], { step: .3, wall: 1 });
    for (let i = 0; i < n; i++) { const up = dy > 0, y = s.y0 + (i + (up ? 1 : 0)) * dy, z = s.z0 + (i + .5) * dz; m.box(mat, W, .035, Math.abs(dz) + .03, cx, y - .017, z + (up ? .012 : -.012), { bev: .008 }); m.box(mat, W, Math.abs(dy), .02, cx, y - Math.abs(dy) / 2 - (up ? .0 : 0), s.z0 + (up ? i : i + 1) * dz, { tint: [.7, .7, .7], bev: .002 }); if (mat === 'wood_dark' && r.floor !== 'floor_old') m.box('carpet_red', W * .55, .008, Math.abs(dz) + .02, cx, y + .003, z, { bev: .002 }); }
    // Handlauf an der Ostwand
    const ry = Math.atan2(s.y1 - s.y0, Math.abs(s.z1 - s.z0)), L = Math.hypot(s.y1 - s.y0, s.z1 - s.z0); m.cyl('wood_mid', .024, .024, L + .3, x1 - .07, (s.y0 + s.y1) / 2 + .92, (s.z0 + s.z1) / 2, { rx: -(PI / 2 - ry), seg: 10 }); for (let i = 1; i < 5; i++) { const t = i / 5; m.box('brass', .07, .02, .02, x1 - .035, s.y0 + (s.y1 - s.y0) * t + .89, s.z0 + (s.z1 - s.z0) * t); }
  }
  outside(r, m, dm) {
    const [x0, z0, x1, z1] = r.r, W = x1 - x0, T = hexTint; m.quad('ground', [x0 - 14, 0, z1 + 14], [W + 28, 0, 0], [0, 0, -(z1 - z0) - 14.1], { step: 1.5, wall: 1 });
    for (let i = 0; i < 9; i++) m.box('stone', 1.15 - (i % 3) * .07, .05, 1.05, (i % 2) * .06, .012, 2.6 + i * 1.32, { ry: (i % 3 - 1) * .05, bev: .02 });
    // Fassade: Holzverschalung mit Öffnung für die Haustür
    const fz = z0 + .001, seg = (a, b, y0, y1) => m.quad('siding', [a, y0, fz], [b - a, 0, 0], [0, y1 - y0, 0], { step: .9, wall: 1, uo: a, vo: y0 });
    seg(-10.2, -.55, 0, 6.2); seg(.55, 9.2, 0, 6.2); seg(-.55, .55, 2.2, 6.2); m.box('stone', 8.7, .5, .12, -5.5, .25, z0 + .05); m.box('stone', 7.7, .5, .12, 5.3, .25, z0 + .05);
    for (const x of [-10.2, 9.2, -3.1, 3.1]) m.box('wood_white', .22, 6.2, .1, x, 3.1, z0 + .05); m.box('wood_white', 19.8, .24, .5, -.5, 6.2, z0 + .2); m.box('wood_white', 19.4, .16, .1, -.5, 3.1, z0 + .05);
    m.quad('shingle', [-10.9, 6.15, z0 + .55], [20.8, 0, 0], [0, 3.8, -4.2], { step: 1.5, wall: 1 }); // Dach
    for (const gx of [-5.6, 4.6]) { m.box('siding', 2.2, 1.9, .3, gx, 7.4, z0 - .45); for (const s of [-1, 1]) m.box('shingle', 1.75, .08, 2, gx + s * .68, 8.75, z0 - 1.1, { rz: -s * .68 }); this.facadeWin(r, m, gx, 6.85, z0 - .29, .8, 1); }
    m.box('brick', .8, 2.6, .8, -8, 9.6, -3);
    for (const [x, w] of [[-8.1, 1.3], [-5.1, 1.3], [-1.95, 1.1], [1.95, 1.1], [6.5, 1.2]]) this.facadeWin(r, m, x, 1, z0, w, 1.35, 1, 1); // sitzen genau vor den echten Fenstern (Scheiben sind nur von außen sichtbar)
    for (const x of [-8.4, -5.5, -1.9, 1.9, 5, 7.8]) this.facadeWin(r, m, x, 3.75, z0, 1.1, 1.5, x === 1.9);
    // Veranda
    m.box('floor_old', 5.2, .06, 2.1, 0, .03, z0 + 1.05); for (const x of [-2.45, 2.45]) { m.box('wood_white', .16, 2.7, .16, x, 1.4, z0 + 1.95, { bev: .02 }); m.box('wood_white', .26, .1, .26, x, 2.72, z0 + 1.95); for (let i = 0; i < 8; i++) m.box('wood_white', .035, .72, .035, x, .42, z0 + .25 + i * .22); m.box('wood_white', .07, .05, 1.8, x, .82, z0 + 1); } m.box('wood_white', 5.4, .16, 2.3, 0, 2.86, z0 + 1.1); m.quad('shingle', [-2.8, 2.93, z0 + 2.35], [5.6, 0, 0], [0, .75, -2.35], { step: 1, wall: 1 });
    for (const x of [-1.4, 1.4]) m.box('wood_white', 1.0, .05, .035, x + Math.sign(x) * .5, .82, z0 + 1.98);
    const c = this.ctx(r, m, dm, 'veranda', {}, 900); c.h = 2.78; m.push(0, 0, z0 + 1.15); dm.push(0, 0, z0 + 1.15); F.pendant(c, { drop: .35, int: 4.2, range: 8, on: 1, flick: 1, style: 'bulb' }); m.pop(); dm.pop();
    // Schlüsselkasten
    { const X = 1.0, Y = 1.36, w = .3, h = .38, d = .15, t = { tint: [.4, .42, .4], bev: .004 }, k = z0 + .015; // offener Kasten mit Tür, im Inneren roter Samt
      for (const s of [-1, 1]) { m.box('metal', .014, h, d, X + s * (w / 2 - .007), Y, k + d / 2, t); m.box('metal', w, .014, d, X, Y + s * (h / 2 - .007), k + d / 2, t); } m.box('metal', w, h, .012, X, Y, k + .006, t); m.box('fabric', w - .03, h - .03, .006, X, Y, k + .016, { tint: hexTint(0x5a1a1c), bev: 0 });
      const g = this.part(r, m, X + w / 2, Y, k + d, f => { f.box('metal', w, h, .014, -w / 2, 0, .008, { tint: [.46, .48, .46], bev: .005 }); f.box('metal', w - .07, h - .07, .006, -w / 2, 0, .017, { tint: [.36, .38, .36], bev: .003 }); f.cyl('brass', .017, .017, .012, -w + .04, 0, .022, { rx: PI / 2, seg: 18 }); f.box('plain', .004, .014, .002, -w + .04, 0, .029, { tint: [.02, .02, .02], bev: 0 }); for (const s of [-1, 1]) f.cyl('metal', .008, .008, .06, 0, s * .11, .008, { seg: 10 }); });
      const p = new THREE.Vector3(X, Y, k + d); this.containers['garten.keybox'] = { id: 'garten.keybox', key: 'keybox', room: 'garten', g, kind: 'door', dir: -1, open: 0, target: 0, base: g.position.clone(), rot: g.quaternion.clone(), fw: new THREE.Vector3(0, 0, 1), p }; r.slots['kasten.in'] = new THREE.Vector3(X, Y + .02, k + d * .55); r.slots['kasten.tuer'] = p; } m.box('brass', .3, .14, .012, -.95, 1.62, z0 + .02);
    // Zaun, Tor, Laterne, Bäume, Büsche
    for (let i = 0; i < 46; i++) { const a = -9 + i * .4; if (Math.abs(a) < 1) continue; m.cyl('rust', .012, .012, 1.35, a, .72, 14.6, { seg: 6 }); m.lathe('rust', [[0, .1], [.022, .03], [.012, 0]], a, 1.38, 14.6, { seg: 6 }); } for (const s of [-1, 1]) { m.box('rust', 8, .03, .03, s * 5, 1.2, 14.6); m.box('rust', 8, .03, .03, s * 5, .25, 14.6); m.box('brick', .42, 1.7, .42, s * 1.15, .85, 14.6, { bev: .02 }); m.box('stone', .52, .1, .52, s * 1.15, 1.74, 14.6); m.ball('stone', .15, s * 1.15, 1.92, 14.6); for (let i = 0; i < 30; i++) m.cyl('rust', .012, .012, 1.2, s * 9, .65, 1 + i * .46, { seg: 5 }); m.box('rust', .03, .03, 14, s * 9, 1.15, 7.5); }
    m.lathe('rust', [[.12, 0], [.11, .2], [.05, .3], [.04, 3.3], [.07, 3.35], [0, 3.4]], 2.7, 0, 11.5); m.push(2.7, 0, 11.5); c.lamp({ x: 0, y: 3.6, z: 0, col: 0xffc07a, int: 13, range: 13, on: 1, shade: [[.1, 0], [.17, .3], [.05, .42]], sy: 3.4, tint: 0xc9a56a, steady: 1 }); m.pop();
    for (const [x, z, s] of [[-7, 6, 1], [6.6, 5.6, .85], [-5.4, 12, 1.15], [7.6, 11.6, 1.1], [-13, 8, 1.4], [13, 3, 1.5], [-12, 17, 1.4], [12, 17, 1.3], [0, 22, 1.6], [-6, 24, 1.5], [7, 23, 1.4]]) this.tree(m, x, z, s);
    for (let i = 0; i < 26; i++) { const x = (m.rnd() - .5) * 17, z = 2.6 + m.rnd() * 11.4; if (Math.abs(x) < 1.3) continue; for (let k = 0; k < 6; k++) { const a = m.rnd() * 6.3; dm.quad('leaf', [x + Math.sin(a) * .05, 0, z + Math.cos(a) * .05], [.05, 0, .02], [Math.sin(a) * .16, .22 + m.rnd() * .3, Math.cos(a) * .16], { step: .15, fit: 1, bend: (p, q) => q * q * .04, tint: [.8, .9, .6] }); } }
    for (const [a, b, c2, d] of [[-9.4, .2, -9, 15], [9, .2, 9.4, 15], [-9, 14.4, 9, 14.8], [-9, 0, -.55, .2], [.55, 0, 9, .2], [-2.6, 1.9, -2.3, 2.3], [2.3, 1.9, 2.6, 2.3], [-2.6, .2, -2.35, 2], [2.35, .2, 2.6, 2]]) r.cols.push([a, b, c2, d, 0, 3]);
    this.moon(r, -9, 14, 12, 150);
  }
  facadeWin(r, m, x, y, z, w, h, lit, real) { for (const s of [-1, 1]) { m.box('wood_white', .1, h + .2, .07, x + s * (w / 2 + .05), y + h / 2, z + .03); m.box('wood_white', w + .3, .1, .09, x, y + h / 2 + s * (h / 2 + .05), z + .035); } if (!real) { m.box('wood_white', .04, h, .04, x, y + h / 2, z + .02); m.box('wood_white', w, .04, .04, x, y + h * .6, z + .02); } const g = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lit ? new THREE.MeshBasicMaterial({ map: art('vorhang'), color: real ? 0x8a8078 : 0x6a625c }) : new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: .12, metalness: .3, emissive: 0x04060a })); g.position.set(x, r.y + y + h / 2, z + .012); r.group.add(g); (r.fwins ||= []).push(g); }
  moon(r, x, y, z, int) { r.lamps.push({ pos: new THREE.Vector3(x, y, z), col: new THREE.Color(0x7f9cc8), int, range: 60, level: 1, target: 1, on: 1, moon: 1, bulbs: [] }); }
  /** Echte Welt vor den Fenstern, die nicht zum Vorgarten zeigen: Garten an der Seite, Straße vor Netamis Wohnung, Wald (Titelbild) */
  buildExt(k) {
    if (this.ext[k]) return; const r = this.ext[k] = this.lights['ext_' + k] = { id: 'ext_' + k, r: [0, 0, 0, 0], y: 0, h: 9, outside: 1, amb: 1.6, U: lightUniforms(), lamps: [], windows: [], block: [], cols: [], slots: {}, doors: [], imgs: {}, power: 1, group: new THREE.Group() }; r.mats = new MatSet(r.U); r.group.visible = false; this.scene.add(r.group);
    const m = new Mesher(), c = this.ctx(r, m, m, 'ext', {}, 0), T = hexTint; m.seed = 4242 + k.length; const pole = (x, y, z, h, col, int, range) => { m.lathe('rust', [[.12, 0], [.11, .2], [.05, .3], [.04, h], [.07, h + .05], [0, h + .1]], x, y, z); m.push(x, y, z); c.lamp({ x: 0, y: h + .3, z: 0, col, int, range, on: 1, shade: [[.1, 0], [.17, .3], [.05, .42]], sy: h + .1, tint: 0xc9a56a, steady: 1 }); m.pop(); };
    const tuft = (x, z) => { for (let q = 0; q < 6; q++) { const a = m.rnd() * 6.3; m.quad('leaf', [x + Math.sin(a) * .05, 0, z + Math.cos(a) * .05], [.05, 0, .02], [Math.sin(a) * .16, .22 + m.rnd() * .3, Math.cos(a) * .16], { step: .15, fit: 1, tint: [.8, .9, .6] }); } };
    const wall = (x0, z0, x1, z1, y0, y1) => m.quad('siding', [x0, y0, z0], [x1 - x0, 0, z1 - z0], [0, y1 - y0, 0], { step: 1.2, wall: 1 }), dark = (x, y, z, w, h, ry) => { const g = new THREE.Mesh(new THREE.PlaneGeometry(w, h), r.pane ||= new THREE.MeshBasicMaterial({ color: 0x0d1118 })); g.position.set(x, y, z); g.rotation.y = ry; r.group.add(g); };
    if (k === 'ost') { // einseitige Flächen: von drinnen unsichtbar, von draußen Hauswand
      for (const [a, b, c, d] of [[9.2, .11, 45.1, -6.98], [12.22, -6.98, 45.1, -7.78], [18.22, -7.78, 45.1, -14.22], [12.22, -14.22, 45.1, -45.9]]) m.quad('ground', [a, 0, b], [c - a, 0, 0], [0, 0, d - b], { step: 1.6, wall: 1, uo: a, vo: -b }); // Rasen nur neben dem Haus, nie unter den Fußböden m.quad('ground', [22.9, 0, 29], [22, 0, 0], [0, 0, -29], { step: 1.8, wall: 1 }); wall(9.21, .2, 9.21, -6.98, 0, 6.2); wall(9.2, -6.98, 12.22, -6.98, 0, 6.2); wall(12.22, -6.98, 12.22, -28, 0, 6.2); wall(18.22, -7.78, 18.22, -14.22, 0, 3.3); wall(18.22, -14.22, 12.2, -14.22, 0, 3.3); wall(12.2, -7.78, 18.22, -7.78, 0, 3.3); m.quad('shingle', [12.2, 3.32, -7.6], [6.2, 0, 0], [0, 0, -6.8], { step: 1.4, wall: 1 }); dark(12.24, 1.7, -16.3, .9, 1.35, PI / 2); dark(12.24, 4.9, -25.3, .9, 1.35, PI / 2); dark(9.23, 1.7, -3.2, 1.1, 1.4, PI / 2); for (const x of [13.6, 16.4]) { dark(x, 1.45, -14.24, 1.8, 1.9, PI); dark(x, 1.45, -7.76, 1.8, 1.9, 0); }
      for (const [x, z, s] of [[21.5, -4, 1.1], [25, -13, 1.4], [20, -20, 1.2], [27, -22, 1.5], [15.5, -21.5, .95], [29, -3, 1.4], [24, 6, 1.3], [16.5, -1.2, .8]]) this.tree(m, x, z, s); for (let i = 0; i < 34; i++) tuft(12.8 + m.rnd() * 12, i % 3 ? -15 - m.rnd() * 10 : -6 + m.rnd() * 6); for (let i = 0; i < 12; i++) tuft(19 + m.rnd() * 5, -14 + m.rnd() * 8);
      for (let i = 0; i < 56; i++) { const z = 5 - i * .75; m.box('wood_dark', .035, 1.5 + (i * 37 % 5) * .05, .5, 32, .74, z, { rx: (i * 53 % 7 - 3) * .012, tint: [.5, .5, .52], bev: .01 }); } pole(21, 0, -9.2, 2.9, 0xffb871, 12, 14);
      m.push(19.8, 0, -11.6, .5); for (const s of [-1, 1]) { for (const q of [-1, 1]) m.cyl('rust', .03, .03, 2.35, s * 1.1, 1.12, q * .42, { rx: q * .36, seg: 7 }); m.tube('rust', [[s * .26, 2.18, 0], [s * .26 + .05, 1.3, .1], [s * .26 + .08, .52, .2]], .008, { seg: 4 }); } m.cyl('rust', .03, .03, 2.4, 0, 2.2, 0, { rz: PI / 2, seg: 7 }); m.box('wood_mid', .6, .03, .2, .08, .5, .2, { rx: .2 }); m.pop(); // Schaukel
      m.lathe('stone', [[.62, 0], [.62, .7], [.7, .72], [.7, .82], [.48, .82], [.48, .1], [0, .1]], 16.4, 0, -18, { seg: 16 }); this.moon(r, 34, 16, -2, 90);
    } else if (k === 'strasse') { const y = -3.4;
      m.quad('concrete', [70, y, 30], [64, 0, 0], [0, 0, -25.4], { step: 1.8, wall: 1, tint: [.5, .5, .55] }); for (const [z, d] of [[6.6, 3], [16.6, 2.6]]) m.box('concrete', 64, .16, d, 102, y + .05, z, { bev: .02 }); for (let i = 0; i < 16; i++) m.box('plain', 1.6, .006, .12, 72 + i * 4, y + .006, 11.6, { bev: 0, tint: [.6, .6, .56] });
      const P = [], hs = (x0, x1, top, mat, tint) => { m.quad(mat, [x1, y, 18], [x0 - x1, 0, 0], [0, top - y, 0], { step: 1.4, wall: 1, tint }); m.box('concrete', x1 - x0 + .3, .25, .5, (x0 + x1) / 2, top, 18); m.box('concrete', x1 - x0, .12, .16, (x0 + x1) / 2, y + 3.1, 17.95); m.quad('shingle', [x1, top + .1, 18], [x0 - x1, 0, 0], [0, 2.6, 2.4], { step: 1.5, wall: 1 }); const n = Math.round((x1 - x0) / 2.3), dx = (x1 - x0) / n; for (let f = 0; y + 1 + f * 3 + 1.6 < top; f++) for (let i = 0; i < n; i++) { const x = x0 + (i + .5) * dx, yy = y + 1.75 + f * 3, w = 1; if (!f && i === n >> 1) { m.box('wood_dark', 1.1, 2.3, .1, x, y + 1.2, 17.96); m.box('concrete', 1.5, .14, .5, x, y + 2.45, 17.8); continue; } m.box('wood_white', w + .2, .08, .16, x, yy - .74, 17.94); m.box('wood_white', w + .2, .08, .12, x, yy + .74, 17.95); for (const s of [-1, 0, 1]) m.box('wood_white', s ? .08 : .04, 1.4, .08, x + s * (w / 2 + .03), yy, 17.94); P.push([x, yy]); } };
      hs(88, 103.6, 8.6, 'brick', [1, .95, .9]); hs(103.6, 117, 6.2, 'plaster', [.75, .8, .72]); hs(73, 88, 6.8, 'plaster', [.85, .7, .6]); hs(117, 131, 9, 'brick', [.7, .7, .8]);
      const pm = r.night = new THREE.MeshBasicMaterial({ color: 0xffffff }), im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1.4), pm, P.length), M = new THREE.Matrix4().makeRotationY(PI), C = new THREE.Color(); P.forEach(([x, yy], i) => { M.setPosition(x, yy, 17.93); im.setMatrixAt(i, M); const q = m.rnd(); im.setColorAt(i, q < .26 ? C.setRGB(.75, .42, .15).multiplyScalar(.5 + m.rnd() * .6) : q < .33 ? C.setRGB(.16, .32, .55) : C.setRGB(.012, .017, .026)); }); im.frustumCulled = false; r.group.add(im);
      pole(103.4, y, 7.7, 4.6, 0xffa95a, 26, 17); pole(93, y, 15.6, 4.6, 0xffa95a, 22, 16); pole(114, y, 15.6, 4.6, 0xffa95a, 22, 16); m.push(0, y, 0); this.tree(m, 97.5, 16.6, .95); m.pop();
      for (const [x, t] of [[106.5, 0x5a1f1c], [98, 0x2c3c4a]]) { m.push(x, y, 9.2); m.box('porcelain', 4.1, .55, 1.65, 0, .62, 0, { bev: .16, tint: T(t) }); m.box('porcelain', 2.2, .52, 1.45, -.15, 1.12, 0, { bev: .2, tint: [.02, .025, .03] }); m.box('porcelain', 1.8, .05, 1.35, -.15, 1.38, 0, { bev: .02, tint: T(t) }); for (const a of [-1.25, 1.25]) for (const s of [-1, 1]) m.cyl('plain', .32, .32, .2, a, .33, s * .74, { rx: PI / 2, tint: [.02, .02, .02] }); m.pop(); } this.moon(r, 96, 18, -4, 60);
    } else { m.quad('ground', [105, 0, 24], [34.9, 0, 0], [0, 0, -48], { step: 2, wall: 1 }); for (const [x, z, s] of [[135.8, -3.4, 1], [133, .6, 1.25], [129.5, -6.2, 1.4], [136.4, 2.4, .85], [128, 3, 1.5], [131.5, -10, 1.3]]) this.tree(m, x, z, s); for (let i = 0; i < 16; i++) tuft(133 + m.rnd() * 6, -6 + m.rnd() * 9); this.moon(r, 122, 14, 6, 150); }
    this.lampUniforms(r); for (const me of m.build(r.mats, null, false)) r.group.add(me);
  }
  tree(m, x, z, s) { m.push(x, 0, z, m.rnd() * 6, s); const br = (p, d, r, l, n) => { const q = [p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l], k = [(p[0] + q[0]) / 2 + (m.rnd() - .5) * l * .2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2 + (m.rnd() - .5) * l * .2]; m.tube('wood_dark', [p, k, q], r, { n: 3, seg: r > .06 ? 7 : 4, tint: [.35, .36, .38] }); if (n) for (let i = 0; i < (n > 2 ? 4 : 3); i++) { const a = m.rnd() * 6.3, t = .5 + m.rnd() * .5, e = [d[0] * .5 + Math.sin(a) * t, d[1] * .6 + .2 + m.rnd() * .3, d[2] * .5 + Math.cos(a) * t], L = Math.hypot(...e); br(q, e.map(v => v / L), r * .58, l * .72, n - 1); } }; br([0, 0, 0], [.03, 1, .02], .16, 1.7, 4); m.pop(); if (Math.abs(x) < 9 && z < 14) this.rooms.garten?.cols.push([x - .25, z - .25, x + .25, z + .25, 0, 3]); }

  // ---------- Kontext für Möbel ----------
  ctx(r, m, dm, type, o, idx) {
    const key = o.id || type + idx, W = this, wp = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(m.top), rot = () => new THREE.Quaternion().setFromRotationMatrix(m.top);
    const c = {
      m, dm, h: r.h, room: r,
      solid(w, h, d, x, y, z, s = {}) { const b = new THREE.Box3(); for (const a of [-1, 1]) for (const e of [-1, 1]) b.expandByPoint(wp(x + a * w / 2, 0, z + e * d / 2)); const lo = r.y + (s.y0 ?? y - h / 2), hi = r.y + y + h / 2; r.block.push([b.min.x, lo, b.min.z, b.max.x, hi, b.max.z]); if (y - h / 2 < 1.2) r.cols.push([b.min.x + .03, b.min.z + .03, b.max.x - .03, b.max.z - .03, r.y + y - h / 2, hi]); },
      slot(n, x, y, z) { r.slots[key + '.' + n] = wp(x, y, z); r.slots[key + '.' + n].q = rot(); },
      lamp(l) { W.addLamp(r, m, wp(l.x, l.y, l.z), l, c); },
      dyn(name, x, y, z, f) { const g = W.part(r, m, x, y, z, f); W.dyn[r.id + '.' + name] = g; return g; },
      image(k, w, h, x, y, z, io = {}) { const me = new THREE.Mesh(W.plane(w, h), W.artMat(k, r)); me.applyMatrix4(m.top.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z))); me.receiveShadow = true; r.group.add(me); r.imgs[o.id || k] = me; },
      screen(id, w, h, x, y, z) { const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * h / w); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const mt = new THREE.MeshBasicMaterial({ map: t, color: 0x000000, fog: true }), me = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mt); me.applyMatrix4(m.top.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z))); r.group.add(me); W.screens[id] = { cv, g: cv.getContext('2d'), t, mt, me, room: r.id, on(v = 1) { mt.color.setScalar(v); }, paint(f) { f(this.g, cv.width, cv.height); t.needsUpdate = true; } }; },
      window(w, h, x, y, z, wo) { const real = wo.see, mt = real ? new THREE.MeshBasicMaterial({ map: art('glas'), color: 0x9fb4cc, transparent: true, depthWrite: false, fog: false }) : new THREE.MeshBasicMaterial({ color: 0x27303f, fog: false }), g = new THREE.PlaneGeometry(w, h); const me = new THREE.Mesh(g, mt); me.applyMatrix4(m.top.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z))); r.group.add(me); const n = new THREE.Vector3(0, 0, 1).applyQuaternion(rot()), p = wp(x, y, z); if (real) me.renderOrder = 4; r.windows.push({ me, p, n, w, h, id: o.id, see: real, R: Math.hypot(w, h) / 2 + .3 }); if (r.lamps.filter(l => l.moon).length < 1) r.lamps.push({ pos: p.clone().addScaledVector(n, .55), col: new THREE.Color(0x5f7fae), int: r.home ? 2.2 : real ? 1.7 : .55, range: 6, level: 1, target: 1, on: 1, moon: 1, bulbs: [] }); },
      mirror(w, h, x, y, z) { const M = m.top.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)); r.mirrors = r.mirrors || []; r.mirrors.push({ w, h, M, p: wp(x, y, z), n: new THREE.Vector3(0, 0, 1).applyQuaternion(rot()) }); },
      sway(s, w, h, y0, t) { const g = W.part(r, m, -w / 2 - .32, y0 + h + .2, .1, q => q.quad('fabric', [0, -h - .75, 0], [.62, 0, 0], [0, h + .75, 0], { step: .045, tint: t, bend: (p, v) => .035 * Math.sin(p * 30) * (1 - v * .4) })); W.dyn[r.id + '.curtain'] = g; g.children.forEach(me => me.material = me.material.clone()); g.traverse(k => { if (k.isMesh) { k.material.side = THREE.DoubleSide; patch(k.material, r.U); } }); },
      container(q) { W.addContainer(r, m, q, key, idx, c); },
      hide(q) { if (r.menu || r.home || r.outside) return; const fl = (a, y = 0) => wp(a[0], y, a[1]), h = { room: r.id, key: key + '#h', p: wp(...q.at), kind: q.kind, spots: q.c.map(s => ({ p: fl(s.p), out: fl(s.out), fw: new THREE.Vector3(s.f[0], 0, s.f[1]).transformDirection(m.top), eye: q.eye, lim: q.lim, kind: q.kind })) }; W.hides.push(h); W.acts.push({ id: 'h:' + r.id + '.' + key, room: r.id, pos: h.p, r: q.r, pr: -.35, label: () => 'HIDE', can: () => !!W.canHide?.(), use: () => W.onHide?.(h) }); }
    }; return c;
  }
  plane(w, h) { const g = new THREE.PlaneGeometry(w, h, 2, 2), n = g.attributes.position.count; g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setAttribute('aVis', new THREE.BufferAttribute(new Uint8Array(n * 4).fill(255), 4, true)); g.setAttribute('aAO', new THREE.BufferAttribute(new Uint8Array(n).fill(220), 1, true)); return g; }
  artMat(k, r) { const t = art(k); return patch(new THREE.MeshStandardMaterial({ map: t, normalMap: TEX.linen.normal, normalScale: new THREE.Vector2(.25, .25), roughness: .5, vertexColors: true, transparent: !!t.userData.alpha }), r.U, { packedRough: false }); }
  setImage(room, key, k) { const me = this.rooms[room]?.imgs[key]; if (me) { me.material = this.artMat(k, this.rooms[room]); } }
  part(r, m, x, y, z, f, mats) { const q = new Mesher(); q.seed = m.seed % 1000 + 1; f(q); const g = new THREE.Group(); for (const me of q.build(mats || r.mats, null)) { me.matrixAutoUpdate = true; g.add(me); } g.applyMatrix4(m.top.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z))); r.group.add(g); return g; }

  // ---------- Lampen ----------
  addLamp(r, m, pos, l, c) {
    const col = new THREE.Color(l.col), bulbs = []; const mk = (g, k, p) => { const mt = new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide }); const me = new THREE.Mesh(g, mt); me.position.copy(p); r.group.add(me); bulbs.push({ mt, k }); return me; };
    const wq = new THREE.Quaternion().setFromRotationMatrix(m.top);
    if (l.tube) { const g = new THREE.CylinderGeometry(.018, .018, 1.15, 8); g.rotateZ(PI / 2); mk(g, 2.2, pos.clone().add(V.set(0, .13, 0))).quaternion.copy(wq); }
    else if (l.bulbs) for (const [x, y, z] of l.bulbs) { const g = new THREE.SphereGeometry(.014, 8, 6); g.scale(1, 2.1, 1); mk(g, 3, V.set(x, y, z).applyMatrix4(m.top).clone()); }
    else { const s = l.small ? .025 : .035; if (l.shade && !l.metal) { const g = new THREE.LatheGeometry(l.shade.map(p => new THREE.Vector2(p[0], p[1])), 20); mk(g, .42, V.set(l.x, l.sy, l.sz ?? l.z).applyMatrix4(m.top).clone()).userData.tint = hexTint(l.tint); bulbs[bulbs.length - 1].tint = l.tint; } else if (l.shade) m.lathe('metal', l.shade, 0, l.sy + .02, 0, { seg: 22, tint: hexTint(l.shadeCol || l.tint) }); mk(new THREE.SphereGeometry(s, 10, 8), 3, pos.clone()); }
    r.lamps.push({ pos, col, int: l.int, range: l.range || 6, on: l.on, base: l.on, level: l.on, target: l.on, flick: l.flick, steady: l.steady, bulbs });
  }
  lampUniforms(r) { r.used = [...r.lamps].sort((a, b) => (b.moon ? .5 : 0) + b.on * 10 + b.int * .1 - (a.moon ? .5 : 0) - a.on * 10 - a.int * .1).slice(0, NL); r.used.forEach((l, i) => { const p = l.bake || l.pos; r.U.uLP.value[i].set(p.x, p.y, p.z, l.range); }); }
  baker(r) {
    this.lampUniforms(r); const L = r.used.map(l => l.pos), B = r.block, [x0, z0, x1, z1] = r.r, yb = r.y + (r.stair ? Math.min(0, r.stair.y1) : 0), yt = r.y + r.h, out = r.outside;
    const hit = (ax, ay, az, bx, by, bz) => { const dx = bx - ax, dy = by - ay, dz = bz - az; for (const b of B) { let t0 = .01, t1 = .985; const s = (o, d, lo, hi) => { if (Math.abs(d) < 1e-6) return o > lo && o < hi; let a = (lo - o) / d, c = (hi - o) / d; if (a > c) [a, c] = [c, a]; if (a > t0) t0 = a; if (c < t1) t1 = c; return t0 < t1; };
        if (ax > b[0] - .02 && ax < b[3] + .02 && ay > b[1] - .02 && ay < b[4] + .02 && az > b[2] - .02 && az < b[5] + .02) continue; if (bx > b[0] && bx < b[3] && by > b[1] && by < b[4] && bz > b[2] && bz < b[5]) continue;
        if (s(ax, dx, b[0], b[3]) && s(ay, dy, b[1], b[4]) && s(az, dz, b[2], b[5])) return 1; } return 0; };
    const J = [[0, 0, 0], [.14, .03, .1], [-.12, -.02, .13], [.02, .05, -.16]], res = [1, 1, 1, 1, 1];
    return (x, y, z, nx, ny, nz, wall) => {
      const px = x + nx * .02, py = y + ny * .02, pz = z + nz * .02;
      for (let i = 0; i < 4; i++) { if (!L[i]) { res[i] = 0; continue; } if (out) { res[i] = 1; continue; } let v = 0; const n = wall ? 4 : 1; for (let k = 0; k < n; k++) v += 1 - hit(px, py, pz, L[i].x + J[k][0], L[i].y + J[k][1], L[i].z + J[k][2]); res[i] = v / n; }
      let a = 1; if (wall && !out) { const q = d => .5 + .5 * ss(-.05, .55, d); if (Math.abs(nx) < .5) a *= q(x - x0) * q(x1 - x); if (Math.abs(nz) < .5) a *= q(z - z0) * q(z1 - z); if (Math.abs(ny) < .5) a *= (.62 + .38 * ss(0, .5, y - yb)) * q(yt - y);
        for (const b of B) { const dx = Math.max(b[0] - x, 0, x - b[3]), dy = Math.max(b[1] - y, 0, y - b[4]), dz = Math.max(b[2] - z, 0, z - b[5]), d = Math.hypot(dx, dy, dz); if (d < .4) a *= .42 + .58 * ss(0, .4, d); } }
      else if (!out) a = .55 + .45 * ss(0, .6, y - r.y);
      res[4] = Math.max(.12, a); return res;
    };
  }

  // ---------- Schubladen, Schranktüren, Truhen ----------
  addContainer(r, m, q, key, idx, c) {
    const id = `${r.id}.${key}.${(r.cid = (r.cid || 0) + 1)}`, o = q.o || {}, t = { tint: q.tint }; let piv, g, dir = 1;
    if (q.kind === 'drawer') g = this.part(r, m, q.x, q.y, q.z, f => { f.box(q.mat, q.w, q.h - .008, .02, 0, 0, 0, { bev: .007, ...t }); const n = q.two ? [-q.w * .25, q.w * .25] : [0]; for (const x of n) f.lathe('brass', [[0, 0], [.008, .002], [.007, .014], [.017, .024], [.012, .034], [0, .036]], x, 0, .01, { rx: PI / 2, seg: 8 }); f.box(q.mat, q.w - .03, .01, q.d, 0, -q.h / 2 + .02, -q.d / 2, { tint: [.6, .55, .5] }); for (const s of [-1, 1]) f.box(q.mat, .01, q.h * .7, q.d, s * (q.w / 2 - .02), -.02, -q.d / 2, { tint: [.6, .55, .5] }); f.box(q.mat, q.w - .03, q.h * .7, .01, 0, -.02, -q.d, { tint: [.6, .55, .5] }); });
    else if (q.kind === 'door') { dir = -q.side; g = this.part(r, m, q.x, q.y, q.z, f => { const x = dir * q.w / 2, th = q.thick || .024; f.box(q.mat, q.w, q.h, th, x, 0, th / 2, { bev: .006, ...t }); if (!q.thick) { const n = q.h > 1.3 ? 2 : 1; for (let i = 0; i < n; i++) f.box(q.mat, q.w * .7, q.h / n * .8, .012, x, (i - (n - 1) / 2) * q.h / n, th + .004, { bev: .012, ...t }); } else f.box('metal', .03, .3, .04, dir * (q.w - .07), .1, th + .02); f.lathe('brass', [[0, 0], [.008, .002], [.007, .014], [.017, .024], [.012, .034], [0, .036]], dir * (q.w - .05), q.small ? .1 : -.05, th, { rx: PI / 2, seg: 8 }); }); }
    else g = this.part(r, m, q.x, q.y, q.z, f => { f.geo(q.mat, (() => { const s = new THREE.CylinderGeometry(q.d / 2, q.d / 2, q.w, 16, 1, false, 0, PI); s.rotateZ(PI / 2); s.scale(1, .62, 1); s.computeVertexNormals(); return s; })(), 0, 0, q.d / 2, { tint: hexTint(0x5a3c28), us: 3 }); for (const x of [-.36, .36]) f.box('wood_dark', .05, .02, q.d, x, .16, q.d / 2); });
    const p = V.set(q.x + (q.kind === 'door' ? dir * q.w * .6 : 0), q.y, q.z + .02).applyMatrix4(m.top).clone(), con = { id, room: r.id, g, kind: q.kind, dir, open: o.open || 0, target: o.open || 0, base: g.position.clone(), rot: g.quaternion.clone(), d: q.d || .4, w: q.w, h: q.h, loot: o.loot, lock: o.lock, fw: new THREE.Vector3(0, 0, 1).transformDirection(m.top), p, name: q.kind === 'drawer' ? 'DRAWER' : q.kind === 'lid' ? 'TRUNK' : r.id === 'kueche' && q.thick ? 'FRIDGE' : 'CABINET', key };
    con.in = q.kind === 'drawer' ? new THREE.Vector3(0, -q.h / 2 + .03, -q.d * .4) : null; con.wp = q.kind === 'drawer' ? null : V.set(q.x + (q.kind === 'door' ? dir * q.w * .5 : 0), q.kind === 'lid' ? .3 : q.y - q.h / 2 + .05 + (q.h > 1.3 ? .06 : 0), q.z - (q.kind === 'lid' ? -.26 : .14)).applyMatrix4(m.top).clone();
    if (o.hide && !o.nohide) { const e = V.set(0, 0, .1).applyMatrix4(m.top).clone(); con.hide = { p: e, out: V.set(0, 0, .85).applyMatrix4(m.top).clone(), fw: con.fw }; }
    this.poseContainer(con); this.containers[id] = con; this.acts.push({ id: 'c:' + id, room: r.id, pos: p, r: .34, con, label: () => con.hide && this.canHide?.(con) ? 'HIDE' : con.target > .5 ? tr`CLOSE ${con.name}` : tr`OPEN ${con.name}`, can: () => !this.hidden, use: () => this.onContainer?.(con) });
  }
  /** Wie weit ein Fach aufgehen kann, ohne in Wand oder Nachbarmöbel zu geraten (Anteil 0–1) */
  room4(c) {
    const r = this.rooms[c.room], q = r?.r; if (!q || r.outside) return 1; const X = c.base.x, Z = c.base.z, y = c.base.y, fx = c.fw.x, fz = c.fw.z, sx = fz, sz = -fx, y0 = y - c.h / 2, y1 = y + c.h / 2, own = (b, x, z) => x > b[0] - .03 && x < b[2] + .03 && z > b[1] - .03 && z < b[3] + .03;
    const mx = c.kind === 'door' ? c.dir * c.w / 2 : 0, B = r.cols.filter(b => b[4] < y1 - .02 && b[5] > y0 + .02 && !own(b, X + sx * mx - fx * .06, Z + sz * mx - fz * .06)), bad = (x, z) => x < q[0] + .005 || x > q[2] - .005 || z < q[1] + .005 || z > q[3] - .005 || B.some(b => x > b[0] && x < b[2] && z > b[1] && z < b[3]);
    for (let k = 1; k > .3; k -= .05) { let ok = 1; if (c.kind === 'drawer') { for (const s of [-.45, 0, .45]) if (bad(X + fx * k * c.d * .72 + sx * s * c.w, Z + fz * k * c.d * .72 + sz * s * c.w)) ok = 0; } else { const a = k * 1.9; for (const t of [.3, .5, .75, 1]) { const u = c.dir * c.w * t * Math.cos(a), v = c.w * t * Math.sin(a) + .03; if (bad(X + sx * u + fx * v, Z + sz * u + fz * v)) ok = 0; } } if (ok) return k; } return .3;
  }
  poseContainer(c) { const e = c.open * c.open * (3 - 2 * c.open) * (c.open ? c.max ??= c.kind === 'lid' ? 1 : this.room4(c) : 1); if (c.kind === 'drawer') c.g.position.copy(c.base).addScaledVector(c.fw, e * c.d * .72); else if (c.kind === 'door') c.g.quaternion.copy(c.rot).multiply(new THREE.Quaternion().setFromAxisAngle(V.set(0, 1, 0), -c.dir * e * 1.9)); else c.g.quaternion.copy(c.rot).multiply(new THREE.Quaternion().setFromAxisAngle(V.set(1, 0, 0), -e * 1.3)); }

  // ---------- Türen ----------
  buildDoor(d) {
    const A0 = this.rooms[d.a], B0 = this.rooms[d.b], seal = !A0 || !B0, old = this.doors[d.id]; if (seal && (!A0 && !B0 || d.id[0] === 'm') || old && (seal || !old.seal)) return; if (old) this.dropDoor(old);
    // Raum dahinter noch nicht freigeschaltet: Die Öffnung bekommt trotzdem eine echte, verschlossene Tür – nie ein schwarzes Loch
    if (seal) d = { ...d, k: d.k === 'arch' ? 'door' : d.k, lock: d.lock || 'zu', open: 0, seal: 1 };
    const y = d.lvl * LH, U = lightUniforms(), mats = new MatSet(U), D = { ...d, y, U, mats, angle: d.open || 0, target: d.open || 0, sign: 1, locked: d.lock || null, room: d.a }; this.doors[d.id] = D; A0?.doors.push(D); B0?.doors.push(D);
    const g = new THREE.Group(); D.group = g; this.scene.add(g); g.position.set(d.at[0], y, d.at[1]); g.rotation.y = d.ax === 'z' ? 0 : PI / 2; D.pos = new THREE.Vector3(d.at[0], y + 1.05, d.at[1]);
    const hw = d.w / 2, m = new Mesher(); m.seed = d.id.length * 77 + 5;
    if (d.k === 'door' || d.k === 'front' || d.k === 'hidden') {
      const w = d.w - .02, h = d.h - .015, wd = d.mat, t = .045, x = w / 2; // Rahmen + Füllungen
      for (const s of [.055, w - .055]) m.box(wd, .11, h, t, s, h / 2, 0, { bev: .004 }); const rows = d.k === 'front' ? [0, .7, 1.35, h] : [0, .92, h]; m.box(wd, w - .2, .17, t, x, .085, 0, { bev: .004 }); m.box(wd, w - .2, .12, t, x, h - .06, 0, { bev: .004 }); for (let i = 1; i < rows.length - 1; i++) m.box(wd, w - .2, .12, t, x, rows[i], 0, { bev: .004 }); m.box(wd, .09, h - .2, t, x, h / 2, 0, { bev: .004 });
      m.box(wd, w - .18, h - .2, .016, x, h / 2, 0); for (let i = 0; i < rows.length - 1; i++) for (const s of [-1, 1]) { const a = Math.max(.17, rows[i] + .06), b = Math.min(h - .12, rows[i + 1] - .06), pw = (w - .31) / 2; for (const f of [-1, 1]) m.box(wd, pw - .05, b - a - .05, .014, x + s * (pw / 2 + .045), (a + b) / 2, f * .011, { bev: .01 }); }
      for (const f of [-1, 1]) { m.box('brass', .045, .2, .006, w - .055, 1.0, f * .025); m.lathe('brass', [[0, 0], [.014, .002], [.01, .02], [.028, .035], [.03, .05], [.02, .062], [0, .064]], w - .055, 1.03, f * .026, { rx: f * PI / 2, seg: 12 }); } for (const yy of [.25, 1.8]) m.cyl('brass', .011, .011, .1, 0, yy, 0, { seg: 8 });
      const leaf = new THREE.Group(); leaf.position.x = -hw + .01; leaf.position.y = .008; g.add(leaf); D.leaf = leaf; for (const me of m.build(mats, null)) { me.matrixAutoUpdate = true; leaf.add(me); } D.blocks = true;
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(d.w, .5), new THREE.MeshBasicMaterial({ map: art('spill'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: 0 })); gl.rotation.x = -PI / 2; gl.position.set(0, .016, .3); g.add(gl); D.spill = gl;
      this.acts.push({ id: 'd:' + d.id, room: d.a, room2: d.b, pos: D.pos, r: .55, door: D, dyn: () => { const a = D.angle > .4 ? 1.45 * D.sign * D.angle : 0; return V.set(D.pos.x, D.pos.y, D.pos.z); }, label: () => D.locked ? (D.hint || 'LOCKED') : D.target > .5 ? 'CLOSE DOOR' : 'OPEN DOOR', can: () => !D.cover, use: () => this.onDoor?.(D) });
    }
    if (d.k === 'hidden') { const a = this.rooms[d.a], q = new Mesher(), wall = a.wall, s = d.ax === 'x' ? (d.at[0] < (a.r[0] + a.r[2]) / 2 ? 1 : -1) : 1; q.box(wall, d.w + .34, d.h + .2, .06, 0, (d.h + .2) / 2, s * .115, { bev: .001 }); if (a.wains) q.box(a.wains, d.w + .34, .95, .07, 0, .475, s * .118, { bev: .001 }); const cg = new THREE.Group(); for (const me of q.build(a.mats, null)) { me.matrixAutoUpdate = true; cg.add(me); } g.add(cg); D.cover = cg; D.leaf.visible = false; }
    if (d.k === 'shelf') { const a = this.rooms[d.a], q = new Mesher(); q.seed = 55; const fake = { m: q, dm: q, solid() { }, slot() { } }; F.bookshelf(fake, { w: d.w + .5, h: 2.75 }); const sg = new THREE.Group(); for (const me of q.build(a.mats, null)) { me.matrixAutoUpdate = true; sg.add(me); } sg.position.z = .29; g.add(sg); D.shelf = sg; D.blocks = true; this.acts.push({ id: 'd:' + d.id, room: d.a, pos: D.pos.clone().add(new THREE.Vector3(.4, 0, 0)), r: .7, door: D, label: () => 'PUSH BOOKSHELF', can: () => D.target < .5, use: () => this.onDoor?.(D) }); D.blocks = true; }
    if (d.k === 'arch') { D.angle = D.target = 1; D.blocks = false; }
    this.poseDoor(D); return D;
  }
  dropDoor(D) { this.scene.remove(D.group); D.group.traverse(m => m.geometry?.dispose()); for (const k of [D.a, D.b]) { const r = this.rooms[k]; if (r) r.doors = r.doors.filter(q => q !== D); } this.acts = this.acts.filter(a => a.door !== D); delete this.doors[D.id]; }
  poseDoor(D) { const e = D.angle; if (D.leaf) { D.leaf.rotation.y = -D.sign * e * 1.62; } if (D.shelf) D.shelf.position.x = e * (D.w + .55); }
  doorOpen(D) { return D.k === 'arch' || D.angle > .02; }
  buildPhase(p, list, onProgress) { return (async () => { const ids = list || Object.keys(ROOMS).filter(k => ROOMS[k].p <= p && !ROOMS[k].menu && ROOMS[k].p > 0); let i = 0; for (const k of ids) { this.buildRoom(k); onProgress?.(++i / ids.length); await new Promise(r => setTimeout(r)); } for (const d of DOORS) this.buildDoor(d); this.nav = {}; })(); }

  // ---------- Kollision ----------
  /** Kreis gegen Boxen schieben; near = Räume, deren Kollider geprüft werden */
  collide(p, rad, feet, rooms) {
    for (let it = 0; it < 2; it++) for (const r of rooms) { for (const b of r.cols) push(p, rad, b, feet); for (const D of r.doors) if (D.leaf && !D.cover && D.angle > .02) { const L = this.leaf(D, D.angle); if (Math.abs(D.y - feet) < 1) pushSeg(p, rad * .84, L); } else if (D.blocks && !(D.angle > (D.shelf ? .85 : .02))) { const hw = D.w / 2 + .05, b = D.ax === 'z' ? [D.at[0] - hw, D.at[1] - .06, D.at[0] + hw, D.at[1] + .06, D.y, D.y + 2] : [D.at[0] - .06, D.at[1] - hw, D.at[0] + .06, D.at[1] + hw, D.y, D.y + 2]; if (D.shelf) b[2] += .42; push(p, rad, b, feet); } }
  }
  /** Türblatt als Strecke im Grundriss: [Angel x, z, freie Kante x, z] */
  leaf(D, e, sign = D.sign) { const a = -sign * e * 1.62 + (D.ax === 'z' ? 0 : PI / 2), f = D.ax === 'z' ? 0 : PI / 2, h = -D.w / 2 + .01, x = D.at[0] + h * Math.cos(f), z = D.at[1] - h * Math.sin(f), l = D.w - .02; return [x, z, x + Math.cos(a) * l, z - Math.sin(a) * l]; }
  /** Steht jemand (Punkt, Radius) dem Türblatt im Weg? */
  leafHits(D, e, x, z, rad) { const L = this.leaf(D, e); return segDist(x, z, L) < rad; }
  near(room) { const s = [room]; for (const d of room.doors) { const o = this.rooms[d.a === room.id ? d.b : d.a]; if (o && !s.includes(o)) s.push(o); } return s; }

  // ---------- Sichtbarkeit über Türgraph ----------
  updateVisibility(room, depth, cam, all) {
    const seen = new Set([room.id]); let q = [room]; for (let i = 0; i < depth; i++) { const n = []; for (const r of q) for (const d of r.doors) if (this.doorOpen(d)) { const o = this.rooms[d.a === r.id ? d.b : d.a]; if (o && !seen.has(o.id)) { seen.add(o.id); n.push(o); } } q = n; }
    // Nur wenn wirklich ein Fenster im Blick ist, wird draußen gezeichnet
    const out = new Set(); if (cam) { FR.setFromProjectionMatrix(PM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse.copy(cam.matrixWorld).invert())); for (const id of seen) for (const w of this.rooms[id].windows) if (w.see && (all || V.subVectors(cam.position, w.p).dot(w.n) > -.05 && FR.intersectsSphere(SP.set(w.p, w.R)))) for (const k of w.see) out.add(k); }
    if (out.has('garten') && this.rooms.garten) seen.add('garten'); let sky = seen.has('garten'); for (const k in this.ext) sky = (this.ext[k].group.visible = out.has(k)) || sky; this.sky = sky;
    for (const k in this.rooms) this.rooms[k].group.visible = seen.has(k);
    for (const k in this.doors) { const D = this.doors[k], a = seen.has(D.a), b = seen.has(D.b); D.group.visible = a || b; if (a || b) { const src = this.rooms[D.a === room.id || D.b === room.id ? room.id : a ? D.a : D.b]; D.U.uLP.value = src.U.uLP.value; D.U.uLC.value = src.U.uLC.value; D.U.uAmb.value = src.U.uAmb.value; for (const n in D.mats.m) ; if (D.spill) { const o = this.rooms[src.id === D.a ? D.b : D.a], l = o ? o.glow || 0 : 0; D.spill.material.color.setRGB(1, .62, .3).multiplyScalar(l * .22 * (1 - Math.min(1, D.angle * 3))); const cx = (src.r[0] + src.r[2]) / 2 - D.at[0], cz = (src.r[1] + src.r[3]) / 2 - D.at[1], s = Math.sign(D.ax === 'z' ? cz : cx) || 1; D.spill.position.z = s * .32; D.spill.rotation.z = s > 0 ? 0 : PI; D.spill.visible = l > .02 && D.angle < .3 && !D.cover; } } }
    this.visible = seen; return seen;
  }
  setCover(D, on) { if (D.cover) { if (!on) { D.group.remove(D.cover); D.cover = null; D.leaf.visible = true; } } }
}
const box2 = (xa, za, xb, zb, y0, y1) => [Math.min(xa, xb), Math.min(za, zb), Math.max(xa, xb), Math.max(za, zb), y0, y1];
/** Abstand Punkt–Strecke im Grundriss */
export const segDist = (x, z, L) => { const dx = L[2] - L[0], dz = L[3] - L[1], t = cl(((x - L[0]) * dx + (z - L[1]) * dz) / (dx * dx + dz * dz + 1e-9)); return Math.hypot(x - L[0] - dx * t, z - L[1] - dz * t); };
function pushSeg(p, rad, L) { const dx = L[2] - L[0], dz = L[3] - L[1], t = cl(((p.x - L[0]) * dx + (p.z - L[1]) * dz) / (dx * dx + dz * dz + 1e-9)), x = p.x - L[0] - dx * t, z = p.z - L[1] - dz * t, d = Math.hypot(x, z); if (d >= rad) return; if (d < 1e-4) { const l = Math.hypot(dx, dz); p.x -= dz / l * rad; p.z += dx / l * rad; } else { const k = (rad - d) / d; p.x += x * k; p.z += z * k; } }
export function push(p, rad, b, feet) {
  if (b[4] > feet + 1.65 || b[5] < feet + .22) return; const cx = Math.max(b[0], Math.min(p.x, b[2])), cz = Math.max(b[1], Math.min(p.z, b[3])), dx = p.x - cx, dz = p.z - cz, d = dx * dx + dz * dz; if (d > rad * rad) return;
  if (d > 1e-9) { const l = Math.sqrt(d), k = (rad - l) / l; p.x += dx * k; p.z += dz * k; } else { const a = p.x - b[0], c = b[2] - p.x, e = p.z - b[1], f = b[3] - p.z, mn = Math.min(a, c, e, f); if (mn === a) p.x = b[0] - rad; else if (mn === c) p.x = b[2] + rad; else if (mn === e) p.z = b[1] - rad; else p.z = b[3] + rad; }
}

// ---------- Wegfindung (A* auf Raster je Geschoss) ----------
export class Nav {
  constructor(world) { this.w = world; this.g = {}; }
  reset() { this.g = {}; }
  grid(lvl) {
    if (this.g[lvl]) return this.g[lvl]; const C = .25, rs = Object.values(this.w.rooms).filter(r => r.lvl === lvl && !r.home && !r.menu && !r.stair); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const r of rs) { x0 = Math.min(x0, r.r[0]); z0 = Math.min(z0, r.r[1]); x1 = Math.max(x1, r.r[2]); z1 = Math.max(z1, r.r[3]); }
    const W = Math.ceil((x1 - x0) / C) + 1, H = Math.ceil((z1 - z0) / C) + 1, a = new Uint8Array(W * H), y = lvl * LH;
    for (const r of rs) { const bs = r.cols.filter(b => b[4] < y + 1.6 && b[5] > y + .25); for (let j = Math.floor((r.r[1] - z0) / C); j <= (r.r[3] - z0) / C; j++) for (let i = Math.floor((r.r[0] - x0) / C); i <= (r.r[2] - x0) / C; i++) { const x = x0 + i * C, z = z0 + j * C; if (x < r.r[0] + .2 || x > r.r[2] - .2 || z < r.r[1] + .2 || z > r.r[3] - .2) continue; let ok = 1; for (const b of bs) { const dx = Math.max(b[0] - x, 0, x - b[2]), dz = Math.max(b[1] - z, 0, z - b[3]); if (dx * dx + dz * dz < .055) { ok = 0; break; } } if (ok) a[j * W + i] = 1; } }
    const G = { C, x0, z0, W, H, a, doors: [] }; for (const k in this.w.doors) { const D = this.w.doors[k]; if (D.lvl !== lvl) continue; for (let s = -.45; s <= .45; s += .125) for (const o of [-.12, 0, .12]) { const x = D.at[0] + (D.ax === 'x' ? s : o), z = D.at[1] + (D.ax === 'z' ? s : o), i = Math.round((x - x0) / C), j = Math.round((z - z0) / C); if (i >= 0 && j >= 0 && i < W && j < H) G.doors.push([j * W + i, D, a[j * W + i]]); } }
    return this.g[lvl] = G;
  }
  path(lvl, ax, az, bx, bz, ignoreLocks) {
    const G = this.grid(lvl), { C, x0, z0, W, H, a } = G; for (const [k, D] of G.doors) a[k] = D.shelf ? D.angle > .85 : D.cover ? 0 : ignoreLocks || !D.locked || D.angle > .5 ? 1 : 0;
    const slow = new Map(); for (const id in this.w.doors) { const D = this.w.doors[id]; if (D.lvl !== lvl || !D.leaf || D.cover || D.target < .3 && D.angle < .3) continue; const L = this.w.leaf(D, D.target), i0 = Math.floor((Math.min(L[0], L[2]) - .3 - x0) / C), i1 = Math.ceil((Math.max(L[0], L[2]) + .3 - x0) / C), j0 = Math.floor((Math.min(L[1], L[3]) - .3 - z0) / C), j1 = Math.ceil((Math.max(L[1], L[3]) + .3 - z0) / C); for (let j = Math.max(0, j0); j <= Math.min(H - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(W - 1, i1); i++) { const q = segDist(x0 + i * C, z0 + j * C, L); if (q < .27) slow.set(j * W + i, q < .16 ? 60 : 12); } }
    const near = (x, z) => { const i = Math.round((x - x0) / C), j = Math.round((z - z0) / C); for (let r = 0; r < 7; r++) for (let q = -r; q <= r; q++) for (let p = -r; p <= r; p++) if (Math.max(Math.abs(p), Math.abs(q)) === r) { const I = i + p, J = j + q; if (I >= 0 && J >= 0 && I < W && J < H && a[J * W + I]) return J * W + I; } return -1; };
    const s = near(ax, az), e = near(bx, bz); if (s < 0 || e < 0) return null; const g = new Float64Array(W * H).fill(1e9), done = new Uint8Array(W * H), from = new Int32Array(W * H).fill(-1), ex = e % W, ez = e / W | 0, heap = [[0, s]]; g[s] = 0;
    const up = n => { heap.push(n); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (; ;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return t; };
    while (heap.length) { const [, k] = pop(); if (k === e) break; if (done[k]) continue; done[k] = 1; const i = k % W, j = k / W | 0; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) if (p || q) { const I = i + p, J = j + q; if (I < 0 || J < 0 || I >= W || J >= H) continue; const n = J * W + I; if (!a[n] || (p && q && (!a[j * W + I] || !a[J * W + i]))) continue; const c = g[k] + (p && q ? 1.414 : 1) + (slow.get(n) || 0); if (c < g[n]) { g[n] = c; from[n] = k; up([c + Math.hypot(I - ex, J - ez), n]); } } }
    if (from[e] < 0 && e !== s) return null; const out = []; for (let k = e; k >= 0; k = from[k]) out.push([x0 + (k % W) * C, z0 + (k / W | 0) * C]); return out.reverse();
  }
}
