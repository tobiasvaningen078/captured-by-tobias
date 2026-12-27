// De vaste regels die outfits samenstellen. Geen AI, geen scherm, geen opslag:
// alleen kledingstukken erin en outfits eruit. Zo kan de stylist (fase 3) dit later ook gebruiken.
import { draagt, kleur, sub, patroon, pasvorm, heeftPasvorm, categorie, gelegenheid } from './data.js';

export const PLEKKEN = ['jas', 'boven', 'trui', 'broek', 'schoen', 'acc'];
const VAST = ['boven', 'broek', 'schoen'];

const licht = new Map();
function L(id) {
  if (!licht.has(id)) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt((kleur(id)?.hex || '#888888').slice(i, i + 2), 16));
    licht.set(id, (r * 0.299 + g * 0.587 + b * 0.114) / 255);
  }
  return licht.get(id);
}
const hoofd = i => i.kleuren?.[0] || 'grijs';
const isNeutraal = id => !!kleur(id)?.neutraal;
const bont = i => i.patroon && i.patroon !== 'effen';

// ---------- warmte ----------
// Punten per kledingstuk. Hoe kouder het is, hoe meer punten de outfit nodig heeft.
const PUNTEN = { boven: [1, 2, 3], trui: [2, 3, 4], jas: [2, 4, 6], broek: [0, 1, 2], schoen: [0, 0, 0.5], acc: [0, 0, 0.5] };
export const punten = i => PUNTEN[i.cat][(i.warmte || 2) - 1];
export const warmteNodig = t => Math.min(12.5, Math.max(1.5, 1.5 + (26 - t) * 0.42));
const isKort = i => i.sub === 'kort';

function seizoenNu(t, maand = new Date().getMonth()) {
  // De temperatuur telt zwaarder dan de kalender.
  if (t >= 21) return 'zomer';
  if (t <= 6) return 'winter';
  return maand >= 1 && maand <= 6 ? 'lente' : 'herfst';
}

// Kan dit stuk bij dit weer? Zo niet, dan de reden.
function weerOk(i, w) {
  const t = w.temp;
  if (isKort(i) && t < 19) return false;
  if (i.sub === 'slippers' && (t < 22 || w.regen)) return false;
  if (i.sub === 'tanktop' && t < 22) return false;
  if (i.cat === 'schoen' && i.warmte === 3 && t > 20) return false;
  if (i.cat === 'broek' && i.warmte === 3 && t > 18) return false;
  if (i.cat === 'boven' && i.warmte === 3 && t > 20) return false;
  if (i.cat === 'jas' && i.warmte === 3 && t > 13) return false;
  if (i.cat === 'trui' && i.warmte === 3 && t > 16) return false;
  if (w.regen && i.materiaal === 'Suède' && (i.cat === 'schoen' || i.cat === 'jas')) return false;
  return true;
}
const past = (i, gel, w) => i.gelegenheden?.includes(gel) && weerOk(i, w);

// ---------- kleur ----------
const GOED = new Set(['blauw|rood', 'blauw|roze', 'blauw|groen', 'blauw|geel', 'blauw|oranje', 'groen|oranje', 'groen|geel', 'groen|roze', 'paars|roze', 'rood|roze']);
const paar = (a, b) => [a, b].sort().join('|');

