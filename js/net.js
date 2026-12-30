// Mehrspieler bis zu 4 Personen: Der Gastgeber bekommt einen Code, die anderen verbinden sich direkt mit ihm (WebRTC über PeerJS).
// Jeder rechnet Haus und Geschichte selbst; abgeglichen werden nur Änderungen: Funde, Türen, Fächer, Geld, Phase, Figuren und der Jäger.
import * as THREE from 'three';
import { Self } from './self.js';
import { saves, meta, prefs } from './save.js';
import { PHASES } from './rooms.js';
import { ITEMS, ORDERS } from './items.js';
import { NAMES } from './monster.js';
import { tr } from './i18n.js';
import { h } from './ui.js';
const V = THREE.Vector3, PI = Math.PI, VER = 1, MAX = 4, ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', r2 = x => Math.round(x * 100) / 100;
export const COLS = [0xa8443a, 0x3a68a8, 0x4c8a48, 0xc29a34];
/** Kennzeichen, die alle teilen. Alles andere (gesehene Szenen) erlebt jeder selbst. */
const FACT = /^(t:|n:|g:|r:|dl)|^(box|code3|code4|letters|piano|train|power|power2|fall|fallAt|push|chest|files|choice|snap|photoBack|signed|pay5)$/;
const LEN = /^[^\u0000-\u001f<>]{1,14}$/, clean = s => { s = String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12); return LEN.test(s) ? s : tr('Spieler'); };
const css = c => '#' + c.toString(16).padStart(6, '0'), sleep = ms => new Promise(r => setTimeout(r, ms));

/** Ein Mitspieler: Figur, Name, Lampenkegel */
class Mate {
  constructor(G, i, name) {
    this.i = i; this.name = name; this.S = new Self(G.E.scene, COLS[i]); this.P = { p: new V(0, -90, 0), y: -90, yaw: 0, pitch: 0, speed: 0, running: false, bob: 0, fear: 0, eye: 1.5, room: null, lampOn: false, fd: new V(0, 0, -1) }; this.t = new V(0, -90, 0); this.ty = 0; this.sd = 0; this.bits = 0;
    const P = this.P; this.g = { P, d: null, day: false, E: { flash: { intensity: 0 } }, has: k => G.has(k) };
    const c = document.createElement('canvas'); c.width = 384; c.height = 80; const k = c.getContext('2d'); k.font = '600 52px "Barlow Condensed"'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.lineWidth = 9; k.strokeStyle = 'rgba(0,0,0,.8)'; k.strokeText(name, 192, 42); k.fillStyle = '#efe6d0'; k.fillText(name, 192, 42); const w = k.measureText(name).width; k.fillStyle = css(COLS[i]); k.fillRect(192 - w / 2, 71, w, 6);
    this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false, opacity: .85, color: 0x6a6a6a })); this.tag.scale.set(.72, .15, 1); G.E.scene.add(this.tag);
    const q = new THREE.CylinderGeometry(.03, .85, 3.4, 20, 6, true); q.translate(0, -1.7, 0); q.rotateX(PI / 2); // Lichtkegel, läuft nach vorn aus
    this.beam = new THREE.Mesh(q, new THREE.ShaderMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying float a;varying vec3 n,v;void main(){a=1.+position.z/3.4;n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying float a;varying vec3 n,v;void main(){float f=abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(vec3(1.,.93,.78)*pow(max(a,0.),2.2)*f*f*.035,1.);}' })); G.E.scene.add(this.beam); this.beam.visible = this.tag.visible = false;
  }
  set(a) { const P = this.P; this.t.set(a[0], a[1], a[2]); this.ty = a[3]; P.pitch = a[4]; P.speed = a[5]; const b = this.bits = a[6] | 0; P.eye = a[7]; P.lampOn = !!(b & 1); P.running = !!(b & 2); this.got = 1; if (this.t.distanceTo(P.p) > 2.4) { P.p.copy(this.t); P.y = this.t.y; P.yaw = this.ty; } }
  update(dt, G) {
    const P = this.P, k = 1 - Math.exp(-dt * 11), x = P.p.x, z = P.p.z; P.p.lerp(this.t, k); P.y = P.p.y; P.yaw += Math.atan2(Math.sin(this.ty - P.yaw), Math.cos(this.ty - P.yaw)) * k; const d = Math.hypot(P.p.x - x, P.p.z - z), L = P.running ? 1.02 : .72; P.bob += d * PI / L; P.room = G.W.roomAt(P.p.x, P.p.z, P.p.y, .15) || P.room;
    const see = this.see = !!(this.got && P.room && P.room.group?.visible && !(this.bits & 36) && !G.d.f.epi); this.sd += d; if (this.sd > L) { this.sd = 0; if (this.got && !(this.bits & 4)) G.A.play('step', { s: P.room?.step || 'wood', run: P.running, vol: P.running ? .7 : .4, pos: P.p.clone() }); }
    this.S.root.visible = see; this.tag.visible = see; const lamp = this.beam.visible = see && P.lampOn; this.g.d = G.d; this.g.E.flash.intensity = P.lampOn ? 18 : 0; if (!see) return; this.S.update(dt, this.g); this.tag.position.set(P.p.x, P.p.y + 1.86 - (1.5 - Math.min(1.5, P.eye)) * .3, P.p.z);
    if (lamp) { const s = Math.sin(P.yaw), c = Math.cos(P.yaw), b = this.beam; b.position.set(P.p.x - s * .5 + c * .2, P.p.y + 1.02, P.p.z - c * .5 - s * .2); b.rotation.set(P.pitch, P.yaw, 0, 'YXZ'); }
  }
  dispose(G) { this.S.dispose(G.E.scene); for (const o of [this.tag, this.beam]) { G.E.scene.remove(o); o.material.map?.dispose(); o.material.dispose(); o.geometry?.dispose?.(); } }
}

