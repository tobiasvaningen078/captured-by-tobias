// Tabblad Kast en het beheer (back-up, voorbeelden).
import { CATEGORIEEN, VAKKEN, vakVan, KLEUREN, SEIZOENEN, GELEGENHEDEN, PASVORMEN, DRAAG, draagt, heeftPasvorm, kleur, sub, patroon, pasvorm } from './data.js';
import * as db from './db.js';
import { staat, klaar, wachtend, inTeVullen, eigen, herlaad, laadFotos, vergeetFoto } from './store.js';
import { rij, voegToe, start } from './wachtrij.js';
import { maakBackup, slaOp, openBackup, zetTerug, herinner } from './backup.js';
import { laadVoorbeelden, wisVoorbeelden } from './voorbeelden.js';
import { leesTegoed, tegoedTekst, openTegoed } from './tegoed.js';
import { openFormulier } from './formulier.js';
import { esc, $, chips, venster, vraag, toast, icoon } from './ui.js';

const f = { cat: 'alles', zoek: '', kleur: '', seizoen: '', gel: '', pas: '', draag: '' };
let el, tip = false;
const kapot = i => i.knip === 'mislukt' && i.status === 'invullen';
const datum = t => new Date(t).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });

export const naam = i => sub(i)?.naam || 'Kledingstuk';
export const omschrijving = i => [kleur(i.kleuren?.[0])?.naam, heeftPasvorm(i.cat) && pasvorm(i)?.id !== 'normaal' && pasvorm(i)?.naam.toLowerCase(), i.patroon !== 'effen' && patroon(i.patroon)?.naam.toLowerCase(), i.merk].filter(Boolean).join(', ');
export const tegel = (i, doe = 'open') => `<button type="button" class="tegel" data-doe="${doe}" data-id="${i.id}">
  <span class="vlak ${i.beeld === 'orig' ? '' : 'vrij'}"><img data-id="${i.id}" data-soort="thumb" alt="">${i.voorbeeld ? '<em>Voorbeeld</em>' : ''}${draagt(i) === 'gewoon' ? '' : `<em class="merkje ${draagt(i)}">${draagt(i) === 'vaak' ? 'Favoriet' : 'Weinig'}</em>`}</span>
  <b>${esc(naam(i))}</b><small>${esc(omschrijving(i))}</small></button>`;

export async function begin(sectie) {
  el = sectie;
  tip = navigator.standalone === false && !(await db.leesMeta('tipGezien'));
  el.innerHTML = `<header><h1>Kast</h1><button type="button" class="rond" data-doe="beheer" aria-label="Back-up en beheer">${icoon('beheer')}</button></header>
    <div class="meldingen"></div>
    <div class="toevoegen"><button type="button" class="knop vol" data-doe="camera">Maak een foto</button><button type="button" class="knop" data-doe="kies">Kies foto's</button></div>
    <div class="zoekrij"><label class="zoek">${icoon('zoek')}<input type="search" placeholder="Zoek in je kast" aria-label="Zoek in je kast" enterkeyhint="search" autocomplete="off"></label>
      <button type="button" class="rond" data-doe="filter" aria-label="Filter">${icoon('filter')}</button></div>
    <button type="button" class="tekst markeer" data-doe="markeer" hidden>Markeer favorieten en wat je weinig draagt</button>
    <nav class="catbalk" aria-label="Categorie"></nav>
    <div class="stukken"></div>
    <input type="file" accept="image/*" capture="environment" data-in="camera" hidden>
    <input type="file" accept="image/*" multiple data-in="kies" hidden>`;
  el.addEventListener('click', klik);
  el.addEventListener('change', async e => {
    if (!e.target.dataset.in) return;
    const files = [...e.target.files]; e.target.value = '';
    if (!files.length) return;
    const r = await voegToe(files);
    if (r.vol) toast('Je toestel heeft te weinig ruimte. Niet alle foto\'s zijn opgeslagen.');
    else if (r.fout) toast(r.fout === 1 ? 'Eén foto kon niet worden gelezen.' : `${r.fout} foto's konden niet worden gelezen.`);
  });
  $('input[type=search]', el).addEventListener('input', e => { f.zoek = e.target.value; tekenStukken(); });
}

export async function teken() { await tekenMeldingen(); tekenStukken(); }

