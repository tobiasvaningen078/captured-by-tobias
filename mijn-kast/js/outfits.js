// Tabblad Outfits: gelegenheid, weer en drie outfits.
import { GELEGENHEDEN, draagt } from './data.js';
import * as db from './db.js';
import { klaar, laadFotos } from './store.js';
import { maakOutfits, waarom, bezwaar, magSamen, sleutel, ids } from './regels.js';
import { haalWeer, mijnPlek, zoekPlaats, vandaag } from './weer.js';
import { naam, omschrijving } from './kast.js';
import { kaart, vol, heel, openVervang } from './kaart.js';
import * as bewaard from './bewaard.js';
import { openKoffers } from './koffer.js';
import { aiAan } from './ai.js';
import { esc, $, chips, venster, toast, icoon } from './ui.js';

let el, s = { gel: 'vrij', weer: null, plek: null, dag: 'vandaag', outfits: [], gezien: [], meldingen: [], kansen: {}, gemerkt: '', met: '', metDag: '' }, bezigWeer = false, foutWeer = '', vraagNr = 0;
const bewaar = () => db.zetMeta('outfits', s);

export async function begin(sectie) {
  el = sectie;
  s = { ...s, ...(await db.leesMeta('outfits')) };
  if (s.weer?.bron === 'zelf' && s.weer.voor !== vandaag()) s.weer = null; // eigen keuze geldt één dag
  if (s.metDag !== vandaag()) s.met = ''; // wat je aan wilt, geldt één dag
  el.innerHTML = '<header><h1>Outfits</h1></header><div class="toevoegen extra"><button type="button" class="knop" data-doe="koffer">Pak mijn koffer</button><button type="button" class="knop" data-doe="bewaarde">Bewaarde outfits</button></div><div class="keuze"></div><div class="resultaat"></div>';
  await bewaard.begin();
  el.addEventListener('click', klik);
}

/** Wat de stylist moet weten. Een verlopen voorspelling telt niet mee. */
export const situatie = () => ({ weer: s.weer && s.weer.voor >= vandaag() ? s.weer : null, gel: s.gel, plek: s.plek });

// Verandert er iets aan je markeringen, dan maken we nieuwe outfits.
const gemerkt = () => klaar().filter(i => draagt(i) !== 'gewoon').map(i => i.id + draagt(i)).sort().join();
const past = o => magSamen(vol(o)) && Object.entries(vol(o)).every(([p, i]) => i.cat === p && (i.id === s.met || i.gelegenheden.includes(s.gel)));
const gekozenStuk = () => s.met ? klaar().find(i => i.id === s.met) : null;

/** Maak outfits rond één kledingstuk dat je graag aan wilt. */
export function neemStuk(i) {
  s.met = i.id; s.metDag = vandaag(); s.outfits = []; s.gezien = [];
  if (!i.gelegenheden.includes(s.gel)) s.gel = i.gelegenheden.includes('vrij') ? 'vrij' : i.gelegenheden[0] || s.gel;
  bewaar();
}

/** Wordt aangeroepen als het tabblad opent en als de kast verandert. */
export async function teken(open) {
  if (s.met && !gekozenStuk()) { s.met = ''; s.outfits = []; } // verwijderd uit de kast
  // De bewaarde voorspelling is van gisteren of ouder dan een uur: opnieuw ophalen.
  if (open && s.plek && s.weer?.bron !== 'zelf' && !bezigWeer && (!s.weer || s.weer.voor < vandaag() || (s.weer.dag === 'morgen' && s.weer.voor === vandaag()) || Date.now() - s.weer.opgehaald > 36e5)) weerOphalen();
  if (s.weer && (!s.outfits.length || s.gemerkt !== gemerkt() || !s.outfits.every(o => heel(o) && past(o)))) maak(false);
  scherm();
}

function maak(nieuw) {
  if (!s.weer) return;
  if (!nieuw) s.gezien = [];
  const r = maakOutfits(klaar(), s.gel, s.weer, { gezien: s.gezien, kansen: s.kansen, met: gekozenStuk() });
  if (r.op) { s.gezien = []; if (nieuw) toast('Je hebt alle goede combinaties gezien, dus ik begin opnieuw.'); }
  s.outfits = r.outfits; s.meldingen = r.meldingen;
  s.gemerkt = gemerkt();
  for (const i of r.outfits.flatMap(o => Object.values(vol(o)))) if (draagt(i) === 'weinig') s.kansen[i.id] = (s.kansen[i.id] || 0) + 1;
  s.gezien = [...s.gezien, ...r.outfits.map(sleutel)].slice(-300);
  bewaar();
}

