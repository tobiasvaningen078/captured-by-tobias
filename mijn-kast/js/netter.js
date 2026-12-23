// "Maak netter": Google maakt een gladde webshopfoto, jij vergelijkt en kiest. Je eigen foto's blijven bewaard.
import { AiFout } from './ai.js';
import { leesSleutel, zetSleutel, wisSleutel, verbruik, bewerk } from './google.js';
import { voorAi, knipEgaal, stopKnipper, alsBlob, gemKleur } from './foto.js';
import { leesTegoed, tegoedTekst, openTegoed } from './tegoed.js';
import { openKnippen } from './knippen.js';
import { sub, pasvorm, heeftPasvorm } from './data.js';
import { esc, $, chips, venster, vraag, toast } from './ui.js';

const KOSTEN = 'ongeveer 4 dollarcent';
const hex = k => '#' + k.rgb.map(x => Math.round(x).toString(16).padStart(2, '0')).join('');

/** Hoe ver de kleur afwijkt. Licht en donker tellen half mee, want kreukels geven schaduw. Boven de 8 zie je het duidelijk. */
export function kleurVerschil(a, b) {
  const [l, x, y] = a.lab.map((v, i) => b.lab[i] - v), ver = Math.hypot(l / 2, x, y);
  return ver > 8 ? (Math.abs(l) / 2 > Math.hypot(x, y) ? (l > 0 ? 'lichter' : 'donkerder') : 'anders van kleur') : '';
}

function opdracht(v, kleur, tip, hoek) {
  const schoen = v.cat === 'schoen', acc = v.cat === 'acc';
  const houding = schoen ? (hoek === 'zij'
    ? 'Arrange the pair as in a shoe web shop: a clean side view at eye level, both shoes level and parallel, toes pointing left. The shoes overlap: the front shoe covers most of the rear shoe, which stands right behind it at the same height, shifted a little to the left, so that only its toe, laces and collar show. Do not stack them above each other. This is a new camera angle, different from the photo. Use everything visible in the photo to show the side correctly.'
    : 'Keep the camera angle of the photo, but place both shoes neatly next to each other, parallel and level, toes pointing the same way.') + ' Straighten and tidy the laces, smooth out dents and creases, and remove dirt and stains.'
    : acc ? 'Show it neat, straight and well shaped, as a web shop would.'
    : 'Lay it straight and symmetrical as a neat flat lay, seen straight from above, without a person, mannequin or hanger. Show the same side as in the photo: if the photo shows the back, show the back. The fabric is freshly washed and steamed, completely smooth: do not copy any crease, wrinkle or fold from the photo, also not near the hems. Keep the faded areas and washes of the fabric.' + (v.cat === 'broek' ? ' The legs hang straight down, parallel and close together with only a narrow gap between them, not spread apart, also if they are spread in the photo.' : '');
  return `Create a new, professional web shop product photo of the item in this photo${v.sub ? ` (Dutch: "${sub(v).naam}")` : ''}. The input is an amateur snapshot. Do not just clean up or cut out the snapshot: photograph the item again in a studio, so that the result is clearly neater than the input.
${houding}
Use soft, even, neutral studio light, without harsh shadows, glare or dark patches on the item.
Show the whole item, centred, with some space around it, on a completely plain, even, bright ${kleur?.grond === 'roze' ? 'magenta (#ff00c8)' : 'green (#00b140)'} chroma key background, the same everywhere. The background colour must not reflect on the item. The item floats in front of the backdrop: no floor, no contact shadow and no shadow under or around it, so that its outline is sharp everywhere, also along the bottom. No other objects, no added text.
It must be recognisably the same item, not a similar one. Only the arrangement, creases and light change. Keep the design: colours, fabric, texture, washes, pattern, print, logos, text, buttons, seams, pockets, cords, soles and proportions. Do not add or remove details, and do not invent logos or text that are not in the photo. If something is unclear in the photo, keep it plain instead of inventing it.${kleur ? `
The average colour of the item in the photo is ${hex(kleur)}. Stay close to that colour and lightness.` : ''}${heeftPasvorm(v.cat) && v.sub && v.pasvorm !== 'normaal' ? `
The fit is ${{ strak: 'slim', ruim: 'loose', baggy: 'baggy and wide' }[v.pasvorm] || 'regular'}. Keep that shape.` : ''}${tip ? `
The owner adds this remark in Dutch about how the item really looks. It takes priority over everything above: "${tip}"` : ''}`;
}