function kleurScore(stukken) {
  let s = 0;
  const groot = stukken.filter(i => i.cat !== 'acc');
  const fams = new Set(groot.map(hoofd).filter(k => !isNeutraal(k)).map(k => kleur(k)?.fam));
  if (fams.size === 1) s += 1.2;
  if (fams.size === 2) s += GOED.has(paar(...fams)) ? 0 : -3;
  if (fams.size > 2) s -= 6;
  const t = groot.find(i => i.cat === 'boven'), b = groot.find(i => i.cat === 'broek'), tr = groot.find(i => i.cat === 'trui'),
    j = groot.find(i => i.cat === 'jas'), sc = groot.find(i => i.cat === 'schoen');
  const zicht = tr || t; // wat je boven de broek vooral ziet
  if (zicht && b) {
    const v = Math.abs(L(hoofd(zicht)) - L(hoofd(b)));
    s += v > 0.25 ? 1.5 : v > 0.12 ? 0.6 : 0;
    if (hoofd(zicht) === hoofd(b)) s -= hoofd(b) === 'zwart' ? 0.2 : 2;
  }
  if (tr && t) { const v = L(hoofd(t)) - L(hoofd(tr)); s += v > 0.15 ? 1 : hoofd(t) === hoofd(tr) ? -1 : 0; }
  if (j && zicht && hoofd(j) === hoofd(zicht)) s -= hoofd(j) === 'zwart' ? 0.3 : 1.3;
  if (j && b && hoofd(j) === hoofd(b)) s -= j.sub === 'colbert' && b.sub === 'pantalon' ? -1.5 : j.sub === 'spijkerjack' ? 3 : 0.7;
  // Donkerblauw met zwart en bruin met zwart zijn lastige combinaties.
  const set = new Set(groot.map(hoofd));
  if (b && sc && hoofd(b) === 'zwart' && hoofd(sc) === 'bruin') s -= 1.2;
  if (set.has('marine') && set.has('zwart')) s -= 0.7;
  const riem = stukken.find(i => i.sub === 'riem');
  if (riem && sc) s += hoofd(riem) === hoofd(sc) ? 1.5 : isLeer(sc) ? -2.5 : -0.3;
  return s;
}
const isLeer = i => ['net', 'loafers', 'boots'].includes(i.sub);

function patroonScore(stukken) {
  const b = stukken.filter(bont), groot = b.filter(i => i.cat !== 'acc' && i.cat !== 'schoen');
  if (groot.length === 1) return 0.8;
  if (groot.length === 2) return groot[0].patroon === groot[1].patroon ? -4 : -2.5;
  return groot.length > 2 ? -7 : 0;
}

// ---------- wat nooit mag ----------
/** Een longsleeve gaat nooit onder een trui. Onder een open vest of cardigan, of een spencer zonder mouwen, mag het wel. */
export const magSamen = o => !(o.boven?.sub === 'longsleeve' && o.trui && !['vest', 'cardigan', 'spencer'].includes(o.trui.sub));

// ---------- hoe netjes ----------
const DOEL = { werk: 2.8, school: 2.2, vrij: 2, eten: 3.6, feest: 4 };
function stijlScore(stukken, gel) {
  const f = stukken.filter(i => i.cat !== 'acc').map(i => sub(i)?.f || 3);
  const gem = f.reduce((a, b) => a + b, 0) / f.length, spreiding = Math.max(...f) - Math.min(...f);
  let s = -Math.abs(gem - DOEL[gel]) * 1.3 - Math.max(0, spreiding - 2) * 2;
  const heeft = id => stukken.some(i => i.sub === id);
  if (heeft('hoodie') && (heeft('overhemd') || heeft('polo') || heeft('colbert'))) s -= 3;
  if (heeft('coltrui') && (heeft('overhemd') || heeft('polo'))) s -= 2.5;
  if (heeft('sweater') && heeft('polo')) s -= 1;
  if (heeft('colbert') && heeft('sweater')) s -= 1;
  if (heeft('stropdas') && !heeft('overhemd')) s -= 8;
  if (heeft('kort') && heeft('boots')) s -= 4;
  if ((heeft('vest') || heeft('cardigan')) && heeft('colbert')) s -= 1.5;
  // Een spencer heeft geen mouwen en hoort over een overhemd, hooguit over een polo of longsleeve.
  if (heeft('spencer')) s += heeft('overhemd') ? 1 : heeft('polo') || heeft('longsleeve') ? -0.5 : -3;
  return s;
}

// ---------- pasvorm ----------
const WIJD = { strak: 0, normaal: 1, ruim: 2, baggy: 3 };
const wijd = i => WIJD[i?.pasvorm] ?? 1;
function pasvormScore(stukken) {
  const pak = c => stukken.find(i => i.cat === c), t = pak('boven'), tr = pak('trui'), j = pak('jas'), b = pak('broek'), sc = pak('schoen');
  let s = 0;
  // Een ruim stuk past niet lekker onder een strak stuk.
  if (tr && t && wijd(t) - wijd(tr) >= 2) s -= 2.5;
  if (j && wijd(tr || t) - wijd(j) >= 2) s -= 2.5;
  const zicht = tr || t;
  if (zicht && b) {
    if (wijd(zicht) >= 2 && wijd(b) >= 2) s -= 0.8; // allebei wijd mag, maar één wijd stuk oogt rustiger
    if (wijd(zicht) >= 2 !== wijd(b) >= 2) s += 0.6;
  }
  if (b && wijd(b) === 3 && ((sc && sub(sc)?.f >= 4) || j?.sub === 'colbert')) s -= 1.5;
  return s;
}

