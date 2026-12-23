/* Knipt een kledingstuk uit, op het toestel zelf. Draait apart van het scherm,
   zodat de app blijft reageren en het geheugen daarna helemaal vrijkomt. */
/* global ort */

const N = 320;
let sessie;
function laad() {
  if (!sessie) sessie = (async () => {
    if (!self.ort) {
      try { importScripts('../vendor/ort.wasm.min.js'); } catch { throw new Error('NET'); }
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.wasmPaths = new URL('../vendor/', self.location.href).href;
    }
    const r = await fetch('../vendor/u2netp.onnx').catch(() => null);
    if (!r || !r.ok) throw new Error('NET');
    return ort.InferenceSession.create(await r.arrayBuffer(), { executionProviders: ['wasm'], enableCpuMemArena: false, enableMemPattern: false });
  })().catch(e => { sessie = null; throw e; });
  return sessie;
}

self.onmessage = async e => {
  const { nr, doel, px, a, zone, b, h, kleuren } = e.data;
  try {
    const beeld = new Uint8ClampedArray(px);
    // Bij 'afwerken' heb je zelf geknipt: dan is het model niet nodig.
    const m = doel === 'afwerken' ? { a: netteRand(Float32Array.from(new Uint8ClampedArray(a), v => v / 255), new Uint8Array(zone), beeld, b, h) } : await masker(await laad(), beeld, b, h);
    const uit = m.mislukt ? m : doel === 'masker' ? { a: Uint8ClampedArray.from(m.a, v => v * 255).buffer } : afwerken(beeld, m.a, b, h, kleuren);
    if (doel === 'afwerken' && !uit.mislukt) uit.a = Uint8ClampedArray.from(m.a, v => v * 255).buffer;
    self.postMessage({ nr, ...uit }, [uit.px, uit.a].filter(Boolean));
  } catch (err) {
    self.postMessage({ nr, fout: String(err && err.message || err) });
  }
};

async function masker(s, px, b, h) {
  // 1. Verkleinen naar 320 x 320 (gemiddelde per vak) en het model laten kijken.
  const klein = vak(px, b, h);
  let max = 1;
  for (let i = 0; i < klein.length; i++) if (klein[i] > max) max = klein[i];
  const inv = new Float32Array(3 * N * N), gem = [0.485, 0.456, 0.406], sd = [0.229, 0.224, 0.225];
  for (let i = 0; i < N * N; i++) for (let c = 0; c < 3; c++) inv[c * N * N + i] = (klein[i * 3 + c] / max - gem[c]) / sd[c];
  const t = new ort.Tensor('float32', inv, [1, 3, N, N]);
  const res = await s.run({ [s.inputNames[0]]: t }, [s.outputNames[0]]);
  const ruw = Float32Array.from(res[s.outputNames[0]].data);
  let lo = Infinity, hi = -Infinity;
  for (const v of ruw) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (!(hi > 0.3)) return { mislukt: 'niets gevonden' };
  for (let i = 0; i < ruw.length; i++) ruw[i] = (ruw[i] - lo) / (hi - lo);

  // 2. Losse vlekjes weg: alleen stukken van minstens 12% van het grootste stuk blijven (twee schoenen dus ook).
  opschonen(ruw);
  let binnen = 0, twijfel = 0;
  for (const v of ruw) { if (v > 0.5) binnen++; if (v > 0.2 && v < 0.8) twijfel++; }
  const deel = binnen / (N * N);
  if (deel < 0.015) return { mislukt: 'te weinig gevonden' };
  if (deel > 0.96) return { mislukt: 'geen achtergrond gevonden' };
  if (twijfel / binnen > 0.6) return { mislukt: 'te onzeker' };

  // 3. Rand verfijnen met de echte foto, zodat mouwen en veters scherp blijven.
  return { a: verfijn(ruw, px, b, h) };
}