function weerTekst() {
  const w = s.weer;
  if (bezigWeer) return ['Weer ophalen', s.plek?.naam || ''];
  if (!w) return ['Welk weer wordt het?', ''];
  if (w.bron === 'zelf') return [`${w.temp}°, ${w.regen ? 'regen' : 'droog'}`, 'Zelf gekozen voor vandaag'];
  return [`${w.min === w.max ? w.max : `${w.min} tot ${w.max}`}°, ${w.regen ? 'kans op regen' : 'droog'}`, `${w.dag === 'morgen' ? 'Morgen' : 'Vandaag'}, ${s.plek.naam}. Voelt als ${w.temp}°.`];
}

function scherm() {
  const [groot, klein] = weerTekst(), stuk = gekozenStuk();
  $('.keuze', el).innerHTML = `${stuk ? `<div class="metstuk"><img data-id="${stuk.id}" data-soort="thumb" alt=""><p>Outfits met <b>${esc(naam(stuk))}</b><small>${esc(omschrijving(stuk))}</small></p><button type="button" class="tekst" data-doe="los">Laat los</button></div>` : ''}<button type="button" class="weer" data-doe="weer"><span><b>${esc(groot)}</b>${klein ? `<small>${esc(klein)}</small>` : ''}</span><span class="tekst">${s.weer ? 'Wijzig' : 'Kies'}</span></button>
    ${foutWeer ? `<p class="let" role="status">${esc(foutWeer)}</p>` : ''}<h2 class="vraag">Waar ga je heen?</h2>${chips('gel', GELEGENHEDEN, s.gel)}`;
  laadFotos($('.keuze', el), true);
  const doel = $('.resultaat', el);
  if (!s.weer) { doel.innerHTML = bezigWeer ? '' : `<div class="leeg"><h2>Eerst het weer</h2><p>Dan weet ik of je een jas nodig hebt.</p><button type="button" class="knop vol" data-doe="weer">Kies het weer</button></div>`; return; }
  const m = [stuk && bezwaar(stuk, s.gel, s.weer), ...s.meldingen.map(x => x.tekst)].filter(Boolean).map(x => `<li>${esc(x)}</li>`).join('');
  doel.innerHTML = `${m ? `<ul class="mist">${m}</ul>` : ''}${s.outfits.map((o, n) => kaart(o, n, { knoppen: bewaard.knop(o, n) + (aiAan() ? `<button type="button" class="tekst" data-doe="stylist" data-n="${n}">Vraag de stylist</button>` : '') })).join('')}
    ${s.outfits.length ? '<button type="button" class="knop vol nieuw" data-doe="nieuw">Geef nieuwe outfits</button>' : '<div class="leeg"><h2>Nog geen outfit mogelijk</h2><p>Een outfit heeft minstens een bovenstuk, een broek en schoenen nodig die bij de gelegenheid en het weer passen.</p></div>'}`;
  laadFotos(doel);
}

async function klik(e) {
  const k = e.target.closest('[data-kies]'), b = e.target.closest('[data-doe]');
  if (k) { if (s.gel === k.dataset.w) return; s.gel = k.dataset.w; maak(false); bewaar(); return scherm(); }
  if (!b) return;
  if (b.dataset.doe === 'weer') openWeer();
  if (b.dataset.doe === 'los') { s.met = ''; maak(false); bewaar(); scherm(); }
  if (b.dataset.doe === 'nieuw') { maak(true); scherm(); $('.resultaat', el).scrollIntoView({ block: 'start' }); }
  if (b.dataset.doe === 'koffer') openKoffers(scherm);
  if (b.dataset.doe === 'bewaarde') bewaard.openBewaard(scherm);
  if (b.dataset.doe === 'bewaar') { const o = s.outfits[+b.dataset.n]; await bewaard.wissel(o, { gel: s.gel, weer: s.weer }); b.outerHTML = bewaard.knop(o, b.dataset.n); }
  if (b.dataset.doe === 'vervang') {
    const n = +b.dataset.n;
    openVervang(vol(s.outfits[n]), b.dataset.p, s.gel, s.weer, nieuw => {
      s.outfits[n] = { ...ids(nieuw), zin: waarom(nieuw, s.gel, s.weer) };
      s.gezien.push(sleutel(s.outfits[n])); bewaar(); scherm();
    });
  }
  if (b.dataset.doe === 'stylist') {
    const o = s.outfits[+b.dataset.n];
    if (Object.values(vol(o)).some(i => i.voorbeeld)) return toast('Hier zit voorbeeldkleding bij. De stylist kijkt alleen naar je eigen kleding.');
    document.dispatchEvent(new CustomEvent('naar-stylist', { detail: o }));
  }
}

