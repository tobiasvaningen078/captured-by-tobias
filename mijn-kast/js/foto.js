// Foto's inlezen, verkleinen en laten uitknippen.
import { KLEUREN } from './data.js';

const ORIG_MAX = 1600, WERK_MAX = 1000, CUT_MAX = 800, THUMB_MAX = 360;

export async function laadBeeld(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    // decode() houdt rekening met de draaistand die de iPhone meegeeft.
    await img.decode();
    return img;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

function doek(b, h) { const c = document.createElement('canvas'); c.width = b; c.height = h; return c; }
// Safari houdt canvasgeheugen lang vast. Leegmaken voorkomt dat het volloopt.
function leeg(c) { c.width = c.height = 0; }

function schaal(bron, b, h, max) {
  const k = Math.min(1, max / Math.max(b, h));
  const c = doek(Math.max(1, Math.round(b * k)), Math.max(1, Math.round(h * k)));
  const x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high';
  x.drawImage(bron, 0, 0, c.width, c.height);
  return c;
}

const bestand = (c, type, q) => new Promise((ok, fout) => c.toBlob(async b => {
  if (!b) return fout(new Error('De foto kon niet worden opgeslagen'));
  ok({ buf: await b.arrayBuffer(), type: b.type });
}, type, q));

export const alsBlob = f => new Blob([f.buf], { type: f.type });

// Verkleint een nieuwe foto. Dit wordt het bewaarde origineel.
export async function maakOrigineel(file) {
  const img = await laadBeeld(file);
  if (!img.naturalWidth) throw new Error('Geen geldige foto');
  const c = schaal(img, img.naturalWidth, img.naturalHeight, ORIG_MAX);
  const orig = await bestand(c, 'image/jpeg', 0.85);
  const t = schaal(c, c.width, c.height, THUMB_MAX);
  const thumb = await bestand(t, 'image/jpeg', 0.8);
  leeg(c); leeg(t);
  return { orig, thumb };
}

let worker, nr = 0;
const open = new Map(); // lopende opdrachten
// Geeft het geheugen vrij, maar nooit terwijl er nog iets loopt.
export function stopKnipper() { if (open.size) return; worker?.terminate(); worker = null; }
function stuk(fout) { worker?.terminate(); worker = null; for (const o of open.values()) o.fout(fout); }

async function opdracht(bericht, mee) {
  const mijn = ++nr;
  let klok;
  try {
    return await new Promise((ok, fout) => {
      if (!worker) {
        worker = new Worker(new URL('./knip-worker.js', import.meta.url));
        worker.onmessage = e => { const o = open.get(e.data.nr); if (o) e.data.fout ? o.fout(new Error(e.data.fout)) : o.ok(e.data); };
        worker.onerror = e => stuk(new Error(e.message || 'Uitknippen lukt niet op dit toestel'));
      }
      open.set(mijn, { ok, fout });
      klok = setTimeout(() => stuk(new Error('Het uitknippen duurde te lang')), 120000);
      worker.postMessage({ ...bericht, nr: mijn }, mee);
    });
  } finally { clearTimeout(klok); open.delete(mijn); }
}

// De foto op werkformaat, als canvas. Het masker heeft altijd precies deze maat.
export async function werkdoek(orig) {
  const img = await laadBeeld(alsBlob(orig));
  return schaal(img, img.naturalWidth, img.naturalHeight, WERK_MAX);
}
const pixels = c => c.getContext('2d').getImageData(0, 0, c.width, c.height);

// Alleen het masker: per pixel hoeveel ervan bij het kledingstuk hoort. Geeft null als er niets is gevonden.
export async function vindMasker(c) {
  const d = pixels(c), r = await opdracht({ doel: 'masker', px: d.data.buffer, b: d.width, h: d.height }, [d.data.buffer]);
  return r.mislukt ? null : new Uint8ClampedArray(r.a);
}
// zone zegt per pixel waar je zelf hebt geknipt: alleen daar worden de randen netter gemaakt.
export async function knipMetMasker(c, a, zone, nieuw) {
  const d = pixels(c), kopie = a.slice(), z = zone.slice(), b = d.width, h = d.height;
  const r = await opdracht({ doel: 'afwerken', px: d.data.buffer, a: kopie.buffer, zone: z.buffer, b, h, kleuren: palet(), nieuw }, [d.data.buffer, kopie.buffer, z.buffer]);
  if (r.mislukt) return r;
  return { ...await afmaken(r), masker: await maskerBestand(new Uint8ClampedArray(r.a), b, h) };
}
export async function zoekRanden(c, a) {
  const d = pixels(c), kopie = a.slice(), z = new Uint8Array(a.length).fill(1);
  const r = await opdracht({ doel: 'rand', px: d.data.buffer, a: kopie.buffer, zone: z.buffer, b: d.width, h: d.height }, [d.data.buffer, kopie.buffer, z.buffer]);
  return new Uint8ClampedArray(r.a);
}
/** Kleine JPEG op een effen grijze achtergrond, als base64, om naar Claude of Google te sturen. */
export async function voorAi(foto, q = 0.85) {
  const b = await laadBeeld(alsBlob(foto)), bb = b.naturalWidth || b.width, bh = b.naturalHeight || b.height, k = Math.min(1, 800 / Math.max(bb, bh));
  const c = doek(Math.round(bb * k), Math.round(bh * k)), x = c.getContext('2d');
  x.fillStyle = '#d5d5d2'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height);
  const data = c.toDataURL('image/jpeg', q).split(',')[1];
  leeg(c);
  return data;
}
function naarLab(kleur) {
  const [r, g, b] = kleur.map(x => (x /= 255) > 0.04045 ? ((x + 0.055) / 1.055) ** 2.4 : x / 12.92);
  const [x, y, z] = [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089].map(t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const GRONDEN = ['#e4e4e1', '#8c8c8c', '#3f3f3f'].map(hex => ({ hex, lab: naarLab([1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))) }));
/** De gemiddelde kleur van een uitgeknipte foto, als rgb en als Lab (zoals je oog verschillen ziet).
 *  grond is de grijstint die in het kledingstuk het minst voorkomt, zodat het uitknippen daarna goed gaat. */
export async function gemKleur(foto) {
  const img = await laadBeeld(alsBlob(foto)), c = schaal(img, img.naturalWidth, img.naturalHeight, 200), d = pixels(c).data, som = [0, 0, 0], lijkt = GRONDEN.map(() => 0);
  leeg(c);
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 250) {
    const p = [d[i], d[i + 1], d[i + 2]], l = naarLab(p); n++;
    for (let k = 0; k < 3; k++) som[k] += p[k];
    GRONDEN.forEach((g, k) => { if (Math.hypot(...g.lab.map((v, j) => v - l[j])) < 20) lijkt[k]++; });
  }
  const rgb = som.map(x => x / (n || 1)), min = Math.min(...lijkt);
  return { rgb, lab: naarLab(rgb), grond: GRONDEN[lijkt.findIndex(x => x <= min + n * 0.01)].hex };
}
async function maskerBestand(a, b, h) {
  const c = doek(b, h), d = new ImageData(b, h);
  for (let i = 0; i < a.length; i++) { d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = 255; d.data[i * 4 + 3] = a[i]; }
  c.getContext('2d').putImageData(d, 0, 0);
  const uit = await bestand(c, 'image/png'); leeg(c);
  return uit;
}
export async function leesMasker(foto, b, h) {
  const img = await laadBeeld(alsBlob(foto)), c = doek(b, h), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, b, h);
  const d = x.getImageData(0, 0, b, h).data, a = new Uint8ClampedArray(b * h); leeg(c);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
  return a;
}
const palet = () => KLEUREN.map(({ id, hex }) => ({ id, hex }));

