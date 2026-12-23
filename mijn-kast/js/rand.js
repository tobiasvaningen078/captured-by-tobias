/* Zoekt na zelf knippen de echte rand van de stof. Hoort bij knip-worker.js.
   1. Leer welke kleuren bij de stof horen en welke bij de ondergrond (ook licht en schaduw).
   2. Trek de gladste rand die daarbij past en die langs echte overgangen in de foto loopt. */
/* exported netteRand, netteAuto */

const LIN = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92; });
function naarLab(px, n) {
  const uit = new Float32Array(n * 3), f = v => v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
  for (let i = 0; i < n; i++) {
    const r = LIN[px[i * 4]], g = LIN[px[i * 4 + 1]], b = LIN[px[i * 4 + 2]];
    const x = f((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047), y = f(r * 0.2126 + g * 0.7152 + b * 0.0722), z = f((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
    uit[i * 3] = 116 * y - 16; uit[i * 3 + 1] = 500 * (x - y); uit[i * 3 + 2] = 200 * (y - z);
  }
  return uit;
}

// Gemiddelde over een vierkant met straal r, in vaste tijd per pixel.
function vakGem(bron, b, h, r) {
  const t = new Float32Array(b * h), uit = new Float32Array(b * h);
  for (let y = 0; y < h; y++) {
    let som = 0, n = 0; const o = y * b;
    for (let x = -r; x < b; x++) {
      if (x + r < b) { som += bron[o + x + r]; n++; }
      if (x - r - 1 >= 0) { som -= bron[o + x - r - 1]; n--; }
      if (x >= 0) t[o + x] = som / n;
    }
  }
  for (let x = 0; x < b; x++) {
    let som = 0, n = 0;
    for (let y = -r; y < h; y++) {
      if (y + r < h) { som += t[(y + r) * b + x]; n++; }
      if (y - r - 1 >= 0) { som -= t[(y - r - 1) * b + x]; n--; }
      if (y >= 0) uit[y * b + x] = som / n;
    }
  }
  return uit;
}

// Halveert een vlak met k waarden per pixel.
function half(bron, b, h, k) {
  const B = b >> 1, H = h >> 1, uit = new Float32Array(B * H * k);
  for (let y = 0; y < H; y++) for (let x = 0; x < B; x++) for (let c = 0; c < k; c++) {
    const i = (y * 2 * b + x * 2) * k + c;
    uit[(y * B + x) * k + c] = (bron[i] + bron[i + k] + bron[i + b * k] + bron[i + b * k + k]) / 4;
  }
  return uit;
}

// Kleurmodel: een paar wolken in de kleurruimte, elk met eigen vorm. Grijze stof met diepe plooien
// wordt zo een langgerekte wolk (veel licht en donker, geen kleur), donkergroen tapijt een andere.
function kleurModel(lab, wie, K) {
  const stap = Math.max(1, Math.floor(wie.length / 5000)), p = [];
  for (let i = 0; i < wie.length; i += stap) p.push(wie[i] * 3);
  if (p.length < 60) return null;
  p.sort((i, j) => lab[i] - lab[j]);
  let c = Array.from({ length: K }, (_, k) => { const i = p[Math.floor((k + 0.5) / K * p.length)]; return [lab[i], lab[i + 1], lab[i + 2]]; });
  const bij = new Uint8Array(p.length);
  for (let ronde = 0; ronde < 9; ronde++) {
    const s = c.map(() => [0, 0, 0, 0]);
    p.forEach((i, j) => {
      let best = Infinity;
      for (let k = 0; k < K; k++) { const d = ((lab[i] - c[k][0]) * 0.5) ** 2 + (lab[i + 1] - c[k][1]) ** 2 + (lab[i + 2] - c[k][2]) ** 2; if (d < best) { best = d; bij[j] = k; } }
      const q = s[bij[j]]; q[0] += lab[i]; q[1] += lab[i + 1]; q[2] += lab[i + 2]; q[3]++;
    });
    c = c.map((q, k) => s[k][3] ? [s[k][0] / s[k][3], s[k][1] / s[k][3], s[k][2] / s[k][3]] : q);
  }
  const wolken = [];
  for (let k = 0; k < K; k++) {
    let n = 0, a = 0, d = 0, f = 0, ab = 0, ac = 0, bc = 0;
    p.forEach((i, j) => { if (bij[j] !== k) return; const x = lab[i] - c[k][0], y = lab[i + 1] - c[k][1], z = lab[i + 2] - c[k][2]; n++; a += x * x; d += y * y; f += z * z; ab += x * y; ac += x * z; bc += y * z; });
    if (n < 12) continue;
    a = a / n + 9; d = d / n + 1.5; f = f / n + 1.5; ab /= n; ac /= n; bc /= n;
    const A = d * f - bc * bc, B = ac * bc - ab * f, C = ab * bc - ac * d, det = a * A + ab * B + ac * C;
    wolken.push([...c[k], A / det, (a * f - ac * ac) / det, (a * d - ab * ab) / det, 2 * B / det, 2 * C / det, 2 * (ab * ac - a * bc) / det, Math.log(n / p.length) - 0.5 * Math.log(det)]);
  }
  return i => {
    let best = -1e9;
    for (const w of wolken) {
      const x = lab[i] - w[0], y = lab[i + 1] - w[1], z = lab[i + 2] - w[2];
      const v = w[9] - 0.5 * (w[3] * x * x + w[4] * y * y + w[5] * z * z + w[6] * x * y + w[7] * x * z + w[8] * y * z);
      if (v > best) best = v;
    }
    return best;
  };
}

/* a: masker 0..1, zone: waar gezocht mag worden, r: hoe ver de getekende lijn ernaast mag zitten,
   trouw: hoe zwaar de getekende lijn telt. Geeft een glad masker 0..1. */
function trekRand(a, zone, lab, b, h, r, trouw, rondes) {
  const n = b * h, midden = vakGem(vakGem(a, b, h, r >> 1), b, h, r - (r >> 1)), u = new Float32Array(n), F = [], B = [], band = [];
  const breed = vakGem(a, b, h, r * 5);
  const status = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const m = midden[i];
    if (m > 0.995) { F.push(i); u[i] = 1; } else if (m < 0.005) { if (breed[i] > 0) B.push(i); u[i] = 0; }
    else { u[i] = a[i]; if (zone[i] > 0) { status[i] = 1; band.push(i); } }
  }
  if (!band.length) return a;
  const pf = kleurModel(lab, F, 5), pb = kleurModel(lab, B, 5);
  // Hoe sterk is een gewone overgang in deze foto? Alles wat veel sterker is, is een echte rand.
  let som = 0;
  for (const i of band) if ((i + 1) % b && i + b < n) som += verschil(lab, i, i + 1) + verschil(lab, i, i + b);
  const beta = 1 / (2 * Math.max(4, som / band.length / 2));
  const gx = new Float32Array(n), gy = new Float32Array(n), px = new Float32Array(n), py = new Float32Array(n), k = new Float32Array(n), v = u.slice();
  const MU = 0.12; // hoe zwaar kleur weegt tegenover een korte, gladde rand
  for (const i of band) {
    let bewijs = 0;
    if (pf && pb) bewijs = Math.max(-6, Math.min(6, pf(i * 3) - pb(i * 3)));
    k[i] = MU * (bewijs + trouw * (midden[i] - 0.5) * 2);
  }
  // Ook de buren links en boven doen mee, want daar raakt de rand het zekere deel.
  const doe = new Set(band); for (const i of band) { if (i % b) doe.add(i - 1); if (i >= b) doe.add(i - b); }
  const lijst = Int32Array.from(doe).sort();
  for (const i of lijst) {
    if ((i + 1) % b) gx[i] = (0.06 + 0.94 * Math.exp(-beta * verschil(lab, i, i + 1)));
    if (i + b < n) gy[i] = (0.06 + 0.94 * Math.exp(-beta * verschil(lab, i, i + b)));
  }
  const vast = Int32Array.from(band), T = 0.35;
  for (let ronde = 0; ronde < rondes; ronde++) {
    for (let q = 0; q < lijst.length; q++) {
      const i = lijst[q];
      let x = gx[i] ? px[i] + T * (v[i + 1] - v[i]) : 0, y = gy[i] ? py[i] + T * (v[i + b] - v[i]) : 0;
      const gg = Math.min(gx[i] || gy[i], gy[i] || gx[i]), l = Math.hypot(x, y);
      if (l > gg) { x *= gg / l; y *= gg / l; }
      px[i] = x; py[i] = y;
    }
    for (let q = 0; q < vast.length; q++) {
      const i = vast[q], oud = u[i];
      const div = px[i] - (i % b ? px[i - 1] : 0) + py[i] - (i >= b ? py[i - b] : 0);
      let w = oud + T * (div + k[i]); w = w < 0 ? 0 : w > 1 ? 1 : w;
      u[i] = w; v[i] = 2 * w - oud;
    }
  }
  return u;
}
const verschil = (lab, i, j) => ((lab[i * 3] - lab[j * 3]) * 0.8) ** 2 + ((lab[i * 3 + 1] - lab[j * 3 + 1]) * 1.6) ** 2 + ((lab[i * 3 + 2] - lab[j * 3 + 2]) * 1.6) ** 2;

function groter(u, b, h, B, H) {
  const uit = new Float32Array(B * H);
  for (let y = 0; y < H; y++) {
    const fy = Math.min(h - 1, Math.max(0, (y + 0.5) / 2 - 0.5)), ya = fy | 0, yb = Math.min(h - 1, ya + 1), ty = fy - ya;
    for (let x = 0; x < B; x++) {
      const fx = Math.min(b - 1, Math.max(0, (x + 0.5) / 2 - 0.5)), xa = fx | 0, xb = Math.min(b - 1, xa + 1), tx = fx - xa;
      uit[y * B + x] = (u[ya * b + xa] * (1 - tx) + u[ya * b + xb] * tx) * (1 - ty) + (u[yb * b + xa] * (1 - tx) + u[yb * b + xb] * tx) * ty;
    }
  }
  return uit;
}

// Eén keer zoeken: eerst op halve grootte de rand vinden, daarna op ware grootte precies maken.
function zoek(a, mag, lab, b, h, r, trouw, keer) {
  const n = b * h, B = b >> 1, H = h >> 1, L = half(lab, b, h, 3), M = half(mag, b, h, 1);
  let k = half(a, b, h, 1);
  // Elke volgende ronde begint bij het vorige antwoord. Zo komen ook grotere missers goed.
  for (let i = 0; i < keer; i++) k = trekRand(k, M, L, B, H, Math.max(3, r >> 1), i ? trouw * 0.4 : trouw, i ? 120 : 200);
  const grof = groter(k, B, H, b, h);
  for (let i = 0; i < n; i++) grof[i] = mag[i] > 0 ? (grof[i] > 0.5 ? 1 : 0) : a[i];
  const fijn = trekRand(grof, mag, lab, b, h, 4, 1, 60), hard = new Float32Array(n);
  for (let i = 0; i < n; i++) hard[i] = mag[i] > 0 ? (fijn[i] > 0.5 ? 1 : 0) : a[i];
  const zacht = vakGem(vakGem(hard, b, h, 1), b, h, 1), uit = a.slice();
  // Iets naar binnen, zodat er geen randje ondergrond meekomt.
  for (let i = 0; i < n; i++) if (mag[i] > 0) uit[i] = Math.min(1, Math.max(0, (zacht[i] - 0.35) / 0.55));
  return uit;
}

// zone: 0 = niet aangeraakt, 1 = omlijnd (grof), 2 = geveegd (preciezer)
function netteRand(a, zone, px, b, h) {
  const maat = Math.max(b, h), n = b * h;
  let uit = a, lab = null;
  for (const [soort, deel, trouw, keer] of [[1, 0.04, 1.5, 2], [2, 0.012, 4, 1]]) {
    if (!zone.includes(soort)) continue;
    lab ||= naarLab(px, n);
    const r = Math.max(4, Math.round(maat * deel)), waar = new Float32Array(n);
    for (let i = 0; i < n; i++) waar[i] = zone[i] === soort ? 1 : 0;
    uit = zoek(uit, vakGem(waar, b, h, (soort === 1 ? 2 : 1) * r + 2), lab, b, h, r, trouw, keer);
  }
  return uit;
}

// Na het automatisch uitknippen: overal langs de rand, met het model als leidraad.
function netteAuto(a, px, b, h, deel = 0.01, trouw = 3) {
  const n = b * h;
  return zoek(a, new Float32Array(n).fill(1), naarLab(px, n), b, h, Math.max(4, Math.round(Math.max(b, h) * deel)), trouw, 1);
}
