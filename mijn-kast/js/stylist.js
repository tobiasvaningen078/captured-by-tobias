// Tabblad Stylist: sleutel instellen, chatten en "Wat mis ik?".
import { draagt } from './data.js';
import * as db from './db.js';
import { klaar, staat, laadFotos } from './store.js';
import { aiAan, sleutelEind, zetSleutel, wisSleutel, verbruik, AiFout } from './ai.js';
import { chat, watMisIk, omstandigheden } from './kenner.js';
import { PLEKKEN } from './regels.js';
import { leg, HOOGTE } from './collage.js';
import { naam, omschrijving } from './kast.js';
import { situatie } from './outfits.js';
import { esc, $, venster, vraag, toast, icoon } from './ui.js';

let el, gesprek = [], outfit = null, bezig = false, fout = '', concept = '', nr = 0;
const VRAGEN = ['Wat trek ik vandaag aan?', 'Welke kleuren in mijn kast combineren goed?', 'Wat draag ik naar een etentje?'];
const OVEROUTFIT = ['Wat vind je van deze outfit?', 'Hoe maak ik dit iets netter?', 'Welke andere schoenen kunnen hierbij?'];
// De stylist adviseert alleen echte kleding, dus geen voorbeelden.
const echt = () => klaar().filter(i => !i.voorbeeld);
const zoek = id => staat.items.find(i => i.id === id);
const vol = o => { const v = Object.fromEntries(PLEKKEN.filter(p => o[p]).map(p => [p, zoek(o[p])])); return Object.values(v).every(i => i?.status === 'klaar') ? v : null; };
const bewaar = () => db.zetMeta('chat', gesprek.slice(-40));
const geld = d => d < 0.005 && d > 0 ? 'minder dan 1 dollarcent' : `ongeveer $ ${d.toFixed(2).replace('.', ',')}`;

const STAPPEN = `<ol class="stappen"><li>Ga naar <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener">platform.claude.com</a> en log in.</li><li>Kies API keys en maak een nieuwe sleutel met de naam Mijn Kast.</li><li>Kopieer de sleutel en plak hem hieronder.</li></ol>
  <form class="sleutel"><label>API-sleutel<input name="sleutel" type="password" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="sk-ant-api" enterkeyhint="done"></label><p class="let" role="alert" hidden></p><button class="knop vol">Controleer en bewaar</button></form>`;
const PRIVACY = `<p>De sleutel staat alleen op dit toestel en zit niet in je back-up. Deel je toestel niet ontgrendeld, want wie erbij kan, kan ook bij de sleutel.</p>
  <p>Gebruik je de AI, dan gaan je kledinglijst, het weer, je vragen en bij het invullen de foto van dat kledingstuk naar Anthropic. Je locatie en notities niet.</p>`;

export async function begin(sectie) {
  el = sectie;
  gesprek = (await db.leesMeta('chat')) || [];
  el.addEventListener('click', klik);
  el.addEventListener('submit', e => { e.preventDefault(); if (e.target.matches('.sleutel')) stelIn(e.target); else stuur($('textarea', el).value); });
  el.addEventListener('input', e => { if (e.target.name === 'vraag') { concept = e.target.value; groei(e.target); } });
  el.addEventListener('keydown', e => { if (e.target.name === 'vraag' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); stuur(e.target.value); } });
  document.addEventListener('weer', () => { const w = $('.situatie', el); if (w) w.textContent = weerRegel(); });
}
const groei = t => { t.style.height = 'auto'; t.style.height = Math.min(180, t.scrollHeight + 3) + 'px'; };

async function stelIn(form, na) {
  const knop = $('button', form), p = $('.let', form), veld = $('input', form);
  if (!veld.value.trim() || knop.disabled) return;
  p.hidden = true; knop.disabled = true; knop.textContent = 'Controleren';
  try { await zetSleutel(veld.value); veld.value = ''; na?.(); teken(); toast('De sleutel werkt. De stylist is klaar voor gebruik.'); }
  catch (e) { if (!(e instanceof AiFout)) console.warn(e); p.textContent = e instanceof AiFout ? e.message : 'Bewaren lukte niet. Probeer het nog eens.'; p.hidden = false; knop.disabled = false; knop.textContent = 'Controleer en bewaar'; }
}

/** Vanuit het tabblad Outfits: praat verder over deze outfit. */
export function neemOutfit(o) { outfit = Object.fromEntries(PLEKKEN.filter(p => o[p]).map(p => [p, o[p]])); fout = ''; }