function afwerken(px, a, b, h, palet) {
  // 4. Belichting: is de hele foto te donker, dan alles evenveel lichter. Rood, groen en blauw
  //    krijgen dezelfde factor, daardoor verandert de kleur zelf niet.
  const hist = new Uint32Array(256);
  for (let i = 0; i < px.length; i += 16) hist[Math.max(px[i], px[i + 1], px[i + 2])]++;
  let nog = px.length / 16 * 0.02, p98 = 255;
  while (p98 > 0 && (nog -= hist[p98]) > 0) p98--;
  const winst = Math.min(1.25, Math.max(1, 238 / Math.max(p98, 1)));

  // 5. Bijsnijden met een kleine rand.
  let x0 = b, x1 = -1, y0 = h, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) if (a[y * b + x] > 0.35) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 - x0 < 20 || y1 - y0 < 20) return { mislukt: 'te klein' };
  x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(b - 1, x1 + 2); y1 = Math.min(h - 1, y1 + 2);
  const bb = x1 - x0 + 1, hh = y1 - y0 + 1, uit = new Uint8ClampedArray(bb * hh * 4);
  for (let y = 0; y < hh; y++) for (let x = 0; x < bb; x++) {
    const i = (y + y0) * b + x + x0, o = (y * bb + x) * 4;
    uit[o] = px[i * 4] * winst; uit[o + 1] = px[i * 4 + 1] * winst; uit[o + 2] = px[i * 4 + 2] * winst;
    uit[o + 3] = a[i] * 255;
  }
  randkleur(uit, bb, hh);
  return { px: uit.buffer, b: bb, h: hh, kleuren: hoofdkleuren(uit, palet) };
}

function vak(px, b, h) {
  const uit = new Float32Array(N * N * 3);
  for (let y = 0; y < N; y++) {
    const ya = Math.floor(y * h / N), yb = Math.max(ya + 1, Math.floor((y + 1) * h / N));
    for (let x = 0; x < N; x++) {
      const xa = Math.floor(x * b / N), xb = Math.max(xa + 1, Math.floor((x + 1) * b / N));
      let r = 0, g = 0, bl = 0, n = 0;
      for (let j = ya; j < yb && j < h; j++) for (let i = xa; i < xb && i < b; i++) {
        const k = (j * b + i) * 4; r += px[k]; g += px[k + 1]; bl += px[k + 2]; n++;
      }
      const o = (y * N + x) * 3; n = n || 1;
      uit[o] = r / n; uit[o + 1] = g / n; uit[o + 2] = bl / n;
    }
  }
  return uit;
}

function opschonen(m) {
  const lab = new Int32Array(N * N), grootte = [0], stapel = new Int32Array(N * N);
  for (let i = 0; i < m.length; i++) {
    if (m[i] < 0.4 || lab[i]) continue;
    const l = grootte.length; let n = 0, top = 0;
    stapel[top++] = i; lab[i] = l;
    while (top) {
      const p = stapel[--top]; n++;
      const x = p % N;
      const buur = q => { if (m[q] >= 0.4 && !lab[q]) { lab[q] = l; stapel[top++] = q; } };
      if (x > 0) buur(p - 1);
      if (x < N - 1) buur(p + 1);
      if (p >= N) buur(p - N);
      if (p < N * N - N) buur(p + N);
    }
    grootte.push(n);
  }
  const grens = Math.max(...grootte) * 0.12;
  // Ook de zachte rand rond een verwijderd vlekje moet weg: houd alleen wat dicht bij een blijvend stuk ligt.
  const houd = new Float32Array(N * N);
  for (let i = 0; i < m.length; i++) houd[i] = lab[i] && grootte[lab[i]] >= grens ? 1 : 0;
  const dichtbij = vaag(houd, N, N, 4);
  for (let i = 0; i < m.length; i++) if (!houd[i] && (lab[i] || dichtbij[i] < 0.01)) m[i] = 0;
}

// Gemiddelde over een vierkant met straal r, in vaste tijd per pixel.
function vaag(bron, b, h, r) {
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

function verfijn(m, px, b, h) {
  const p = new Float32Array(b * h), g = new Float32Array(b * h);
  for (let y = 0; y < h; y++) {
    const fy = Math.min(N - 1, Math.max(0, (y + 0.5) * N / h - 0.5)), ya = Math.floor(fy), yb = Math.min(N - 1, ya + 1), ty = fy - ya;
    for (let x = 0; x < b; x++) {
      const fx = Math.min(N - 1, Math.max(0, (x + 0.5) * N / b - 0.5)), xa = Math.floor(fx), xb = Math.min(N - 1, xa + 1), tx = fx - xa;
      const i = y * b + x;
      p[i] = (m[ya * N + xa] * (1 - tx) + m[ya * N + xb] * tx) * (1 - ty) + (m[yb * N + xa] * (1 - tx) + m[yb * N + xb] * tx) * ty;
      g[i] = (px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114) / 255;
    }
  }
  const r = Math.max(3, Math.round(Math.max(b, h) / 160)), eps = 0.0008, n = b * h;
  const pg = new Float32Array(n), gg = new Float32Array(n);
  for (let i = 0; i < n; i++) { pg[i] = p[i] * g[i]; gg[i] = g[i] * g[i]; }
  const mg = vaag(g, b, h, r), mp = vaag(p, b, h, r), mpg = vaag(pg, b, h, r), mgg = vaag(gg, b, h, r);
  for (let i = 0; i < n; i++) { const k = (mpg[i] - mg[i] * mp[i]) / (mgg[i] - mg[i] * mg[i] + eps); pg[i] = k; gg[i] = mp[i] - k * mg[i]; }
  const ma = vaag(pg, b, h, r), mb = vaag(gg, b, h, r), uit = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    // Ver binnen en ver buiten telt het model; alleen langs de rand telt de foto mee.
    let v = ma[i] * g[i] + mb[i];
    if (mp[i] > 0.97) v = 1; else if (mp[i] < 0.03) v = 0;
    v = (v - 0.42) / 0.36; // steiler en iets naar binnen, dat haalt het randje achtergrond weg
    uit[i] = v < 0 ? 0 : v > 1 ? 1 : v;
  }
  return uit;
}