async function tekenMeldingen() {
  const m = [], w = wachtend().length, i = inTeVullen(), h = await herinner(), g = await leesTegoed();
  if (tip) m.push(`<div class="melding"><p><b>Zet Mijn Kast eerst op je beginscherm.</b> Tik in Safari op Delen en kies "Zet op beginscherm". Doe dit voordat je kleding toevoegt: de app op je beginscherm heeft een eigen opslag.</p><button type="button" class="tekst" data-doe="tipweg">Begrepen</button></div>`);
  if (rij.invoer) m.push(balk(`Foto ${rij.invoer.n} van ${rij.invoer.totaal} opslaan`, rij.invoer.n / rij.invoer.totaal, 'Laat de app nog even open.'));
  else if (rij.bezig) m.push(balk(`Foto ${rij.klaar + 1} van ${rij.totaal} uitknippen`, rij.klaar / rij.totaal, 'Je kunt intussen al gegevens invullen.'));
  else if (w) m.push(`<div class="melding"><p>${rij.pauze || `${w === 1 ? 'Er wacht nog 1 foto' : `Er wachten nog ${w} foto's`} op uitknippen.`}</p><button type="button" class="tekst" data-doe="verder">Ga verder</button></div>`);
  if (i.length) m.push(`<div class="melding accent"><p><b>${i.length === 1 ? '1 kledingstuk is klaar om in te vullen.' : `${i.length} kledingstukken zijn klaar om in te vullen.`}</b>${i.some(kapot) ? ' Bij een deel is het uitknippen niet gelukt. Die kun je zelf uitknippen.' : ''}</p>
    <div class="wachtrij">${i.slice(0, 12).map(x => `<button type="button" data-doe="invul" data-id="${x.id}" aria-label="Vul in"><img data-id="${x.id}" data-soort="thumb" alt=""></button>`).join('')}</div>
    <button type="button" class="knop vol" data-doe="reeks">Vul gegevens in</button></div>`);
  if (g?.laag && !(await db.leesMeta('tegoedGezien') === (g.op ? 'op' : 'laag'))) m.push(`<div class="melding"><p><b>${tegoedTekst(g)}</b> Koop bij in Google AI Studio als je Maak netter wilt blijven gebruiken.</p><div class="rijtje"><button type="button" class="tekst" data-doe="saldo">Ik heb bijgekocht</button><button type="button" class="tekst" data-doe="saldoweg">Begrepen</button></div></div>`);
  if (h) m.push(`<div class="melding"><p><b>Tijd voor een back-up.</b> ${h.laatste ? `De laatste was op ${datum(h.laatste)}.` : 'Je hebt er nog geen gemaakt.'} Zonder back-up ben je alles kwijt als je de app verwijdert of je iPhone stukgaat.</p><div class="rijtje"><button type="button" class="tekst" data-doe="beheer">Maak back-up</button><button type="button" class="tekst" data-doe="later">Herinner me over een week</button></div></div>`);
  if (staat.items.some(x => x.voorbeeld)) m.push(`<div class="melding"><p>Je kast is gevuld met getekende voorbeeldkleding, zodat je alles kunt proberen.</p><button type="button" class="tekst" data-doe="wisvb">Verwijder alle voorbeelden</button></div>`);
  $('.meldingen', el).innerHTML = m.join('');
  laadFotos($('.meldingen', el), true);
}
const balk = (t, deel, sub) => `<div class="melding" role="status"><p><b>${t}</b> ${sub}</p><progress max="1" value="${deel}"></progress></div>`;

function gefilterd() {
  const z = f.zoek.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return klaar().filter(i => (f.cat === 'alles' || vakVan(i)?.id === f.cat) && (!f.kleur || i.kleuren?.includes(f.kleur)) && (!f.seizoen || i.seizoenen?.includes(f.seizoen)) && (!f.gel || i.gelegenheden?.includes(f.gel)) && (!f.pas || (heeftPasvorm(i.cat) && pasvorm(i)?.id === f.pas)) && (!f.draag || draagt(i) === f.draag)
    && z.every(w => [naam(i), CATEGORIEEN.find(c => c.id === i.cat)?.naam, vakVan(i)?.naam, ...(i.kleuren || []).map(k => kleur(k)?.naam), patroon(i.patroon)?.naam, heeftPasvorm(i.cat) && pasvorm(i)?.naam, i.materiaal, i.merk, i.maat, i.notitie].join(' ').toLowerCase().includes(w)));
}

