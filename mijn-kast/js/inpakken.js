// Pakt een koffer in: voor elke dag een outfit, met zo weinig mogelijk kledingstukken. Geen scherm, geen opslag.
import { rangschik, sleutel, ids, PLEKKEN } from './regels.js';

// Wat het 'kost' om een extra stuk mee te nemen. Schoenen en jassen nemen de meeste ruimte in.
const KOST = { boven: 0.4, trui: 2.4, broek: 2.8, jas: 4.5, schoen: 5, acc: 1.4 };
const WAS = 7; // binnen een week liever niet twee keer hetzelfde bovenstuk
const stukken = o => PLEKKEN.map(p => o[p]).filter(Boolean);

// gebruik: per id op welke dagen je het al draagt.
function waarde(x, dag, gebruik, eerder) {
  let s = x.s;
  for (const i of stukken(x.o)) {
    const op = gebruik.get(i.id) || [];
    if (!op.length) { s -= KOST[i.cat]; continue; }
    if (i.cat === 'boven') s -= op.filter(d => Math.abs(d - dag) < WAS).length * 8;
    if (i.cat === 'broek') s -= Math.max(0, op.length - 2) * 1.6 + (op.some(d => Math.abs(d - dag) === 1) ? 0.6 : 0);
    if (i.cat === 'trui') s -= Math.max(0, op.length - 3) * 1.2;
  }
  return eerder.has(sleutel(ids(x.o))) ? s - 6 : s;
}
function besteVoor(items, lijst, dag, { gel, weer }, gebruik, eerder, toeval) {
  // Kijk ook apart naar wat al in de koffer zit, anders vallen die combinaties te vroeg af.
  const mee = gebruik.size ? rangschik(items.filter(i => gebruik.has(i.id) || i.cat === 'boven'), gel, weer, toeval) : [];
  let best = null, bs = -Infinity;
  for (const x of [...lijst, ...mee]) { const s = waarde(x, dag, gebruik, eerder); if (s > bs) { bs = s; best = x; } }
  return best && { o: best.o, s: bs };
}

/** dagen: [{ gel, weer }]. Geeft per dag een outfit { plek: kledingstuk } of null als het niet kan. */
export function pakIn(items, dagen, { pogingen = 6, toeval = Math.random } = {}) {
  const bekend = new Map(), lijst = d => { const k = `${d.gel}|${d.weer.temp}|${d.weer.regen}`; if (!bekend.has(k)) bekend.set(k, rangschik(items, d.gel, d.weer, toeval)); return bekend.get(k); };
  let top = null;
  for (let n = 0; n < pogingen; n++) {
    // Begin steeds op een andere dag: eerst van koud naar warm, dan op volgorde, daarna willekeurig.
    const rij = dagen.map((d, i) => ({ i, r: n === 0 ? d.weer.temp : n === 1 ? i : toeval() })).sort((a, b) => a.r - b.r).map(x => x.i);
    const gebruik = new Map(), eerder = new Set(), uit = dagen.map(() => null); let som = 0;
    for (const i of rij) {
      const b = besteVoor(items, lijst(dagen[i]), i, dagen[i], gebruik, eerder, toeval);
      if (!b) continue;
      uit[i] = b.o; som += b.s; eerder.add(sleutel(ids(b.o)));
      for (const x of stukken(b.o)) gebruik.set(x.id, [...(gebruik.get(x.id) || []), i]);
    }
    if (!top || som > top.som) top = { som, uit };
  }
  return top.uit;
}

/** Een andere outfit voor één dag, liefst met wat er al in de koffer zit. andere: de outfits van alle dagen. gezien: sleutels die je niet meer wilt. */
export function andereDag(items, dag, nr, andere, gezien = [], toeval = Math.random) {
  const gebruik = new Map(), nee = new Set(gezien);
  andere.forEach((o, i) => { if (o && i !== nr) for (const x of stukken(o)) gebruik.set(x.id, [...(gebruik.get(x.id) || []), i]); });
  const kan = l => l.filter(x => !nee.has(sleutel(ids(x.o)))), alles = rangschik(items, dag.gel, dag.weer, toeval), mee = rangschik(items.filter(i => gebruik.has(i.id) || i.cat === 'boven'), dag.gel, dag.weer, toeval);
  const eerder = new Set(andere.filter((o, i) => o && i !== nr).map(o => sleutel(ids(o))));
  let best = null, bs = -Infinity;
  for (const x of kan([...alles, ...mee])) { const s = waarde(x, nr, gebruik, eerder); if (s > bs) { bs = s; best = x.o; } }
  return best;
}
