// Dynamisches Licht: Grundhelligkeit je Phase, unregelmäßiges Flackern, Blackouts, langsames Zurückkehren.
import * as THREE from 'three';
const r = Math.random, K = new THREE.Color();
export class Lights {
  constructor(G) { this.G = G; this.st = {}; this.over = 1; this.amb = 1; }
  s(id) { return this.st[id] ||= { p: 1, t: 1, sp: 2, fl: 0, fi: 0 }; }
  /** Räume verdunkeln; sec = 0 → dauerhaft bis restore */
  black(ids, sec = 0, o = {}) { for (const id of ids) { const s = this.s(id); s.t = 0; s.sp = o.sp ?? 30; s.back = sec ? sec + r() * (o.var || 0) : 0; s.bs = o.back || .5; s.keep = !sec; } }
  restore(ids, sp = .6) { for (const id of ids || Object.keys(this.st)) { const s = this.s(id); s.t = 1; s.sp = sp; s.back = 0; s.keep = 0; } }
  flicker(ids, sec = 1.2, i = 1) { for (const id of ids) { const s = this.s(id); s.fl = Math.max(s.fl, sec); s.fi = i; } }
  dark(id) { return (this.st[id]?.p ?? 1) < .3; }
  update(dt) {
    const G = this.G, W = G.W, ph = G.ph || {}, lp = (ph.lamp ?? 1) * this.over; for (const id in this.st) { const s = this.st[id]; if (s.back > 0 && (s.back -= dt) <= 0) { s.t = 1; s.sp = s.bs; if (s.bs < 2) s.fl = 1.4; s.fi = .7; } s.p += Math.sign(s.t - s.p) * Math.min(Math.abs(s.t - s.p), dt * s.sp); s.fl -= dt; }
    for (const id in W.lights) {
      const R = W.lights[id], vis = R.group.visible, S = this.st[id], pw = S ? S.p : 1, fl = S && S.fl > 0 ? S.fi : 0; let sum = 0; for (const l of R.used) { if (l.moon) { if (vis) R.U.uLC.value[R.used.indexOf(l)].copy(l.col).multiplyScalar(l.int * (G.day ? 1 : G.storm || 1)); continue; }
        if (!vis) { sum += l.on * pw; continue; } let k = l.on * pw; l.n = (l.n ?? 0) - dt; if (l.flick && l.n < 0) { l.dip = r() < (ph.flicker ?? .03) * 2.2 ? .15 + r() * .5 : 1; l.n = l.dip < 1 ? .04 + r() * .1 : .3 + r() * 2.4; } if (fl) { l.fn = (l.fn ?? 0) - dt; if (l.fn < 0) { l.fv = r() < .55 ? r() * .35 * (1 - fl * .5) : .7 + r() * .5; l.fn = .03 + r() * .11; if (l.fv < .2 && r() < .16) G.A.play('buzz', { pos: l.pos, vol: .13, dur: .12 }); } k *= l.fv; } else if (l.flick) k *= l.dip ?? 1; l.level += (k - l.level) * Math.min(1, dt * 26); const q = l.level * (l.steady ? 1 : lp); sum += q; R.U.uLC.value[R.used.indexOf(l)].copy(l.col).multiplyScalar(l.int * q); for (const b of l.bulbs) b.mt.color.copy(b.tint ? K.setHex(b.tint) : l.col).multiplyScalar(b.k * q + .012); }
      for (const l of R.lamps) if (!R.used.includes(l) && vis) for (const b of l.bulbs) b.mt.color.setScalar(.012); R.glow = R.outside ? 0 : Math.min(1, sum * .6);
      if (vis) { const a = (R.amb || 1) * (ph.amb ?? 1) * this.amb * (.62 + .38 * Math.min(1, sum)); R.U.uAmb.value.setRGB(.052, .06, .078).multiplyScalar(a); if (R.outside) { if (G.day) { R.U.uAmb.value.setRGB(1.5, 1.32, 1.05); R.night?.color.setScalar(.25); } else { R.U.uAmb.value.multiplyScalar(1 + (G.storm - 1 || 0) * .7); R.night?.color.setScalar(1); } } else if (G.day && R.home) R.U.uAmb.value.setRGB(.5, .46, .38); }
    }
  }
}