function tekenStukken() {
  const alle = klaar(), tel = v => alle.filter(i => vakVan(i) === v).length;
  if (f.cat !== 'alles' && !tel(VAKKEN.find(v => v.id === f.cat))) f.cat = 'alles'; // het laatste stuk uit dit vak is weg
  const l = gefilterd(), actief = [f.kleur, f.seizoen, f.gel, f.pas, f.draag].filter(Boolean).length;
  const balkje = $('.catbalk', el), x = balkje.scrollLeft;
  balkje.innerHTML = [{ id: 'alles', naam: 'Alles' }, ...VAKKEN.filter(tel)].map(c => { const n = c.id === 'alles' ? alle.length : tel(c); return `<button type="button" data-doe="cat" data-w="${c.id}" aria-pressed="${f.cat === c.id}">${c.naam} <span>${n}</span></button>`; }).join('');
  balkje.scrollLeft = x;
  $('[data-doe=filter]', el).classList.toggle('aan', actief > 0);
  $('[data-doe=filter]', el).setAttribute('aria-label', actief ? `Filter, ${actief} actief` : 'Filter');
  $('.markeer', el).hidden = !alle.length;
  const doel = $('.stukken', el);
  if (!alle.length) doel.innerHTML = `<div class="leeg"><h2>Je kast is nog leeg</h2><p>Leg een kledingstuk plat op een egale ondergrond en maak een foto van bovenaf. De achtergrond verdwijnt vanzelf.</p></div>`;
  else if (!l.length) doel.innerHTML = `<div class="leeg"><h2>Niets gevonden</h2><p>Geen kledingstuk past bij deze keuze.</p><button type="button" class="knop" data-doe="allesweer">Toon alles</button></div>`;
  else doel.innerHTML = VAKKEN.filter(c => l.some(i => vakVan(i) === c)).map(c => `<section><h2>${c.naam}</h2><div class="raster">${l.filter(i => vakVan(i) === c).map(i => tegel(i)).join('')}</div></section>`).join('')
    + (actief || f.zoek ? '<button type="button" class="tekst" data-doe="allesweer">Wis zoeken en filters</button>' : '');
  laadFotos(doel);
}

async function klik(e) {
  const b = e.target.closest('[data-doe]'); if (!b) return;
  switch (b.dataset.doe) {
    case 'open': case 'invul': return openFormulier(b.dataset.id);
    case 'reeks': return openFormulier(inTeVullen()[0].id, { reeks: true });
    case 'camera': case 'kies': if (rij.invoer) return toast('Wacht tot de vorige foto\'s zijn opgeslagen.'); return $(`[data-in=${b.dataset.doe}]`, el).click();
    case 'verder': return start();
    case 'cat': f.cat = b.dataset.w; return tekenStukken();
    case 'allesweer': Object.assign(f, { cat: 'alles', zoek: '', kleur: '', seizoen: '', gel: '', pas: '', draag: '' }); $('input[type=search]', el).value = ''; return tekenStukken();
    case 'filter': return openFilter();
    case 'markeer': return openMarkeer();
    case 'beheer': return openBeheer();
    case 'tipweg': tip = false; await db.zetMeta('tipGezien', true); return tekenMeldingen();
    case 'saldo': if (await openTegoed()) await tekenMeldingen(); return;
    case 'saldoweg': { const g = await leesTegoed(); await db.zetMeta('tegoedGezien', g?.op ? 'op' : 'laag'); return tekenMeldingen(); }
    case 'later': await db.zetMeta('backupLater', Date.now() + 7 * 864e5); return tekenMeldingen();
    case 'wisvb': return wisVb();
  }
}

async function wisVb() {
  const vb = staat.items.filter(i => i.voorbeeld);
  if (!await vraag('Voorbeelden verwijderen?', `Alle ${vb.length} voorbeelden verdwijnen. Je eigen kleding blijft staan.`, 'Verwijder voorbeelden', { gevaar: true })) return;
  await wisVoorbeelden(vb); vb.forEach(i => vergeetFoto(i.id)); await herlaad(); toast('Voorbeelden verwijderd.');
}