async function weerOphalen() {
  const nr = ++vraagNr;
  bezigWeer = true; foutWeer = ''; scherm();
  try {
    const w = await haalWeer(s.plek, s.dag);
    if (nr !== vraagNr) return;
    const anders = !s.weer || s.weer.temp !== w.temp || s.weer.regen !== w.regen || s.weer.voor !== w.voor;
    s.weer = w; bezigWeer = false;
    if (anders || !s.outfits.length) maak(false);
    bewaar();
  } catch (e) {
    if (nr !== vraagNr) return;
    console.warn(e); bezigWeer = false;
    // Een verlopen voorspelling is misleidend: die gaat weg. Een van vandaag mag blijven staan.
    if (s.weer && (s.weer.dag !== s.dag || s.weer.voor < vandaag())) s.weer = null;
    foutWeer = s.weer ? 'Het nieuwste weer ophalen lukte niet. Je ziet de vorige voorspelling.' : 'Het weer ophalen lukte niet. Kies de temperatuur en regen zelf.';
    bewaar();
  }
  scherm();
  document.dispatchEvent(new Event('weer'));
}

function openWeer() {
  let temp = s.weer?.temp ?? 15, regen = !!s.weer?.regen, plaatsen = null, bericht = '', zoekt = false, tekst = '';
  const d = venster('', { titel: 'Het weer' }), doel = $('.inhoud', d);
  const t = () => {
    doel.innerHTML = `<fieldset><legend>Voor welke dag?</legend>${chips('dag', [{ id: 'vandaag', naam: 'Vandaag' }, { id: 'morgen', naam: 'Morgen' }], s.dag)}</fieldset>
      <h3>Haal de verwachting op</h3>${s.plek ? `<button type="button" class="knop vol" data-w="zelfde">Gebruik ${esc(s.plek.naam === 'Mijn locatie' ? 'mijn locatie' : s.plek.naam)}</button>` : ''}
      ${s.plek?.naam === 'Mijn locatie' ? '' : `<button type="button" class="knop ${s.plek ? '' : 'vol'}" data-w="hier">Gebruik mijn locatie</button>`}
      <form class="plaats"><label>Of vul een plaats in<input name="plaats" value="${esc(tekst)}" autocomplete="off" enterkeyhint="search"></label><button class="knop" ${zoekt ? 'disabled' : ''}>Zoek</button></form>
      ${bericht ? `<p class="let" role="status">${esc(bericht)}</p>` : ''}${plaatsen ? `<ul class="plaatsen">${plaatsen.map((p, i) => `<li><button type="button" data-w="plek" data-i="${i}"><b>${esc(p.naam)}</b> <small>${esc(p.regio)}</small></button></li>`).join('')}</ul>` : ''}
      <h3>Of kies het zelf</h3><div class="zelf"><button type="button" class="rond" data-w="min" aria-label="Kouder">${icoon('min')}</button><output>${temp}°</output><button type="button" class="rond" data-w="plus" aria-label="Warmer">${icoon('plus')}</button></div>
      ${chips('regen', [{ id: 'nee', naam: 'Droog' }, { id: 'ja', naam: 'Regen' }], regen ? 'ja' : 'nee')}
      <button type="button" class="knop" data-w="zelf">Gebruik ${temp}° en ${regen ? 'regen' : 'droog'}</button>`;
  };
  const neem = plek => { s.plek = plek; if (s.weer?.bron === 'zelf') s.weer = null; d.sluit(); weerOphalen(); };
  doel.addEventListener('input', e => { tekst = e.target.value; });
  doel.addEventListener('submit', async e => {
    e.preventDefault(); if (tekst.trim().length < 2) return;
    zoekt = true; bericht = 'Zoeken'; plaatsen = null; t();
    try { plaatsen = await zoekPlaats(tekst); bericht = plaatsen.length ? '' : 'Deze plaats is niet gevonden. Controleer de spelling.'; } catch (x) { console.warn(x); bericht = 'Zoeken lukt nu niet. Kies het weer hieronder zelf.'; }
    zoekt = false; t();
  });
  doel.addEventListener('click', async e => {
    const k = e.target.closest('[data-kies]'), w = e.target.closest('[data-w]')?.dataset.w;
    if (k) { if (k.dataset.kies === 'dag') s.dag = k.dataset.w; else regen = k.dataset.w === 'ja'; return t(); }
    if (w === 'min' || w === 'plus') { temp = Math.max(-15, Math.min(38, temp + (w === 'plus' ? 1 : -1))); t(); $(`[data-w=${w}]`, doel).focus(); }
    if (w === 'zelfde') neem(s.plek);
    if (w === 'plek') neem(plaatsen[+e.target.closest('[data-i]').dataset.i]);
    if (w === 'hier') { bericht = 'Locatie zoeken'; t(); try { const p = await mijnPlek(); if (d.open) neem(p); } catch (x) { bericht = x.message; t(); } }
    if (w === 'zelf') { vraagNr++; bezigWeer = false; foutWeer = ''; s.weer = { bron: 'zelf', temp, regen, voor: vandaag() }; maak(false); bewaar(); d.sluit(); scherm(); }
  });
  t();
}