export async function knipUit(orig) {
  const c = await werkdoek(orig), d = pixels(c);
  leeg(c);
  return afmaken(await opdracht({ doel: 'alles', px: d.data.buffer, b: d.width, h: d.height, kleuren: palet() }, [d.data.buffer]));
}

/** Voor de foto's van "Maak netter": die hebben een effen achtergrond, dus dat kan preciezer. */
export async function knipEgaal(foto, gaten) {
  const c = await werkdoek(foto), d = pixels(c), b = d.width, h = d.height;
  leeg(c);
  const r = await opdracht({ doel: 'egaal', px: d.data.buffer, b, h, gaten, kleuren: palet() }, [d.data.buffer]);
  return r.mislukt ? r : { ...await afmaken(r), masker: await maskerBestand(new Uint8ClampedArray(r.a), b, h) };
}

async function afmaken(uit) {
  if (uit.mislukt) return { mislukt: uit.mislukt };
  const vol = doek(uit.b, uit.h);
  vol.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(uit.px), uit.b, uit.h), 0, 0);
  const g = schaal(vol, uit.b, uit.h, CUT_MAX), t = schaal(g, g.width, g.height, THUMB_MAX);
  const verh = g.width / g.height;
  const cut = await bestand(g, 'image/png'), thumb = await bestand(t, 'image/png');
  leeg(vol); leeg(g); leeg(t);
  return { cut, thumb, verh, kleuren: uit.kleuren };
}

export async function maakThumb(foto) {
  const img = await laadBeeld(alsBlob(foto));
  const t = schaal(img, img.naturalWidth, img.naturalHeight, THUMB_MAX);
  const thumb = await bestand(t, foto.type, 0.8), verh = t.width / t.height;
  leeg(t);
  return { thumb, verh };
}

export async function draai(foto) {
  const img = await laadBeeld(alsBlob(foto));
  const c = doek(img.naturalHeight, img.naturalWidth), x = c.getContext('2d');
  x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(img, 0, 0);
  const uit = await bestand(c, foto.type, 0.9);
  leeg(c);
  return uit;
}
