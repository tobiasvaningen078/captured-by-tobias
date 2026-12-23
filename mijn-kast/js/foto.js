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
export function stopKnipper() { worker?.terminate(); worker = null; }

export async function knipUit(orig) {
  const img = await laadBeeld(alsBlob(orig));
  const c = schaal(img, img.naturalWidth, img.naturalHeight, WERK_MAX);
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height);
  leeg(c);
  const uit = await new Promise((ok, fout) => {
    worker ||= new Worker(new URL('./knip-worker.js', import.meta.url));
    const mijn = ++nr;
    const klok = setTimeout(() => { stopKnipper(); fout(new Error('Het uitknippen duurde te lang')); }, 120000);
    worker.onmessage = e => {
      if (e.data.nr !== mijn) return;
      clearTimeout(klok);
      if (e.data.fout) { stopKnipper(); fout(new Error(e.data.fout)); } else ok(e.data);
    };
    worker.onerror = e => { clearTimeout(klok); stopKnipper(); fout(new Error(e.message || 'Uitknippen lukt niet op dit toestel')); };
    worker.postMessage({ nr: mijn, px: d.data.buffer, b: d.width, h: d.height, kleuren: KLEUREN.map(({ id, hex }) => ({ id, hex })) }, [d.data.buffer]);
  });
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
