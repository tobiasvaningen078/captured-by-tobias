// Het scherm waarop je de gegevens van een kledingstuk invult of bewerkt.
import { CATEGORIEEN, KLEUREN, PATRONEN, MATERIALEN, SEIZOENEN, WARMTES, GELEGENHEDEN, PASVORMEN, DRAAG, heeftPasvorm, materiaalBij, categorie, voorinvulling } from './data.js';
import * as db from './db.js';
import { knipUit, stopKnipper, maakThumb, draai, alsBlob, voorAi } from './foto.js';
import { herlaad, inTeVullen, vergeetFoto, staat } from './store.js';
import { rij } from './wachtrij.js';
import { openKnippen } from './knippen.js';
import { openNetter } from './netter.js';
import { aiAan, AiFout } from './ai.js';
import { leesFoto } from './kenner.js';
import { esc, $, chips, venster, vraag, toast } from './ui.js';

const LEZEN = 'AI bekijkt de foto';
const mat = MATERIALEN.map(m => ({ id: m, naam: m }));

export async function openFormulier(id, { reeks = false } = {}) {
  const bron = staat.items.find(i => i.id === id);
  if (!bron) return;
  const nieuw = bron.status !== 'klaar';
  const v = { // het concept: pas bij Bewaar wordt er iets opgeslagen
    cat: bron.cat, sub: bron.sub, kleuren: [...(bron.kleuren || bron.voorstel || [])], patroon: bron.patroon || 'effen', pasvorm: bron.pasvorm || 'normaal',
    materiaal: bron.materiaal || '', seizoenen: [...(bron.seizoenen || [])], warmte: bron.warmte || 0, gelegenheden: [...(bron.gelegenheden || [])],
    merk: bron.merk || '', maat: bron.maat || '', notitie: bron.notitie || '', regen: !!bron.regen, draag: bron.draag || 'gewoon', beeld: bron.beeld, verh: bron.verh,
  };
  const zelf = new Set(nieuw ? [] : ['warmte', 'gelegenheden', 'seizoenen', 'regen']); // hier heb je zelf voor gekozen
  if (bron.materiaal) zelf.add('materiaal');
  // Merken die je al gebruikte, de meest gebruikte eerst.
  const tel = new Map();
  for (const i of staat.items) if (i.merk) tel.set(i.merk, (tel.get(i.merk) || 0) + 1);
  const merken = [...tel].sort((a, b) => b[1] - a[1]).slice(0, 8).map(x => x[0]);
  const fotos = {}; // gewijzigde foto's
  let eigenLijn = null, aiTekst = '';
  let mislukt = bron.knip === 'mislukt', bezig = false, meer = !nieuw, dirty = false, url;
  const lees = async soort => soort in fotos ? fotos[soort] : await db.leesFoto(id + '/' + soort);

  const d = venster('<div class="form"></div>', { soort: 'vol', titel: nieuw ? 'Vul de gegevens in' : 'Kledingstuk', dicht: () => { url && URL.revokeObjectURL(url); } });
  const el = $('.form', d);
  const heeftCut = !!(await db.leesFoto(id + '/cut'));
  let cutEr = heeftCut, netEr = !!(await db.leesFoto(id + '/net'));
  const eigenFoto = () => v.beeld === 'net' ? (cutEr ? 'cut' : 'orig') : v.beeld;

  function teken() {
    const c = v.cat && categorie(v.cat), over = inTeVullen().filter(i => i.id !== id).length;
    const kort = KLEUREN.find(k => k.id === v.kleuren[0])?.naam;
    el.innerHTML = `
      <div class="fotovak"><img alt="Foto van het kledingstuk" ${url ? `src="${url}"` : ''} class="${v.beeld === 'orig' ? '' : 'vrij'}">${bezig ? `<p class="bezig">${bezig}</p>` : ''}</div>
      ${mislukt && v.beeld === 'orig' ? '<p class="let">Het uitknippen is bij deze foto niet gelukt. Knip hem zelf uit, of gebruik de originele foto.</p><button type="button" class="knop zelfknip" data-doe="zelf">Knip zelf uit</button>' : ''}
      ${bron.voorbeeld ? '<p class="let">Dit is een getekend voorbeeld, geen echt kledingstuk.</p>' : ''}
      ${nieuw ? '' : '<button type="button" class="knop vol metdit" data-doe="outfit">Maak hier een outfit mee</button>'}
      <div class="fotoknoppen">
        ${bron.voorbeeld ? '' : `<button type="button" class="tekst" data-doe="netter">${v.beeld === 'net' ? 'Maak opnieuw netter' : 'Maak netter'}</button>`}
        ${netEr && v.beeld !== 'net' ? '<button type="button" class="tekst" data-doe="net">Gebruik nette foto</button>' : ''}
        ${bron.voorbeeld || v.beeld === 'net' || (mislukt && v.beeld === 'orig') ? '' : `<button type="button" class="tekst" data-doe="zelf">${cutEr ? 'Knip zelf bij' : 'Knip zelf uit'}</button>`}
        ${eigenLijn && v.beeld === 'cut' ? '<button type="button" class="tekst" data-doe="eigen">Gebruik mijn eigen lijn</button>' : ''}
        <button type="button" class="tekst" data-doe="draai">Kwartslag draaien</button>
        ${bron.voorbeeld ? '' : v.beeld === 'cut' ? '<button type="button" class="tekst" data-doe="orig">Gebruik originele foto</button>'
          : cutEr ? '<button type="button" class="tekst" data-doe="cut">Gebruik uitgeknipte foto</button>'
          : v.beeld === 'net' ? '<button type="button" class="tekst" data-doe="orig">Gebruik originele foto</button>'
          : '<button type="button" class="tekst" data-doe="knip">Probeer uitknippen opnieuw</button>'}
      </div>
      ${nieuw && aiAan() ? `${aiTekst ? `<p class="let ailet" role="status">${esc(aiTekst)}</p>` : ''}<button type="button" class="knop ${v.sub ? '' : 'vol'} aiknop" data-doe="ai" ${bezig ? 'disabled' : ''}>${bezig === LEZEN ? 'Even geduld' : aiTekst ? 'Laat AI opnieuw kijken' : 'Vul in met AI'}</button>` : ''}
      <fieldset><legend>Wat is het?</legend><div class="cats">${CATEGORIEEN.map(x => `<button type="button" class="chip" data-kies="cat" data-w="${x.id}" aria-pressed="${v.cat === x.id}">${x.naam}</button>`).join('')}</div></fieldset>
      ${c ? `<fieldset><legend>Welk soort?</legend>${chips('sub', c.subs, v.sub)}</fieldset>` : ''}
      ${v.sub ? `
      <fieldset><legend>Kleur</legend><p class="hint">${v.kleuren.length ? `Hoofdkleur: ${kort}${v.kleuren[1] ? `, ook: ${KLEUREN.find(k => k.id === v.kleuren[1])?.naam}` : ''}. ${nieuw && bron.voorstel?.length ? 'Voorgesteld op basis van de foto.' : 'Tik een kleur aan of uit, maximaal twee.'}` : 'Kies eerst de hoofdkleur, daarna eventueel een tweede.'}</p>
        <div class="kleuren">${KLEUREN.map(k => { const n = v.kleuren.indexOf(k.id); return `<button type="button" class="kleur" data-kies="kleur" data-w="${k.id}" aria-pressed="${n >= 0}"><i style="background:${k.hex}" class="${n === 0 ? 'een' : n === 1 ? 'twee' : ''}"></i>${k.naam}</button>`; }).join('')}</div></fieldset>
      ${heeftPasvorm(v.cat) ? `<fieldset><legend>Hoe valt het?</legend>${chips('pasvorm', PASVORMEN, v.pasvorm)}</fieldset>` : ''}
      <fieldset><legend>Patroon</legend>${chips('patroon', PATRONEN, v.patroon)}</fieldset>
      <fieldset><legend>Hoe warm is het?</legend>${chips('warmte', WARMTES, v.warmte)}</fieldset>
      <fieldset><legend>Waarvoor draag je het?</legend>${chips('gelegenheden', GELEGENHEDEN, v.gelegenheden, { meer: true })}</fieldset>
      <fieldset><legend>Hoe vaak draag je het?</legend>${chips('draag', DRAAG, v.draag)}</fieldset>
      <fieldset><legend>Merk <span>niet verplicht</span></legend>${merken.length ? chips('merk', merken.map(m => ({ id: m, naam: m })), v.merk.trim()) : ''}<input name="merk" value="${esc(v.merk)}" aria-label="Merk" placeholder="Typ een merk" autocomplete="off" autocapitalize="words" enterkeyhint="done"></fieldset>
      <details ${meer ? 'open' : ''}><summary>Meer gegevens <span>niet verplicht</span></summary>
        <fieldset><legend>Seizoen</legend>${chips('seizoenen', SEIZOENEN, v.seizoenen, { meer: true })}</fieldset>
        <fieldset><legend>Materiaal</legend>${chips('materiaal', mat, v.materiaal)}</fieldset>
        ${v.cat === 'jas' || v.cat === 'schoen' ? `<fieldset><legend>Kan het tegen regen?</legend>${chips('regen', [{ id: 'ja', naam: 'Ja' }, { id: 'nee', naam: 'Nee' }], v.regen ? 'ja' : 'nee')}</fieldset>` : ''}
        <label>Maat<input name="maat" value="${esc(v.maat)}" autocomplete="off" autocapitalize="characters" enterkeyhint="done"></label>
        <label>Notitie<textarea name="notitie" rows="3">${esc(v.notitie)}</textarea></label>
      </details>` : ''}
      <button type="button" class="tekst gevaar" data-doe="weg">Verwijder dit kledingstuk</button>
      <div class="voet">${v.sub ? `<button type="button" class="knop vol" data-doe="bewaar">${reeks && over ? `Bewaar en ga door, nog ${over}` : 'Bewaar'}</button>` : `<p>${v.cat ? 'Kies het soort om verder te gaan.' : 'Kies eerst wat het is.'}</p>`}</div>`;
    $('details', el)?.addEventListener('toggle', e => { meer = e.target.open; });
  }
  async function toonFoto() {
    const f = await lees(v.beeld);
    if (url) URL.revokeObjectURL(url);
    url = f ? URL.createObjectURL(alsBlob(f)) : '';
    teken();
  }

  // Claude vult de velden in, jij controleert en bewaart. Wat je zelf al koos, blijft staan.
  async function vulIn() {
    if (bezig) return;
    if (eigenFoto() === 'orig' && !await vraag('Originele foto sturen?', 'Deze foto is niet uitgeknipt. Alles wat erop staat, ook de achtergrond, gaat dan naar Claude.', 'Stuur de foto', { nee: 'Niet sturen' })) return;
    bezig = LEZEN; teken();
    try {
      const r = await leesFoto({ data: await voorAi(await lees(eigenFoto())), kleuren: bron.voorstel || [] });
      if (!d.open) return;
      if (!r.kledingstuk) { aiTekst = 'Op deze foto is geen kledingstuk te herkennen. Vul het zelf in.'; return; }
      if (!zelf.has('sub') && (!zelf.has('cat') || r.cat === v.cat)) { v.cat = r.cat; v.sub = r.sub; }
      for (const k of ['patroon', 'pasvorm']) if (!zelf.has(k)) v[k] = r[k];
      if (r.cat === v.cat) for (const k of ['materiaal', 'warmte', 'gelegenheden', 'seizoenen', 'regen']) if (!zelf.has(k)) v[k] = r[k];
      if (!zelf.has('kleur')) v.kleuren = r.kleuren;
      if (r.merk && !v.merk.trim()) v.merk = merken.find(m => m.toLowerCase() === r.merk.toLowerCase()) || r.merk;
      if (v.sub && !v.warmte) Object.assign(v, voorinvulling(v.cat, v.sub));
      aiTekst = `Ingevuld door AI. ${r.onzeker.length ? `Twijfel over: ${r.onzeker.join(', ')}. Kijk dat goed na.` : 'Controleer of het klopt.'}`;
      meer = dirty = true;
    } catch (e) { if (!(e instanceof AiFout)) console.warn(e); aiTekst = e instanceof AiFout ? e.message : 'Dat lukte niet. Vul het zelf in of probeer het nog eens.'; }
    finally { bezig = false; if (d.open) { const y = $('.inhoud', d).scrollTop; teken(); $('.inhoud', d).scrollTop = y; } }
  }

  async function foto(actie) {
    if (bezig) return;
    try {
      if (actie === 'draai') {
        bezig = 'Draaien'; eigenLijn = null; teken();
        for (const s of ['orig', 'cut', 'masker', 'net']) { const f = await lees(s); if (f) fotos[s] = await draai(f); }
      } else if (actie === 'knip') {
        if (rij.bezig) return toast('Wacht even, er worden nog andere foto\'s uitgeknipt.');
        bezig = 'Uitknippen'; teken();
        const r = await knipUit(await lees('orig')); stopKnipper();
        if (r.mislukt) { mislukt = true; toast('Het uitknippen lukt niet bij deze foto.'); return; }
        fotos.cut = r.cut; fotos.masker = null; cutEr = true; mislukt = false; v.beeld = 'cut';
        if (!v.kleuren.length) v.kleuren = r.kleuren;
      } else if (actie === 'zelf' || actie === 'eigen') {
        if (actie === 'eigen') { bezig = 'Even geduld'; teken(); }
        const r = actie === 'eigen' ? await eigenLijn() : await openKnippen(await lees('orig'), await lees('masker'));
        if (!r) return;
        eigenLijn = r.eigen || null;
        fotos.cut = r.cut; fotos.masker = r.masker; cutEr = true; mislukt = false; v.beeld = 'cut';
        // Een beter uitgeknipte foto geeft ook een beter kleurvoorstel, tenzij je zelf al koos.
        if (nieuw && !zelf.has('kleur') && r.kleuren.length) v.kleuren = r.kleuren;
      } else if (actie === 'netter') {
        if (rij.bezig) return toast('Wacht even, er worden nog andere foto\'s uitgeknipt.');
        const soort = eigenFoto(), r = await openNetter(v, { foto: await lees(soort), geknipt: soort === 'cut' });
        if (!r) return;
        fotos.net = r.net; netEr = true; v.beeld = 'net';
      } else v.beeld = actie;
      const t = await maakThumb(await lees(v.beeld));
      fotos.thumb = t.thumb; v.verh = t.verh; dirty = true;
    } catch (e) { toast(e.message === 'NET' ? 'Hiervoor is de eerste keer internet nodig.' : 'Dat lukte niet met deze foto.'); console.warn(e); }
    finally { bezig = false; await toonFoto(); }
  }

  async function bewaar(knop) {
    if (bezig) return;
    const mist = !v.kleuren.length ? 'Kies nog een hoofdkleur.' : !v.gelegenheden.length ? 'Kies minstens één gelegenheid.' : '';
    if (mist) return toast(mist);
    knop.disabled = true;
    try {
      if (v.beeld === 'orig' && !fotos.thumb && !bron.cat) { const t = await maakThumb(await lees('orig')); v.verh = t.verh; }
      await db.wijzig(id, { ...v, pasvorm: heeftPasvorm(v.cat) ? v.pasvorm : '', merk: v.merk.trim(), maat: v.maat.trim(), notitie: v.notitie.trim(), status: 'klaar', knip: mislukt ? 'mislukt' : 'ok' }, fotos);
      vergeetFoto(id); await herlaad(); dirty = false; d.sluit();
      const volgende = reeks && inTeVullen()[0];
      if (volgende) openFormulier(volgende.id, { reeks }); else toast('Bewaard in je kast.');
    } catch (e) { console.warn(e); knop.disabled = false; toast(e?.name === 'QuotaExceededError' ? 'Je toestel heeft te weinig ruimte.' : 'Bewaren lukte niet. Probeer het nog eens.'); }
  }

  el.addEventListener('input', e => { if (e.target.name) { v[e.target.name] = e.target.value; dirty = true; } });
  el.addEventListener('click', async e => {
    const k = e.target.closest('[data-kies]'), a = e.target.closest('[data-doe]')?.dataset.doe;
    if (a === 'outfit') {
      if (bezig) return;
      if (dirty) { await bewaar(e.target.closest('button')); if (dirty) return; } else d.sluit();
      const stuk = staat.items.find(i => i.id === id);
      if (stuk) document.dispatchEvent(new CustomEvent('maak-outfit', { detail: stuk }));
      return;
    }
    if (a === 'bewaar') return bewaar(e.target.closest('button'));
    if (a === 'weg') {
      if (await vraag('Verwijderen?', 'Dit kledingstuk en de foto\'s verdwijnen uit je kast. Dit kun je niet ongedaan maken.', 'Verwijder', { gevaar: true })) {
        await db.verwijder([id]); vergeetFoto(id); dirty = false; d.sluit(); await herlaad(); toast('Verwijderd.');
        const volgende = reeks && inTeVullen()[0];
        if (volgende) openFormulier(volgende.id, { reeks });
      }
      return;
    }
    if (a === 'ai') return vulIn();
    if (a) return foto(a);
    if (!k || bezig === LEZEN) return;
    dirty = true;
    const { kies, w } = k.dataset;
    const wissel = l => l.includes(w) ? l.filter(x => x !== w) : [...l, w];
    if (kies === 'cat') { if (v.cat !== w) { v.cat = w; v.sub = ''; zelf.clear(); zelf.add('cat'); } }
    else if (kies === 'sub') {
      v.sub = w; zelf.add('sub');
      for (const [veld, waarde] of Object.entries(voorinvulling(v.cat, w))) if (!zelf.has(veld)) v[veld] = waarde;
      if (!zelf.has('materiaal')) v.materiaal = materiaalBij(v.cat, w);
    } else if (kies === 'kleur') { zelf.add('kleur'); v.kleuren = v.kleuren.includes(w) ? v.kleuren.filter(x => x !== w) : v.kleuren.length > 1 ? [v.kleuren[0], w] : [...v.kleuren, w]; }
    else if (kies === 'gelegenheden' || kies === 'seizoenen') { v[kies] = wissel(v[kies]); zelf.add(kies); }
    else if (kies === 'warmte') { v.warmte = +w; zelf.add('warmte'); }
    else if (kies === 'regen') { v.regen = w === 'ja'; zelf.add('regen'); }
    else if (kies === 'merk') v.merk = v.merk.trim() === w ? '' : w;
    else if (kies === 'materiaal') { v.materiaal = v.materiaal === w ? '' : w; zelf.add('materiaal'); }
    else { v[kies] = w; zelf.add(kies); }
    const inh = $('.inhoud', d), y = inh.scrollTop;
    teken(); inh.scrollTop = y;
    $(`[data-kies="${kies}"][data-w="${CSS.escape(w)}"]`, el)?.focus({ preventScroll: true });
    if (kies === 'cat') $$fieldset(1);
    if (kies === 'sub' && nieuw) $$fieldset(2);
  });
  const $$fieldset = n => el.querySelectorAll('fieldset')[n]?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });

  // Niet per ongeluk wijzigingen kwijtraken.
  const echtSluiten = d.sluit;
  let vraagt = false;
  d.sluit = async () => {
    if (!dirty) return echtSluiten();
    if (vraagt) return;
    vraagt = true;
    const weg = await vraag('Niet bewaren?', nieuw ? 'De foto blijft klaarstaan, maar wat je net hebt ingevuld gaat verloren.' : 'Je wijzigingen gaan verloren.', 'Niet bewaren', { nee: 'Ga verder' });
    vraagt = false;
    if (weg) echtSluiten();
  };
  d.addEventListener('cancel', e => { if (dirty) { e.preventDefault(); d.sluit(); } });
  await toonFoto();
}