// ---------- weer ----------
function weerScore(stukken, w, voorraad) {
  const nodig = warmteNodig(w.temp), heb = stukken.reduce((s, i) => s + punten(i), 0), v = heb - nodig;
  let s = v < 0 ? v * 1.6 : -v * 1.1;
  if (v < -2.5) s -= 4;
  if (v > 2.5) s -= 4;
  if (w.regen) {
    const j = stukken.find(i => i.cat === 'jas'), sc = stukken.find(i => i.cat === 'schoen');
    if (j) s += j.regen ? 3 : -1.5; else if (voorraad.regenjas) s -= w.temp > 22 ? 0.5 : 3;
    if (sc) s += sc.regen ? 1.2 : ['Canvas', 'Suède'].includes(sc.materiaal) ? -2 : 0;
  }
  const nu = seizoenNu(w.temp);
  for (const i of stukken) if (i.seizoenen?.length && !i.seizoenen.includes(nu)) s -= 1.5;
  if (w.temp >= 24 && stukken.some(isKort)) s += 1.5;
  return s;
}

function accScore(a, w, stukken, gel) {
  if (!a) return 0.4;
  const heeftJas = stukken.some(i => i.cat === 'jas');
  switch (a.sub) {
    case 'sjaal': return w.temp <= 9 ? 2.2 : -9;
    case 'muts': return w.temp <= 5 ? 2 : -9;
    case 'handschoenen': return w.temp <= 2 ? 1.6 : -9;
    case 'zonnebril': return w.temp >= 19 && !w.regen ? 1.6 : -9;
    case 'pet': return w.temp >= 17 && !w.regen ? 1.1 : -4;
    case 'riem': return stukken.some(i => i.cat === 'broek' && i.sub !== 'jogging') ? 0.7 : -9;
    case 'stropdas': return gel === 'feest' ? 1.2 : 0.2;
    case 'horloge': return gel === 'eten' || gel === 'feest' ? 1.3 : 0.6;
    case 'tas': return gel === 'werk' || gel === 'school' ? 1.1 : heeftJas ? 0.3 : 0;
    default: return 0.6;
  }
}

// Een klein duwtje: favorieten iets vaker. Wat je weinig draagt krijgt een eigen outfit, zie maakOutfits.
const draagScore = stukken => stukken.filter(i => draagt(i) === 'vaak').length * 0.5;

function score(stukken, gel, w, voorraad) {
  const acc = stukken.find(i => i.cat === 'acc');
  return kleurScore(stukken) + patroonScore(stukken) + pasvormScore(stukken) + stijlScore(stukken, gel) + weerScore(stukken, w, voorraad) + accScore(acc, w, stukken, gel) + draagScore(stukken);
}

// ---------- samenstellen ----------
export const sleutel = o => PLEKKEN.map(p => o[p] || '').join('|');
const lijst = o => PLEKKEN.map(p => o[p]).filter(Boolean);

function besteMet(kandidaten, n, perStuk) {
  // Houd de beste over, maar niet te vaak met hetzelfde bovenstuk of dezelfde broek. Zo blijft er keus.
  kandidaten.sort((a, b) => b.s - a.s);
  const telT = new Map(), telB = new Map(), uit = [];
  for (const k of kandidaten) {
    const t = telT.get(k.o.boven.id) || 0, b = telB.get(k.o.broek.id) || 0;
    if (t >= perStuk || b >= perStuk * 2) continue;
    telT.set(k.o.boven.id, t + 1); telB.set(k.o.broek.id, b + 1);
    uit.push(k);
    if (uit.length >= n) break;
  }
  return uit;
}

