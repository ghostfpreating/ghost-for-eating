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
const CUP = '<svg viewBox="0 0 48 48"><path d="M14 6h20v11c0 7-4 12-10 12S14 24 14 17z"/><path d="M14 9H7c0 8 3 12 8 13M34 9h7c0 8-3 12-8 13" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M22 28h4v7h-4zM16 35h16v3H16zM13 38h22v4H13z"/></svg>';
const LAMP = '<svg viewBox="0 0 48 48"><path d="M4 19h20l8-6v22l-8-6H4z"/><path d="M36 15l8-5M37 24h9M36 33l8 5" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>', cup = (l, p = CUP) => { const i = h('i.cup.c' + l); i.innerHTML = p; return i; };

export class Trophies {
  constructor(G) { this.G = G; this.q = []; this.show = 0; this.calm = 0; this.last = meta.data.stats.scares; const M = meta.data; M.tro ||= {}; for (const k of ['hunts', 'caught']) M[k] ||= 0; if (M.seen.some(s => ['hungry', 'cat', 'hop'].includes(s))) M.hunts = Math.max(M.hunts, 1); }
  get n() { return TROPHIES.filter(t => meta.data.tro[t[0]]).length; }
  get all() { return this.n === TROPHIES.length; }
  /** Goldene Taschenlampe: verdient und eingeschaltet */
  get gold() { return !!meta.data.gold && meta.data.goldOn !== 0; }
  start() { for (const s of saves.list()) this.check(s.d); this.check(null); setInterval(() => this.tick(), 500); }
  note(k, n) { const M = meta.data; M[k] = n ? (M[k] || 0) + n : 1; meta.save(); }
  check(d) { const M = meta.data; let neu = 0; for (const t of [...TROPHIES, ...BONUS]) if (!M.tro[t[0]] && t[4](this.G, d, M)) { M.tro[t[0]] = Date.now(); this.q.push(t); neu = 1; } if (!M.gold && this.all) { M.gold = Date.now(); M.goldOn = 1; this.q.push('gold'); neu = 1; } if (neu) meta.save(); }
  tick() {
    const G = this.G, s = meta.data.stats.scares; if (s !== this.last) { this.last = s; this.calm = 3.2; } this.calm -= .5; this.show -= .5; if (G.state === 'play' || G.state === 'cut' || G.state === 'menu') this.check(G.state === 'menu' ? null : G.d);
    // Erst melden, wenn der Schreck vorbei ist und das Bild zu sehen ist
    if (!this.q.length || this.show > 0 || this.calm > 0 || G.H.dying || G.state === 'load' || G.state === 'boot' || document.querySelector('#sprung,#load,#start') || G.ui.veiled?.()) return;
    const gold = this.q.indexOf('gold'); if (this.q.length > 3) { const L = this.q.splice(0).filter(x => x !== 'gold'); if (gold >= 0) this.q.push('gold'); return this.pop(cup(Math.max(...L.map(t => t[1]))), tr`${L.length} Trophäen freigeschaltet`, L.slice(0, 3).map(t => tr(t[2])).join(' · ') + (L.length > 3 ? ' …' : '')); }
    const t = this.q.shift(); if (t === 'gold') this.pop(cup(3, LAMP), 'Sammlung komplett!', 'Deine Belohnung: die goldene Taschenlampe. Sie ist heller und ihre Batterie wird nie leer.', 1); else this.pop(cup(t[1]), 'Trophäe freigeschaltet', tr(t[2]));
  }
  pop(ic, a, b, gold) { this.show = gold ? 8.5 : 5; document.getElementById('tro')?.remove(); const el = h('div#tro' + (gold ? '.g' : ''), { role: 'status', style: `--d:${gold ? 8 : 4.6}s` }, ic, h('div', null, h('small', null, a), h('b', null, b))); this.G.ui.root.append(el); this.G.A.play('trophy', { gold }); setTimeout(() => el.remove(), this.show * 1000 - 300); }
  screen() {
    const U = this.G.ui, M = meta.data, n = this.n, N = TROPHIES.length, card = t => { const ok = M.tro[t[0]], p = !ok && t[5]?.(M); return h('div.tc' + (ok ? '.ok' : ''), null, cup(ok ? t[1] : 0), h('div', null, h('b', null, t[2]), h('small', null, t[3]), p && h('div.tb', null, h('i', { style: `width:${Math.min(100, p[0] / p[1] * 100)}%` }), h('em', null, Math.min(p[0], p[1]) + ' / ' + p[1])))); };
    const rew = h('div'), draw = () => { rew.replaceChildren(h('div.tr' + (M.gold ? '.ok' : ''), null, cup(M.gold ? 3 : 0, LAMP), h('div', null, h('b', null, 'Belohnung: die goldene Taschenlampe'), h('small', null, M.gold ? 'Goldenes Licht, heller und weiter, und die Batterie wird nie leer. Sie gilt in jedem Spiel.' : 'Sammle alle Trophäen. Dann leuchtet deine Lampe golden, heller und weiter – und die Batterie wird nie leer.'), h('div.tb', null, h('i', { style: `width:${n / N * 100}%` }), h('em', null, n + ' / ' + N))), M.gold && h('button.x', { 'aria-pressed': this.gold, onclick: () => { M.goldOn = this.gold ? 0 : 1; meta.save(); draw(); } }, this.gold ? 'GOLD: AN' : 'GOLD: AUS'))); }; draw();
    const el = h('div.scr.dark', null, U.head('Trophäen', () => el, { sub: tr`${n} von ${N} gesammelt` }), h('div.scroll', null, rew, h('div.tg', null, TROPHIES.map(card)), h('div.obj', null, h('h3', null, 'EXTRA – FÜR DIE BELOHNUNG NICHT NÖTIG')), h('div.tg', null, BONUS.map(card)))); U.open(el);
  }
}
