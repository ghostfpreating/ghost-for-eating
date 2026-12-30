// Prozedurale, kachelbare PBR-Texturen. Farbe (RGB) + Rauheit (A) in einer Textur, dazu eine Normalmap.
import * as THREE from 'three';

function rng(seed) { let s = seed * 7919 + 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296; }

/** Kachelbares fraktales Rauschen, Ausgabe 0..1 */
export function fbm(N, fx, fy, oct, seed, gain = 0.5) {
  const out = new Float32Array(N * N); let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) {
    const w = Math.min(N, fx << o), h = Math.min(N, fy << o), r = rng(seed * 31 + o);
    const L = new Float32Array(w * h); for (let i = 0; i < L.length; i++) L[i] = r();
    for (let y = 0; y < N; y++) {
      const v = y / N * h, y0 = v | 0, y1 = (y0 + 1) % h; let t = v - y0; t = t * t * (3 - 2 * t);
      for (let x = 0; x < N; x++) {
        const u = x / N * w, x0 = u | 0, x1 = (x0 + 1) % w; let s = u - x0; s = s * s * (3 - 2 * s);
        const a = L[y0 * w + x0], b = L[y0 * w + x1], c = L[y1 * w + x0], d = L[y1 * w + x1];
        out[y * N + x] += amp * (a + (b - a) * s + (c - a) * t + (a - b - c + d) * s * t);
      }
    }
    tot += amp; amp *= gain;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}
const cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const mix = (a, b, t) => a + (b - a) * t;
const hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
const m3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const frac = x => x - Math.floor(x);
const hash = (a, b = 0) => frac(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);