// Stelt combinaties samen en geeft ze terug met hun score, de beste eerst.
function stelSamen({ gel, w, voorraad, ruis, vast, keus }, T, B, S, TR, J, A) {
  let k = [];
  for (const boven of T) for (const broek of B) k.push({ o: { boven, broek }, s: pasvormScore([boven, broek]) + kleurScore([boven, broek]) + patroonScore([boven, broek]) + stijlScore([boven, broek], gel) + ruis() });
  k = besteMet(k, 120, 10 * keus);
  let v = [];
  for (const { o } of k) for (const schoen of S) { const st = [o.boven, o.broek, schoen]; v.push({ o: { ...o, schoen }, s: kleurScore(st) + stijlScore(st, gel) + (w.regen && schoen.regen ? 1.2 : 0) + ruis() }); }
  v = besteMet(v, 160, 14 * keus);
  let m = [];
  for (const { o } of v) for (const trui of [null, ...TR]) { const n = trui ? { ...o, trui } : o; if (magSamen(n)) m.push({ o: n, s: pasvormScore(lijst(n)) + kleurScore(lijst(n)) + patroonScore(lijst(n)) + stijlScore(lijst(n), gel) + ruis() }); }
  // Warmte beslist pas aan het eind, dus houd hier outfits met én zonder trui over.
  m = [...besteMet(m.filter(x => !x.o.trui), 110, 12 * keus), ...besteMet(m.filter(x => x.o.trui), 150, 14 * keus)];
  let e = [];
  for (const { o } of m) for (const jas of [null, ...J]) { const n = jas ? { ...o, jas } : o; e.push({ o: n, s: score(lijst(n), gel, w, voorraad) + ruis() }); }
  if (vast && vast.cat !== 'acc') e = e.filter(x => x.o[vast.cat]);
  e = besteMet(e, 400, 40 * keus);
  for (const x of e) {
    let best = null, bs = vast?.cat === 'acc' ? -Infinity : accScore(null);
    for (const a of A) { const st = [...lijst(x.o), a], s = accScore(a, w, st, gel) + kleurScore(st) - kleurScore(lijst(x.o)) + (sub(a)?.f > 3 && stijlLaag(x.o) ? -1.5 : 0) + ruis() * 0.75; if (s > bs) { bs = s; best = a; } }
    if (best) x.o.acc = best;
    x.s += bs;
  }
  return e.sort((a, b) => b.s - a.s);
}
/** Alle goede combinaties voor één dag met hun score, voor het inpakken van een koffer. */
export function rangschik(items, gel, w, toeval = Math.random) {
  const ok = items.filter(i => past(i, gel, w)), per = ['boven', 'broek', 'schoen', 'trui', 'jas', 'acc'].map(c => ok.filter(i => i.cat === c));
  if (!per[0].length || !per[1].length || !per[2].length) return [];
  return stelSamen({ gel, w, voorraad: { regenjas: per[4].some(j => j.regen) }, ruis: () => toeval() * 1.1, vast: null, keus: 1 }, ...per);
}

/**
 * items: kledingstukken met complete gegevens. gel: gelegenheid. weer: { temp, regen }.
 * gezien: sleutels van outfits die al getoond zijn. kansen: hoe vaak een weinig gedragen stuk al is voorgesteld, per id.
 * met: het stuk dat je per se aan wilt. Dat zit dan in elke outfit, ook als het weer of de gelegenheid er niet bij past. Geeft { outfits: [{ids..., zin}], meldingen: [], op }.
 */
