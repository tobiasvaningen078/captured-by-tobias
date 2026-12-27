// Outfits die je zelf bewaart.
import { gelegenheid } from './data.js';
import * as db from './db.js';
import { laadFotos } from './store.js';
import { ids, sleutel, waarom } from './regels.js';
import { kaart, heel, vol, openVervang } from './kaart.js';
import { venster, vraag, toast, $, esc } from './ui.js';

let lijst = [];
export const begin = async () => { lijst = await db.leesMeta('bewaard') || []; };
const sla = () => db.zetMeta('bewaard', lijst);
export const isBewaard = o => lijst.some(x => x.id === sleutel(o));
export const aantal = () => lijst.length;
export const knop = (o, n) => `<button type="button" class="tekst" data-doe="bewaar" data-n="${n}" aria-pressed="${isBewaard(o)}">${isBewaard(o) ? 'Bewaard, haal weg' : 'Bewaar deze outfit'}</button>`;

/** Bewaart de outfit, of haalt hem weer weg. bij: { gel, weer, plaats } */
export async function wissel(o, { gel, weer, plaats = '' }) {
  await begin();
  const id = sleutel(o), weg = lijst.some(x => x.id === id);
  lijst = weg ? lijst.filter(x => x.id !== id) : [{ ...ids(vol(o)), zin: o.zin, id, gel, weer: { temp: weer.temp, regen: weer.regen }, plaats, gemaakt: Date.now() }, ...lijst];
  await sla();
  toast(weg ? 'Uit je bewaarde outfits gehaald.' : 'Bewaard. Je vindt hem bij Bewaarde outfits.');
}

export async function openBewaard(dicht) {
  await begin();
  const d = venster('', { soort: 'vol', titel: 'Bewaarde outfits', dicht }), el = $('.inhoud', d);
  d.classList.add('outfitlijst');
  const t = () => {
    el.innerHTML = lijst.length ? lijst.map((o, n) => {
      const kop = `<p class="hint">${esc([gelegenheid(o.gel)?.naam, o.plaats, `bij ${o.weer.temp} graden${o.weer.regen ? ' en regen' : ''}`].filter(Boolean).join(', '))}</p>`, weg = `<button type="button" class="tekst gevaar" data-doe="weg" data-n="${n}">Haal weg</button>`;
      return heel(o) ? kaart(o, n, { kop, knoppen: weg }) : `<div class="melding kapot"><p>Van deze outfit zit niet alles meer in je kast.</p>${weg}</div>`;
    }).join('') : '<div class="leeg"><h2>Nog niets bewaard</h2><p>Zie je een outfit die je leuk vindt, tik dan eronder op Bewaar deze outfit.</p></div>';
    laadFotos(el);
  };
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-doe]'), o = b && lijst[+b.dataset.n]; if (!o) return;
    if (b.dataset.doe === 'weg' && await vraag('Outfit weghalen?', 'Je kleding blijft gewoon in je kast.', 'Haal weg', { gevaar: true })) { lijst = lijst.filter(x => x !== o); await sla(); const y = el.scrollTop; t(); el.scrollTop = y; }
    if (b.dataset.doe === 'vervang') openVervang(vol(o), b.dataset.p, o.gel, o.weer, async nieuw => {
      const i = ids(nieuw), id = sleutel(i);
      lijst = lijst.filter(x => x === o || x.id !== id).map(x => x === o ? { ...i, zin: waarom(nieuw, o.gel, o.weer), id, gel: o.gel, weer: o.weer, plaats: o.plaats, gemaakt: o.gemaakt } : x);
      await sla(); const y = el.scrollTop; t(); el.scrollTop = y;
    });
  });
  t();
}
