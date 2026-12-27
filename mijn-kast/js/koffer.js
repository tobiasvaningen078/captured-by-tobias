// De koffer: waar ga je heen, wat voor weer wordt het, welke outfits gaan mee en wat moet erin.
import { GELEGENHEDEN, CATEGORIEEN } from './data.js';
import * as db from './db.js';
import { klaar, laadFotos } from './store.js';
import { ids, sleutel, waarom, watOntbreekt, PLEKKEN } from './regels.js';
import { pakIn, andereDag } from './inpakken.js';
import { reisWeer, zoekPlaats, vandaag, schuif } from './weer.js';
import { kaart, vol, heel, openVervang } from './kaart.js';
import * as bewaard from './bewaard.js';
import { naam, omschrijving } from './kast.js';
import { esc, $, chips, venster, vraag, toast, icoon } from './ui.js';

const MAX = 21;
let koffers = [];
const sla = () => db.zetMeta('koffers', koffers);
const dag = (d, opties) => { const [j, m, n] = d.split('-').map(Number); return new Date(j, m - 1, n).toLocaleDateString('nl-NL', opties); };
const lang = d => { const t = dag(d, { weekday: 'long', day: 'numeric', month: 'long' }); return t[0].toUpperCase() + t.slice(1); };
const periode = k => k.dagen.length === 1 ? dag(k.van, { day: 'numeric', month: 'long' }) : `${dag(k.van, { day: 'numeric', month: 'long' })} tot en met ${dag(k.dagen.at(-1).weer.voor, { day: 'numeric', month: 'long' })}`;
const dagen = n => n === 1 ? '1 dag' : `${n} dagen`;
const weerZin = w => `${w.bron === 'normaal' ? 'Meestal ' : ''}${w.min === undefined ? w.temp : w.min === w.max ? w.max : `${w.min} tot ${w.max}`}°, ${w.regen ? 'kans op regen' : 'droog'}${w.min === undefined || w.temp === w.max ? '' : `. Voelt als ${w.temp}°`}`;

/** Alle koffers, of meteen een nieuwe als er nog geen is. */
export async function openKoffers(dicht) {
  koffers = await db.leesMeta('koffers') || [];
  const d = venster('', { soort: 'vol', titel: 'Mijn koffers', dicht }), el = $('.inhoud', d);
  const t = () => {
    el.innerHTML = `<p>Vertel waar je heen gaat en hoe lang. De app kijkt naar het weer daar en zoekt outfits uit met kleding die je kunt combineren, zodat je weinig hoeft mee te nemen.</p>
      <button type="button" class="knop vol nieuwekoffer" data-doe="nieuw">Pak een nieuwe koffer</button>
      ${koffers.length ? `<h3>Bewaarde koffers</h3><ul class="plaatsen">${koffers.map(k => `<li><button type="button" data-doe="open" data-id="${esc(k.id)}"><b>${esc(k.plek.naam)}</b> <small>${dagen(k.dagen.length)}, ${periode(k)}</small></button></li>`).join('')}</ul>` : ''}`;
  };
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-doe]'); if (!b) return;
    if (b.dataset.doe === 'nieuw') openNieuw(t);
    if (b.dataset.doe === 'open') openKoffer(koffers.find(k => k.id === b.dataset.id), t);
  });
  t();
}