function weerRegel() {
  const { weer, plek } = situatie();
  return weer ? `Houdt rekening met ${weer.dag === 'morgen' ? 'morgen' : 'vandaag'}: ${weer.temp}° en ${weer.regen ? 'regen' : 'droog'}.` : plek ? 'Het weer wordt opgehaald.' : 'Kies bij Outfits het weer, dan houdt de stylist daar rekening mee.';
}
const plaatje = (o, spiegel) => {
  const v = vol(o);
  if (!v) return '<p class="hint">Een stuk uit deze outfit zit niet meer in je kast.</p>';
  return `<div class="chatoutfit"><div class="collage" style="aspect-ratio:100/${HOOGTE}">${leg(v, spiegel).map(p => `<span style="left:${p.l}%;top:${p.t / HOOGTE * 100}%;width:${p.w}%;height:${p.h / HOOGTE * 100}%;z-index:${p.z}"><img data-id="${v[p.plek].id}" data-soort="${v[p.plek].beeld}" alt=""></span>`).join('')}</div>
    <ul>${PLEKKEN.filter(p => v[p]).map(p => `<li><b>${esc(naam(v[p]))}</b> <small>${esc(omschrijving(v[p]))}</small></li>`).join('')}</ul></div>`;
};

export function teken() {
  if (!aiAan()) {
    el.innerHTML = `<header><h1>Stylist</h1></header><div class="uitlegvak"><h2>Koppel je Claude-sleutel</h2>
      <p>Daarna kun je hier vragen stellen over je kleding, zien wat je mist en nieuwe kleding laten invullen vanaf de foto. Je betaalt per vraag, meestal een paar dollarcent, vanaf je eigen tegoed.</p>${STAPPEN}<div class="hint">${PRIVACY}</div></div>`;
    return;
  }
  const n = echt().length;
  if (outfit && !vol(outfit)) outfit = null;
  el.innerHTML = `<header><h1>Stylist</h1><button type="button" class="rond" data-doe="instel" aria-label="Instellingen van de stylist">${icoon('beheer')}</button></header>
    ${n ? `<button type="button" class="weer mis" data-doe="mis"><span><b>Wat mis ik?</b><small>Laat je hele kast beoordelen</small></span><span class="tekst">Bekijk</span></button>
    <div class="gesprek">${gesprek.map((b, k) => b.wie === 'ik' ? `<p class="ik">${esc(b.tekst)}</p>` : `<div class="stylist" data-k="${k}">${b.tekst.split(/\n+/).map(t => `<p>${esc(t)}</p>`).join('')}${(b.outfits || []).map((o, m) => plaatje(o, m % 2 === 1)).join('')}</div>`).join('')}
      ${bezig ? '<p class="denkt" role="status">De stylist kijkt in je kast</p>' : ''}${fout ? `<p class="let" role="alert">${esc(fout)}</p>` : ''}</div>
    ${outfit ? `<div class="gekozen"><div class="kleintjes">${PLEKKEN.filter(p => outfit[p]).map(p => `<img data-id="${outfit[p]}" data-soort="thumb" alt="${esc(naam(zoek(outfit[p])))}">`).join('')}</div><span>We praten over deze outfit.</span><button type="button" class="tekst" data-doe="los">Laat los</button></div>` : ''}
    ${!bezig && (outfit || !gesprek.length) ? `<div class="chips voorzet">${(outfit ? OVEROUTFIT : echt().some(i => draagt(i) === 'weinig') ? [...VRAGEN, 'Hoe draag ik wat ik weinig draag?'] : VRAGEN).map(v => `<button type="button" class="chip" data-doe="voorzet">${v}</button>`).join('')}</div>` : ''}
    <form class="vraagvak"><textarea name="vraag" rows="2" aria-label="Je vraag" placeholder="Stel je vraag" enterkeyhint="send" maxlength="1500">${esc(concept)}</textarea><button class="knop vol" ${bezig ? 'disabled' : ''}>Vraag</button></form>
    <p class="hint situatie">${esc(weerRegel())}</p>${gesprek.length && !bezig ? '<button type="button" class="tekst" data-doe="wis">Begin een nieuw gesprek</button>' : ''}`
    : '<div class="leeg"><h2>Vul eerst je kast</h2><p>De stylist kijkt alleen naar je eigen kleding, niet naar de voorbeelden. Voeg op het tabblad Kast een paar stukken toe.</p></div>'}`;
  const t = $('textarea', el); if (t && concept) groei(t);
  laadFotos(el);
}

async function stuur(invoer) {
  const v = invoer.trim(), items = echt();
  if (!v || bezig || !items.length) return;
  const { weer, gel } = situatie(), mijn = ++nr, vorig = gesprek;
  gesprek = [...gesprek, { wie: 'ik', tekst: v, bij: omstandigheden({ weer, gel, outfit, items }) }];
  bezig = true; fout = ''; concept = ''; teken();
  $('.denkt', el)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  try {
    const a = await chat({ items, gesprek });
    if (mijn !== nr) return;
    gesprek = [...gesprek, { wie: 'stylist', tekst: a.antwoord, outfits: a.outfits }];
    await bewaar();
  } catch (e) {
    if (mijn !== nr) return;
    if (!(e instanceof AiFout)) console.warn(e);
    // De vraag komt terug in het tekstvak, zodat je hem niet opnieuw hoeft te typen.
    gesprek = vorig; concept = v; fout = e instanceof AiFout ? e.message : 'Dat lukte niet. Probeer het nog eens.';
  } finally {
    if (mijn === nr) { bezig = false; teken(); if (!el.hidden) (fout ? $('.vraagvak', el) : [...el.querySelectorAll('.ik')].at(-1))?.scrollIntoView({ block: fout ? 'center' : 'start', behavior: 'smooth' }); }
  }
}