// Je hele kast snel markeren: kies bovenaan wat je aanwijst en tik dan op je kleding. Nog eens tikken haalt het weg.
function openMarkeer() {
  let soort = 'vaak', rijBewaar = Promise.resolve(), veranderd = false;
  const l = klaar(), nu = new Map(l.map(i => [i.id, draagt(i)]));
  const d = venster('', { soort: 'vol', titel: 'Markeer je kleding', dicht: () => { if (veranderd) rijBewaar.then(herlaad); } }), doel = $('.inhoud', d);
  d.classList.add('markeren');
  doel.innerHTML = `<div class="kiezer"></div>${VAKKEN.filter(c => l.some(i => vakVan(i) === c)).map(c => `<h3>${c.naam}</h3><div class="raster">${l.filter(i => vakVan(i) === c).map(i => tegel({ ...i, draag: 'gewoon' }, 'merk')).join('')}</div>`).join('')}<div class="voet"><button type="button" class="knop vol" data-sluit>Klaar</button></div>`;
  const t = () => {
    const n = [...nu.values()].filter(x => x === soort).length;
    $('.kiezer', doel).innerHTML = `${chips('soort', DRAAG.filter(x => x.id !== 'gewoon'), soort)}<p class="hint" role="status">${soort === 'vaak' ? 'Tik op wat je vaak draagt of extra leuk vindt.' : 'Tik op wat je te weinig draagt. Daar maakt de app outfits mee.'} ${n ? `${n} gekozen.` : ''}</p>`;
    for (const b of doel.querySelectorAll('.tegel')) {
      const w = nu.get(b.dataset.id); b.querySelector('.merkje')?.remove();
      b.setAttribute('aria-pressed', w === soort);
      if (w !== 'gewoon') b.querySelector('.vlak').insertAdjacentHTML('beforeend', `<em class="merkje ${w}">${w === 'vaak' ? 'Favoriet' : 'Weinig'}</em>`);
    }
  };
  doel.addEventListener('click', e => {
    const k = e.target.closest('[data-kies]'), b = e.target.closest('.tegel');
    if (k) soort = k.dataset.w;
    else if (b) {
      const id = b.dataset.id, w = nu.get(id) === soort ? 'gewoon' : soort;
      nu.set(id, w); veranderd = true;
      rijBewaar = rijBewaar.then(() => db.wijzig(id, { draag: w })).catch(x => { console.warn(x); toast('Bewaren lukte niet. Probeer het nog eens.'); });
    } else return;
    t();
  });
  t(); laadFotos(doel);
}

function openFilter() {
  const d = venster('', { titel: 'Filter' }), doel = $('.inhoud', d);
  const t = () => {
    const gebruikt = new Set(klaar().flatMap(i => i.kleuren || []));
    doel.innerHTML = `<fieldset><legend>Kleur</legend><div class="kleuren">${KLEUREN.filter(k => gebruikt.has(k.id)).map(k => `<button type="button" class="kleur" data-kies="kleur" data-w="${k.id}" aria-pressed="${f.kleur === k.id}"><i style="background:${k.hex}" class="${f.kleur === k.id ? 'een' : ''}"></i>${k.naam}</button>`).join('')}</div></fieldset>
      <fieldset><legend>Seizoen</legend>${chips('seizoen', SEIZOENEN, f.seizoen)}</fieldset><fieldset><legend>Gelegenheid</legend>${chips('gel', GELEGENHEDEN, f.gel)}</fieldset><fieldset><legend>Hoe vaak draag je het?</legend>${chips('draag', DRAAG, f.draag)}</fieldset><fieldset><legend>Hoe valt het?</legend>${chips('pas', PASVORMEN, f.pas)}</fieldset>
      <div class="knoppen"><button type="button" class="knop vol" data-sluit>Toon ${gefilterd().length} ${gefilterd().length === 1 ? 'kledingstuk' : 'kledingstukken'}</button><button type="button" class="knop" data-wis>Wis filters</button></div>`;
  };
  doel.addEventListener('click', e => {
    const k = e.target.closest('[data-kies]');
    if (k) f[k.dataset.kies] = f[k.dataset.kies] === k.dataset.w ? '' : k.dataset.w;
    else if (e.target.closest('[data-wis]')) f.kleur = f.seizoen = f.gel = f.pas = f.draag = '';
    else return;
    const y = doel.scrollTop; t(); doel.scrollTop = y; tekenStukken();
  });
  t();
}