export function maakOutfits(items, gel, w, { gezien = [], kansen = {}, met: vast = null, aantal = 3, toeval = Math.random } = {}) {
  const ok = items.filter(i => vast?.cat === i.cat ? i.id === vast.id : past(i, gel, w)), per = c => ok.filter(i => i.cat === c), keus = vast ? 5 : 1;
  const [T, B, S, TR, J, A] = ['boven', 'broek', 'schoen', 'trui', 'jas', 'acc'].map(per);
  const meldingen = watOntbreekt(items, gel, w, vast);
  if (!T.length || !B.length || !S.length) return { outfits: [], meldingen, op: false };
  const voorraad = { regenjas: J.some(j => j.regen) }, eerder = new Set(gezien);
  const ruis = () => toeval() * 1.1;

  const bouw = (...per) => stelSamen({ gel, w, voorraad, ruis, vast, keus }, ...per);
  const e = bouw(T, B, S, TR, J, A);

  // Kies drie outfits die echt van elkaar verschillen: nooit hetzelfde bovenstuk of dezelfde trui
  // als het anders kan, en liever ook een andere broek, jas en andere schoenen.
  const gekozen = [], top = e[0]?.s ?? 0;
  const verschil = (a, b) => ['boven', 'trui', 'broek', 'jas', 'schoen'].filter(p => a[p]?.id !== b[p]?.id).length;
  let pool = e.filter(x => !eerder.has(sleutel(ids(x.o)))), op = false;
  const kies = (pool, tot = aantal, speling = 7) => {
    while (gekozen.length < tot) {
      let best = null, bs = -Infinity;
      for (const x of pool) {
        if (x.s < top - speling) continue;
        let s = x.s, mag = true;
        for (const g of gekozen) {
          if (verschil(x.o, g) < 2 || (x.o.boven.id === g.boven.id && x.o.broek.id === g.broek.id)) { mag = false; break; }
          if (x.o.boven.id === g.boven.id) s -= 4;
          if (x.o.broek.id === g.broek.id) s -= 3;
          if (x.o.trui && x.o.trui.id === g.trui?.id) s -= 2.5;
          if (x.o.jas && x.o.jas.id === g.jas?.id) s -= 1.2;
          if (x.o.schoen.id === g.schoen.id) s -= 1.2;
          if (x.o.acc && x.o.acc.id === g.acc?.id) s -= 0.6;
        }
        if (mag && s > bs) { bs = s; best = x; }
      }
      if (!best) return;
      gekozen.push(best.o);
    }
  };
  kies(pool, 1);
  // Eén outfit draait om iets dat je weinig draagt, als dat er goed uitziet. Wie het minst aan de beurt was, gaat voor.
  const weinig = ok.filter(i => draagt(i) === 'weinig').map(i => ({ i, n: (i.cat === 'acc' ? 1000 : 0) + (kansen[i.id] || 0) + toeval() * 0.9 })).sort((a, b) => a.n - b.n).slice(0, 8);
  if (!vast && gekozen.length === 1 && aantal > 1 && !lijst(gekozen[0]).includes(weinig[0]?.i)) {
    for (const { i } of weinig) {
      const alleen = [T, B, S, TR, J, A].map(l => l.some(x => x.cat === i.cat) ? [i] : l);
      kies(bouw(...alleen).filter(x => x.o[i.cat] === i && !eerder.has(sleutel(ids(x.o)))), 2, 5.5);
      if (gekozen.length > 1) break;
    }
  }
  kies(pool);
  if (gekozen.length < aantal && eerder.size) { op = true; pool = e; kies(pool); }
  if (gekozen.length < aantal) meldingen.push({ soort: 'variatie', tekst: teWeinig(gekozen.length, T, B, S, vast) });
  const gebruikt = new Set();
  return { outfits: gekozen.map(o => ({ ...ids(o), zin: waarom(o, gel, w, gebruikt) })), meldingen, op };
}
const stijlLaag = o => (sub(o.boven)?.f || 3) + (sub(o.broek)?.f || 3) + (sub(o.schoen)?.f || 3) < 8;
export const ids = o => Object.fromEntries(PLEKKEN.filter(p => o[p]).map(p => [p, o[p].id]));

function teWeinig(n, T, B, S, vast) {
  const krap = [[T.length, 'bovenstuk', 'boven'], [B.length, 'broek', 'broek'], [S.length, 'paar schoenen', 'schoen']].filter(x => x[2] !== vast?.cat).sort((a, b) => a[0] - b[0])[0][1];
  return `${n === 1 ? 'Er is maar één goede outfit' : `Er zijn maar ${n || 'geen'} duidelijk verschillende outfits`} mogelijk met dit weer en deze gelegenheid. Met een extra ${krap} heb je meer keus.`;
}