// ---------- nieuwe koffer ----------
function openNieuw(ververs) {
  let tekst = '', plek = null, plaatsen = null, van = schuif(vandaag(), 1), aantal = 3, gel = 'vrij', fout = '', bezig = '', zelf = null;
  const d = venster('', { soort: 'vol', titel: 'Nieuwe koffer' }), el = $('.inhoud', d);
  const t = () => {
    const y = el.scrollTop;
    el.innerHTML = `${plek ? `<fieldset><legend>Waar ga je heen?</legend><div class="metstuk"><p><b>${esc(plek.naam)}</b><small>${esc(plek.regio || '')}</small></p><button type="button" class="tekst" data-doe="anders">Wijzig</button></div></fieldset>`
      : `<form class="plaats"><label>Waar ga je heen?<input name="plaats" value="${esc(tekst)}" placeholder="Bijvoorbeeld Barcelona" autocomplete="off" enterkeyhint="search"></label><button class="knop" ${bezig ? 'disabled' : ''}>Zoek</button></form>
        ${plaatsen ? `<ul class="plaatsen">${plaatsen.map((p, i) => `<li><button type="button" data-doe="plek" data-i="${i}"><b>${esc(p.naam)}</b> <small>${esc(p.regio)}</small></button></li>`).join('')}</ul>` : ''}`}
      <label>Wanneer vertrek je?<input type="date" name="van" value="${van}" min="${vandaag()}" max="${schuif(vandaag(), 0, 1)}"></label>
      <h3>Hoeveel dagen ga je?</h3><div class="zelf"><button type="button" class="rond" data-doe="min" aria-label="Een dag minder">${icoon('min')}</button><output>${aantal}</output><button type="button" class="rond" data-doe="plus" aria-label="Een dag meer">${icoon('plus')}</button></div>
      <fieldset><legend>Wat ga je vooral doen?</legend>${chips('gel', GELEGENHEDEN, gel)}<p class="hint per">Straks kun je dit per dag veranderen, bijvoorbeeld voor een avond uit eten.</p></fieldset>
      ${zelf ? `<fieldset><legend>Welk weer verwacht je daar?</legend><div class="zelf"><button type="button" class="rond" data-doe="kouder" aria-label="Kouder">${icoon('min')}</button><output>${zelf.temp}°</output><button type="button" class="rond" data-doe="warmer" aria-label="Warmer">${icoon('plus')}</button></div>${chips('regen', [{ id: 'nee', naam: 'Droog' }, { id: 'ja', naam: 'Regen' }], zelf.regen ? 'ja' : 'nee')}</fieldset>` : ''}
      ${fout ? `<p class="let" role="alert">${esc(fout)}</p>` : ''}
      <div class="knoppen"><button type="button" class="knop vol" data-doe="pak" ${bezig ? 'disabled' : ''}>${bezig || (zelf ? 'Pak in met dit weer' : 'Pak mijn koffer in')}</button>${zelf && !bezig && plek?.lat !== undefined ? '<button type="button" class="knop" data-doe="weer">Probeer het weer opnieuw op te halen</button>' : ''}</div>`;
    el.scrollTop = y;
  };
  const zoek = async () => {
    if (tekst.trim().length < 2) { fout = 'Vul eerst een plaats in.'; return t(); }
    bezig = 'Plaats zoeken'; fout = ''; plaatsen = null; t();
    try { plaatsen = await zoekPlaats(tekst); if (!plaatsen.length) { plaatsen = null; fout = 'Deze plaats is niet gevonden. Controleer de spelling.'; } }
    catch (x) { console.warn(x); plek = { naam: tekst.trim() }; zelf = { temp: 15, regen: false }; fout = 'Zoeken lukt nu niet. Kies zelf welk weer je daar verwacht.'; }
    bezig = ''; if (d.open) t();
  };
  const pak = async () => {
    if (!plek) return plaatsen ? (fout = 'Tik eerst de juiste plaats aan.', t()) : zoek();
    if (!/^\d{4}-\d\d-\d\d$/.test(van) || van < vandaag() || van > schuif(vandaag(), 0, 1)) { fout = 'Kies een vertrekdatum tussen vandaag en een jaar vooruit.'; return t(); }
    fout = '';
    let weer;
    if (zelf) weer = Array.from({ length: aantal }, (_, i) => ({ bron: 'zelf', ...zelf, voor: schuif(van, i) }));
    else {
      bezig = 'Het weer opzoeken'; t();
      try { weer = await reisWeer(plek, van, aantal); }
      catch (x) { console.warn(x); if (!d.open) return; bezig = ''; zelf = { temp: 15, regen: false }; fout = 'Het weer ophalen lukte niet. Kies zelf welk weer je daar verwacht, of probeer het opnieuw.'; return t(); }
      if (!d.open) return;
    }
    bezig = 'Outfits uitzoeken'; t();
    await new Promise(r => setTimeout(r, 60)); // laat de tekst eerst zien
    const k = { id: 'koffer-' + Date.now(), plek, van, gepakt: [], gemaakt: Date.now(), dagen: weer.map(w => ({ gel, weer: w, outfit: null, zin: '', gezien: [] })) };
    vul(k);
    koffers = [k, ...koffers]; await sla();
    d.sluit(); ververs(); openKoffer(k, ververs);
  };
  el.addEventListener('input', e => { if (e.target.name === 'plaats') tekst = e.target.value; if (e.target.name === 'van') van = e.target.value; });
  el.addEventListener('submit', e => { e.preventDefault(); if (!bezig) zoek(); });
  el.addEventListener('click', e => {
    const k = e.target.closest('[data-kies]'), b = e.target.closest('[data-doe]'), a = b?.dataset.doe;
    if (bezig) return;
    if (k) { if (k.dataset.kies === 'gel') gel = k.dataset.w; else zelf.regen = k.dataset.w === 'ja'; return t(); }
    if (a === 'plek') { plek = plaatsen[+b.dataset.i]; plaatsen = null; fout = ''; zelf = null; t(); }
    if (a === 'anders') { plek = null; zelf = null; fout = ''; t(); }
    if (a === 'min' || a === 'plus') { aantal = Math.max(1, Math.min(MAX, aantal + (a === 'plus' ? 1 : -1))); t(); $(`[data-doe=${a}]`, el).focus({ preventScroll: true }); }
    if (a === 'kouder' || a === 'warmer') { zelf.temp = Math.max(-20, Math.min(40, zelf.temp + (a === 'warmer' ? 1 : -1))); t(); $(`[data-doe=${a}]`, el).focus({ preventScroll: true }); }
    if (a === 'weer') { zelf = null; pak(); }
    if (a === 'pak') pak();
  });
  t();
}