async function klik(e) {
  const b = e.target.closest('[data-doe]'), a = b?.dataset.doe;
  if (a === 'voorzet') stuur(b.textContent);
  if (a === 'los') { outfit = null; teken(); }
  if (a === 'instel') openInstellingen();
  if (a === 'mis') openMis();
  if (a === 'wis' && await vraag('Nieuw gesprek?', 'Dit gesprek wordt gewist.', 'Begin opnieuw')) { nr++; gesprek = []; outfit = null; fout = ''; await bewaar(); teken(); scrollTo(0, 0); }
}

async function openInstellingen() {
  const v = await verbruik();
  const d = venster(`<h3>Verbruik deze maand</h3><p>${v.aantal ? `${v.aantal === 1 ? '1 vraag' : `${v.aantal} vragen`}, ${geld(v.kosten)}.` : 'Nog niets gebruikt.'} Dit is een schatting van dit toestel. Het echte bedrag staat op platform.claude.com.</p>
    <h3>Je sleutel</h3><p>Er is een sleutel ingesteld die eindigt op ${esc(sleutelEind())}.</p><button type="button" class="knop" data-w="weg">Verwijder de sleutel van dit toestel</button>
    <h3>Andere sleutel gebruiken</h3>${STAPPEN}<h3>Privacy</h3>${PRIVACY}`, { titel: 'Stylist instellen' });
  $('form', d).addEventListener('submit', e => { e.preventDefault(); stelIn(e.target, () => d.sluit()); });
  $('[data-w=weg]', d).onclick = async () => {
    if (!await vraag('Sleutel verwijderen?', 'De AI werkt dan niet meer op dit toestel. Je kast en je gesprek blijven staan. Trek de sleutel ook in op platform.claude.com als je hem niet meer gebruikt.', 'Verwijder', { gevaar: true })) return;
    nr++; bezig = false; await wisSleutel(); d.sluit(); teken(); scrollTo(0, 0);
  };
}

let misBezig = null; // loopt door als je het venster sluit, zodat je niet twee keer betaalt
async function openMis() {
  let r = await db.leesMeta('watMisIk'), melding = '';
  const d = venster('', { soort: 'vol', titel: 'Wat mis ik?' }), doel = $('.inhoud', d);
  const t = () => {
    const aantal = echt().length, dag = r && new Date(r.op).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' });
    doel.innerHTML = `${misBezig ? '<p class="denkt" role="status">De stylist bekijkt je hele kast. Dit kan een minuut duren, laat de app open.</p>' : ''}${melding ? `<p class="let" role="alert">${esc(melding)}</p>` : ''}
      ${r ? `<p class="zin">${esc(r.oordeel)}</p>${r.missend.map(m => `<section class="gemis"><h3>${esc(m.naam)}</h3><p>${esc(m.waarom)}</p>${m.outfits.map(o => { const v = vol(o); return v ? `<div class="metnieuw" role="img" aria-label="${esc(['Nieuw: ' + m.naam, ...PLEKKEN.filter(p => v[p]).map(p => naam(v[p]))].join(', '))}"><span class="nieuwstuk">${esc(m.naam)}</span>${PLEKKEN.filter(p => v[p]).map(p => `<img data-id="${v[p].id}" data-soort="thumb" alt="">`).join('')}</div>` : ''; }).join('')}</section>`).join('')}
        <p class="hint bekeken">Bekeken op ${dag}, toen je ${r.aantal} ${r.aantal === 1 ? 'kledingstuk' : 'kledingstukken'} had.${r.aantal === aantal ? '' : ` Nu heb je er ${aantal}.`}</p>` : misBezig ? '' : `<p>De stylist bekijkt al je ${aantal === 1 ? 'kleding, nu 1 stuk,' : `${aantal} kledingstukken`} en noemt hoogstens drie dingen die echt iets toevoegen. Mis je niets belangrijks, dan zegt hij dat ook.</p>`}
      ${misBezig ? '' : `<div class="knoppen"><button type="button" class="knop ${r ? '' : 'vol'}" data-w="kijk">${r ? 'Bekijk mijn kast opnieuw' : 'Bekijk mijn kast'}</button></div><p class="hint kosten">Kost ongeveer 10 dollarcent.</p>`}`;
    laadFotos(doel, true);
  };
  const wacht = async () => {
    melding = ''; t();
    try { r = await misBezig; } catch (e) { if (!(e instanceof AiFout)) console.warn(e); melding = e instanceof AiFout ? e.message : 'Dat lukte niet. Probeer het nog eens.'; }
    t(); doel.scrollTop = 0;
  };
  doel.addEventListener('click', e => {
    if (!e.target.closest('[data-w=kijk]') || misBezig) return;
    const items = echt();
    misBezig = watMisIk(items).then(async a => { const uit = { ...a, op: Date.now(), aantal: items.length }; await db.zetMeta('watMisIk', uit); return uit; }).finally(() => { misBezig = null; });
    wacht();
  });
  if (misBezig) wacht(); else t();
}