/** Zegt eerlijk wat er mist. */
export function watOntbreekt(items, gel, w, vast) {
  const uit = [], g = gelegenheid(gel);
  const voor = gel === 'eten' ? 'om uit eten te gaan' : `voor ${g.bij}`;
  for (const c of VAST) {
    if (c === vast?.cat) continue;
    const heb = items.filter(i => i.cat === c), juist = heb.filter(i => i.gelegenheden?.includes(gel)), goed = juist.filter(i => weerOk(i, w));
    if (goed.length) continue;
    const naam = { boven: 'bovenstuk', broek: 'broek', schoen: 'schoenen' }[c], geen = c === 'schoen' ? 'geen schoenen' : `geen ${naam}`;
    uit.push({ soort: 'mist', tekst: !heb.length ? `Er ${c === 'schoen' ? 'zitten' : 'zit'} nog ${geen} in je kast.`
      : !juist.length ? `Je hebt ${geen} ${voor}. Pas bij een kledingstuk de gelegenheden aan of voeg iets toe.`
      : `Je hebt ${geen} ${voor} die ${c === 'schoen' ? 'geschikt zijn' : 'geschikt is'} bij ${w.temp} graden${w.regen ? ' en regen' : ''}.` });
  }
  if (uit.length) return uit;
  const ok = items.filter(i => vast?.cat === i.cat ? i.id === vast.id : past(i, gel, w)), max = c => Math.max(0, ...ok.filter(i => i.cat === c).map(punten));
  const tekort = warmteNodig(w.temp) - ['boven', 'trui', 'broek', 'jas'].reduce((s, c) => s + max(c), 0);
  if (tekort > 1.5) {
    const mist = max('jas') < 5 ? 'een warme jas' : max('trui') < 3 ? 'een warme trui' : 'een warmer bovenstuk';
    uit.push({ soort: 'koud', tekst: `Voor ${w.temp} graden zijn deze outfits aan de koude kant. In je kast ontbreekt ${mist} ${voor}.` });
  }
  if (w.regen && !ok.some(i => i.cat === 'jas' && i.regen)) uit.push({ soort: 'regen', tekst: `Het gaat regenen, maar je hebt geen regenbestendige jas ${voor}${w.temp > 13 ? ' bij deze temperatuur' : ''}.` });
  return uit;
}

/** Eerlijk zeggen als het gekozen stuk niet bij het weer of de gelegenheid past. Anders leeg. */
export function bezwaar(i, gel, w) {
  const mv = sub(i)?.mv, zin = [];
  if (!weerOk(i, w)) {
    const nat = w.regen && (i.materiaal === 'Suède' || i.sub === 'slippers'), koud = isKort(i) || i.sub === 'slippers' || i.sub === 'tanktop', wat = nat ? (mv ? 'kunnen niet goed tegen regen' : 'kan niet goed tegen regen') : `${mv ? 'zijn' : 'is'} eigenlijk te ${koud ? 'koud' : 'warm'} voor ${w.temp} graden`;
    zin.push(`${Hfd(met(i))} ${wat}.`);
  }
  if (!i.gelegenheden?.includes(gel)) zin.push(`Bij ${zin.length ? 'dit stuk' : met(i)} heb je ${gelegenheid(gel).naam} niet aangevinkt als gelegenheid.`);
  return zin.join(' ');
}

/** Andere stukken voor één plek in de outfit, beste eerst. De rest blijft staan. */
export function alternatieven(items, outfit, plek, gel, w) {
  const vast = { ...outfit }, huidig = outfit[plek]?.id;
  delete vast[plek];
  const ok = items.filter(i => past(i, gel, w)), voorraad = { regenjas: ok.some(i => i.cat === 'jas' && i.regen) };
  return ok.filter(i => i.cat === plek && i.id !== huidig && magSamen({ ...vast, [plek]: i }))
    .map(i => ({ i, s: score(lijst({ ...vast, [plek]: i }), gel, w, voorraad) }))
    .sort((a, b) => b.s - a.s).map(x => x.i);
}

// ---------- de zin erbij ----------
const naamIn = i => (sub(i)?.naam || categorie(i.cat).een).toLowerCase().replace('slippers of sandalen', 'slippers').replace('gebreide trui', 'trui').replace(/^t-shirt/, 'T-shirt');
const met = i => `${sub(i)?.art || 'de'} ${kleur(hoofd(i))?.bijv || ''} ${naamIn(i)}`.replace(/\s+/g, ' ');
const Hfd = s => s[0].toUpperCase() + s.slice(1);
const ww = (i, enkel, meer) => sub(i)?.mv ? meer : enkel;

/** Een zin over wat je weinig draagt in deze outfit, of niets. */
export function kans(o) {
  const st = lijst(o), i = st.find(x => draagt(x) === 'weinig'), fav = st.find(x => draagt(x) === 'vaak');
  return i ? `${Hfd(met(i))} draag je weinig. ${fav ? `Probeer ${sub(i)?.mv ? 'ze' : sub(i)?.art === 'het' ? 'het' : 'hem'} eens met ${met(fav)}, een van je favorieten.` : 'Een goed moment om dat te veranderen.'}` : '';
}

