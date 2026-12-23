// Houdt de kast in het geheugen bij en vertelt de schermen wanneer er iets verandert.
import * as db from './db.js';
import { alsBlob } from './foto.js';

export const staat = { items: [] };
const luisteraars = new Set();
export const luister = fn => luisteraars.add(fn);
export const meld = () => luisteraars.forEach(f => f());

export async function herlaad() {
  staat.items = (await db.alleItems()).sort((a, b) => (b.gemaakt || 0) - (a.gemaakt || 0));
  meld();
}
export const klaar = () => staat.items.filter(i => i.status === 'klaar');
export const wachtend = () => staat.items.filter(i => i.status === 'wacht').sort((a, b) => a.gemaakt - b.gemaakt);
export const inTeVullen = () => staat.items.filter(i => i.status === 'invullen').sort((a, b) => a.gemaakt - b.gemaakt);
export const eigen = () => staat.items.filter(i => !i.voorbeeld);

const urls = new Map();
export function fotoUrl(id, soort) {
  const s = id + '/' + soort;
  if (!urls.has(s)) urls.set(s, db.leesFoto(s).then(f => f ? URL.createObjectURL(alsBlob(f)) : ''));
  return urls.get(s);
}
export function vergeetFoto(id) {
  for (const [s, p] of urls) if (s.startsWith(id + '/')) { urls.delete(s); p.then(u => u && setTimeout(() => URL.revokeObjectURL(u), 2000)); }
}

// Laadt foto's pas als ze bijna in beeld komen.
const kijker = new IntersectionObserver(lijst => {
  for (const e of lijst) if (e.isIntersecting) { kijker.unobserve(e.target); zet(e.target); }
}, { rootMargin: '400px' });
async function zet(img) { const u = await fotoUrl(img.dataset.id, img.dataset.soort); if (u) img.src = u; }
export function laadFotos(el, direct) { el.querySelectorAll('img[data-id]:not([src])').forEach(i => direct ? zet(i) : kijker.observe(i)); }
