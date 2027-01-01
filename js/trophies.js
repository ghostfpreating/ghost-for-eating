// Trophäen: werden dauerhaft gespeichert (unabhängig vom Spielstand). Wer alle Haupt-Trophäen hat, bekommt die goldene Taschenlampe.
import { meta, saves } from './save.js';
import { h } from './ui.js';
import { tr } from './i18n.js';
const any = (d, re) => Object.keys(d?.f || {}).some(k => re.test(k) && d.f[k]);
/** [Kennung, Stufe 1 Bronze / 2 Silber / 3 Gold, Name, Aufgabe, Bedingung(G, Spielstand, Meta), Fortschritt?] – Bedingungen lesen nur echte Spielwerte */
export const TROPHIES = [
  ['schreck', 1, 'Erster Jumpscare', 'Lass dich zum ersten Mal erschrecken.', (G, d, M) => M.stats.scares >= 1],
  ['job', 1, 'Dumme Idee', 'Nimm den Auftrag an und betritt das Haus.', (G, d) => d?.phase >= 1],
  ['kauf', 1, 'Gut ausgerüstet', 'Kaufe im Handy deine Ausrüstung.', (G, d) => !!d?.f.shop && d.inv.includes('taschenlampe')],
  ['dl1', 1, 'Erste Lieferung', 'Gib einem Geist alle seine Sachen zurück.', (G, d) => any(d, /^dl\d$/)],
  ['versteck', 1, 'Nicht atmen', 'Versteck dich im Schrank, unter einem Tisch oder unter einem Bett.', (G, d, M) => M.hid],
  ['foto1', 1, 'Erinnerung', 'Finde ein altes Foto.', (G, d, M) => M.photos.length >= 1],
  ['erwischt', 1, 'Erwischt!', 'Lass dich von einem Monster fangen.', (G, d, M) => M.caught >= 1],
  ['exit', 1, 'Du gehst nirgendwohin', 'Versuche, das Spiel zu verlassen.', (G, d, M) => M.exit],
  ['jagd', 1, 'Knapp entkommen', 'Überlebe eine Jagd.', (G, d, M) => M.hunts >= 1],
  ['mona', 2, 'Kunstdieb', 'Finde die Mona Lisa.', (G, d) => !!d?.f['t:mona']],
  ['dl3', 2, 'Stammkunden', 'Erledige drei Aufträge in einem Spiel.', (G, d) => [1, 2, 3].every(i => d?.f['dl' + i])],
  ['schreck25', 2, 'Starke Nerven', 'Lass dich 25-mal erschrecken.', (G, d, M) => M.stats.scares >= 25, M => [M.stats.scares, 25]],
  ['jagd5', 2, 'Zu schnell für sie', 'Überlebe fünf Jagden.', (G, d, M) => M.hunts >= 5, M => [M.hunts, 5]],
  ['lauf', 2, 'Kilometergeld', 'Laufe insgesamt 2000 Meter.', (G, d, M) => M.stats.steps * .75 >= 2000, M => [Math.round(M.stats.steps * .75), 2000]],
  ['zeit', 2, 'Überstunden', 'Verbringe insgesamt eine Stunde im Spiel.', (G, d, M) => M.stats.time >= 3600, M => [Math.floor(M.stats.time / 60), 60]],
  ['geld', 2, 'Das gute Restaurant', 'Habe 500 € gleichzeitig.', (G, d) => d?.cash >= 500],
  ['dl5', 2, 'Alles zurückgebracht', 'Erledige alle fünf Aufträge in einem Spiel.', (G, d) => [1, 2, 3, 4, 5].every(i => d?.f['dl' + i])],
  ['tore', 2, 'Drei Türen', 'Steh ganz unten vor den drei Türen.', (G, d) => !!d?.f.tore],
  ['ende1', 2, 'Der neue Auftragnehmer', 'Erreiche Ende 1.', (G, d, M) => M.endings.includes(1)],
  ['ende2', 2, 'Was wirklich passiert ist', 'Erreiche Ende 2.', (G, d, M) => M.endings.includes(2)],
  ['ende3', 2, 'Geh nach Hause', 'Erreiche Ende 3.', (G, d, M) => M.endings.includes(3)],
  ['foto12', 3, 'Familienalbum', 'Finde alle zwölf Erinnerungsfotos.', (G, d, M) => M.photos.length >= 12, M => [M.photos.length, 12]],
  ['schreck100', 3, 'Nichts schockt mich mehr', 'Lass dich 100-mal erschrecken.', (G, d, M) => M.stats.scares >= 100, M => [M.stats.scares, 100]],
  ['enden', 3, 'Die ganze Wahrheit', 'Erreiche alle drei Enden.', (G, d, M) => [1, 2, 3].every(n => M.endings.includes(n)), M => [M.endings.length, 3]]
];
/** Zusatz-Trophäen: nur mit Freunden oder auf der schwersten Stufe; für die Belohnung nicht nötig */
export const BONUS = [
  ['team', 2, 'Nicht allein', 'Spiele zusammen mit einem Freund.', G => G.net.run && G.net.mates.size > 0],
  ['cat', 3, 'Katzenfreund', 'Überlebe den Kater mit dem Hut.', (G, d, M) => M.seen.includes('cat')],
  ['hop', 3, 'Hasenfuß', 'Überlebe den Hopser.', (G, d, M) => M.seen.includes('hop')],
  ['alb', 3, 'Albtraum', 'Überlebe eine Jagd auf NIGHTMARE.', (G, d, M) => M.night]
];
/** Eingeritzte Zeichen auf den Sockeln, für jede Trophäe ein eigenes */
const Z = {
  schreck: 'M2 12q10-10 20 0q-10 10-20 0M12 8.500v7M9 12h6', job: 'M6 22V3h12v19M14.500 12.500v1M3 22h18', kauf: 'M4 8h16l-2 13H6zM8 8q0-5 4-5t4 5', dl1: 'M4 9l8-4 8 4v10l-8 3-8-3zM4 9l8 4 8-4M12 13v9', versteck: 'M5 2h14v20H5zM12 2v20M9.500 12v2M14.500 12v2', foto1: 'M4 3h16v18H4zM7 6h10v9H7zM9 13q3-7 6 0',
  erwischt: 'M5 3l3 18M10 2l2 20M15 2l1 20M20 4l-1 16', exit: 'M4 4l16 16M20 4L4 20', jagd: 'M8 21l2-6-4-3 3-6 5 2 4 3M14 8l-1 6 4 3 1 5M14 3.500v1', mona: 'M4 2h16v20H4zM8 20q0-7 4-7t4 7M12 6.500q-3 0-3 3t3 3 3-3-3-3', dl3: 'M6 4v16M12 3v18M18 4v16', schreck25: 'M12 21C2 13 3 5 8 5q3 0 4 4 1-4 4-4c5 0 6 8-4 16M12 9l-2 4 4 2-2 4',
  jagd5: 'M4 4v16M8 3v17M12 4v16M16 3v17M1 17L21 7', lauf: 'M8 3q4 1 3 7l-4 1Q4 5 8 3M7 13l4-1q1 4-2 4t-2-3M17 8q3 1 2 7l-4 0q-2-6 2-7M15 17l4 0q0 4-2 4t-2-4', zeit: 'M12 2a10 10 0 1 0 .1 0M12 12V5M12 12l5 2', geld: 'M18 5Q8 2 7 12t11 7M3 10h11M3 14h10', dl5: 'M4 4v16M8 3v17M12 4v16M16 3v17M1 17L21 7M19 20l3 2', tore: 'M2 21V9q2.500-5 5 0v12M9.500 21V5q2.500-4 5 0v16M17 21V9q2.500-5 5 0v12',
  ende1: 'M5 2h14v20H5zM8 7h8M8 11h8M8 17q2-4 4 0t4-1', ende2: 'M4 4h16v16H4zM8 4v16M16 4v16M4 9h4M4 15h4M16 9h4M16 15h4', ende3: 'M3 12L12 3l9 9M6 10v11h12V10M10.500 21v-6h3v6', foto12: 'M3 3h7v8H3zM14 3h7v8h-7zM3 14h7v7H3zM14 14h7v7h-7z', schreck100: 'M12 2Q3 2 4 11q0 3 3 4v5h10v-5q3-1 3-4Q21 2 12 2M9 10v2M15 10v2M10 20v-3M14 20v-3', enden: 'M12 2v20M3 7l18 10M21 7L3 17',
  team: 'M8 4a3 3 0 1 0 .1 0M16 4a3 3 0 1 0 .1 0M3 21q0-9 5-9t4 5q-1-5 4-5t5 9', cat: 'M4 3l4 5h8l4-5v11q-8 12-16 0zM8.500 12v2M15.500 12v2M9 18h6', hop: 'M8 11Q4 1 7 1t3 9M14 10q0-9 3-9t-1 10M12 10q-7 1-6 7 6 9 12 0 1-6-6-7M10 15v1M14 15v1', alb: 'M17 3Q6 4 7 13t11 8Q3 24 2 12T17 3M15 9v2M20 9v2'
};
const WEB = '<svg class="web" viewBox="0 0 100 100"><path d="M0 0L96 30M0 0L72 66M0 0L32 94M0 0h92M0 0v88M24 0Q24 8 23 7 22 14 18 17 12 20 8 23 4 22 0 24M50 0Q50 12 48 15 44 28 37 34 26 42 17 49 8 46 0 50M78 0Q76 16 75 23 68 42 57 52 42 64 27 78 12 72 0 76"/></svg>';
const LAMP = '<svg viewBox="0 0 48 48"><path d="M4 19h20l8-6v22l-8-6H4z"/><path d="M36 15l8-5M37 24h9M36 33l8 5" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>', lampe = ok => { const i = h('i.lp' + (ok ? '.an' : '')); i.innerHTML = LAMP; return i; };

