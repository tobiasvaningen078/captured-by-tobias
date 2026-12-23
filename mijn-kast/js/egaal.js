/* Knipt een foto uit waarvan we weten dat de achtergrond effen is (de foto's van "Maak netter").
   Werkt van de buitenrand naar binnen: alleen wat vanaf de rand bereikbaar is, is achtergrond.
   Een licht motief midden in de stof kan zo nooit verdwijnen. */
function egaal(px, b, h, gaten) {
  const n = b * h, L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n), lin = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const v = i / 255; lin[i] = v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; }
  const f = v => v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
  for (let i = 0; i < n; i++) {
    const r = lin[px[i * 4]], g = lin[px[i * 4 + 1]], l = lin[px[i * 4 + 2]];
    const x = f((r * 0.4124 + g * 0.3576 + l * 0.1805) / 0.95047), y = f(r * 0.2126 + g * 0.7152 + l * 0.0722), z = f((r * 0.0193 + g * 0.1192 + l * 0.9505) / 1.08883);
    L[i] = 116 * y - 16; A[i] = 500 * (x - y); B[i] = 200 * (y - z);
  }
  const rand = [];
  for (let x = 0; x < b; x++) rand.push(x, (h - 1) * b + x);
  for (let y = 1; y < h - 1; y++) rand.push(y * b, y * b + b - 1);
  const midden = k => Float32Array.from(rand, i => k[i]).sort()[rand.length >> 1];
  const gl = midden(L), ga = midden(A), gb = midden(B);
  const ver = i => Math.hypot(L[i] - gl, A[i] - ga, B[i] - gb);
  if (rand.filter(i => ver(i) < 8).length < rand.length * 0.75) return null; // toch geen effen achtergrond

  // Van buiten naar binnen. Een zachte schaduw hoort ook bij de achtergrond: grijs, iets donkerder en zonder scherpe overgang.
  const grond = new Uint8Array(n), stapel = new Int32Array(n); let top = 0;
  for (const i of rand) if (!grond[i] && ver(i) < 8) { grond[i] = 1; stapel[top++] = i; }
  const probeer = (q, p) => {
    if (grond[q]) return;
    const dl = gl - L[q];
    if (ver(q) < 6 || (dl > 0 && dl < 18 && Math.hypot(A[q] - ga, B[q] - gb) < 3.5 && Math.abs(L[q] - L[p]) < 1.5)) { grond[q] = 1; stapel[top++] = q; }
  };
  const rondom = (p, doe) => { const x = p % b; if (x) doe(p - 1, p); if (x < b - 1) doe(p + 1, p); if (p >= b) doe(p - b, p); if (p < n - b) doe(p + b, p); };
  while (top) rondom(stapel[--top], probeer);

  const gezien = new Uint8Array(n);
  const groep = (start, hoort) => { // alle aansluitende pixels
    const l = [start]; gezien[start] = 1;
    for (let k = 0; k < l.length; k++) rondom(l[k], q => { if (!gezien[q] && hoort(q)) { gezien[q] = 1; l.push(q); } });
    return l;
  };
  // Ingesloten gaten, zoals in een opgerolde riem of een hengsel. Alleen bij accessoires: bij kleding kan het een grijs motief zijn.
  const ruw = l => { const t = []; for (const q of l) if (q % b < b - 1) t.push(Math.abs(L[q] - L[q + 1])); return t.length ? Float32Array.from(t).sort()[t.length >> 1] : 0; };
  const buiten = []; for (let i = 0; i < n; i += 7) if (grond[i] && grond[i + 1]) buiten.push(i);
  const glad = ruw(buiten) * 1.35 + 0.05;
  const gelijk = i => !grond[i] && gl - L[i] > -2.5 && gl - L[i] < 18 && Math.hypot(A[i] - ga, B[i] - gb) < 4;
  if (gaten) for (let i = 0; i < n; i++) if (!gezien[i] && gelijk(i)) {
    const l = groep(i, gelijk);
    if (l.length < n * 0.0004) continue;
    let som = 0; for (const q of l) som += L[q];
    if (som / l.length < gl + 1 && ruw(l) < glad) for (const q of l) grond[q] = 1;
  }
  // Losse vlekjes weg.
  gezien.fill(0);
  const stukken = [];
  for (let i = 0; i < n; i++) if (!gezien[i] && !grond[i]) stukken.push(groep(i, q => !grond[q]));
  const grootste = Math.max(0, ...stukken.map(l => l.length));
  for (const l of stukken) if (l.length < grootste * 0.03) for (const q of l) grond[q] = 1;

  // Zachte rand: hoeveel van een randpixel is stof? Vergelijk met de stof een paar pixels verder naar binnen.
  const a = new Float32Array(n), diep = new Uint8Array(n);
  for (let i = 0; i < n; i++) diep[i] = grond[i] ? 0 : 9;
  for (let d = 1; d <= 3; d++) for (let i = 0; i < n; i++) if (diep[i] === 9) { let raakt = false; rondom(i, q => { if (diep[q] === d - 1) raakt = true; }); if (raakt) diep[i] = d; }
  for (let i = 0; i < n; i++) {
    if (!diep[i]) continue;
    a[i] = 1;
    if (diep[i] > 2) continue;
    const x = i % b, y = (i - x) / b; let l = 0, u = 0, v = 0, m = 0;
    for (let yy = Math.max(0, y - 4); yy <= Math.min(h - 1, y + 4); yy++) for (let xx = Math.max(0, x - 4); xx <= Math.min(b - 1, x + 4); xx++) { const q = yy * b + xx; if (diep[q] > 2) { l += L[q]; u += A[q]; v += B[q]; m++; } }
    if (!m) continue;
    l = l / m - gl; u = u / m - ga; v = v / m - gb;
    const deel = ((L[i] - gl) * l + (A[i] - ga) * u + (B[i] - gb) * v) / (l * l + u * u + v * v || 1);
    a[i] = Math.min(1, Math.max(0, (deel - 0.15) / 0.7));
  }
  return a;
}
