// Kleine bouwstenen voor het scherm.
export const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (s, el = document) => el.querySelector(s);

export const chips = (naam, lijst, gekozen, { meer = false } = {}) => `<div class="chips" role="group">${lijst.map(x => {
  const aan = meer ? gekozen?.includes(x.id) : gekozen === x.id;
  return `<button type="button" class="chip" data-kies="${naam}" data-w="${esc(x.id)}" aria-pressed="${aan}">${esc(x.naam)}</button>`;
}).join('')}</div>`;

export const icoon = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${{
  sluit: '<path d="M5 5l14 14M19 5L5 19"/>', terug: '<path d="M15 4l-8 8 8 8"/>', plus: '<path d="M12 4v16M4 12h16"/>',
  zoek: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>', min: '<path d="M4 12h16"/>',
  filter: '<path d="M3 7h18M6 12h12M10 17h4"/>', beheer: '<path d="M3 7h10M19 7h2M3 17h2M11 17h10"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>',
}[n]}</svg>`;

let klok;
export function toast(tekst) {
  const t = $('#toast'); t.textContent = tekst;
  // Als popover komt de melding ook boven een open venster te staan.
  if (t.showPopover) { if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); }
  void t.offsetWidth; t.classList.add('zien');
  clearTimeout(klok); klok = setTimeout(() => t.classList.remove('zien'), 3200);
}

/** Opent een venster. soort: 'vel' (schuift van onder) of 'vol' (heel scherm). */
export function venster(inhoud, { soort = 'vel', titel = '', dicht } = {}) {
  const d = document.createElement('dialog');
  d.className = soort; d.setAttribute('aria-label', titel);
  d.innerHTML = `<div class="kop"><h2>${esc(titel)}</h2><button type="button" class="rond" data-sluit aria-label="Sluiten">${icoon('sluit')}</button></div><div class="inhoud">${inhoud}</div>`;
  document.body.append(d);
  d.sluit = () => { if (d.open) d.close(); };
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-sluit]')) d.sluit(); });
  d.addEventListener('close', () => { d.remove(); if (!$('dialog[open]')) document.documentElement.classList.remove('vast'); dicht?.(); });
  document.documentElement.classList.add('vast');
  d.showModal();
  return d;
}

export function vraag(titel, tekst, ja, { gevaar = false, nee = 'Annuleer' } = {}) {
  return new Promise(ok => {
    let uit = false;
    const d = venster(`<p>${esc(tekst)}</p><div class="knoppen"><button type="button" class="knop ${gevaar ? 'gevaar' : 'vol'}" data-ja>${esc(ja)}</button><button type="button" class="knop" data-sluit>${esc(nee)}</button></div>`, { titel, dicht: () => ok(uit) });
    d.classList.add('klein');
    $('[data-ja]', d).onclick = () => { uit = true; d.sluit(); };
  });
}
