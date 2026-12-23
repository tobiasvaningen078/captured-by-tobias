// Verwerkt foto's één voor één. Alles staat meteen in de opslag, dus na een onderbreking gaat hij verder.
import * as db from './db.js';
import { maakOrigineel, knipUit, stopKnipper } from './foto.js';
import { staat, herlaad, wachtend, meld, vergeetFoto } from './store.js';

export const rij = { invoer: null, bezig: false, klaar: 0, totaal: 0, pauze: '' };

export async function voegToe(files) {
  const lijst = [...files].filter(f => !f.type || f.type.startsWith('image/'));
  if (!lijst.length) return { fout: files.length };
  db.vraagBlijvend();
  let fout = 0, vol = false;
  rij.invoer = { n: 0, totaal: lijst.length }; meld();
  for (const [i, f] of lijst.entries()) {
    rij.invoer.n = i + 1; meld();
    await db.zetMeta('invoer', { totaal: lijst.length, gedaan: i });
    try {
      const { orig, thumb } = await maakOrigineel(f);
      await db.bewaar({ id: db.nieuwId(), status: 'wacht', pogingen: 0, beeld: 'orig', gemaakt: Date.now() + i / 1000 }, { orig, thumb });
    } catch (e) {
      console.warn(e);
      if (e?.name === 'QuotaExceededError') { vol = true; fout += lijst.length - i; break; }
      fout++;
    }
  }
  await db.zetMeta('invoer', null);
  rij.invoer = null;
  await herlaad();
  start();
  return { fout, vol, gelukt: lijst.length - fout };
}

// Was de app dicht voordat alle gekozen foto's waren opgeslagen? Dan zijn die laatste niet terug te halen.
export async function gemist() {
  const m = await db.leesMeta('invoer');
  if (!m) return 0;
  await db.zetMeta('invoer', null);
  return m.totaal - m.gedaan;
}

export async function start() {
  if (rij.bezig || !wachtend().length) return;
  rij.bezig = true; rij.pauze = ''; rij.klaar = 0;
  try {
    for (let i; (i = wachtend()[0]);) {
      rij.totaal = rij.klaar + wachtend().length; meld();
      await verwerk(i);
      if (rij.pauze) break;
      rij.klaar++;
      if (rij.klaar % 15 === 0) stopKnipper(); // geheugen even helemaal vrijgeven
      await herlaad();
    }
  } catch (e) {
    console.warn(e);
    rij.pauze = 'Het verwerken is gestopt. Je foto\'s zijn bewaard.';
  } finally { stopKnipper(); rij.bezig = false; meld(); }
}

async function verwerk(i) {
  const mislukt = reden => db.wijzig(i.id, { status: 'invullen', knip: 'mislukt', reden, beeld: 'orig', verh: 0.75 });
  // Vooraf tellen: loopt de iPhone vast op deze foto, dan slaat hij hem na twee keer over.
  if ((i.pogingen || 0) >= 2) return mislukt('vastgelopen');
  await db.wijzig(i.id, { pogingen: (i.pogingen || 0) + 1 });
  try {
    const orig = await db.leesFoto(i.id + '/orig');
    const r = await knipUit(orig);
    if (r.mislukt) return await mislukt(r.mislukt);
    await db.wijzig(i.id, { status: 'invullen', knip: 'ok', beeld: 'cut', verh: r.verh, voorstel: r.kleuren }, { cut: r.cut, thumb: r.thumb });
    vergeetFoto(i.id);
  } catch (e) {
    if (e.message === 'NET' || !navigator.onLine) {
      await db.wijzig(i.id, { pogingen: i.pogingen || 0 });
      rij.pauze = 'Voor de eerste keer uitknippen is internet nodig. Je foto\'s zijn bewaard.';
      return;
    }
    console.warn(e);
    await mislukt(e.message);
  }
}