/** Modell: Knochenhand, die einen schreienden Schädel aus dem Sockel stemmt. Stufe = Metall */
export function relikt(m, l) {
  const t = [[.3, .3, .3], [1.15, .5, .22], [1, 1.04, 1.1], [1.5, 1, .26]][l], k = [t[0] * .5, t[1] * .45, t[2] * .42], S = [.004, .002, .002], o = { tint: t }, B = 'metal';
  m.box('wood_dark', .62, .34, .46, 0, .17, 0, { bev: .03, tint: [.5, .4, .36] }); m.box('wood_dark', .72, .07, .56, 0, .035, 0, { bev: .02, tint: [.4, .32, .3] }); m.box(B, .66, .035, .5, 0, .35, 0, { bev: .012, tint: k }); m.box(B, .4, .24, .02, 0, .185, .235, { bev: .01, tint: k });
  for (const s of [-1, 1]) for (const y of [.09, .28]) m.ball(B, .014, s * .175, y, .247, o);
  for (let i = 0; i < 4; i++) { const y = .4 + i * .075; m.ball(B, .07 - i * .004, 0, y, 0, { sy: .55, ...o }); for (const s of [-1, 1]) m.ball(B, .032, s * .07, y, -.01, { sy: .6, sx: 1.5, tint: k }); }
  m.ball(B, .13, 0, .71, -.02, { sy: .5, sz: .8, ...o });
  for (const [a, n] of [[-2.3, .9], [-1.25, 1.05], [1.25, 1.05], [2.3, .9], [3.14, 1.1]]) { const x = Math.sin(a), z = Math.cos(a), P = [[x * .1, .7, z * .08], [x * .27, .8, z * .22], [x * .315, .97 * n, z * .26], [x * .235, 1.13 * n, z * .2]]; for (let i = 0; i < 3; i++) m.tube(B, [P[i], P[i].map((v, j) => (v + P[i + 1][j]) / 2), P[i + 1]], .024 - i * .003, { n: 4, seg: 7, ...o }); for (const p of P.slice(0, 3)) m.ball(B, .036, ...p, { seg: 9, seg2: 7, ...o }); m.tube(B, [P[3], [x * .2, 1.17 * n, z * .17], [x * .15, 1.19 * n, z * .13]], .012, { n: 4, seg: 5, tint: k }); }
  // Schädel: schief gelegt, leere Augen, Kiefer viel zu weit aufgerissen
  m.push(0, .06, 0, -.16); const top = m.top; top.multiply(top.clone().identity().makeRotationZ(.13)); top.elements[12] += .13;
  m.ball(B, .2, 0, 1.2, -.03, { sy: 1.08, sx: .9, sz: 1.06, seg: 26, seg2: 20, ...o }); m.box(B, .2, .16, .13, 0, 1.06, .1, { bev: .05, ...o });
  for (const s of [-1, 1]) { m.ball(B, .05, s * .118, 1.085, .11, { sy: .7, ...o }); m.ball('plain', .068, s * .08, 1.165, .15, { sy: 1.2, sz: .62, tint: S }); m.tube(B, [[s * .165, 1.2, .07], [s * .11, 1.262, .165], [s * .025, 1.21, .2]], .021, { n: 7, seg: 7, ...o }); m.tube(B, [[s * .13, 1.07, .03], [s * .135, .88, .05], [s * .11, .72, .09], [s * .05, .66, .15]], .027, { n: 10, seg: 7, ...o }); m.ball('plain', .011, s * .078, 1.16, .196, { tint: [5, .3, .08] }); m.tube(B, [[s * .1, 1.06, .1], [s * .105, .9, .1], [s * .09, .74, .12]], .007, { n: 6, seg: 5, tint: k }); for (const q of [.03, .07]) m.tube('plain', [[s * (.03 + q), 1.36, .1], [s * (.05 + q), 1.31, .145], [s * (.02 + q), 1.27, .17]], .004, { n: 5, seg: 4, tint: S }); }
  m.ball('plain', .024, 0, 1.085, .172, { sy: 1.7, sz: .5, tint: S }); m.box(B, .12, .05, .06, 0, .655, .15, { bev: .02, ...o }); m.ball('plain', .1, 0, .85, .07, { sy: 1.75, sx: 1.08, sz: .5, tint: S });
  for (let i = 0; i < 7; i++) { const x = (i - 3) * .026, a = Math.abs(i - 3), z = .17 - a * .008, h = [.07, .045, .052, .05, .04, .06, .066][i]; m.cyl(B, .011, .003, h, x, 1 - h / 2, z, { seg: 6, ...o }); m.cyl(B, .003, .01, h * .8, x * .8, .68 + h * .4, z - .012, { seg: 6, ...o }); }
  m.pop();
}
/** Überschrift wie das Titellogo: verwittert und von Krallen aufgerissen */
function schrift(T) {
  const k0 = document.createElement('canvas').getContext('2d'), F = '150px "IM Fell English SC"'; k0.font = F; const W = Math.ceil(k0.measureText(T).width) + 60, H = 210, c = h('canvas', { width: W, height: H, 'aria-hidden': 'true' }), g = c.getContext('2d'); let s = 77; const R = () => ((s = s * 16807 % 2147483647) / 2147483647), rr = (a, b) => a + (b - a) * R();
  const f = g.createLinearGradient(0, 40, 0, 175); f.addColorStop(0, '#f4eedd'); f.addColorStop(.5, '#c6bca4'); f.addColorStop(1, '#6a4a3c'); g.font = F; g.fillStyle = f; g.fillText(T, 26, 155); g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < W * .8; i++) { g.globalAlpha = rr(.2, .9); g.beginPath(); g.ellipse(R() * W, rr(20, 180), rr(.4, 2.6), rr(.4, 1.5), R() * 3, 0, 7); g.fill(); } g.globalAlpha = 1; const C = [-60, -18, 26, 66].map((d, i) => { const x = W * .66 + d, p = new Path2D(), w = [3, 5.5, 5, 3][i]; p.moveTo(x + 34, 8 + i * 5); p.quadraticCurveTo(x + w + 6, 90, x - 30, 196 - i * 6); p.quadraticCurveTo(x - w + 4, 90, x + 34, 8 + i * 5); return p; }); C.forEach(p => { g.lineWidth = 3; g.fill(p); g.stroke(p); });
  g.globalCompositeOperation = 'source-atop'; for (const [w, q] of [[13, 'rgba(120,20,12,.6)'], [4, 'rgba(45,6,4,.85)']]) { g.lineWidth = w; g.strokeStyle = q; C.forEach(p => g.stroke(p)); } return c;
}

