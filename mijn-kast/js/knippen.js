// Zelf uitknippen of bijknippen met je vinger.
import { werkdoek, vindMasker, knipMetMasker, zoekRanden, leesMasker, stopKnipper } from './foto.js';
import { $, venster, vraag, toast, chips } from './ui.js';

const UITLEG = {
  lijn: 'Teken in één beweging een lijn om het kledingstuk. Alles erbuiten verdwijnt.',
  weg: 'Veeg over wat weg moet. Rood is straks weg.',
  terug: 'Veeg over wat terug moet komen.',
};
const MATEN = { klein: 14, midden: 30, groot: 60 }; // dikte op het scherm, dus ingezoomd werk je fijner

/** Geeft { cut, thumb, verh, kleuren, masker, eigen } of null als je stopt zonder te bewaren. */
export function openKnippen(orig, bewaard, { nieuw = false } = {}) {
  return new Promise(klaar => {
    let uit = null, dicht = false;
    const d = venster('<div class="podium"><p class="bezig">Foto voorbereiden</p></div><div class="gereedschap"></div>', { soort: 'vol', titel: 'Zelf uitknippen', dicht: () => { dicht = true; for (const c of [foto, M, R, D]) if (c) c.width = c.height = 0; klaar(uit); } });
    d.classList.add('knippen');
    const podium = $('.podium', d), balk = $('.gereedschap', d);
    let foto, M, R, D, mx, rx, dx, b, h; // M: masker, R: rode laag, D: wat je ziet
    let mode = 'weg', maat = 'midden', bekijk = false, bezig = false, gewijzigd = false;
    const terug = []; // eerdere stappen: masker en waar er is geknipt
    let zone;
    let z = { s: 1, x: 0, y: 0 }, basis = 1;

    const nieuwDoek = () => { const c = document.createElement('canvas'); c.width = b; c.height = h; return c; };
    const alfa = () => { const p = mx.getImageData(0, 0, b, h).data, a = new Uint8ClampedArray(b * h); for (let i = 0; i < a.length; i++) a[i] = p[i * 4 + 3]; return a; };
    const zetAlfa = a => { const p = new ImageData(b, h); for (let i = 0; i < a.length; i++) p.data[i * 4 + 3] = a[i]; mx.putImageData(p, 0, 0); };

    let gepland = false;
    const teken = () => { if (!gepland) { gepland = true; requestAnimationFrame(() => { gepland = false; if (!dicht) nu(); }); } };
    function nu() {
      dx.globalCompositeOperation = 'source-over';
      if (bekijk) {
        dx.clearRect(0, 0, b, h); dx.drawImage(foto, 0, 0);
        dx.globalCompositeOperation = 'destination-in'; dx.drawImage(M, 0, 0);
      } else {
        rx.globalCompositeOperation = 'source-over'; rx.clearRect(0, 0, b, h); rx.fillStyle = 'rgb(196 52 34 / .62)'; rx.fillRect(0, 0, b, h);
        rx.globalCompositeOperation = 'destination-out'; rx.drawImage(M, 0, 0);
        dx.drawImage(foto, 0, 0); dx.drawImage(R, 0, 0);
      }
      if (lijn?.length > 1) {
        dx.globalCompositeOperation = 'source-over'; dx.lineJoin = dx.lineCap = 'round';
        dx.beginPath(); lijn.forEach(([x, y], i) => i ? dx.lineTo(x, y) : dx.moveTo(x, y));
        for (const [k, w] of [['#fff', 5], ['#191b1a', 2.5]]) { dx.strokeStyle = k; dx.lineWidth = w / (basis * z.s); dx.stroke(); }
      }
    }
    const plaats = () => { D.style.transform = `translate(${z.x}px, ${z.y}px) scale(${basis * z.s})`; };
    function pas() { // hele foto in beeld
      const r = podium.getBoundingClientRect();
      basis = Math.min(r.width / b, r.height / h); begrens(); plaats(); // een ingezoomde foto blijft ingezoomd
    }
    function begrens() { // de foto kan niet helemaal uit beeld schuiven
      const r = podium.getBoundingClientRect(), w = b * basis * z.s, hh = h * basis * z.s;
      z.x = w <= r.width ? (r.width - w) / 2 : Math.min(0, Math.max(r.width - w, z.x));
      z.y = hh <= r.height ? (r.height - hh) / 2 : Math.min(0, Math.max(r.height - hh, z.y));
    }
    function zoom(px, py, k) {
      const s = Math.min(8, Math.max(1, z.s * k)), f = s / z.s;
      z.x = px - (px - z.x) * f; z.y = py - (py - z.y) * f; z.s = s; begrens(); plaats();
    }

    function balkje() {
      balk.innerHTML = `<p class="hint">${bekijk ? 'De randen worden nog netter als je hem opslaat.' : UITLEG[mode]} Zoom met twee vingers.</p>
        ${chips('mode', [{ id: 'weg', naam: 'Weghalen' }, { id: 'terug', naam: 'Terughalen' }, { id: 'lijn', naam: 'Omlijnen' }], bekijk ? '' : mode)}
        <div class="maten" role="group" aria-label="Dikte" ${mode === 'lijn' || bekijk ? 'style="visibility:hidden"' : ''}>${Object.entries(MATEN).map(([n, m]) => `<button type="button" data-maat="${n}" aria-pressed="${maat === n}" aria-label="Dikte ${n}"><i style="width:${m * 0.6}px;height:${m * 0.6}px"></i></button>`).join('')}</div>
        <div class="rijtje"><button type="button" class="tekst" data-actie="terug" ${terug.length ? '' : 'disabled'}>Ongedaan</button><button type="button" class="tekst" data-actie="rand">Zoek randen</button><button type="button" class="tekst" data-actie="bekijk">${bekijk ? 'Knip verder' : 'Bekijk'}</button></div>
        <button type="button" class="knop vol" data-actie="klaar" ${bezig ? 'disabled' : ''}>${bezig ? 'Randen netter maken, even geduld' : 'Gebruik deze uitsnede'}</button>`;
    }

    // ---------- tekenen en zoomen ----------
    const vingers = new Map(); let lijn = null, vorig = null, voor = null, knijp = null;
    const punt = e => { const r = podium.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const opFoto = ([x, y]) => [(x - z.x) / (basis * z.s), (y - z.y) / (basis * z.s)];
    function veeg(van, naar) {
      mx.globalCompositeOperation = mode === 'weg' ? 'destination-out' : 'source-over';
      mx.strokeStyle = '#000'; mx.lineCap = mx.lineJoin = 'round'; mx.lineWidth = MATEN[maat] / (basis * z.s);
      mx.beginPath(); mx.moveTo(...van); mx.lineTo(naar[0] + 0.01, naar[1]); mx.stroke();
      mx.globalCompositeOperation = 'source-over'; teken();
    }
    // Onthoudt waar deze stap iets veranderde, zodat straks alleen die randen netter worden.
    function onthoud(oud, soort) {
      const nieuw = alfa(), z2 = zone.slice();
      for (let i = 0; i < nieuw.length; i++) if (Math.abs(nieuw[i] - oud[i]) > 20) z2[i] = soort;
      terug.push({ a: oud, zone }); if (terug.length > 15) terug.shift();
      zone = z2;
    }
    function breekAf() { if (voor) zetAlfa(voor); voor = vorig = lijn = null; teken(); }
    podium.addEventListener('pointerdown', e => {
      if (!D || bezig || (e.pointerType === 'mouse' && e.button)) return;
      e.preventDefault();
      try { podium.setPointerCapture(e.pointerId); } catch { /* vinger is al weg */ }
      vingers.set(e.pointerId, punt(e));
      // Tweede vinger erbij: je wilt zoomen, dus de net begonnen veeg telt niet.
      if (vingers.size === 2) { breekAf(); const [p, q] = [...vingers.values()]; knijp = { d: Math.hypot(p[0] - q[0], p[1] - q[1]), m: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] }; return; }
      if (vingers.size > 2 || knijp || bekijk) return;
      const f = opFoto(punt(e));
      voor = alfa();
      if (mode === 'lijn') lijn = [f]; else { vorig = f; veeg(f, f); }
    });
    podium.addEventListener('pointermove', e => {
      if (!vingers.has(e.pointerId)) return;
      vingers.set(e.pointerId, punt(e));
      if (knijp) {
        if (vingers.size < 2) return;
        const [p, q] = [...vingers.values()], a = Math.hypot(p[0] - q[0], p[1] - q[1]), m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        z.x += m[0] - knijp.m[0]; z.y += m[1] - knijp.m[1];
        zoom(m[0], m[1], a / Math.max(1, knijp.d)); knijp = { d: a, m };
        return;
      }
      const f = opFoto(punt(e));
      if (lijn) { lijn.push(f); teken(); } else if (vorig) { veeg(vorig, f); vorig = f; }
    });
    const los = e => {
      if (!vingers.delete(e.pointerId)) return;
      if (knijp) { if (!vingers.size) knijp = null; return; }
      if (e.type === 'pointercancel') return breekAf();
      // Een dikke veeg is grof, dus daar mag de app ruimer naar de echte rand zoeken. Ingezoomd vegen is precies.
      let soort = MATEN[maat] / (basis * z.s) > Math.max(b, h) * 0.022 ? 1 : 2;
      if (lijn) {
        soort = 1;
        const l = lijn; lijn = null;
        const vlak = Math.abs(l.reduce((s, [x, y], i) => { const [p, q] = l[(i + 1) % l.length]; return s + x * q - p * y; }, 0)) / 2;
        if (vlak < b * h * 0.01) { voor = null; teken(); return toast('Teken de lijn helemaal om het kledingstuk heen.'); }
        mx.globalCompositeOperation = 'destination-in'; mx.fillStyle = '#000';
        mx.beginPath(); l.forEach(([x, y], i) => i ? mx.lineTo(x, y) : mx.moveTo(x, y)); mx.closePath(); mx.fill();
        mx.globalCompositeOperation = 'source-over'; mode = 'weg'; // daarna werk je de randen bij
      } else if (!vorig) return;
      onthoud(voor, soort);
      voor = vorig = null; gewijzigd = true; teken(); balkje();
    };
    podium.addEventListener('pointerup', los); podium.addEventListener('pointercancel', los);
    podium.addEventListener('wheel', e => { // muis of touchpad op de Chromebook
      if (!D) return; e.preventDefault();
      if (e.ctrlKey || e.deltaMode) zoom(...punt(e), Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.01))); else { z.x -= e.deltaX; z.y -= e.deltaY; begrens(); plaats(); }
    }, { passive: false });

    balk.addEventListener('click', async e => {
      if (!D || bezig) return;
      const k = e.target.closest('[data-kies]'), m = e.target.closest('[data-maat]'), a = e.target.closest('[data-actie]')?.dataset.actie;
      if (k) { mode = k.dataset.w; bekijk = false; }
      else if (m) maat = m.dataset.maat;
      else if (a === 'terug') { const t = terug.pop(); if (t) { zetAlfa(t.a); zone = t.zone; } }
      else if (a === 'bekijk') bekijk = !bekijk;
      else if (a === 'rand') return randen();
      else if (a === 'klaar') return bewaar();
      else return;
      balkje(); teken();
    });

    async function randen() {
      bezig = true; balkje();
      try {
        const oud = alfa(), nieuw = await zoekRanden(foto, oud);
        if (dicht) return;
        terug.push({ a: oud, zone }); if (terug.length > 15) terug.shift();
        zetAlfa(nieuw); zone = new Uint8Array(b * h); gewijzigd = true; teken();
      } catch (e) { console.warn(e); toast('De randen zoeken lukte niet. Probeer het nog eens.'); }
      finally { bezig = false; stopKnipper(); if (!dicht) balkje(); }
    }

    async function bewaar() {
      bezig = true; balkje();
      try {
        const mijn = alfa(), r = await knipMetMasker(foto, mijn, zone, nieuw);
        if (r.mislukt) { toast('Er blijft bijna niets over. Haal eerst een deel terug.'); return; }
        uit = r;
        // Voor wie zijn eigen lijn toch beter vindt: dezelfde uitsnede zonder dat de app de randen aanpast.
        if (zone.some(v => v)) uit.eigen = async () => { const f = await werkdoek(orig), e = await knipMetMasker(f, mijn, new Uint8Array(mijn.length), nieuw); stopKnipper(); return e; };
        gewijzigd = false; echt();
      } catch (e) { console.warn(e); toast('Dat lukte niet. Probeer het nog eens.'); }
      finally { bezig = false; stopKnipper(); if (!dicht) balkje(); }
    }

    // Niet per ongeluk je knipwerk kwijtraken.
    const echt = d.sluit; let vraagt = false;
    d.sluit = async () => {
      if (bezig || vraagt) return;
      if (!gewijzigd) return echt();
      vraagt = true;
      const weg = await vraag('Stoppen met knippen?', 'Wat je net hebt geknipt gaat verloren.', 'Stop', { nee: 'Ga verder' });
      vraagt = false; if (weg) echt();
    };
    d.addEventListener('cancel', e => { if (gewijzigd || bezig) { e.preventDefault(); d.sluit(); } });
    const kijk = new ResizeObserver(() => { if (D && !dicht) pas(); });

    (async () => {
      const f = await werkdoek(orig);
      if (dicht) return;
      b = f.width; h = f.height;
      let a = null;
      try { a = bewaard ? await leesMasker(bewaard, b, h) : await vindMasker(f); } catch (e) { console.warn(e); }
      stopKnipper();
      if (dicht) return;
      foto = f; M = nieuwDoek(); R = nieuwDoek(); D = nieuwDoek();
      mx = M.getContext('2d', { willReadFrequently: true }); rx = R.getContext('2d'); dx = D.getContext('2d');
      // Niets gevonden: dan begin je met de hele foto en teken je er een lijn omheen.
      if (!a) { a = new Uint8ClampedArray(b * h).fill(255); mode = 'lijn'; }
      zone = new Uint8Array(b * h);
      zetAlfa(a); podium.replaceChildren(D); balkje(); pas(); nu(); kijk.observe(podium);
    })().catch(e => { console.warn(e); toast('Deze foto kan niet worden geopend.'); echt(); });
  });
}