// Jede Definition: s = Meter pro Kachel, n = Stärke der Normalmap, f(N) liefert (i,u,v) => [rgb, höhe, rauheit]
const D = {};
const wood = (dark, light, rough, wear = 0) => ({
  s: 1.1, n: 1.2, f: N => {
    const a = fbm(N, 2, 14, 4, 3 + rough * 10 | 0), b = fbm(N, 6, 90, 2, 9), w = fbm(N, 3, 3, 5, 17), sc = fbm(N, 3, 60, 1, 21), D0 = hex(dark), L0 = hex(light);
    return (i, u, v) => {
      const ring = .5 + .5 * Math.sin((v * 9 + a[i] * 3.2) * 6.283); let t = cl(ring * .45 + b[i] * .55);
      let c = m3(D0, L0, t), h = t * .4 + b[i] * .5, r = rough + (1 - t) * .12;
      if (sc[i] > .86) { c = mul(c, .72); h -= .3; }
      const ww = ss(.62, .72, w[i]) * wear; if (ww) { c = m3(c, [.27, .2, .14], ww); r += .25 * ww; h -= .5 * ww; }
      return [mul(c, .82 + .3 * w[i]), h, r];
    };
  }
});
D.wood_dark = wood(0x24130b, 0x4d2c18, .42, .5);
D.wood_mid = wood(0x4a2d18, 0x7d5230, .5, .3);
D.wood_light = wood(0x7a5c3c, 0xa98560, .6, .3);
D.wood_white = wood(0xa8a294, 0xc4bdac, .55, 1);
D.wood_green = wood(0x3c4a40, 0x55655a, .55, 1);
const planks = (rows, dark, light, rough, s) => ({
  s, n: 2, f: N => {
    const a = fbm(N, 3, 40, 4, 5 + rows), b = fbm(N, 8, 120, 2, 6), w = fbm(N, 4, 4, 5, 8), D0 = hex(dark), L0 = hex(light);
    return (i, u, v) => {
      const p = v * rows, k = p | 0, e = p - k, uo = frac(u + hash(k, 3)), j = frac(uo * 2), id = hash(k, uo * 2 | 0);
      const seam = Math.min(ss(0, .035, e), ss(0, .035, 1 - e), ss(0, .004, j), ss(0, .004, 1 - j));
      const t = cl(a[i] * .75 + b[i] * .25); let c = m3(D0, L0, t); c = mul(c, (.7 + .5 * id) * (.75 + .45 * w[i]) * mix(.22, 1, seam));
      return [c, seam * 1.2 + b[i] * .25 + w[i] * .3, rough + .25 * (1 - w[i]) + (1 - seam) * .3];
    };
  }
});
D.floor_planks = planks(8, 0x2b1a10, 0x5d3c24, .42, 1.6);
D.floor_old = planks(6, 0x3a3027, 0x6b5a48, .75, 1.5);
D.siding = planks(7, 0x4b4d4a, 0x74766f, .8, 1.6);
D.parquet = {
  s: 1.2, n: 1.6, f: N => {
    const a = fbm(N, 4, 48, 4, 31), a2 = fbm(N, 48, 4, 4, 32), w = fbm(N, 3, 3, 5, 33);
    return (i, u, v) => {
      const X = u * 4, Y = v * 4, bx = X | 0, by = Y | 0, hor = (bx + by) & 1, l = hor ? frac(Y) * 5 : frac(X) * 5, k = l | 0, e = l - k, o = hor ? frac(X) : frac(Y);
      const seam = Math.min(ss(0, .07, e), ss(0, .07, 1 - e), ss(0, .015, o), ss(0, .015, 1 - o)), t = hor ? a[i] : a2[i];
      let c = m3(hex(0x3b2212), hex(0x7c4f2b), t); c = mul(c, (.75 + .4 * hash(bx * 7 + by * 13, k)) * (.7 + .5 * w[i]) * mix(.3, 1, seam));
      return [c, seam + t * .2, .3 + .35 * (1 - w[i]) + (1 - seam) * .3];
    };
  }
};
const tiles = (nx, ny, colA, colB, grout, s, rough, brickOff = 0) => ({
  s, n: 2.4, f: N => {
    const w = fbm(N, 4, 4, 5, 41 + nx), g = fbm(N, 40, 40, 2, 42), A = hex(colA), B = hex(colB), G = hex(grout);
    return (i, u, v) => {
      const Y = v * ny, by = Y | 0, X = u * nx + (by & 1) * brickOff, bx = (X | 0) % nx, fx = frac(X), fy = frac(Y), eu = .02 * nx / 8 + .012, ev = .02 * ny / 8 + .012;
      const e = Math.min(ss(0, eu * 1.6, fx - eu), ss(0, eu * 1.6, 1 - fx - eu), ss(0, ev * 1.6, fy - ev), ss(0, ev * 1.6, 1 - fy - ev));
      const id = hash(bx + 3, by + 9); let c = (bx + by) & 1 ? A : B; c = mul(c, .84 + .2 * id - .28 * ss(.5, .85, w[i]));
      const crack = Math.abs(fx - .5 + (g[i] - .5) * .5 - (fy - .5) * (id - .3) * 2) < .012 && id > .86; if (crack) c = mul(c, .35);
      c = m3(mul(G, .5 + .6 * w[i]), c, e); return [c, e * 1.2 - (crack ? .4 : 0) + g[i] * .04, mix(.9, rough + .3 * w[i], e)];
    };
  }
});
D.tile_bath = tiles(8, 8, 0x8fa7a0, 0x9cb1a9, 0x4d4a42, 1.2, .14);
D.tile_check = tiles(6, 6, 0xb3a988, 0x2f4038, 0x2a2721, 1.8, .3);
D.tile_kitchen = tiles(8, 16, 0xb9b194, 0xc2ba9d, 0x5d584a, 1.6, .2, .5);
D.brick = tiles(5, 14, 0x5f3a2c, 0x6d4636, 0x57514a, 1.3, .85, .5);
D.stone = tiles(3, 3, 0x55544f, 0x605e57, 0x24231f, 1.9, .72);
D.shingle = tiles(8, 12, 0x24272a, 0x2f3235, 0x0d0e0f, 2, .8, .5);
D.concrete = {
  s: 2.2, n: 1.4, f: N => {
    const a = fbm(N, 4, 4, 6, 51, .6), b = fbm(N, 60, 60, 2, 52), w = fbm(N, 3, 2, 4, 53);
    return (i) => { const st = ss(.55, .7, w[i]); let c = m3(hex(0x4a4843), hex(0x6f6b62), a[i]); c = m3(c, hex(0x33352c), st * .6); const pit = b[i] > .83 ? .5 : 0; return [mul(c, 1 - pit * .4), a[i] * .8 + b[i] * .15 - pit, .85 - st * .45]; };
  }
};
D.plaster = {
  s: 2.6, n: 1.1, f: N => {
    const a = fbm(N, 6, 6, 6, 61, .6), w = fbm(N, 2, 3, 5, 62), cr = fbm(N, 5, 5, 6, 63, .56);
    return (i) => { const st = ss(.52, .72, w[i]), k = ss(.0045, .001, Math.abs(cr[i] - .5)) * ss(.5, .64, w[i]) * .7; let c = m3(hex(0x8f897b), hex(0xa7a08f), a[i]); c = m3(c, hex(0x5c4f38), st * .6); return [mul(c, 1 - k * .55), a[i] * .5 - k * .8, .9 - st * .15]; };
  }
};
// Tapeten: Damast und Streifen, mit Feuchtigkeitsflecken und Rissen
const damask = (bg, fg, seed) => ({
  s: 1.3, n: .45, f: N => {
    const w = fbm(N, 2, 2, 5, seed), t = fbm(N, 90, 90, 2, seed + 1), cr = fbm(N, 3, 4, 6, seed + 2, .56), A = hex(bg), B = hex(fg);
    return (i, u, v) => {
      const row = Math.floor(v * 4), U = frac(u * 4 + (row & 1) * .5) - .5, V = frac(v * 4) - .5, x = Math.abs(U), r = Math.hypot(x * 1.5, V), an = Math.atan2(V, x * 1.5);
      const petal = .27 + .1 * Math.cos(an * 5 + .4) + .04 * Math.cos(an * 11); let m = ss(.02, 0, Math.abs(r - petal) - .018) + ss(petal * .55, petal * .5, r) * (Math.sin(r * 60 + an * 3) > .1 ? 1 : 0);
      const og = Math.abs(x - .5 + .12 * Math.cos(V * 6.283)); m += ss(.03, .018, og); m = cl(m);
      const st = ss(.56, .74, w[i]), k = ss(.005, .0015, Math.abs(cr[i] - .47)) * ss(.5, .6, w[i]);
      let c = m3(A, B, m * .75); c = mul(c, .82 + .28 * t[i]); c = m3(c, [.2, .16, .09], st * .62); c = m3(c, [.42, .39, .33], k * .7);
      return [c, m * .35 + t[i] * .2 - k, .78 - m * .22 + st * .1];
    };
  }
});
const stripe = (bg, fg, n, seed) => ({
  s: 1.4, n: .8, f: N => {
    const w = fbm(N, 2, 2, 5, seed), t = fbm(N, 100, 30, 2, seed + 1), A = hex(bg), B = hex(fg);
    return (i, u) => { const p = frac(u * n), m = ss(.28, .3, p) * ss(.72, .7, p) + (ss(.12, .13, p) * ss(.17, .16, p)) + (ss(.83, .84, p) * ss(.88, .87, p)), st = ss(.55, .75, w[i]); let c = mul(m3(A, B, m), .8 + .3 * t[i]); return [m3(c, [.19, .15, .09], st * .6), m * .2 + t[i] * .2, .8]; };
  }
});
D.paper_green = damask(0x2f3f35, 0x5e6a4c, 71);
D.paper_red = damask(0x4b1f1e, 0x7d4433, 74);
D.paper_blue = damask(0x28374a, 0x4f6172, 77);
D.paper_ochre = damask(0x6d5a35, 0x8e7a4e, 80);
D.paper_rose = stripe(0x7d5e58, 0x95796d, 6, 83);
D.paper_mint = stripe(0x566a62, 0x72857a, 8, 85);
D.paper_kid = {
  s: 1.6, n: .6, f: N => {
    const w = fbm(N, 2, 2, 5, 87), t = fbm(N, 90, 90, 2, 88);
    return (i, u, v) => { const X = u * 5, Y = v * 5, k = hash(X | 0, Y | 0), a = frac(X) - .5, b = frac(Y) - .5, r = Math.hypot(a, b), an = Math.atan2(b, a); const star = k > .5 ? ss(.02, 0, r - .13 - .055 * Math.cos(an * 5 + k * 9)) : ss(.02, 0, r - .15) * ss(0, .02, Math.hypot(a - .07, b + .03) - .13); const st = ss(.52, .74, w[i]); let c = m3(hex(0x3d5568), hex(0xb59a5e), star * .8); return [m3(mul(c, .82 + .28 * t[i]), [.18, .15, .1], st * .6), star * .2 + t[i] * .2, .8]; };
  }
};
const carpet = (bg, fg, ac, seed) => ({
  s: 1.5, n: 1.3, f: N => {
    const t = fbm(N, 128, 128, 1, seed), w = fbm(N, 3, 3, 5, seed + 1), A = hex(bg), B = hex(fg), C = hex(ac);
    return (i, u, v) => { const X = Math.abs(frac(u * 3) - .5), Y = Math.abs(frac(v * 3) - .5), d = X + Y, m = ss(.03, .02, Math.abs(d - .42)) + ss(.03, .02, Math.abs(d - .25)), z = d < .12 ? 1 : 0; let c = m3(A, B, cl(m)); if (z) c = C; return [mul(c, (.6 + .6 * t[i]) * (.65 + .55 * w[i])), t[i], .97]; };
  }
});
D.carpet_red = carpet(0x4a1a18, 0x8a6a3c, 0x1f2c33, 91);
D.carpet_blue = carpet(0x24303d, 0x7a7560, 0x5b2a22, 93);
const fabric = (col, seed, n = 60) => ({
  s: .5, n: 1.4, f: N => { const w = fbm(N, 3, 3, 4, seed), C = hex(col), t = fbm(N, 100, 100, 1, seed + 1); return (i, u, v) => { const h = .5 + .25 * Math.sin(u * n * 6.283) * (Math.sin(v * n * 3.1415) > 0 ? 1 : -1) + .25 * Math.sin(v * n * 6.283); return [mul(C, (.6 + .35 * h + .2 * t[i]) * (.75 + .4 * w[i])), h, .95]; }; }
});
D.fabric = fabric(0xb0aaa0, 101);
D.linen = fabric(0xb5ab98, 103, 90);
D.leather = { s: .6, n: 1.6, f: N => { const a = fbm(N, 40, 40, 3, 105), w = fbm(N, 4, 4, 4, 106); return (i) => { const h = 1 - Math.abs(a[i] - .5) * 3; return [mul(hex(0x9a8878), .55 + .3 * h + .3 * w[i]), h, .38 + .3 * w[i]]; }; } };
D.metal = { s: .8, n: .5, f: N => { const a = fbm(N, 2, 120, 2, 111), w = fbm(N, 4, 4, 5, 112); return (i) => [mul(hex(0xa3a39f), .7 + .25 * a[i] + .15 * w[i]), a[i] * .3, .28 + .3 * w[i] + .12 * a[i]]; } };
D.rust = { s: .9, n: 1.5, f: N => { const a = fbm(N, 5, 5, 6, 115, .6), b = fbm(N, 40, 40, 2, 116); return (i) => { const r = ss(.42, .6, a[i]); return [m3(hex(0x494b49), m3(hex(0x5b2c14), hex(0x8a4a1f), b[i]), r), r * .4 + b[i] * .4 * r, mix(.42, .92, r)]; }; } };
D.brass = { s: .6, n: .4, f: N => { const w = fbm(N, 5, 5, 5, 118); return (i) => [m3(hex(0x5a431c), hex(0xb08a45), ss(.3, .65, w[i])), w[i] * .3, .25 + .4 * (1 - w[i])]; } };
D.porcelain = { s: 1, n: .3, f: N => { const w = fbm(N, 3, 3, 5, 121); return (i) => [m3(hex(0xbab5a4), hex(0x7d6c4c), ss(.6, .85, w[i]) * .6), 0, .1 + .25 * w[i]]; } };
D.paper = { s: .7, n: .5, f: N => { const w = fbm(N, 3, 3, 5, 124), t = fbm(N, 60, 60, 2, 125); return (i) => [mul(m3(hex(0xc7bb9c), hex(0x9a8559), ss(.5, .8, w[i])), .85 + .2 * t[i]), t[i] * .3, .92]; } };
D.plain = { s: 1, n: .4, f: N => { const w = fbm(N, 4, 4, 5, 127); return (i) => [mul([.8, .8, .8], .75 + .35 * w[i]), w[i] * .4, .45 + .3 * w[i]]; } };
D.leaf = { s: .3, n: .8, f: N => { const w = fbm(N, 4, 4, 4, 131); return (i, u, v) => { const k = ss(.03, .01, Math.abs(frac(u * 2) - .5)); return [mul(m3(hex(0x24331d), hex(0x4a5a30), w[i]), 1 + k * .3), k, .5]; }; } };
D.ground = { s: 2.6, n: 2, f: N => { const a = fbm(N, 6, 6, 6, 135, .65), b = fbm(N, 50, 50, 2, 136), w = fbm(N, 2, 2, 4, 137); return (i) => { const wet = ss(.5, .65, w[i]); return [mul(m3(m3(hex(0x1d1a14), hex(0x35301f), a[i]), hex(0x2a3218), b[i] * .7 * (1 - wet)), 1 - wet * .3), a[i] + b[i] * .5, .9 - wet * .72]; }; } };
D.skin = { s: 1, n: 1.7, f: N => { const a = fbm(N, 8, 5, 5, 141, .6), b = fbm(N, 50, 50, 2, 142), v0 = fbm(N, 5, 4, 3, 143); return (i) => { const ve = ss(.02, .004, Math.abs(v0[i] - .5)); let c = m3(hex(0x9b9689), hex(0x4f4a40), ss(.3, .7, a[i])); c = m3(c, hex(0x3b3a45), ve * .6); return [c, a[i] * .6 + b[i] * .3 + ve * .4, .42 + .3 * b[i]]; }; } };
D.coat = { s: .9, n: 2, f: N => { const a = fbm(N, 10, 2, 4, 145), t = fbm(N, 110, 110, 1, 146), w = fbm(N, 4, 4, 5, 147); return (i) => [mul(m3(hex(0x0f0f12), hex(0x24221f), w[i]), .6 + .7 * t[i]), a[i] * .9 + t[i] * .4, .93 - .25 * ss(.55, .75, w[i])]; } };

