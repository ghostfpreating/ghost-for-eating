// Einstellungen und Spielstände (localStorage; fällt bei gesperrtem Speicher auf den Arbeitsspeicher zurück).
const mem = {}, K = 'gfe.';
const get = k => { try { const v = localStorage.getItem(K + k); return v ? JSON.parse(v) : mem[k] ?? null; } catch { return mem[k] ?? null; } };
const set = (k, v) => { mem[k] = v; try { v === null ? localStorage.removeItem(K + k) : localStorage.setItem(K + k, JSON.stringify(v)); return true; } catch { return false; } };
export const isTouch = () => matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1;
export const PRESET = {
  low: { shadow: 0, tex: 256, fxq: 0, view: 2, detail: 0, dust: 0, aa: 0, res: .6 }, medium: { shadow: 1, tex: 512, fxq: 1, view: 3, detail: 1, dust: 1, aa: 2, res: .7 },
  high: { shadow: 2, tex: 512, fxq: 2, view: 3, detail: 1, dust: 2, aa: 4, res: .85 }, ultra: { shadow: 3, tex: 1024, fxq: 2, view: 4, detail: 1, dust: 3, aa: 4, res: 1 }
};
export const DEFAULTS = { preset: 'auto', ...PRESET.medium, dyn: 1, master: .9, music: .7, env: .8, monster: .9, fx: .9, ui: .7, speech: 1, sens: 1, joy: 1, btn: 1, move: 1, camspeed: 1, lefty: 0, invert: 0, subs: 1, camfx: 1, mblur: 1, grain: .5, shake: 1, bright: .5, contrast: .5 };
export const settings = Object.assign({}, DEFAULTS, get('settings') || {});
export const saveSettings = () => set('settings', settings);
/** Grafikstufe anhand des Geräts vorschlagen (iPad → Medium, starke PCs → High) */
export function autoPreset(gl) { let r = ''; try { const e = gl.getExtension('WEBGL_debug_renderer_info'); r = gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER) + ''; } catch { } const cores = navigator.hardwareConcurrency || 4; if (/swiftshader|llvmpipe|software/i.test(r)) return 'low'; if (isTouch()) return cores >= 4 ? 'medium' : 'low'; return /nvidia|radeon|geforce|rtx|apple m/i.test(r) ? 'high' : 'medium'; }
export const SLOTS = ['auto', '1', '2', '3', '4', '5'];
export const saves = {
  write(slot, d) { d.date = Date.now(); const ok = set('save.' + slot, d); if (slot !== 'mp') set('last', slot); return ok; }, read: s => get('save.' + s), last() { const l = get('last'); return l && this.read(l) ? l : this.list()[0]?.slot || null; }, del(s) { set('save.' + s, null); },
  list() { return SLOTS.map(slot => ({ slot, d: this.read(slot) })).filter(x => x.d).sort((a, b) => b.d.date - a.d.date); }
};
/** Name und Verbindung für gemeinsame Spiele */
export const prefs = { ...(get('mp') || {}), save() { set('mp', { name: this.name, peer: this.peer }); } };
export const meta = { data: Object.assign({ endings: [], photos: [], seen: [], stats: { time: 0, scares: 0, steps: 0, runs: 0 } }, get('meta') || {}), save() { set('meta', this.data); } };