export function waarom(o, gel, w, gebruikt = new Set()) {
  const st = lijst(o), z = [], { boven: t, broek: b, schoen: sc, trui: tr, jas: j, acc: a } = o;
  const groot = st.filter(i => i.cat !== 'acc'), kleurig = groot.filter(i => !isNeutraal(hoofd(i))), zicht = tr || t;
  const verschil = Math.abs(L(hoofd(zicht)) - L(hoofd(b))), fams = new Set(groot.map(i => kleur(hoofd(i))?.fam));
  const patroonStuk = groot.filter(i => bont(i) && i.cat !== 'schoen');
  const zeg = (soort, gewicht, tekst) => z.push({ soort, gewicht, tekst });

  if (w.regen && j?.regen) zeg('regen', 5, `${Hfd(met(j))} houdt de regen tegen${tr ? ` en ${met(tr)} houdt je warm` : sc.regen ? ` en ${met(sc)} houden je voeten droog` : ''}.`);
  if (w.temp <= 9 && tr && j && j.warmte === 3) zeg('koud', 4.6, `${Hfd(met(tr))} onder ${met(j)} is warm genoeg voor ${w.temp} graden.`);
  if (patroonStuk.length === 1 && groot.length > 2) zeg('patroon', 4.4, `${patroon(patroonStuk[0].patroon).de} van ${sub(patroonStuk[0])?.art || 'de'} ${naamIn(patroonStuk[0])} valt op, omdat de rest effen is.`);
  const wijde = groot.filter(i => heeftPasvorm(i.cat) && wijd(i) >= 2);
  if (wijde.length === 1 && (wijde[0] === b || wijde[0] === zicht)) zeg('pasvorm', 4.3, `${Hfd(sub(wijde[0])?.art || 'de')} ${pasvorm(wijde[0]).bijv} ${naamIn(wijde[0])} valt op, omdat de rest niet wijd is.`);
  if (kleurig.length === 1) zeg('accent', 4.2, `${Hfd(met(kleurig[0]))} ${ww(kleurig[0], 'geeft', 'geven')} kleur, de rest blijft rustig.`);
  if (a?.sub === 'riem' && hoofd(a) === hoofd(sc) && isLeer(sc)) zeg('riem', 4.1, `De riem en de ${naamIn(sc)} hebben dezelfde kleur, dat oogt verzorgd.`);
  if (j?.sub === 'colbert') zeg('colbert', 4, `Het colbert maakt ${met(b)} meteen netter.`);
  if (fams.size === 1 || (fams.size === 2 && fams.has('wit'))) zeg('toon', 3.9, `De kleuren liggen dicht bij elkaar, zodat het één rustig geheel is.`);
  if (w.temp >= 22 && t.warmte === 1) zeg('warm', 3.8, `${Hfd(met(t))} is licht genoeg voor ${w.temp} graden${isKort(b) ? ', net als de korte broek' : ''}.`);
  if (verschil > 0.3) zeg('contrast', 3.6, L(hoofd(zicht)) > L(hoofd(b)) ? `${Hfd(met(zicht))} steekt mooi licht af tegen ${met(b)}.` : `${Hfd(met(zicht))} geeft een mooi contrast met ${met(b)}.`);
  if (tr && L(hoofd(t)) - L(hoofd(tr)) > 0.2) zeg('laag', 3.4, `${Hfd(met(t))} komt licht onder ${met(tr)} uit en geeft zo diepte.`);
  if (hoofd(sc) === 'wit') zeg('wit', 3.2, `${Hfd(met(sc))} houden ${met(b)} fris.`);
  zeg('basis', 2, `${Hfd(met(zicht))} en ${met(b)} zijn een rustige basis ${gel === 'vrij' ? 'voor een vrije dag' : gel === 'eten' ? 'om uit eten te gaan' : 'voor ' + gelegenheid(gel).bij}.`);
  z.sort((p, q) => (q.gewicht - (gebruikt.has(q.soort) ? 3 : 0)) - (p.gewicht - (gebruikt.has(p.soort) ? 3 : 0)));
  gebruikt.add(z[0].soort);
  return z[0].tekst;
}
