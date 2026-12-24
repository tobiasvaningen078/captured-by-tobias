import * as db from './db.js';
import { luister, herlaad, staat } from './store.js';
import { start, gemist } from './wachtrij.js';
import { laadVoorbeelden } from './voorbeelden.js';
import * as kast from './kast.js';
import * as outfits from './outfits.js';
import * as stylist from './stylist.js';
import { beginAi } from './ai.js';
import { $, toast } from './ui.js';

const tabs = ['kast', 'outfits', 'stylist'], plek = {};
let nu = 'kast';

function ga(tab, eerste) {
  if (tab === nu && !eerste) return scrollTo({ top: 0, behavior: 'smooth' });
  plek[nu] = scrollY; nu = tab;
  for (const t of tabs) { $('#' + t).hidden = t !== tab; $(`[data-tab=${t}]`).setAttribute('aria-current', t === tab ? 'page' : 'false'); }
  history.replaceState(null, '', '#' + tab);
  if (tab === 'outfits') outfits.teken(true);
  if (tab === 'kast') kast.teken();
  if (tab === 'stylist') { outfits.teken(true); stylist.teken(); } // ververst ook het weer
  scrollTo(0, plek[tab] || 0);
}

async function begin() {
  await herlaad();
  if (!await db.leesMeta('gestart')) {
    // Eerste keer: voorbeeldkleding erin, zodat je meteen iets ziet.
    if (!staat.items.length) { try { await laadVoorbeelden(); } catch (e) { console.warn(e); } await herlaad(); }
    if (staat.items.length) await db.zetMeta('gestart', Date.now());
  }
  await beginAi(); await kast.begin($('#kast')); await outfits.begin($('#outfits')); await stylist.begin($('#stylist'));
  document.addEventListener('naar-stylist', e => { stylist.neemOutfit(e.detail); ga('stylist'); scrollTo(0, $('.gekozen')?.offsetTop - 120 || 0); });
  document.addEventListener('maak-outfit', e => { outfits.neemStuk(e.detail); plek.outfits = 0; if (nu === 'outfits') outfits.teken(); else ga('outfits'); scrollTo(0, 0); });
  $('nav.tabs').addEventListener('click', e => { const t = e.target.closest('[data-tab]'); if (t) ga(t.dataset.tab); });
  let gepland = false; // bundel snelle wijzigingen tot één keer tekenen
  luister(() => { if (gepland) return; gepland = true; requestAnimationFrame(() => { gepland = false; if (nu === 'kast') kast.teken(); if (nu === 'outfits') outfits.teken(); }); });
  ga(tabs.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'kast', true);
  $('#laden').remove();
  const kwijt = await gemist();
  if (kwijt) toast(kwijt === 1 ? 'De laatste foto was nog niet opgeslagen. Kies die opnieuw.' : `De laatste ${kwijt} foto's waren nog niet opgeslagen. Kies die opnieuw.`);
  start();
  addEventListener('online', start);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { start(); if (nu !== 'kast') outfits.teken(true); } });
}

begin().catch(e => {
  console.error(e);
  $('#laden').textContent = 'Je kast kan niet worden geopend. Sluit de app helemaal af en open hem opnieuw. Gebruik je een privévenster? Daar kan de app niets bewaren.';
});

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready)
    // Zorgt dat ook het uitknippen daarna zonder internet werkt.
    .then(r => setTimeout(() => r.active?.postMessage('bijvullen'), 3000)).catch(e => console.warn(e));
}