// ---------- rand netter maken na zelf knippen ----------
// zone: 0 = niet aangeraakt, 1 = omlijnd, 2 = geveegd. Omlijnen is grof, dus daar zoekt hij verder
// naar de echte rand. Bij vegen blijft hij dicht bij wat jij deed.
function netteRand(a, zone, px, b, h) {
  const maat = Math.max(b, h);
  const lijn = zone.includes(1), veeg = zone.includes(2);
  let uit = a;
  if (lijn) uit = zoekRand(uit, zone, 1, px, b, h, Math.max(6, Math.round(maat * 0.018)));
  if (veeg) uit = zoekRand(uit, zone, 2, px, b, h, Math.max(3, Math.round(maat * 0.006)));
  return uit;
}

function zoekRand(a, zone, soort, px, b, h, r) {
  const n = b * h, bij = new Float32Array(n);
  for (let i = 0; i < n; i++) bij[i] = zone[i] === soort ? 1 : 0;
  const dichtbij = vaag(bij, b, h, r + 2), midden = vaag(a, b, h, r);
  // Wat zeker stof en zeker achtergrond is, verder dan r van de lijn. Daartussen moet hij kiezen.
  const F = new Float32Array(n), G = new Float32Array(n);
  for (let i = 0; i < n; i++) { if (midden[i] > 0.995) F[i] = 1; else if (midden[i] < 0.005) G[i] = 1; }
  const R = r * 3, model = w => { // plaatselijke gemiddelde kleur en spreiding
    const m = vaag(w, b, h, R), t = new Float32Array(n), kw = new Float32Array(n), gem = [];
    for (let c = 0; c < 3; c++) {
      for (let i = 0; i < n; i++) { const v = px[i * 4 + c] / 255 * w[i]; t[i] = v; kw[i] += v * px[i * 4 + c] / 255; }
      gem.push(vaag(t, b, h, R));
    }
    const v = vaag(kw, b, h, R);
    for (let i = 0; i < n; i++) if (m[i] > 1e-3) {
      let s = v[i] / m[i];
      for (const g of gem) { g[i] /= m[i]; s -= g[i] * g[i]; }
      v[i] = Math.max(0, s / 3);
    }
    return { m, gem, v };
  };
  const f = model(F), g = model(G), kans = a.slice(), S = 0.0012;
  const doet = i => dichtbij[i] > 0 && !F[i] && !G[i];
  for (let i = 0; i < n; i++) {
    if (!doet(i)) continue;
    const vooraf = (midden[i] - 0.5) * 5; // jouw lijn telt altijd mee
    let bewijs = 0;
    if (f.m[i] > 0.01 && g.m[i] > 0.01) {
      let df = 0, dg = 0, d = 0;
      for (let c = 0; c < 3; c++) {
        const v = px[i * 4 + c] / 255;
        df += (v - f.gem[c][i]) ** 2; dg += (v - g.gem[c][i]) ** 2; d += (f.gem[c][i] - g.gem[c][i]) ** 2;
      }
      const vf = f.v[i] + S, vg = g.v[i] + S;
      const ll = (dg / vg - df / vf) / 2 + 1.5 * Math.log(vg / vf);
      // Lijken stof en achtergrond op elkaar, dan zegt de kleur niets en blijft jouw lijn staan.
      const verschil = Math.min(1, d / (vf + vg) / 3);
      bewijs = verschil * Math.max(-6, Math.min(6, ll));
    }
    kans[i] = 1 / (1 + Math.exp(-(vooraf + bewijs)));
  }
  // Losse puntjes en kartels eruit: eerst buren laten meebeslissen, daarna een zachte, gladde rand.
  const k = Math.max(2, Math.round(r / 4));
  let glad = vaag(vaag(kans, b, h, k), b, h, k);
  const hard = new Float32Array(n);
  for (let i = 0; i < n; i++) hard[i] = doet(i) ? (glad[i] > 0.5 ? 1 : 0) : a[i];
  glad = vaag(vaag(hard, b, h, 1), b, h, 1);
  const uit = a.slice();
  for (let i = 0; i < n; i++) if (doet(i)) uit[i] = Math.min(1, Math.max(0, (glad[i] - 0.3) / 0.6));
  return uit;
}