/** Zoekt voor alle dagen outfits uit. */
function vul(k) {
  const uit = pakIn(klaar(), k.dagen), gebruikt = new Set();
  k.dagen.forEach((d, i) => zet(d, uit[i], gebruikt));
}
function zet(d, o, gebruikt) {
  d.outfit = o ? ids(o) : null; d.zin = o ? waarom(o, d.gel, d.weer, gebruikt) : '';
  if (o) d.gezien = [...d.gezien, sleutel(d.outfit)].slice(-60);
}

// ---------- één koffer ----------
const goed = d => d.outfit && heel(d.outfit);
// Alles wat mee moet, met het aantal dagen dat je het draagt.
function inhoud(k) {
  const tel = new Map();
  for (const d of k.dagen) if (goed(d)) for (const i of Object.values(vol(d.outfit))) tel.set(i.id, { i, n: (tel.get(i.id)?.n || 0) + 1 });
  return CATEGORIEEN.flatMap(c => [...tel.values()].filter(x => x.i.cat === c.id));
}
const extra = n => [['ondergoed', `Ondergoed voor ${dagen(n)}`], ['sokken', `Sokken voor ${dagen(n)}`], ['nacht', 'Nachtkleding'], ['toilet', 'Toilettas'], ['oplader', 'Oplader van je telefoon']].map(([id, naam]) => ({ id: 'los-' + id, naam }));

