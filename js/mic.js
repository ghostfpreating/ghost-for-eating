// Mikrofon: misst ausschließlich die Lautstärke auf diesem Gerät. Es wird nichts aufgenommen, gespeichert oder verschickt.
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sleep = ms => new Promise(r => setTimeout(r, ms));
export class Mic {
  constructor(G) { this.G = G; this.mode = 'off'; this.floor = .002; this.voice = .05; this.thr = .02; this.amb = 0; this.val = 0; }
  /** Bereit zum Verstecken: Modus gewählt, eingemessen und Verbindung steht */
  get ok() { return this.mode === 'on' && this.live; }
  get live() { return !!this.tk && this.tk.readyState === 'live'; }
  /** Zugriff anfragen (aus einer Berührung heraus). Ergebnis: 'ok', 'denied' oder 'none' */
  async open() {
    if (this.live) return 'ok'; if (!navigator.mediaDevices?.getUserMedia) return 'none'; try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch { }
    let s; try { s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } }); } catch (e) { this.session(0); return /NotAllowed|Security|Permission/i.test(e.name) ? 'denied' : 'none'; }
    const A = this.G.A; A.unlock(); const c = A.c; if (!c) { s.getTracks().forEach(t => t.stop()); return 'none'; } c.resume?.(); this.st = s; this.tk = s.getAudioTracks()[0]; this.src?.disconnect(); const src = this.src = c.createMediaStreamSource(s), hp = c.createBiquadFilter(), lp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 130; lp.type = 'lowpass'; lp.frequency.value = 4800; this.an = c.createAnalyser(); this.an.fftSize = 1024; this.buf = new Float32Array(1024); src.connect(hp); hp.connect(lp); lp.connect(this.an); this.tk.enabled = false; return 'ok';
  }
  session(on) { try { if (navigator.audioSession) navigator.audioSession.type = on ? 'play-and-record' : 'playback'; } catch { } }
  /** Nur zuhören, wenn es wirklich gebraucht wird */
  listen(on) { if (this.tk) this.tk.enabled = !!on; if (!on) this.val = 0; }
  close() { this.st?.getTracks().forEach(t => t.stop()); this.src?.disconnect(); this.src = this.st = this.tk = null; this.session(0); }
  off() { this.mode = 'off'; this.close(); }
  /** Aktuelle Lautstärke (Effektivwert der Sprachfrequenzen) */
  level() { if (!this.live || !this.tk.enabled) return 0; this.an.getFloatTimeDomainData(this.buf); let s = 0; for (const x of this.buf) s += x * x; return Math.sqrt(s / this.buf.length); }
  /** Anzeigewert 0–1 auf einer Lautstärkeskala */
  scale(v) { return cl((20 * Math.log10(v + 1e-5) + 62) / 50); }
  limit() { this.thr = cl(this.voice * .32, this.floor * 2.2, this.voice * .8); }
  /** Erst Stille, dann den vorgelesenen Satz einmessen. on(schritt, pegel) hält die Anzeige aktuell. */
  async calibrate(on, stop = () => false) {
    this.listen(1); await sleep(250); const q = [], loud = []; let t = performance.now(); while (performance.now() - t < 1500) { if (stop()) return this.listen(0), 'stop'; const v = this.level(); q.push(v); on('still', v); await sleep(30); }
    q.sort((a, b) => a - b); const fl = this.floor = Math.max(.0006, q[q.length * .6 | 0]), gate = Math.max(.004, fl * 2.6); let said = 0, last = 0; t = performance.now();
    while (performance.now() - t < 9000) { if (stop()) return this.listen(0), 'stop'; const v = this.level(); on('read', v, cl(said / .9)); if (v > gate) { loud.push(v); said += .03; last = performance.now(); } if (said > .75 && performance.now() - last > 750) break; await sleep(30); }
    this.listen(0); if (said < .4) return 'silent'; loud.sort((a, b) => a - b); this.voice = loud[loud.length * .6 | 0]; this.limit(); this.mode = 'on'; return 'ok';
  }
  /** Im Schrank: Geräusch 0–1 über der Schwelle; ein gleichmäßig lauter Raum hebt die Schwelle an */
  start() { this.listen(1); this.amb = this.floor; this.val = 0; }
  hear(dt) { const v = this.level(); this.val += (v - this.val) * Math.min(1, dt * (v > this.val ? 26 : 9)); this.amb += (v - this.amb) * Math.min(1, dt * (v < this.amb ? 3 : .05)); const th = this.lim = Math.min(this.voice * .85, Math.max(this.thr, this.amb * 2)); return window.speechSynthesis?.speaking || performance.now() < (this.G?.A?.talk || 0) ? 0 : cl((this.val - th) / th + .5) * (this.val > th ? 1 : 0); }
}
