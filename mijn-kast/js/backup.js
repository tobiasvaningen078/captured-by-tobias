// Back-up als gewoon zip-bestand: kast.json plus een map met alle foto's.
import * as db from './db.js';
import { eigen } from './store.js';

const tabel = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function crc(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = tabel[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
const tekst = new TextEncoder();
const SOORTEN = ['orig', 'cut', 'thumb', 'masker', 'net'];

function kopje(sig, velden) {
  const b = new DataView(new ArrayBuffer(4 + velden.reduce((s, [g]) => s + g, 0))); let p = 4;
  b.setUint32(0, sig, true);
  for (const [g, v] of velden) { g === 2 ? b.setUint16(p, v, true) : b.setUint32(p, v, true); p += g; }
  return new Uint8Array(b.buffer);
}

export async function maakBackup(voortgang) {
  const items = eigen(), delen = [], lijst = []; let plek = 0;
  const nu = new Date(), tijd = nu.getHours() << 11 | nu.getMinutes() << 5 | nu.getSeconds() >> 1, dag = (nu.getFullYear() - 1980) << 9 | (nu.getMonth() + 1) << 5 | nu.getDate();
  const erbij = (naam, u8) => {
    const n = tekst.encode(naam), c = crc(u8), basis = [[2, 20], [2, 0x0800], [2, 0], [2, tijd], [2, dag], [4, c], [4, u8.length], [4, u8.length], [2, n.length], [2, 0]];
    const kop = kopje(0x04034b50, basis);
    // Elk stukje gaat meteen in een eigen Blob, zodat de telefoon het uit het werkgeheugen kan halen.
    delen.push(new Blob([kop, n, u8]));
    lijst.push(kopje(0x02014b50, [[2, 20], ...basis, [2, 0], [2, 0], [2, 0], [4, 0], [4, plek]]), n);
    plek += kop.length + n.length + u8.length;
  };
  const inhoud = { app: 'mijn-kast', versie: 1, gemaakt: nu.toISOString(), items, koffers: await db.leesMeta('koffers') || [], bewaard: await db.leesMeta('bewaard') || [] };
  erbij('kast.json', tekst.encode(JSON.stringify(inhoud, null, 1)));
  for (const [k, i] of items.entries()) {
    voortgang?.(k + 1, items.length);
    for (const soort of SOORTEN) {
      const f = await db.leesFoto(i.id + '/' + soort);
      if (f) erbij(`fotos/${i.id}-${soort}.${f.type === 'image/png' ? 'png' : 'jpg'}`, new Uint8Array(f.buf));
    }
  }
  const lang = lijst.reduce((s, u) => s + u.length, 0), aantal = lijst.length / 2;
  const slot = kopje(0x06054b50, [[2, 0], [2, 0], [2, aantal], [2, aantal], [4, lang], [4, plek], [2, 0]]);
  const naam = `mijn-kast-${nu.getFullYear()}-${String(nu.getMonth() + 1).padStart(2, '0')}-${String(nu.getDate()).padStart(2, '0')}.zip`;
  return { bestand: new File([...delen, ...lijst, slot], naam, { type: 'application/zip' }), aantal: items.length };
}

const FOUT = 'Dit is geen (complete) back-up van Mijn Kast. Er is niets veranderd.';
async function inhoudsopgave(file) {
  const staart = Math.min(file.size, 66000), u = new Uint8Array(await file.slice(file.size - staart).arrayBuffer()), v = new DataView(u.buffer);
  let e = u.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error(FOUT);
  const n = v.getUint16(e + 10, true), lang = v.getUint32(e + 12, true), van = v.getUint32(e + 16, true);
  if (van + lang > file.size) throw new Error(FOUT);
  const c = new DataView(await file.slice(van, van + lang).arrayBuffer()), uit = new Map();
  for (let p = 0, k = 0; k < n; k++) {
    if (p + 46 > c.byteLength || c.getUint32(p, true) !== 0x02014b50) throw new Error(FOUT);
    const nl = c.getUint16(p + 28, true), xl = c.getUint16(p + 30, true), kl = c.getUint16(p + 32, true);
    uit.set(new TextDecoder().decode(new Uint8Array(c.buffer, p + 46, nl)), { methode: c.getUint16(p + 10, true), crc: c.getUint32(p + 16, true), lang: c.getUint32(p + 24, true), plek: c.getUint32(p + 42, true) });
    p += 46 + nl + xl + kl;
  }
  return uit;
}
async function lees(file, x) {
  if (!x || x.methode !== 0) throw new Error(FOUT);
  const k = new DataView(await file.slice(x.plek, x.plek + 30).arrayBuffer());
  if (k.byteLength < 30 || k.getUint32(0, true) !== 0x04034b50) throw new Error(FOUT);
  const van = x.plek + 30 + k.getUint16(26, true) + k.getUint16(28, true), buf = await file.slice(van, van + x.lang).arrayBuffer();
  if (crc(new Uint8Array(buf)) !== x.crc) throw new Error('Het back-upbestand is beschadigd.');
  return buf;
}

export async function openBackup(file) {
  const op = await inhoudsopgave(file);
  let j;
  try { j = JSON.parse(new TextDecoder().decode(await lees(file, op.get('kast.json')))); } catch { throw new Error(FOUT); }
  if (j?.app !== 'mijn-kast' || !Array.isArray(j.items)) throw new Error(FOUT);
  if (j.versie > 1) throw new Error('Deze back-up komt uit een nieuwere versie van de app. Vernieuw de app eerst.');
  const items = j.items.filter(i => i && typeof i.id === 'string' && /^[\w-]+$/.test(i.id));
  return { file, op, items, gemaakt: j.gemaakt, los: { koffers: j.koffers, bewaard: j.bewaard } };
}

// Zet terug zonder iets te wissen: stukken uit de back-up komen erbij of worden bijgewerkt.
export async function zetTerug({ file, op, items, gemaakt, los = {} }, voortgang) {
  let fout = 0;
  for (const [k, i] of items.entries()) {
    voortgang?.(k + 1, items.length);
    try {
      const fotos = {};
      for (const soort of SOORTEN) for (const [ext, type] of [['jpg', 'image/jpeg'], ['png', 'image/png']]) {
        const x = op.get(`fotos/${i.id}-${soort}.${ext}`);
        if (x) fotos[soort] = { buf: await lees(file, x), type };
      }
      if (!fotos.orig && !fotos.cut) { fout++; continue; }
      await db.bewaar(i, fotos);
    } catch (e) { if (e?.name === 'QuotaExceededError') throw new Error('Er is te weinig ruimte op je toestel om alles terug te zetten.'); console.warn(e); fout++; }
  }
  for (const soort of ['koffers', 'bewaard']) {
    const uit = (Array.isArray(los[soort]) ? los[soort] : []).filter(x => x && typeof x.id === 'string');
    if (uit.length) await db.zetMeta(soort, [...uit, ...(await db.leesMeta(soort) || []).filter(x => !uit.some(y => y.id === x.id))]);
  }
  const vorige = await db.leesMeta('backup');
  if (!vorige && gemaakt) await db.zetMeta('backup', Date.parse(gemaakt) || Date.now());
  return { gelukt: items.length - fout, fout };
}

// Delen of opslaan moet direct na een tik gebeuren, daarom staat dit los van het maken.
export async function slaOp(bestand) {
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [bestand] })) {
    try { await navigator.share({ files: [bestand] }); } catch (e) { if (e.name === 'AbortError') return false; download(bestand); }
  } else download(bestand);
  await db.zetMeta('backup', Date.now());
  return true;
}
function download(b) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b); a.download = b.name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

const MAAND = 30 * 864e5;
export async function herinner() {
  const e = eigen();
  if (!e.length) return null;
  const laatste = await db.leesMeta('backup'), later = await db.leesMeta('backupLater') || 0;
  const sinds = laatste || Math.min(...e.map(i => i.gemaakt));
  return Date.now() - sinds > MAAND && Date.now() > later ? { laatste } : null;
}
