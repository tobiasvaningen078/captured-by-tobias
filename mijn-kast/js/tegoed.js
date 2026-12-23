// Houdt bij hoeveel tegoed er bij Google ongeveer over is. Google geeft het saldo niet door,
// dus je vult zelf in wat er staat en de app trekt daar elke poging vanaf.
import * as db from './db.js';
import { $, venster, toast } from './ui.js';

const LAAG = 1; // dollar of euro (dat scheelt weinig), goed voor ongeveer 25 pogingen
export const POGING = 0.04;
const bedrag = d => d.toFixed(2).replace('.', ',');

/** Geeft { over, laag, op } of null als je nog niets hebt ingevuld. */
export async function leesTegoed() {
  const t = await db.leesMeta('googleTegoed');
  if (!t) return null;
  const over = Math.max(0, t.over);
  return { over, laag: over < LAAG, op: over < POGING };
}
export async function trekAf(kosten) { const t = await db.leesMeta('googleTegoed'); if (t) await db.zetMeta('googleTegoed', { ...t, over: Math.max(0, t.over - kosten) }); }
export const isOp = () => db.zetMeta('googleTegoed', { over: 0 });

export function tegoedTekst(t) {
  if (!t) return '';
  if (t.op) return 'Je tegoed bij Google is waarschijnlijk op.';
  const n = Math.floor(t.over / POGING);
  return `${t.laag ? 'Je tegoed bij Google is bijna op: nog' : 'Nog'} ongeveer ${bedrag(t.over)}${t.laag ? '' : ' tegoed'}, goed voor zo'n ${n} ${n === 1 ? 'poging' : 'pogingen'}.`;
}

/** Venster om je saldo in te vullen. Geeft true als je iets hebt bewaard. */
export function openTegoed() {
  return new Promise(klaar => {
    let uit = false;
    const d = venster(`<p>Kijk in <a href="https://aistudio.google.com/billing" target="_blank" rel="noopener">Google AI Studio</a> bij Billing hoeveel tegoed je hebt en vul dat hier in. Doe dit ook als je hebt bijgekocht. De app telt daarna mee en waarschuwt je als er minder dan ${LAAG} dollar of euro over is.</p>
      <form><label>Tegoed in dollars of euro's<input name="saldo" inputmode="decimal" autocomplete="off" placeholder="5,00" enterkeyhint="done"></label><p class="let" role="alert" hidden></p><div class="knoppen"><button class="knop vol">Bewaar</button></div></form>`, { titel: 'Tegoed bij Google', dicht: () => klaar(uit) });
    $('form', d).addEventListener('submit', async e => {
      e.preventDefault();
      const t = $('[name=saldo]', d).value.replace(/[$€\s]/g, '').replace(',', '.'), p = $('.let', d);
      if (!/^\d{1,4}(\.\d{1,2})?$/.test(t)) { p.textContent = 'Vul een bedrag in, bijvoorbeeld 5 of 4,50.'; p.hidden = false; return; }
      await db.zetMeta('googleTegoed', { over: +t }); await db.zetMeta('tegoedGezien', ''); uit = true; d.sluit(); toast('Tegoed bijgewerkt.');
    });
  });
}