export class Trophies {
  constructor(G) { this.G = G; this.q = []; this.show = 0; this.calm = 0; this.last = meta.data.stats.scares; const M = meta.data; M.tro ||= {}; for (const k of ['hunts', 'caught']) M[k] ||= 0; if (M.seen.some(s => ['hungry', 'cat', 'hop'].includes(s))) M.hunts = Math.max(M.hunts, 1); }
  get n() { return TROPHIES.filter(t => meta.data.tro[t[0]]).length; }
  get all() { return this.n === TROPHIES.length; }
  /** Goldene Taschenlampe: verdient und eingeschaltet */
  get gold() { return !!meta.data.gold && meta.data.goldOn !== 0; }
  start() { for (const s of saves.list()) this.check(s.d); this.check(null); setInterval(() => this.tick(), 500); }
  /** Bild der Trophäe (einmal je Metall gerendert) mit eingeritztem Zeichen; l = 0: noch im Dunkeln */
  bild(l, id, web) { const e = h('div.rel' + (l ? '.c' + l : '.zu')); e.append(h('img', { src: this.G.relikt(l || 2), alt: '' })); e.insertAdjacentHTML('beforeend', `<svg class="zei" viewBox="0 0 24 24"><path d="${Z[id] || Z.schreck100}"/></svg>${!l && web ? WEB : ''}`); return e; }
  note(k, n) { const M = meta.data; M[k] = n ? (M[k] || 0) + n : 1; meta.save(); }
  check(d) { const M = meta.data; let neu = 0; for (const t of [...TROPHIES, ...BONUS]) if (!M.tro[t[0]] && t[4](this.G, d, M)) { M.tro[t[0]] = Date.now(); this.q.push(t); neu = 1; } if (!M.gold && this.all) { M.gold = Date.now(); M.goldOn = 1; this.q.push('gold'); neu = 1; } if (neu) meta.save(); }
  tick() {
    const G = this.G, s = meta.data.stats.scares; if (s !== this.last) { this.last = s; this.calm = 3.2; } this.calm -= .5; this.show -= .5; if (G.state === 'play' || G.state === 'cut' || G.state === 'menu') this.check(G.state === 'menu' ? null : G.d);
    // Erst melden, wenn der Schreck vorbei ist und das Bild zu sehen ist
    if (!this.q.length || this.show > 0 || this.calm > 0 || G.H.dying || G.state === 'load' || G.state === 'boot' || document.querySelector('#sprung,#load,#start') || G.ui.veiled?.()) return;
    const gold = this.q.indexOf('gold'); if (this.q.length > 3) { const L = this.q.splice(0).filter(x => x !== 'gold'); if (gold >= 0) this.q.push('gold'); return this.pop(this.bild(Math.max(...L.map(t => t[1]))), tr`${L.length} Trophäen freigeschaltet`, L.slice(0, 3).map(t => tr(t[2])).join(' · ') + (L.length > 3 ? ' …' : '')); }
    const t = this.q.shift(); if (t === 'gold') this.pop(lampe(1), 'Sammlung komplett!', 'Deine Belohnung: die goldene Taschenlampe. Sie ist heller und ihre Batterie wird nie leer.', 1); else this.pop(this.bild(t[1], t[0]), 'Trophäe freigeschaltet', tr(t[2]));
  }
  pop(ic, a, b, gold) { this.show = gold ? 8.5 : 5; document.getElementById('tro')?.remove(); const el = h('div#tro' + (gold ? '.g' : ''), { role: 'status', style: `--d:${gold ? 8 : 4.6}s` }, ic, h('div', null, h('small', null, a), h('b', null, b))); this.G.ui.root.append(el); this.G.A.play('trophy', { gold }); setTimeout(() => el.remove(), this.show * 1000 - 300); }
  screen() {
    const G = this.G, U = G.ui, M = meta.data, n = this.n, N = TROPHIES.length, card = (t, i) => { const ok = M.tro[t[0]], p = !ok && t[5]?.(M); return h('div.tc' + (ok ? '.ok' : ''), { style: `--r:${(i * 37 % 7 - 3) * .5}deg;--f:${-(i * 53 % 40) / 10}s` }, this.bild(ok ? t[1] : 0, t[0], i % 3 !== 1), h('div.tl', null, h('b', null, t[2]), h('small', null, t[3]), p && h('div.tb', null, h('i', { style: `width:${Math.min(100, p[0] / p[1] * 100)}%` }), h('em', null, Math.min(p[0], p[1]) + ' / ' + p[1])))); };
    const rew = h('div'), draw = () => { rew.replaceChildren(h('div.tr' + (M.gold ? '.ok' : ''), null, lampe(M.gold), h('div', null, h('b', null, 'Belohnung: die goldene Taschenlampe'), h('small', null, M.gold ? 'Goldenes Licht, heller und weiter, und die Batterie wird nie leer. Sie gilt in jedem Spiel.' : 'Sammle alle Trophäen. Dann leuchtet deine Lampe golden, heller und weiter – und die Batterie wird nie leer.'), h('div.tb', null, h('i', { style: `width:${n / N * 100}%` }), h('em', null, n + ' / ' + N))), M.gold && h('button.x', { 'aria-pressed': this.gold, onclick: () => { M.goldOn = this.gold ? 0 : 1; meta.save(); draw(); } }, this.gold ? 'GOLD: AN' : 'GOLD: AUS'))); }; draw();
    const hd = U.head('Trophäen', () => el, { sub: tr`${n} von ${N} gesammelt` }), t = hd.querySelector('h1'); t.setAttribute('aria-label', t.textContent); t.replaceChildren(schrift(t.textContent));
    const el = h('div#troph.scr', null, h('div.tp', null, h('img', { src: 'img/titel.jpg', alt: '' }), h('i.lam'), h('i.vor')), hd, h('p.tw', null, 'Alles in diesem Regal hat einmal geschrien.'), h('div.scroll', null, rew, h('div.tg', null, TROPHIES.map(card)), h('p.tw', null, 'EXTRA – FÜR DIE BELOHNUNG NICHT NÖTIG'), h('div.tg', null, BONUS.map(card)))); U.open(el); G.A.play('creak', { vol: .7 });
  }
}