function openKoffer(k, ververs) {
  let blad = 'outfits', bezig = false;
  const d = venster('', { soort: 'vol', titel: k.plek.naam, dicht: ververs }), el = $('.inhoud', d);
  d.classList.add('outfitlijst');
  const bewaar = () => sla().catch(x => { console.warn(x); toast('Bewaren lukte niet. Probeer het nog eens.'); });
  const t = (boven) => {
    const y = el.scrollTop, mee = inhoud(k), n = k.dagen.length, soort = new Set(k.dagen.map(x => x.weer.bron)), los = extra(n), af = [...mee.map(x => x.i.id), ...los.map(x => x.id)], klaarN = af.filter(x => k.gepakt.includes(x)).length;
    const boven7 = mee.some(x => x.i.cat === 'boven' && x.n > 1);
    el.innerHTML = `<div class="samen"><b>${mee.length} ${mee.length === 1 ? 'kledingstuk' : 'kledingstukken'} voor ${dagen(n)}</b><small>${periode(k)}</small></div>
      ${soort.has('normaal') ? `<p class="let">${soort.has('net') ? 'Voor een deel van de dagen' : 'Voor deze dagen'} is er nog geen weersverwachting. Je ziet wat voor weer het daar de afgelopen drie jaar meestal was. Werk het weer bij als je bijna gaat.</p>` : ''}
      ${soort.has('zelf') ? '<p class="let">Je hebt het weer voor deze reis zelf gekozen.</p>' : ''}
      ${boven7 ? '<p class="let">Je draagt een bovenstuk meer dan één keer. Neem iets extra mee of was onderweg.</p>' : ''}
      <div class="blad">${chips('blad', [{ id: 'outfits', naam: 'Outfits' }, { id: 'lijst', naam: 'Paklijst' }], blad)}</div>
      ${blad === 'outfits' ? k.dagen.map(perDag).join('') : `<p class="hint" role="status">${klaarN} van ${af.length} ingepakt.</p><ul class="paklijst">${mee.map(({ i, n }) => regel(i.id, `<img data-id="${i.id}" data-soort="thumb" alt="">`, naam(i), [omschrijving(i), n > 1 ? `${n} dagen` : ''].filter(Boolean).join(', '))).join('')}</ul>
        <h3>Vergeet ook niet</h3><ul class="paklijst">${los.map(x => regel(x.id, '', x.naam, '')).join('')}</ul>`}
      <div class="knoppen">${k.plek.lat === undefined ? '' : `<button type="button" class="knop" data-doe="weer" ${bezig ? 'disabled' : ''}>${bezig ? 'Het weer opzoeken' : 'Werk het weer bij'}</button>`}<button type="button" class="knop" data-doe="opnieuw">Zoek alle outfits opnieuw uit</button></div>
      <button type="button" class="tekst gevaar" data-doe="weg">Verwijder deze koffer</button>`;
    el.scrollTop = boven ? 0 : y; laadFotos(el);
  };
  const regel = (id, beeld, tekst, klein) => `<li><label>${beeld}<span><b>${esc(tekst)}</b>${klein ? `<small>${esc(klein)}</small>` : ''}</span><input type="checkbox" data-pak="${esc(id)}" ${k.gepakt.includes(id) ? 'checked' : ''}></label></li>`;
  const perDag = (x, i) => {
    const kop = `<div class="dagkop"><h3>${lang(x.weer.voor)}</h3><p class="hint">${weerZin(x.weer)}</p><label>Wat ga je doen?<select data-dag="${i}">${GELEGENHEDEN.map(g => `<option value="${g.id}" ${g.id === x.gel ? 'selected' : ''}>${g.naam}</option>`).join('')}</select></label></div>`;
    if (goed(x)) return `<section class="dag">${kop}${x.anders ? '<p class="let">Het weer is veranderd sinds deze outfit is gemaakt. Kijk of hij nog past, of vraag een andere.</p>' : ''}${kaart({ ...x.outfit, zin: x.zin }, i, { knoppen: `<button type="button" class="tekst" data-doe="ander" data-n="${i}">Andere outfit</button>${bewaard.knop(x.outfit, i)}` })}</section>`;
    const m = x.outfit ? ['Van deze outfit zit niet alles meer in je kast.'] : watOntbreekt(klaar(), x.gel, x.weer).map(y => y.tekst);
    return `<section class="dag">${kop}<ul class="mist">${(m.length ? m : ['Voor deze dag is geen goede outfit gevonden.']).map(y => `<li>${esc(y)}</li>`).join('')}</ul><button type="button" class="tekst" data-doe="ander" data-n="${i}">Zoek een outfit</button></section>`;
  };
  // Zoekt één dag opnieuw uit, liefst met wat al in de koffer zit.
  const ander = (i, wis) => {
    const x = k.dagen[i], alle = k.dagen.map(y => goed(y) ? vol(y.outfit) : null);
    if (wis) x.gezien = [];
    let o = andereDag(klaar(), x, i, alle, x.gezien);
    if (!o && x.gezien.length) { x.gezien = goed(x) ? [sleutel(x.outfit)] : []; o = andereDag(klaar(), x, i, alle, x.gezien); if (o) toast('Je hebt alles gezien, dus ik begin opnieuw.'); }
    if (!o && goed(x) && !wis) return toast('Er is geen andere outfit mogelijk voor deze dag.');
    zet(x, o); x.anders = false; bewaar(); t();
  };
  el.addEventListener('change', e => {
    const { pak, dag: nr } = e.target.dataset;
    if (pak) { k.gepakt = e.target.checked ? [...k.gepakt, pak] : k.gepakt.filter(x => x !== pak); bewaar(); $('[role=status]', el).textContent = $('[role=status]', el).textContent.replace(/^\d+/, el.querySelectorAll('[data-pak]:checked').length); }
    if (nr !== undefined) { k.dagen[+nr].gel = e.target.value; ander(+nr, true); }
  });
  el.addEventListener('click', async e => {
    const c = e.target.closest('[data-kies=blad]'), b = e.target.closest('[data-doe]'), a = b?.dataset.doe, n = +b?.dataset.n;
    if (c) { blad = c.dataset.w; return t(); }
    if (a === 'ander') ander(n);
    if (a === 'bewaar') { const x = k.dagen[n]; await bewaard.wissel({ ...x.outfit, zin: x.zin }, { gel: x.gel, weer: x.weer, plaats: k.plek.naam }); t(); }
    if (a === 'vervang') {
      const x = k.dagen[n], mee = new Set(k.dagen.filter((y, i) => i !== n && goed(y)).flatMap(y => PLEKKEN.map(p => y.outfit[p]).filter(Boolean)));
      openVervang(vol(x.outfit), b.dataset.p, x.gel, x.weer, o => { zet(x, o); x.anders = false; bewaar(); t(); }, mee);
    }
    if (a === 'opnieuw' && await vraag('Alles opnieuw?', 'Alle outfits in deze koffer worden vervangen. Outfits die je los hebt bewaard, blijven staan.', 'Zoek opnieuw uit')) { k.dagen.forEach(x => { x.anders = false; }); vul(k); await bewaar(); t(true); }
    if (a === 'weer') {
      if (k.van < vandaag()) return toast('Deze reis is al begonnen of voorbij.');
      bezig = true; t();
      try {
        const w = await reisWeer(k.plek, k.van, k.dagen.length); let m = 0;
        k.dagen.forEach((x, i) => { if (Math.abs(w[i].temp - x.weer.temp) >= 4 || w[i].regen !== x.weer.regen) { x.anders = true; m++; } x.weer = w[i]; });
        await bewaar(); toast(m ? `Het weer is bijgewerkt. Bij ${dagen(m)} is het duidelijk anders.` : 'Het weer is bijgewerkt. Je outfits passen nog.');
      } catch (x) { console.warn(x); toast('Het weer ophalen lukte niet. Probeer het later nog eens.'); }
      bezig = false; if (d.open) t();
    }
    if (a === 'weg' && await vraag('Koffer verwijderen?', 'De paklijst en de outfits van deze reis verdwijnen. Je kleding en de outfits die je los hebt bewaard, blijven.', 'Verwijder', { gevaar: true })) { koffers = koffers.filter(x => x !== k); await bewaar(); d.sluit(); toast('Koffer verwijderd.'); }
  });
  t(true);
}
