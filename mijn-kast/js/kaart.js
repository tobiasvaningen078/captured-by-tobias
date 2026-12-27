// Eén outfit op het scherm, voor alle plekken waar outfits staan: Outfits, de koffer en wat je bewaart.
import { categorie } from './data.js';
import { klaar, laadFotos } from './store.js';
import { alternatieven, kans, PLEKKEN } from './regels.js';
import { leg, HOOGTE } from './collage.js';
import { naam, omschrijving, tegel } from './kast.js';
import { esc, venster } from './ui.js';

/** Van ids naar kledingstukken. */
export const vol = o => { const alle = new Map(klaar().map(i => [i.id, i])); return Object.fromEntries(PLEKKEN.filter(p => o?.[p]).map(p => [p, alle.get(o[p])])); };
/** Zitten alle stukken nog in de kast, op de goede plek? */
export const heel = o => { const v = vol(o); return !!(v.boven && v.broek && v.schoen) && Object.entries(v).every(([p, i]) => i?.cat === p); };

export function kaart(o, n, { kop = '', knoppen = '' } = {}) {
  const v = vol(o), doe = p => `data-doe="vervang" data-n="${n}" data-p="${p}" aria-label="Vervang ${esc(naam(v[p]))}"`;
  return `<article class="outfit t${n % 3}"><div class="collage" style="aspect-ratio:100/${HOOGTE}">${leg(v, n % 2 === 1).map(p => `<button type="button" class="${v[p.plek].beeld === 'orig' ? 'foto' : ''}" style="left:${p.l}%;top:${p.t / HOOGTE * 100}%;width:${p.w}%;height:${p.h / HOOGTE * 100}%;z-index:${p.z}" ${doe(p.plek)}><img data-id="${v[p.plek].id}" data-soort="${v[p.plek].beeld}" alt=""></button>`).join('')}</div>
    <div class="bij">${kop}${o.zin ? `<p class="zin">${esc(o.zin)}</p>` : ''}${kans(v) ? `<p class="kans">${esc(kans(v))}</p>` : ''}<ul>${PLEKKEN.filter(p => v[p]).map(p => `<li><span><b>${esc(naam(v[p]))}</b> <small>${esc(omschrijving(v[p]))}</small></span><button type="button" class="tekst" ${doe(p)}>Vervang</button></li>`).join('')}</ul>${knoppen ? `<div class="rijtje">${knoppen}</div>` : ''}</div></article>`;
}

/** Kies een ander stuk voor één plek. klaarMet krijgt de nieuwe outfit (kledingstukken per plek). mee: ids die al in de koffer zitten. */
export function openVervang(v, plek, gel, weer, klaarMet, mee) {
  const l = alternatieven(klaar(), v, plek, gel, weer), extra = !['boven', 'broek', 'schoen'].includes(plek), een = categorie(plek).een;
  if (mee) l.sort((a, b) => mee.has(b.id) - mee.has(a.id));
  const d = venster(`<p>${l.length ? `De rest van de outfit blijft staan. ${mee && l.some(i => mee.has(i.id)) ? 'Wat al in je koffer zit, staat vooraan.' : 'De beste keuze staat vooraan.'}` : `Je hebt geen ander${plek === 'schoen' ? 'e' : ''} ${een} voor deze gelegenheid en dit weer.`}</p>
    <div class="raster">${l.map(i => tegel(i, 'neem')).join('')}</div>${extra ? '<div class="knoppen"><button type="button" class="knop" data-doe="zonder">Laat dit weg</button></div>' : ''}`, { titel: `Vervang ${naam(v[plek]).toLowerCase().replace('t-shirt', 'T-shirt')}` });
  laadFotos(d, true);
  d.addEventListener('click', e => {
    const b = e.target.closest('[data-doe]'); if (!b) return;
    const nieuw = { ...v };
    if (b.dataset.doe === 'zonder') delete nieuw[plek]; else nieuw[plek] = klaar().find(i => i.id === b.dataset.id);
    d.sluit(); klaarMet(nieuw);
  });
}