// Half doorzichtige randpixels krijgen de kleur van de stof ernaast, zodat er geen gekleurd randje overblijft.
function randkleur(px, b, h) {
  const kopie = px.slice(), R = 3;
  for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) {
    const i = (y * b + x) * 4, a = kopie[i + 3];
    if (a === 0 || a > 250) continue;
    let r = 0, g = 0, bl = 0, n = 0;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= b || yy >= h) continue;
      const k = (yy * b + xx) * 4;
      if (kopie[k + 3] > 250) { r += kopie[k]; g += kopie[k + 1]; bl += kopie[k + 2]; n++; }
    }
    if (n) { px[i] = r / n; px[i + 1] = g / n; px[i + 2] = bl / n; }
  }
}

function lab(r, g, b) {
  const l = v => { v /= 255; return v > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92; };
  r = l(r); g = l(g); b = l(b);
  const f = v => v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
  const x = f((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047), y = f(r * 0.2126 + g * 0.7152 + b * 0.0722), z = f((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

// Zoekt de overheersende kleuren en geeft de dichtstbijzijnde kleurnamen terug.
function hoofdkleuren(px, palet) {
  const punten = [], stap = Math.max(1, Math.floor(px.length / 4 / 6000));
  for (let i = 0; i < px.length; i += 4 * stap) if (px[i + 3] > 250) punten.push(lab(px[i], px[i + 1], px[i + 2]));
  if (punten.length < 20) return [];
  punten.sort((p, q) => p[0] - q[0]);
  const K = 4; let c = Array.from({ length: K }, (_, k) => [...punten[Math.floor((k + 0.5) / K * punten.length)]]), n;
  const afstand = (p, q) => ((p[0] - q[0]) * 0.7) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
  for (let ronde = 0; ronde < 10; ronde++) {
    const som = c.map(() => [0, 0, 0]); n = c.map(() => 0);
    for (const p of punten) {
      let k = 0, best = Infinity;
      c.forEach((q, i) => { const d = afstand(p, q); if (d < best) { best = d; k = i; } });
      n[k]++; for (let j = 0; j < 3; j++) som[k][j] += p[j];
    }
    c = c.map((q, i) => n[i] ? som[i].map(v => v / n[i]) : q);
  }
  // Schaduw en plooien horen bij dezelfde stof: groepen die op elkaar lijken samenvoegen.
  let groepen = c.map((q, i) => ({ q, n: n[i] })).filter(g => g.n);
  for (let samen = true; samen;) {
    samen = false;
    buiten: for (let i = 0; i < groepen.length; i++) for (let j = i + 1; j < groepen.length; j++) {
      const p = groepen[i], q = groepen[j], dc = Math.hypot(p.q[1] - q.q[1], p.q[2] - q.q[2]);
      if (dc < 13 && Math.abs(p.q[0] - q.q[0]) < 24) {
        const t = p.n + q.n;
        groepen[i] = { q: p.q.map((v, k) => (v * p.n + q.q[k] * q.n) / t), n: t };
        groepen.splice(j, 1); samen = true; break buiten;
      }
    }
  }
  groepen.sort((p, q) => q.n - p.n);
  // Donkere stof laat op een foto weinig kleur zien. Een beetje blauw of groen is dan toch meestal marine of olijf.
  for (const g of groepen) { const f = g.q[0] < 42 && Math.hypot(g.q[1], g.q[2]) < 12 ? 1.7 : 1; g.q[1] *= f; g.q[2] *= f; }
  const labs = palet.map(k => ({ id: k.id, l: lab(...[1, 3, 5].map(i => parseInt(k.hex.slice(i, i + 2), 16))) }));
  const uit = [];
  for (const g of groepen) {
    if (g.n / punten.length < 0.2 && uit.length) continue;
    let best = Infinity, id;
    for (const k of labs) { const d = ((g.q[0] - k.l[0]) * 0.5) ** 2 + ((g.q[1] - k.l[1]) * 1.8) ** 2 + ((g.q[2] - k.l[2]) * 1.8) ** 2 + (Math.hypot(k.l[1], k.l[2]) < 5 ? 5 * Math.max(0, Math.hypot(g.q[1], g.q[2]) - 4.5) ** 2 : 0); if (d < best) { best = d; id = k.id; } }
    if (!uit.includes(id)) uit.push(id);
  }
  return uit.slice(0, 2);
}