export const TEX = {};
export const SCALE = {};
export async function generateTextures(size, onProgress) {
  const names = Object.keys(D);
  for (let k = 0; k < names.length; k++) {
    const nm = names[k], d = D[nm], N = size, f = d.f(N), col = new Uint8Array(N * N * 4), H = new Float32Array(N * N);
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
      const [c, h, r] = f(i, x / N, y / N); H[i] = h;
      col[i * 4] = cl(c[0]) * 255; col[i * 4 + 1] = cl(c[1]) * 255; col[i * 4 + 2] = cl(c[2]) * 255; col[i * 4 + 3] = cl(r, .05) * 255;
    }
    const nor = new Uint8Array(N * N * 4), st = d.n * N / 256;
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
      const dx = (H[y * N + (x + 1) % N] - H[y * N + (x + N - 1) % N]) * st, dy = (H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x]) * st, l = 1 / Math.hypot(dx, dy, 1);
      nor[i * 4] = (-dx * l * .5 + .5) * 255; nor[i * 4 + 1] = (-dy * l * .5 + .5) * 255; nor[i * 4 + 2] = (l * .5 + .5) * 255; nor[i * 4 + 3] = 255;
    }
    const mk = (data, srgb, old) => {
      if (old) old.dispose();
      const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
    };
    const o = TEX[nm]; TEX[nm] = { map: mk(col, true, o?.map), normal: mk(nor, false, o?.normal) }; SCALE[nm] = d.s;
    onProgress?.((k + 1) / names.length); await new Promise(r => setTimeout(r));
  }
}