async function openBeheer() {
  const d = venster('', { titel: 'Back-up en beheer' }), doel = $('.inhoud', d);
  let klaarBestand = null, bezig = '';
  const t = async () => {
    const laatste = await db.leesMeta('backup'), n = eigen().length, vb = staat.items.some(i => i.voorbeeld);
    let ruimte = ''; try { const s = await navigator.storage.estimate(); if (s.usage) ruimte = `De app gebruikt nu ongeveer ${Math.max(1, Math.round(s.usage / 1e6))} MB op dit toestel.`; } catch { /* niet belangrijk */ }
    doel.innerHTML = `<h3>Back-up maken</h3><p>${laatste ? `Laatste back-up: ${datum(laatste)}.` : 'Je hebt nog geen back-up gemaakt.'} ${n ? 'Je kleding, foto\'s, koffers en bewaarde outfits komen in één bestand.' : 'Voeg eerst eigen kleding toe. Voorbeelden gaan niet mee in de back-up.'}</p>
      ${bezig ? `<p role="status"><b>${bezig}</b></p>` : klaarBestand ? `<p><b>Je back-up is klaar (${Math.max(0.1, klaarBestand.size / 1e6).toFixed(1).replace('.', ',')} MB).</b> Bewaar hem in Bestanden, bijvoorbeeld in iCloud Drive.</p><button type="button" class="knop vol" data-b="op">Bewaar het bestand</button>`
        : `<button type="button" class="knop vol" data-b="maak" ${n ? '' : 'disabled'}>Maak back-up</button>`}
      <h3>Back-up terugzetten</h3><p>Kledingstukken uit het bestand komen in je kast. Wat er al staat, blijft staan. Staat een stuk er al in, dan wordt het de versie uit de back-up.</p>
      <button type="button" class="knop" data-b="terug" ${bezig ? 'disabled' : ''}>Kies een back-upbestand</button><input type="file" accept=".zip,application/zip" hidden>
      <h3>Voorbeeldkleding</h3><p>${vb ? 'Er staat getekende voorbeeldkleding in je kast.' : 'Er staat geen voorbeeldkleding in je kast.'}</p>
      <button type="button" class="knop" data-b="${vb ? 'wis' : 'laad'}">${vb ? 'Verwijder alle voorbeelden' : 'Zet voorbeelden in mijn kast'}</button>
      <h3>Privacy</h3><p>Je kleding en foto's staan alleen op dit toestel. Voor het weer gaat je plaats, reisbestemming of locatie naar de weerdienst Open-Meteo. Gebruik je de stylist of Vul in met AI, dan gaan je kledinglijst of de foto van dat kledingstuk naar Claude. Gebruik je Maak netter, dan gaat de foto van dat kledingstuk naar Google. ${ruimte}</p>`;
  };
  doel.addEventListener('click', async e => {
    const b = e.target.closest('[data-b]')?.dataset.b; if (!b || bezig) return;
    try {
      if (b === 'maak') {
        bezig = 'Back-up maken'; await t();
        const r = await maakBackup((a, z) => { const p = $('[role=status] b', doel); if (p) p.textContent = `Back-up maken, ${a} van ${z}`; });
        klaarBestand = r.bestand; bezig = ''; await t();
      } else if (b === 'op') { if (await slaOp(klaarBestand)) { klaarBestand = null; toast('Back-up bewaard.'); await t(); teken(); } }
      else if (b === 'terug') $('input[type=file]', doel).click();
      else if (b === 'wis') { await wisVb(); await t(); }
      else if (b === 'laad') { await laadVoorbeelden(); await herlaad(); toast('Voorbeelden toegevoegd.'); await t(); }
    } catch (x) { console.warn(x); bezig = ''; await t(); toast('Dat lukte niet. Probeer het nog eens.'); }
  });
  doel.addEventListener('change', async e => {
    const file = e.target.files?.[0]; if (!file) return; e.target.value = '';
    try {
      const b = await openBackup(file);
      if (!await vraag('Back-up terugzetten?', `Deze back-up van ${datum(b.gemaakt)} bevat ${b.items.length} ${b.items.length === 1 ? 'kledingstuk' : 'kledingstukken'}.`, 'Zet terug')) return;
      db.vraagBlijvend(); bezig = 'Terugzetten'; await t();
      const r = await zetTerug(b, (a, z) => { const p = $('[role=status] b', doel); if (p) p.textContent = `Terugzetten, ${a} van ${z}`; });
      b.items.forEach(i => vergeetFoto(i.id)); await herlaad(); start();
      toast(r.fout ? `${r.gelukt} teruggezet, ${r.fout} niet gelukt.` : r.gelukt === 1 ? '1 kledingstuk teruggezet.' : `${r.gelukt} kledingstukken teruggezet.`);
    } catch (x) { console.warn(x); toast(x.message || 'Terugzetten lukte niet.'); }
    finally { bezig = ''; await t(); }
  });
  await t();
}