const UITLEG = `<ol class="stappen"><li>Ga naar <a href="https://aistudio.google.com/api-keys" target="_blank" rel="noopener">aistudio.google.com</a> en log in met je Google-account.</li><li>Maak een API-sleutel met de naam Mijn Kast en zet betalen aan bij Billing.</li><li>Kopieer de sleutel en plak hem hieronder.</li></ol>
  <form class="sleutel"><label>Google-sleutel<input name="sleutel" type="password" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done"></label><p class="let" role="alert" hidden></p><button class="knop vol">Controleer en bewaar</button></form>`;
const PRIVACY = `<p class="hint privacy">Bij elke poging gaan de foto van dit kledingstuk, het soort, de pasvorm en je aanwijzing naar Google. De rest van je kast niet. De sleutel staat alleen op dit toestel en zit niet in je back-up.</p>`;

/** v: gegevens uit het formulier, bron: { foto, geknipt }. Geeft { net, thumb, verh } of null. */
export async function openNetter(v, bron) {
  let sleutel = await leesSleutel(), uit = null, bezig = false, fout = '', tip = '', nieuw = null, rauw = null, masker = null, verschil = '', instel = false, stop = null, hoek = 'zij';
  const kleur = bron.geknipt ? await gemKleur(bron.foto) : null, urls = [];
  const url = f => { const u = URL.createObjectURL(alsBlob(f)); urls.push(u); return u; }, oud = url(bron.foto);
  return new Promise(klaar => {
    const d = venster('', { soort: 'vol', titel: 'Maak netter', dicht: () => { stop?.abort(); urls.forEach(u => URL.revokeObjectURL(u)); klaar(uit); } }), el = $('.inhoud', d);
    d.classList.add('netter');
    let nieuwUrl;
    async function teken() {
      const saldo = await leesTegoed();
      if (!sleutel || instel) {
        const g = await verbruik();
        el.innerHTML = `<p>Google maakt van je foto een gladde, rechte webshopfoto. Daarna vergelijk je en kies je zelf. Je eigen foto blijft altijd bewaard.</p>
          ${sleutel ? `<h3>Verbruik deze maand</h3><p>${g.aantal ? `${g.aantal === 1 ? '1 poging' : `${g.aantal} pogingen`}, ongeveer $ ${g.kosten.toFixed(2).replace('.', ',')}.` : 'Nog niets gebruikt.'} Dit is een schatting van dit toestel. Het echte bedrag staat in Google AI Studio.</p>
            <h3>Tegoed</h3><p>${saldo ? tegoedTekst(saldo) : 'Vul in hoeveel tegoed je hebt, dan krijg je een melding als het bijna op is.'}</p><button type="button" class="knop" data-n="saldo">${saldo ? 'Werk mijn tegoed bij' : 'Vul mijn tegoed in'}</button>
            <h3>Je sleutel</h3><p>Er is een sleutel ingesteld die eindigt op ${esc(sleutel.slice(-4))}.</p><button type="button" class="knop" data-n="wis">Verwijder de sleutel van dit toestel</button><h3>Andere sleutel gebruiken</h3>`
            : `<h3>Koppel je Google-sleutel</h3><p>Elke poging kost ${KOSTEN}, vanaf je eigen tegoed bij Google.</p>`}${UITLEG}${PRIVACY}${instel ? '<button type="button" class="tekst" data-n="terug">Terug naar de foto</button>' : ''}`;
        return;
      }
      const vrij = bron.geknipt ? 'vrij' : '';
      el.innerHTML = `<div class="naast ${nieuw ? 'twee' : ''}"><figure><div class="vlak ${vrij}"><img src="${oud}" alt="Je eigen foto"></div><figcaption>Je eigen foto</figcaption></figure>
          ${nieuw ? `<figure><div class="vlak vrij"><img src="${nieuwUrl}" alt="De nette foto"></div><figcaption>De nette foto</figcaption></figure>` : ''}</div>
        ${bezig ? `<p class="denkt" role="status">${bezig}</p>` : ''}${fout ? `<p class="let" role="alert">${esc(fout)}</p>` : ''}
        ${rauw && !nieuw && !bezig ? '<button type="button" class="knop vol" data-n="knip">Knip de nette foto zelf uit</button>' : ''}
        ${nieuw && !bezig ? `<p class="let">${verschil ? `<b>Let op: de nette foto is ${verschil} dan je eigen foto.</b> Dat kan ook door het licht op je eigen foto komen. Kijk welke het meest op het echt lijkt. ` : ''}Vergelijk ook het logo, de print, de knopen en de vorm. AI kan details veranderen.</p>
          <div class="knoppen"><button type="button" class="knop vol" data-n="neem">Gebruik de nette foto</button><button type="button" class="knop" data-sluit>Houd mijn eigen foto</button></div>
          <button type="button" class="tekst" data-n="knip">Knip de nette foto zelf bij, gratis</button>` : ''}
        ${bezig ? '' : `${v.cat === 'schoen' ? `<fieldset class="hoek"><legend>Hoe wil je ze zien?</legend>${chips('hoek', [{ id: 'zij', naam: 'Van opzij' }, { id: 'zelfde', naam: 'Zoals op mijn foto' }], hoek)}</fieldset>` : ''}<label>${nieuw ? 'Klopt er iets niet? Schrijf wat er anders moet' : 'Waar moet hij op letten?'} <span class="zacht">niet verplicht</span><textarea name="tip" rows="2" maxlength="300" placeholder="${v.cat === 'schoen' ? 'Bijvoorbeeld: de schoenen zijn wit met beige, niet geel' : 'Bijvoorbeeld: de broek is grijsblauw en heeft wijde pijpen'}">${esc(tip)}</textarea></label>
          <div class="knoppen"><button type="button" class="knop ${nieuw || rauw ? '' : 'vol'}" data-n="maak">${nieuw || rauw ? 'Probeer opnieuw' : 'Maak netter'}</button></div><p class="hint kosten">Kost ${KOSTEN}${nieuw || rauw ? ' per poging' : ''}.${saldo && !saldo.laag ? ' ' + tegoedTekst(saldo) : ''}</p>
          ${saldo?.laag ? `<p class="let saldo">${tegoedTekst(saldo)}</p>` : ''}${saldo?.laag || !saldo ? `<button type="button" class="tekst" data-n="saldo">${saldo ? 'Werk mijn tegoed bij' : 'Waarschuw me als mijn tegoed bijna op is'}</button>` : ''}${PRIVACY}
          <button type="button" class="tekst" data-n="instel">Sleutel en tegoed</button>`}`;
    }
    async function neem(r) {
      nieuw = r; nieuwUrl = url(r.cut); masker = r.masker;
      verschil = kleur ? kleurVerschil(kleur, await gemKleur(r.cut)) : '';
    }
    async function maak() {
      if (bezig) return;
      if (!bron.geknipt && !await vraag('Originele foto sturen?', 'Deze foto is niet uitgeknipt. Alles wat erop staat, ook de achtergrond, gaat dan naar Google.', 'Stuur de foto', { nee: 'Niet sturen' })) return;
      bezig = 'Google maakt je foto netter. Dit kan een minuut duren, laat de app open.'; fout = ''; stop = new AbortController();
      await teken(); el.scrollTop = 0;
      try {
        const r = await bewerk(await voorAi(bron.foto, 0.93, 1400), opdracht(v, kleur, tip.trim(), hoek), stop.signal);
        if (!d.open) return;
        bezig = 'De nette foto wordt uitgeknipt.'; await teken();
        let k; try { k = await knipEgaal(r, { gaten: v.cat === 'acc', overal: kleur?.schoon }); } catch (e) { if (e.message === 'NET') console.warn(e); k = { mislukt: true }; } finally { stopKnipper(); }
        if (!d.open) return;
        if (k.mislukt) { nieuw = null; rauw = r; masker = null; fout = 'De nette foto is gemaakt, maar het uitknippen lukte niet. Knip hem zelf uit, dat kost niets extra.'; } else { rauw = r; await neem(k); }
      } catch (e) { if (!(e instanceof AiFout)) console.warn(e); fout = e instanceof AiFout ? e.message : 'Dat lukte niet. Probeer het nog eens.'; }
      finally { bezig = false; stop = null; if (d.open) { await teken(); el.scrollTop = 0; } }
    }
    el.addEventListener('input', e => { if (e.target.name === 'tip') tip = e.target.value; });
    el.addEventListener('submit', async e => {
      e.preventDefault();
      const f = e.target, knop = $('button', f), p = $('.let', f), veld = $('input', f);
      if (!veld.value.trim() || knop.disabled) return;
      p.hidden = true; knop.disabled = true; knop.textContent = 'Controleren';
      try { await zetSleutel(veld.value); sleutel = await leesSleutel(); instel = false; fout = ''; await teken(); el.scrollTop = 0; toast('De sleutel werkt.'); }
      catch (x) { if (!(x instanceof AiFout)) console.warn(x); p.textContent = x instanceof AiFout ? x.message : 'Bewaren lukte niet. Probeer het nog eens.'; p.hidden = false; knop.disabled = false; knop.textContent = 'Controleer en bewaar'; }
    });
    el.addEventListener('click', async e => {
      const n = e.target.closest('[data-n]')?.dataset.n, h = e.target.closest('[data-kies=hoek]')?.dataset.w;
      if (h) { hoek = h; const y = el.scrollTop; await teken(); el.scrollTop = y; return; }
      if (n === 'maak') return maak();
      if (n === 'saldo' && await openTegoed()) await teken();
      if (n === 'instel' || n === 'terug') { instel = n === 'instel'; await teken(); el.scrollTop = 0; }
      if (n === 'wis' && await vraag('Sleutel verwijderen?', 'Maak netter werkt dan niet meer op dit toestel. Je foto\'s blijven staan.', 'Verwijder', { gevaar: true })) { await wisSleutel(); sleutel = ''; instel = false; await teken(); el.scrollTop = 0; }
      if (n === 'neem') { uit = { net: nieuw.cut, thumb: nieuw.thumb, verh: nieuw.verh }; d.sluit(); }
      if (n === 'knip') { const r = await openKnippen(rauw, masker, { nieuw: true }); if (r) { await neem(r); fout = ''; await teken(); el.scrollTop = 0; } }
    });
    // Tijdens het wachten niet per ongeluk sluiten: de poging is dan al betaald.
    const echt = d.sluit; let vraagt = false;
    d.sluit = async () => {
      if (!bezig) return echt();
      if (vraagt) return;
      vraagt = true;
      const weg = await vraag('Stoppen met wachten?', 'De nette foto gaat dan verloren. Deze poging kan al geld hebben gekost.', 'Stop', { nee: 'Wacht verder' });
      vraagt = false; if (weg) echt();
    };
    d.addEventListener('cancel', e => { if (bezig) { e.preventDefault(); d.sluit(); } });
    teken();
  });
}
