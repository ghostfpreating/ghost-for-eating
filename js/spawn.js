// Fundorte: Bei jedem neuen Spiel wird ausgelost, wo die Gegenstände, Zettel und Schlösser sind. Das Ergebnis steht im Spielstand.
// Schreibweise: 'raum/platz' = Ablageplatz, 'raum#möbel#n' = n-te Schublade oder Tür, 'raum@x,y,z' = Stelle auf dem Boden, 'buero/b1.under' = unter dem Schreibtisch
const P = {
  1: ['flur1/nightstand8.top', 'hall/halldresser.top', 'wohn/kamin.mantel', 'wohn/kamin.mantelr', 'wohn/armchair6.seat', 'wohn/couchtisch.r', 'wohn/dresser15.top', 'kueche/theke.l', 'kueche/theke2.r', 'kueche/tisch.l', 'kueche/crates15.top', 'bad/badregal.s2', 'bad/wanne.in', 'schlaf1/bett.bed', 'schlaf1/nightstand1.top', 'schlaf1/dresser7.top', 'schlaf1/armchair12.seat'],
  mona: ['hall/port1', 'flur1/port2', 'flur1/port3', 'wohn/mona', 'wohn/port4', 'schlaf1/port5'],
  2: ['ess/tafel.l', 'ess/tafel.r', 'ess/anrichte.top', 'ess/essregal.s2', 'lager/crates1.top', 'lager/barrel2.top', 'lager/hagrid.s2', 'kammer/kammerregal.s1', 'arbeit/kurd.top', 'kinder/bed0.bed', 'kinder/kinderdesk.top', 'kinder/dresser10.top', 'schlaf2/bed0.bed', 'schlaf2/bed1.bed', 'schlaf2/nightstand2.top', 'schlaf2/s2dresser.top', 'schlaf2/s2tisch.top', 'schlaf2/s2tisch.l'],
  kurdistan: ['arbeit#kurd#2', 'arbeit#kurd#0', 'kinder#kinderdesk#0', 'kinder#dresser10#0', 'schlaf2#s2dresser#2', 'schlaf2#s2dresser#0', 'ess#anrichte#0', 'ess#anrichte#2'],
  3: ['flurog/dresser7.top', 'biblio/armchair16.seat', 'buero/b1.l', 'buero/b2.top', 'buero/b2.l', 'buero/b3.top', 'buero/dresser12.top', 'galerie/stool14.top', 'musik/armchair10.seat'],
  unter: ['buero/b1.under', 'buero/b2.under', 'buero/b3.under'], abstell: ['abstell/vodkaregal.s2', 'abstell/crates2.top', 'abstell/barrel3.top'],
  vibe: ['musik#vibeschrank#0', 'flurog#dresser7#0', 'flurog#dresser7#2', 'buero#dresser12#0', 'buero#dresser12#3'],
  4: ['gang/barrel5.top', 'gang/barrel8.top', 'erinn/crates2.top', 'uhren/uhrentisch.l', 'uhren/uhrentisch.r', 'uhren/stool5.top', 'uhren/udresser.top', 'spiel@-2.9,.01,-39.7', 'heiz/workbench2.top', 'heiz/crates6.top', 'heiz/barrel8.top', 'winter/roundtable9.top', 'winter/nightstand16.top'],
  zug: ['stuhl@-7.1,.01,-37.6', 'stuhl@-9.2,.01,-36', 'stuhl@-7.2,.01,-35.8', 'stuhl@-9.2,.01,-37.9'], schluessel: ['heiz#schluesselschrank#0', 'uhren#udresser#0', 'uhren#udresser#2'],
  5: ['foto/fototisch.top', 'foto/fototisch.l', 'foto/dresser4.top', 'schreib/ringdesk.l', 'schreib/sofa3.seat', 'schreib/wtisch.l', 'schreib/bed5.bed', 'dach/crates5.top', 'dach/dresser12.top', 'dach/armchair17.seat', 'rumpel/crates1.top', 'rumpel/barrel4.top', 'rumpel/nightstand10.top'],
  geheim: ['geheim/uhrtisch.top', 'geheim/dresser6.top'], ring: ['schreib#ringdesk#2', 'schreib#ringdesk#0', 'foto#dresser4#0', 'foto#dresser4#2', 'dach#dresser12#0', 'dach#dresser12#2']
};
/** Feste Plätze von früher: für Spielstände, die mitten in einer Phase ohne Auslosung entstanden sind */
export const ALT = {
  1: { babyoel: 'bad/badregal.s2', gurke: 'kueche/tisch.r', mona: 'wohn/mona' }, 2: { hagrid: 'lager/hagrid.s2', kreatur: 'kinder/kinderdesk.top', kurdistan: 'arbeit#kurd#2', z1: 'ess/anrichte.top', z2: 'kammer/kammerregal.s1', z3: 'schlaf2/s2tisch.top' },
  3: { snooz: 'buero/b3.under', vibe: 'musik#vibeschrank#0', wodka: 'abstell/vodkaregal.s2', c4a: 'biblio/armchair16.seat', c4b: 'galerie/stool14.top' }, 4: { uhr: ['uhren/uhrentisch.l', 'uhren/uhrentisch.r', 'uhren/stool5.top', 'gang/barrel5.top', 'uhren/udresser.top'], zug: 'stuhl@-7.1,.01,-37.6', schluessel: 'heiz#schluesselschrank#0', a: 'heiz/workbench2.top', b: 'spiel@-2.9,.01,-39.7' },
  5: { kamera: 'foto/fototisch.top', spieluhr: 'geheim/uhrtisch.top', ring: 'schreib#ringdesk#2', l0: 'rumpel/crates1.top', l1: 'schreib/wtisch.l', l2: 'dach/dresser12.top' }
};
export const roomOf = s => s.split(/[/#@]/)[0];
/** Neue Verteilung auslosen. last: Verteilung des vorigen Spiels, deren Plätze möglichst nicht wiederkommen */
export function roll(last, r = Math.random) {
  const old = JSON.stringify(last || ''), used = new Set(), out = {}; let cnt = {};
  const pick = (list, no) => { let b = null, bs = 1e9; for (const s of list) { if (used.has(s) || no?.(s)) continue; const q = (cnt[roomOf(s)] || 0) * 3 + (old.includes(`"${s}"`) ? 4 : 0) + r() * 2.9; if (q < bs) { bs = q; b = s; } } used.add(b); cnt[roomOf(b)] = (cnt[roomOf(b)] || 0) + 1; return b; };
  const eng = s => /^(kammer|arbeit)/.test(s); // zu eng für das, was beim Aufheben der Kreatur passiert
  out[1] = { mona: pick(P.mona), babyoel: pick(P[1]), gurke: pick(P[1]) }; cnt = {};
  out[2] = { kreatur: pick(P[2], eng), hagrid: pick(P[2]), kurdistan: pick(P.kurdistan), z1: pick(P[2]), z2: pick(P[2]), z3: pick(P[2]) }; cnt = {};
  const hin = r() < .5 ? 'wodka' : 'snooz', frei = hin === 'wodka' ? 'snooz' : 'wodka'; out[3] = { [hin]: pick(P.abstell), [frei]: frei === 'snooz' && r() < .35 ? pick(P.unter) : pick(P[3]), vibe: pick(P.vibe), c4a: pick(P[3]), c4b: pick(P[3]) }; cnt = {};
  out[4] = { schluessel: pick(P.schluessel), zug: pick(P.zug), uhr: [0, 1, 2, 3, 4].map(() => pick(P[4])), a: pick(P[4]), b: pick(P[4]) }; cnt = {};
  out[5] = { kamera: pick(P[5]), spieluhr: pick(r() < .4 ? P.geheim : P[5]), ring: pick(P.ring), l0: pick(P[5]), l1: pick(P[5]), l2: pick(P[5]) }; return out;
}
/** Zusatzkunden zu mehreren: ihre Sachen liegen in allen Räumen, die bis dahin offen sind */
export function rollExtra(spawn, n, geld = [], r = Math.random) {
  const T = { x3: [2, ['teekanne', 'brille', 'spiegelchen'], [1, 2, 3]], x2: [3, ['fussball', 'wecker', 'spielgeraet'], [1, 2]], x4: [4, ['puppe', 'kerze', 'gebiss'], [2, 3, 4]] };
  for (const k in T) { const [ab, L, von] = T[k]; if (n < ab || spawn[k]) continue; const no = JSON.stringify([spawn, geld]), F = von.map(p => P[p].filter(s => !no.includes(`"${s}"`) && !/\.in$/.test(s) && !/\.seat$/.test(s))).filter(A => A.length); spawn[k] = {}; L.forEach((i, q) => { let A = F[(q + (r() * 2 | 0)) % F.length]; if (!A?.length) A = F.find(A => A.length); if (!A) { const g = geld.findIndex(g => von.some(p => P[p].includes(g[0]))); return void (spawn[k][i] = geld.splice(g, 1)[0][0]); } // notfalls weicht ein Geldschein
      spawn[k][i] = A.splice(r() * A.length | 0, 1)[0]; }); } return spawn;
}
/** Geld im Haus: Jeder Lauf hat eine eigene Summe von 2 bis 400 Euro, bei jedem Kunden (Phase 1–5) höchstens 100, zerlegt in Scheine (höchstens 50) und Münzen. [Platz, Betrag, Phase] */
export const SCHEINE = [50, 20, 10, 5, 2, 1], JE_KUNDE = 100;
const stueck = x => SCHEINE.reduce((c, n) => { c += x / n | 0; x %= n; return c; }, 0);
export function rollGeld(spawn, r = Math.random) {
  let sum = 2 + Math.round(398 * r() ** 1.6); const je = [0, 0, 0, 0, 0], no = JSON.stringify(spawn), out = [];
  while (sum > 0) { const k = r() * 5 | 0, n = Math.min(sum, JE_KUNDE - je[k], 1 + (r() * 60 | 0)); je[k] += n; sum -= n; }
  je.forEach((x, k) => {
    const frei = p => P[p].filter(s => !no.includes(`"${s}"`) && !/\.(under|in)$/.test(s) && !out.some(o => o[0] === s)); let F = frei(k + 1), max = Math.max(5, stueck(x));
    while (x > 0) { const ok = SCHEINE.filter(n => n <= x && stueck(x - n) < max), n = ok[r() * ok.length | 0]; max--; x -= n; for (let p = k; !F.length && p; p--) F = frei(p); out.push([F.splice(r() * F.length | 0, 1)[0], n, k + 1]); }
  });
  return out;
}
export const POOL = P;