export class Net {
  constructor(G) { this.G = G; this.clear(); const c = /^#([A-Z0-9]{5})$/i.exec(location.hash); this.link = c ? c[1].toUpperCase() : ''; setInterval(() => this.beat(), 2000); }
  clear() { this.on = false; this.host = false; this.run = false; this.me = 0; this.L = []; this.code = ''; this.con = new Map(); this.hc = null; this.peer = null; this.q = []; this.base = null; this.pt = 0; this.st = 0; this.jt = 45; this.jagd = null; this.far = null; this.claimT = -9; this.late = []; this.wantBusy = 0; for (const m of this.mates?.values() || []) m.dispose(this.G); this.mates = new Map(); }
  get name() { return clean(prefs.name || tr('Spieler')); } set name(v) { prefs.name = clean(v); prefs.save(); }
  who(i) { return this.L.find(p => p.i === i)?.n || tr('Spieler'); }
  // ---- Verbindung ----
  lib() { return this.lp ||= new Promise((r, x) => { if (window.Peer) return r(); const s = document.createElement('script'); s.src = 'vendor/peerjs.min.js'; s.onload = () => r(); s.onerror = () => { this.lp = null; x(new Error('netz')); }; document.head.append(s); }); }
  async open(id) { await this.lib(); return new Promise((r, x) => { const o = { debug: 0, ...(prefs.peer || {}) }, p = id ? new window.Peer(id, o) : new window.Peer(o), T = setTimeout(() => { p.destroy(); x(new Error('netz')); }, 15000); p.on('open', () => { clearTimeout(T); r(p); }); p.on('error', e => { clearTimeout(T); x(new Error(e.type === 'unavailable-id' ? 'code' : 'netz')); }); p.on('disconnected', () => { if (this.peer === p && !p.destroyed) setTimeout(() => { if (this.peer === p && !p.destroyed && p.disconnected) try { p.reconnect(); } catch { } }, 3000); }); }); }
  /** Gastgeber: Code auslosen und auf Mitspieler warten */
  async create() {
    this.leave(); const run = this.run2 = {}; for (let i = 0; i < 4; i++) { const code = Array.from(crypto.getRandomValues(new Uint8Array(5)), b => ABC[b % ABC.length]).join(''); let p; try { p = await this.open('gfe-' + code); } catch (e) { if (e.message === 'code') continue; throw e; } if (this.run2 !== run) { p.destroy(); return; } this.peer = p; this.code = code; this.host = this.on = true; this.L = [{ i: 0, n: this.name }]; p.on('connection', c => this.guest(c)); return code; } throw new Error('netz');
  }
  guest(c) {
    const T = setTimeout(() => c.close(), 12000); let s = -1; c.on('data', m => { m = this.join1(c, m); if (!m || typeof m !== 'object') return; c.seen = performance.now(); if (s < 0) { if (m.t !== 'hallo') return; clearTimeout(T); const no = w => { this.raw(c, { t: 'nein', w }); setTimeout(() => c.close(), 1500); }; if (m.v !== VER) return no('alt'); s = [1, 2, 3].find(i => !this.L.some(p => p.i === i)) ?? -1; if (s < 0) return no('voll'); if (this.run && this.G.d?.f.choice) { s = -1; return no('ende'); } c.seen = performance.now(); this.con.set(s, c); this.L.push({ i: s, n: clean(m.n) }); this.L.sort((a, b) => a.i - b.i); this.raw(c, { t: 'du', i: s }); this.lobby(); if (this.run) { this.late.push(s); this.G.ui.info(tr`${this.who(s)} kommt dazu.`, 3); } else this.G.A.play('notify', { vol: .4 }); return; }
      m.f = s; if (m.t === 'tschuess') return bye(); if (m.t === 'name') { const p = this.L.find(p => p.i === s); if (p && !this.run) { p.n = clean(m.n); this.lobby(); } return; } if (m.z !== undefined && m.z !== 0) return this.raw(this.con.get(m.z), m); if (m.z === undefined) this.all(m, s); this.take(m); });
    const bye = () => { if (s < 0 || this.con.get(s) !== c) return; this.con.delete(s); c.close(); this.gone(s); this.all({ t: 'weg', i: s }); this.lobby(); }; c.on('close', bye); c.on('error', bye); c.bye = bye;
  }
  /** Gast: mit dem Code verbinden */
  async join(code) {
    this.leave(); const run = this.run2 = {}, p = await this.open(); if (this.run2 !== run) { p.destroy(); return; } this.peer = p; const c = p.connect('gfe-' + code, { reliable: true, serialization: 'json' }); await new Promise((r, x) => { const T = setTimeout(() => x(new Error('weg')), 20000), er = e => { clearTimeout(T); x(e); }; p.on('error', e => er(new Error(e.type === 'peer-unavailable' ? 'weg' : 'netz'))); c.on('error', () => er(new Error('netz'))); c.on('close', () => er(new Error('weg'))); c.on('open', () => this.raw(c, { t: 'hallo', v: VER, n: this.name })); c.on('data', m => { m = this.join1(c, m); if (!m) return; c.seen = performance.now(); if (m.t === 'nein') return er(new Error(m.w)); if (m.t === 'du') { this.me = m.i | 0; return; } if (m.t === 'lobby' && !this.on) { clearTimeout(T); this.on = true; this.hc = c; this.code = code; r(); } if (this.hc === c) this.take(m); }); }).catch(e => { if (this.peer === p) this.peer = null; p.destroy(); throw e; }); c.on('close', () => { if (this.hc === c) this.lost(); });
  }
  /** Senden: große Nachrichten in Stücken */
  raw(c, m) { if (!c?.open) return; const s = JSON.stringify(m); try { if (s.length < 5000) return c.send(m); const n = Math.ceil(s.length / 4000), k = Math.random(); for (let i = 0; i < n; i++) c.send({ t: '~', k, i, n, s: s.slice(i * 4000, i * 4000 + 4000) }); } catch (e) { console.warn(e); } }
  join1(c, m) { if (m?.t !== '~') return m; const b = c.big?.k === m.k ? c.big : c.big = { k: m.k, a: [] }; if (!(m.n <= 200)) return; b.a[m.i] = m.s; if (b.a.filter(x => x !== undefined).length < m.n) return; c.big = null; try { return JSON.parse(b.a.join('')); } catch { } }
  all(m, not) { for (const [i, c] of this.con) if (i !== not && (m.t === 'lobby' || !this.run || c.go)) this.raw(c, m); }
  send(m) { if (!this.on) return; m.f = this.me; if (this.host) { m.z !== undefined ? this.raw(this.con.get(m.z), m) : this.all(m); } else this.raw(this.hc, m); }
  beat() { if (!this.on) return; const t = performance.now(); if (this.host) for (const c of [...this.con.values()]) { this.raw(c, { t: 'da' }); if (t - c.seen > 25000 && t - (this.tk || 0) < 5000) c.bye(); } else { this.raw(this.hc, { t: 'da', z: 0 }); if (t - this.hc.seen > 25000 && t - (this.tk || 0) < 5000) this.lost(); } this.tk = t; }
  leave() { this.run2 = null; if (this.on) { const p = this.peer; if (this.hc) this.raw(this.hc, { t: 'tschuess', z: 0 }); else this.all({ t: 'aus' }); this.peer = null; setTimeout(() => p?.destroy(), 400); } else this.peer?.destroy(); this.clear(); }
  /** Verbindung zum Gastgeber weg: allein weiter oder wieder dazu */
  async lost(quit) {
    if (!this.on) return; const G = this.G, run = this.run, code = this.code, p = this.peer; this.peer = null; p?.destroy(); this.clear(); this.view?.('weg'); if (!run || G.state === 'menu') return; if (G.d?.f.choice) return; await G.until(() => G.state === 'play'); G.H.farOff();
    G.ui.clear(); const again = await G.ui.ask(quit ? 'Der Gastgeber hat das Spiel beendet' : 'Verbindung verloren', quit ? 'Du kannst allein weiterspielen. Alles, was ihr gefunden habt, bleibt.' : 'Du kannst es noch einmal versuchen oder allein weiterspielen.', quit ? 'ALLEIN WEITERSPIELEN' : 'WIEDER BEITRETEN', quit ? 'MAIN MENU' : 'ALLEIN WEITERSPIELEN'); if (quit) return again ? 0 : G.toMenu(); if (again) { await G.toMenu(); this.joinUI(code, 1); }
  }
  gone(i) { const n = this.who(i), G = this.G; this.L = this.L.filter(p => p.i !== i); this.late = this.late.filter(q => q !== i); this.mates.get(i)?.dispose(G); this.mates.delete(i); if (this.run && G.state === 'play') G.ui.info(tr`${n} hat das Spiel verlassen.`, 3.5); if (this.far?.own === i) G.H.farOff(); if (this.host && this.jagd === i) { this.jagd = null; this.jt = 40; } }
  lobby() { this.all({ t: 'lobby', L: this.L, code: this.code, run: this.run }); this.view?.(); this.sync(); }
  /** Figuren an die Liste anpassen */
  sync() { if (!this.run) return; for (const p of this.L) if (p.i !== this.me && !this.mates.has(p.i)) this.mates.set(p.i, new Mate(this.G, p.i, p.n)); for (const [i, m] of this.mates) if (!this.L.some(p => p.i === i)) { m.dispose(this.G); this.mates.delete(i); } }
  // ---- Spielstart ----
  /** Gastgeber startet: Alle bekommen denselben Spielstand */
  async start(diff, old) { const G = this.G, n = this.L.length, d = old || G.fresh(diff); d.mp = Math.max(n, old?.mp || 0); d.phase = Math.max(1, d.phase); G.extra(d); this.run = true; for (const c of this.con.values()) c.go = 1; this.all({ t: 'lobby', L: this.L, code: this.code, run: true }); this.all({ t: 'start', d }); this.begin(d); }
  async begin(d) { const G = this.G; this.run = true; this.q = []; this.base = null; this.view = null; this.sync(); G.ui.clear(); G.A.unlock(); G.A.play('start'); d = JSON.parse(JSON.stringify(d)); if (!d.pos) { const s = [[-.5, 13], [.6, 13.4], [-1.3, 13.8], [1.3, 14]][this.me]; d.pos = [s[0], 0, s[1], 0]; } G.stat.runs++; await G.start(d); this.snap(); }
  /** Jemand kommt während des Spiels dazu */
  welcome() { const G = this.G; if (!this.late.length || !G.canSave() || !G.P.room || G.trans || G.ui.busy && G.S.quiet) return; this.poll(); const s = this.late.shift(), c = this.con.get(s); if (!c) return; const d = JSON.parse(JSON.stringify(G.d)), w = G.H.where; Object.assign(d, { pos: [w.x, G.P.p.y, w.z, G.P.yaw], lamp: false, bat: 1, spare: d.f.shop ? 1 : 0, eq: d.f.shop ? ['scanner'] : [], open: Object.values(G.W.doors).filter(D => D.leaf && D.target > .5 && !D.locked).map(D => D.id) }); this.raw(c, { t: 'start', d }); c.go = 1; this.sync(); }
  // ---- Empfang ----
  take(m) {
    const G = this.G; if (m.t === 'da') return; if (m.t === 'lobby') { this.L = (m.L || []).slice(0, MAX).map(p => ({ i: p.i | 0, n: clean(p.n) })); if (m.run) this.waiting = 1; this.view?.(); this.sync(); return; }
    if (m.t === 'start') { if (!this.host) this.begin(m.d); return; } if (m.t === 'aus') { if (!this.host) this.lost(1); return; } if (m.t === 'weg') return this.gone(m.i); if (!this.run) return; if (m.t === 'p') return this.mates.get(m.f)?.set(m.a); if (this.q.length < 4000) this.q.push(m);
  }
  /** Meldungen erst verarbeiten, wenn die eigene Welt steht */
  drain() { const G = this.G; while (this.q.length && G.state === 'play' && !G.trans && this.base) { const m = this.q[0]; if (m.p > G.d.phase && m.t !== 'go') { if ((this.lag = (this.lag || 0) + 1) > 300) { this.lag = 0; G.S.goFar(m.p); } return; } this.lag = 0; this.q.shift(); try { this.do(m); } catch (e) { console.error('Net', m.t, e); } } }
  do(m) {
    const G = this.G, S = G.S, H = G.H; if (m.t === 'go') return S.goFar(m.p); if (m.t === 'lauf') return S.runFar(); if (m.t === 'e') return S.evFar(m.n, m.a, this.who(m.f)); if (m.t === 'msg') return G.message(m.w, m.x, 1); if (m.t === 'ruf') return m.k === 'schrei' ? (G.A.play('scream', { pos: new V(...m.a), vol: .8 }), G.ui.info(tr`${this.who(m.f)} wurde gefasst!`, 3)) : 0;
    if (m.t === 'jagd') return void (H.hunting || H.startHunt(m.y)); if (m.t === 'h') { if (this.host) { if (m.k === 'aus') { this.jagd = null; this.jt = this.gap(); } else if (m.k !== 'laut') this.jagd = m.f; if (m.k === 'an') G.d.f['hunt' + m.p] = (G.d.f['hunt' + m.p] || 0) + 1; } return H.farHunt(m); }
    if (m.t === 's') this.apply(m);
  }
  // ---- Abgleich ----
  snap() { const G = this.G, d = G.d, W = G.W, D = {}, C = {}; for (const k in W.doors) { const q = W.doors[k]; D[k] = this.dk(q); } for (const k in W.containers) { const c = W.containers[k]; C[k] = c.target + '|' + (c.lock || ''); } const f = {}; for (const k in d.f) if (FACT.test(k)) f[k] = JSON.stringify(d.f[k]); this.base = { D, C, f, inv: [...d.inv], cash: d.cash, loot: { ...d.loot }, ch: G.chase }; }
  /** Türen und Fächer nach einem Umbau neu merken, ohne sie zu melden */
  rebase() { if (!this.base) return; const b = this.base; this.snap(); Object.assign(b, { D: this.base.D, C: this.base.C, ch: this.G.chase }); this.base = b; }
  /** Neue Phase: Alle übernehmen Türen und Fächer vom Gastgeber */
  fresh() { this.rebase(); if (this.base && this.host) this.base.D = this.base.C = {}; }
  dk(q) { return r2(q.target) + '|' + q.sign + '|' + (q.locked || ''); }
  poll() {
    const G = this.G, b = this.base, d = G.d, W = G.W, m = { t: 's', p: d.phase }; let n = 0; if (!b) return;
    if (G.chase !== b.ch) this.rebase(); else if (!G.chase) { for (const k in W.doors) { const q = W.doors[k], v = this.dk(q); if (v !== b.D[k]) { b.D[k] = v; (m.D ||= {})[k] = [r2(q.target), q.sign, q.locked || 0, r2(q.sp || 0)]; n++; } } for (const k in W.containers) { const c = W.containers[k], v = c.target + '|' + (c.lock || ''); if (v !== b.C[k]) { b.C[k] = v; (m.C ||= {})[k] = [c.target, c.lock || 0]; n++; } } }
    for (const k in d.f) if (FACT.test(k)) { const v = JSON.stringify(d.f[k]); if (v !== b.f[k]) { b.f[k] = v; (m.F ||= {})[k] = d.f[k]; n++; } }
    const ad = d.inv.filter(k => !b.inv.includes(k)), rm = b.inv.filter(k => !d.inv.includes(k)); if (ad.length || rm.length) { b.inv = [...d.inv]; m.I = [ad, rm]; n++; } if (d.cash !== b.cash) { m.c = d.cash - b.cash; b.cash = d.cash; n++; } for (const k in d.loot) if (!b.loot[k]) { b.loot[k] = 1; if (String(W.containers[k]?.loot).startsWith('photo')) continue; (m.l ||= []).push(k); n++; } if (n) this.send(m);
  }
  apply(m) {
    const G = this.G, d = G.d, b = this.base, W = G.W, S = G.S; if (m.c) { d.cash += m.c; b.cash += m.c; }
    if (this.host && !d.f.gear && !d.f.shop) for (const [k, c] of [['taschenlampe', 40], ['scanner', 50]]) if (m.I?.[0].includes(k) && d.inv.includes(k)) d.cash += c; // Zwei haben im selben Moment dasselbe gekauft: Geld zurück
    if (this.host && !d.f.shop && m.F?.['t:bat0'] && d.f['t:bat0']) d.cash += 60; if (m.I) { const [ad, rm] = m.I; for (const k of rm) G.drop(k); for (const k of ad) if (!d.inv.includes(k) && ITEMS[String(k).split(':')[0]]) d.inv.push(k); b.inv = [...d.inv]; }
    for (const k of m.l || []) { d.loot[k] = b.loot[k] = 1; const c = W.containers[k]; if (c) { c.shown = 1; [...G.placed].find(e => e.id === 'L' + k)?.remove(); } }
    if (m.F) { const F = {}; for (const k in m.F) if (FACT.test(k)) { let v = m.F[k]; if (k === 'choice' && d.f.choice) v = Math.min(v, d.f.choice); if ((k === 'snap' || k === 'push') && d.f[k] > v) continue; b.f[k] = JSON.stringify(v); if (JSON.stringify(d.f[k]) === b.f[k]) continue; d.f[k] = v; F[k] = v; } S.far(F, this.who(m.f)); }
    if (m.p === d.phase && !G.chase) { for (const k in m.D || {}) { const D = W.doors[k], v = m.D[k]; if (!D) continue; const was = D.target; if (D.angle < .05) D.sign = v[1]; D.target = v[0]; D.locked = v[2] || null; D.sp = v[3]; b.D[k] = this.dk(D); if (Math.abs(was - v[0]) > .3) G.A.play(v[0] > was ? (D.k === 'front' ? 'bigdoor' : D.shelf ? 'shelf' : 'door') : 'close', { pos: D.pos, vol: .8 }); } for (const k in m.C || {}) { const c = W.containers[k], v = m.C[k]; if (!c) continue; const was = c.target; c.target = v[0]; c.lock = v[1] || null; b.C[k] = c.target + '|' + (c.lock || ''); if (Math.abs(was - v[0]) > .3) G.A.play(c.kind === 'drawer' ? 'drawer' : 'cabinet', { pos: c.p, vol: .6 }); G.opened(c); } }
    S.shopDraw?.();
  }
  // ---- Takt ----
  tick(dt) {
    if (!this.on || !this.run) return; const G = this.G; this.drain(); if (G.state !== 'play' || !this.base) return; for (const m of this.mates.values()) m.update(dt, G); if ((this.pt -= dt) < 0) { this.pt = .09; const P = G.P, w = P.p, bits = (P.lampOn && !P.dead ? 1 : 0) | (P.running ? 2 : 0) | (G.H.hidden ? 4 : 0) | (G.H.preyOk() ? 8 : 0) | (G.d.f.tore ? 16 : 0) | (G.H.dying ? 32 : 0); this.send({ t: 'p', a: [r2(w.x), r2(w.y), r2(w.z), r2(P.yaw), r2(P.pitch), r2(P.speed), bits, r2(P.eye)] }); } if ((this.st -= dt) < 0) { this.st = .1; if (!G.trans) this.poll(); if (this.host) this.welcome(); } if (this.host) this.hunts(dt);
  }
  /** Pause zwischen zwei Jagden: je mehr Spieler, desto kürzer */
  gap() { return 170 / (this.G.diff.hunt * (1 + .3 * (this.G.d.mp - 1))); }
  /** Der Gastgeber sucht aus, wen es als Nächstes jagt */
  hunts(dt) { const G = this.G, p = G.d.phase, f = G.d.f; if (this.jagd !== null || p < 2 || p > 5 || G.trans || (this.jt -= dt) > 0) return; if ((f['hunt' + p] || 0) >= 1 + G.d.mp) return; const L = [...this.mates.values()].filter(m => m.bits & 8).map(m => m.i); if (G.H.preyOk()) L.push(0); if (!L.length) return void (this.jt = 4); const i = L[Math.random() * L.length | 0], y = G.H.choose(); this.jt = 15; if (i) this.send({ t: 'jagd', z: i, y, p }); else G.H.startHunt(y); }
  hunt(k, o) { if (!this.on || !this.run) return; if (this.host) { if (k === 'aus') { this.jagd = null; this.jt = this.gap(); } else if (k !== 'laut') this.jagd = 0; } this.send({ t: 'h', k, p: this.G.d.phase, ...o }); }
  go(p) { if (this.on && this.run) { this.poll(); this.send({ t: 'go', p }); } }
  ev(n, a) { if (this.on && this.run) { this.poll(); this.send({ t: 'e', n, a, p: this.G.d.phase }); } }
  /** Haben es alle bis zu den drei Türen geschafft? */
  ready() { return ![...this.mates.values()].some(m => !(m.bits & 16)); }
  // ---- Menüs ----
  field(l, o) { const i = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', ...o }); return [h('label.mpf', null, h('span', null, l), i), i]; }
  err(e) { return { weg: 'Zu diesem Code gibt es gerade kein Spiel. Prüfe den Code und ob das Spiel noch offen ist.', voll: 'Dieses Spiel ist schon voll. Es passen höchstens 4 Spieler hinein.', alt: 'Ihr habt verschiedene Versionen des Spiels. Ladet beide die Seite neu.', ende: 'Dieses Spiel ist schon fast zu Ende.' }[e.message] || 'Keine Verbindung. Prüfe dein Internet und versuche es noch einmal.'; }
  /** Vier Plätze mit Farbe und Name */
  seats() { return h('div.mpl', null, COLS.map((c, i) => { const p = this.L[i]; return h('div' + (p ? '' : '.frei'), { style: '--c:' + css(p ? COLS[p.i] : 0x333333) }, h('i'), h('b', null, p ? p.n : 'Frei'), p && h('small', null, p.i === this.me ? 'Du' : p.i === 0 ? 'Gastgeber' : '')); })); }
  kunden() { const n = Math.max(2, this.L.length); return tr`${n} Spieler: ${n + 4} Kunden. Je mehr ihr seid, desto öfter wird gejagt und desto seltener sind Batterien.`; }
  back(el) { this.view = null; this.leave(); this.G.ui.close(el); }
  /** Privates Spiel erstellen */
  createUI() {
    const G = this.G, U = G.ui, body = h('div.mp'), el = h('div.scr.shade', null, U.head('Privates Spiel', () => el, { back: () => this.back(el) }), h('div.scroll', null, body)); let k = 'normal', old = saves.read('mp'), use = !!old; const [nl, ni] = this.field('Dein Name', { maxlength: 12, value: this.name, 'data-name': 1 }); ni.addEventListener('input', () => { this.name = ni.value; if (this.on) { this.L[0].n = this.name; this.lobby(); } });
    const seg = (L, cur, f) => h('div.seg2', null, L.map(([v, t]) => h('button' + (v === cur ? '.sel' : ''), { onclick: () => { f(v); draw(); }, 'data-v': v }, t)));
    const draw = () => { if (!this.on) return; const n = this.L.length, link = location.origin + location.pathname + '#' + this.code; body.replaceChildren(...[h('p.lead', null, 'Sag deinen Freunden diesen Code. Sie tippen im Menü auf „Spiel beitreten“.'), h('div.mpr', null, h('div.code', { 'data-code': this.code }, this.code), h('button.x', { onclick: async e => { const b = e.currentTarget; try { if (navigator.share) await navigator.share({ title: 'Ghost for Eating', text: tr`Spiel mit! Code: ${this.code}`, url: link }); else { await navigator.clipboard.writeText(link); b.textContent = tr('Kopiert!'); } } catch { } } }, 'LINK TEILEN')), nl, this.seats(), old && seg([[1, tr`Weiterspielen: ${tr(PHASES[old.phase].title)}`], [0, 'Neues Spiel']], use ? 1 : 0, v => { use = !!v; }), !use && seg([['easy', 'EASY'], ['normal', 'NORMAL'], ['hard', 'HARD'], ['nightmare', 'NIGHTMARE']], k, v => { k = v; }), h('p.lead', null, this.kunden()), U.B(n > 1 ? 'SPIEL STARTEN' : 'Warte auf Mitspieler …', () => this.start(k, use ? old : null), { off: n < 2 })].filter(Boolean)); };
    this.view = draw; const go = async () => { body.replaceChildren(h('p.lead', null, 'Code wird erzeugt …')); try { if (await this.create()) draw(); } catch (e) { if (!el.isConnected) return; body.replaceChildren(h('p.lead', null, this.err(e)), U.B('NOCH EINMAL', go)); } }; U.open(el, { back: () => this.back(el) }); go();
  }
  /** Spiel beitreten */
  joinUI(code = this.link, now) {
    const G = this.G, U = G.ui, body = h('div.mp'), el = h('div.scr.shade', null, U.head('Spiel beitreten', () => el, { back: () => this.back(el) }), h('div.scroll', null, body)), [nl, ni] = this.field('Dein Name', { maxlength: 12, value: this.name, 'data-name': 1 }), [cl, ci] = this.field('Code', { maxlength: 5, value: code, placeholder: 'ABCDE', 'data-join': 1, autocapitalize: 'characters' }); ci.className = 'cd'; const msg = h('p.lead', null, 'Gib den Code ein, den dir dein Freund geschickt hat.');
    const form = t => { if (t) msg.textContent = tr(t); body.replaceChildren(msg, cl, nl, U.B('BEITRETEN', go)); }, go = async () => { const c = ci.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); this.name = ni.value; if (c.length !== 5) return form('Der Code hat 5 Zeichen.'); body.replaceChildren(h('p.lead', null, 'Verbinde …')); try { await this.join(c); if (this.on) draw(); } catch (e) { if (el.isConnected) form(this.err(e)); } };
    const draw = w => { if (w === 'weg') return form('Der Gastgeber hat das Spiel beendet.'); if (this.on) body.replaceChildren(h('div.code.kl', null, this.code), this.seats(), h('p.lead', null, this.kunden()), h('p.lead', null, this.waiting ? 'Das Spiel läuft schon. Du kommst gleich dazu …' : tr`Warte, bis ${this.who(0)} das Spiel startet …`)); }; this.waiting = 0; this.view = draw; form(); U.open(el, { back: () => this.back(el) }); if (now) go();
  }
}
