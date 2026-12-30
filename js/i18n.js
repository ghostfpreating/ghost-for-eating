// Sprachen: Der Text im Code ist der Schlüssel; js/lang/<sprache>.js enthält die Übersetzungen dazu.
import { settings as C, saveSettings } from './save.js';
export const LANGS = { de: 'Deutsch', en: 'English', fr: 'Français', es: 'Español' };
const LOC = { de: 'de-DE', en: 'en-GB', fr: 'fr-FR', es: 'es-ES' }, QU = { de: ['„', '“'], en: ['“', '”'], fr: ['« ', ' »'], es: ['«', '»'] };
let D = {}, cur = 'de';
export const lang = () => cur, locale = () => LOC[cur], missing = new Set();
const made = new Set(), note = v => { if (window.GFE_CHECK) made.add(v); return v; };
const look = s => { const v = D[s]; if (v === undefined && window.GFE_CHECK && !made.has(s) && !s.includes('<svg') && /[A-Za-zÄÖÜäöü]{2}/.test(s)) missing.add(s); return v === undefined ? s : note(v); };
/** tr('Text') oder tr`Text mit ${Wert}` – Werte werden ebenfalls übersetzt */
export function tr(s, ...v) { if (s?.raw) { let k = s[0]; for (let i = 0; i < v.length; i++) k += `{${i}}` + s[i + 1]; return note(look(k).replace(/\{(\d)\}/g, (_, i) => tr(v[i]))); } return typeof s === 'string' ? look(s) : s; }
export const qo = () => QU[cur][0], qc = () => QU[cur][1];
/** Text übersetzt und in den Anführungszeichen der Sprache */
export const quote = t => note(qo() + tr(t) + qc());
export function guess() { for (const l of navigator.languages || [navigator.language || '']) { const k = l.slice(0, 2).toLowerCase(); if (LANGS[k]) return k; } return 'en'; }
export async function setLang(l, save) { if (!LANGS[l]) l = 'en'; try { D = (await import(`./lang/${l}.js`)).default; cur = l; } catch (e) { console.warn('Sprache fehlt', l, e); return false; } document.documentElement.lang = l; if (save) { C.lang = l; saveSettings(); } return true; }
// Auch Schrift auf Schildern, Bildern und Bildschirmen (Canvas) läuft durch die Übersetzung
const P = CanvasRenderingContext2D.prototype; const mt = P.measureText;
P.measureText = function (t) { return mt.call(this, tr(t)); };
for (const k of ['fillText', 'strokeText']) { const f = P[k]; P[k] = function (t, x, y, m) { const q = tr(t); if (m === undefined && q !== t) m = mt.call(this, t).width * 1.12 + 6; return m === undefined ? f.call(this, q, x, y) : f.call(this, q, x, y, m); }; }
