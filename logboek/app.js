'use strict';

/* ============ Vaste lijsten ============ */
const MOODS = [
  { v: 1, e: '😣', l: 'Slecht', c: '#e5566a' },
  { v: 2, e: '😔', l: 'Somber', c: '#ef9a4c' },
  { v: 3, e: '😐', l: 'Oké', c: '#a99ad6' },
  { v: 4, e: '🙂', l: 'Goed', c: '#4fb8c9' },
  { v: 5, e: '😄', l: 'Top', c: '#63d39a' },
];
const ENERGY = [
  { v: 1, e: '🪫', l: 'Leeg', c: '#e5566a' },
  { v: 2, e: '😮‍💨', l: 'Weinig', c: '#ef9a4c' },
  { v: 3, e: '😐', l: 'Gemiddeld', c: '#a99ad6' },
  { v: 4, e: '🙂', l: 'Goed', c: '#4fb8c9' },
  { v: 5, e: '⚡', l: 'Vol', c: '#63d39a' },
];
const SLEEPQ = [
  { v: 1, e: '😫', l: 'Slecht', c: '#e5566a' },
  { v: 2, e: '😕', l: 'Onrustig', c: '#ef9a4c' },
  { v: 3, e: '😐', l: 'Oké', c: '#a99ad6' },
  { v: 4, e: '🙂', l: 'Goed', c: '#4fb8c9' },
  { v: 5, e: '😴', l: 'Heerlijk', c: '#63d39a' },
];
const FEELINGS = ['Rustig', 'Blij', 'Dankbaar', 'Trots', 'Gespannen', 'Angstig', 'Onrustig', 'Verdrietig', 'Boos', 'Prikkelbaar', 'Eenzaam', 'Overprikkeld', 'Leeg', 'Moe'];
const COMPLAINTS = ['Hoofdpijn', 'Buikpijn', 'Misselijk', 'Rugpijn', 'Nekpijn', 'Spierpijn', 'Duizelig', 'Vermoeid', 'Verkouden', 'Hartkloppingen', 'Benauwd'];
const MEALS = ['Ontbijt', 'Lunch', 'Avondeten', 'Tussendoor'];
const EXKINDS = ['Wandelen', 'Fietsen', 'Sporten', 'Fitness', 'Zwemmen', 'Yoga', 'Anders'];
const SEV = ['', 'Licht', 'Matig', 'Erg'];
const GLASS_ML = 250;
const STORE_KEY = 'logboek.v1';

/* ============ Opslag ============ */
function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      return { entries: Array.isArray(d.entries) ? d.entries : [], customComplaints: d.customComplaints || [], lastBackup: d.lastBackup || null };
    }
  } catch (e) { /* leeg beginnen */ }
  return { entries: [], customComplaints: [], lastBackup: null };
}
function persist() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); return true; }
  catch (e) { toast('Opslaan mislukt. Maak een back-up via Meer.'); return false; }
}
let data = load();
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { }

/* ============ Hulpjes ============ */
const $ = (s, r = document) => r.querySelector(s);
const view = $('#view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const keyToDate = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const localInput = d => `${dayKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const nl = (n, dec = 1) => Number(n).toLocaleString('nl-NL', { maximumFractionDigits: dec });
const fmtMin = m => { m = Math.round(m); const h = Math.floor(m / 60), r = m % 60; return h ? (r ? `${h} u ${r} min` : `${h} u`) : `${r} min`; };
const fmtTime = iso => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const fmtDay = (k, opts = { weekday: 'long', day: 'numeric', month: 'long' }) => keyToDate(k).toLocaleDateString('nl-NL', opts);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const moodOf = v => MOODS[Math.round(v) - 1];
const allComplaints = () => [...COMPLAINTS, ...data.customComplaints.filter(c => !COMPLAINTS.includes(c))];

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

/* ============ Formulier ============ */
function blankForm() {
  return { ts: localInput(new Date()), mood: null, feelings: [], energy: null, complaints: {}, sleepHours: null, sleepQuality: null, meals: [], waterMl: 0, exMin: 0, exKinds: [], screenH: '', screenM: '', note: '' };
}
let form = blankForm();
let editingId = null;
let openSecs = new Set(['mood']);

function entryToForm(e) {
  const d = new Date(e.ts);
  const complaints = {};
  (e.complaints || []).forEach(c => complaints[c.name] = c.sev);
  return {
    ts: localInput(d), mood: e.mood ?? null, feelings: [...(e.feelings || [])], energy: e.energy ?? null,
    complaints, sleepHours: e.sleepHours ?? null, sleepQuality: e.sleepQuality ?? null,
    meals: [...(e.meals || [])], waterMl: e.waterMl || 0, exMin: e.exMin || 0, exKinds: [...(e.exKinds || [])],
    screenH: e.screenMin != null ? String(Math.floor(e.screenMin / 60)) : '',
    screenM: e.screenMin != null ? String(e.screenMin % 60) : '',
    note: e.note || '',
  };
}
function formToEntry(f) {
  const h = parseInt(f.screenH, 10), m = parseInt(f.screenM, 10);
  const hasScreen = !isNaN(h) || !isNaN(m);
  const d = f.ts ? new Date(f.ts) : new Date();
  return {
    ts: (isNaN(d) ? new Date() : d).toISOString(),
    mood: f.mood, feelings: f.feelings, energy: f.energy,
    complaints: Object.entries(f.complaints).map(([name, sev]) => ({ name, sev })),
    sleepHours: f.sleepHours, sleepQuality: f.sleepQuality,
    meals: f.meals, waterMl: f.waterMl || null, exMin: f.exMin || null, exKinds: f.exKinds,
    screenMin: hasScreen ? Math.max(0, (isNaN(h) ? 0 : h) * 60 + (isNaN(m) ? 0 : m)) : null,
    note: f.note.trim(),
  };
}
function isEmpty(e) {
  return e.mood == null && !e.feelings.length && e.energy == null && !e.complaints.length && e.sleepHours == null &&
    e.sleepQuality == null && !e.meals.length && !e.waterMl && !e.exMin && !e.exKinds.length && e.screenMin == null && !e.note;
}

/* Samenvattingen voor ingeklapte kaarten */
const sums = {
  mood: () => [form.mood ? `${moodOf(form.mood).e} ${moodOf(form.mood).l}` : '', form.feelings.length ? `${form.feelings.length} gevoel${form.feelings.length > 1 ? 'ens' : ''}` : ''].filter(Boolean).join(' · '),
  energy: () => form.energy ? `${ENERGY[form.energy - 1].e} ${ENERGY[form.energy - 1].l}` : '',
  body: () => { const n = Object.keys(form.complaints).length; return n ? Object.keys(form.complaints).slice(0, 2).join(', ') + (n > 2 ? ` +${n - 2}` : '') : ''; },
  sleep: () => [form.sleepHours != null ? `${nl(form.sleepHours)} uur` : '', form.sleepQuality ? SLEEPQ[form.sleepQuality - 1].l : ''].filter(Boolean).join(' · '),
  food: () => [form.meals.length ? `${form.meals.length} maaltijd${form.meals.length > 1 ? 'en' : ''}` : '', form.waterMl ? `${nl(form.waterMl, 0)} ml` : ''].filter(Boolean).join(' · '),
  move: () => form.exMin || form.exKinds.length ? [form.exMin ? `${form.exMin} min` : '', form.exKinds.join(', ')].filter(Boolean).join(' · ') : '',
  screen: () => { const h = parseInt(form.screenH, 10), m = parseInt(form.screenM, 10); return (!isNaN(h) || !isNaN(m)) ? fmtMin((h || 0) * 60 + (m || 0)) : ''; },
  note: () => form.note.trim() ? form.note.trim().slice(0, 24) + (form.note.trim().length > 24 ? '…' : '') : '',
};

function section(key, icon, title, body) {
  const open = openSecs.has(key);
  const s = sums[key]();
  return `<section class="card ${open ? 'open' : ''}">
    <button class="card-head" data-act="toggle" data-key="${key}" aria-expanded="${open}">
      <span class="ic">${icon}</span><span class="t">${title}</span>
      <span class="sum ${s ? 'set' : ''}">${esc(s) || 'Overslaan'}</span><span class="chev">›</span>
    </button>
    ${open ? `<div class="card-body">${body}</div>` : ''}
  </section>`;
}
function tiles(field, list, small) {
  return `<div class="tiles ${small ? 'small' : ''}">${list.map(m =>
    `<button class="tile ${form[field] === m.v ? 'on' : ''}" style="--c:${m.c}" data-act="set" data-field="${field}" data-val="${m.v}"><span class="emo">${m.e}</span><span>${m.l}</span></button>`).join('')}</div>`;
}
function chips(field, list) {
  const sel = form[field];
  const isOn = n => Array.isArray(sel) ? sel.includes(n) : n in sel;
  return `<div class="chips">${list.map(n =>
    `<button class="chip ${isOn(n) ? 'on' : ''}" data-act="chip" data-field="${field}" data-val="${esc(n)}">${esc(n)}</button>`).join('')}</div>`;
}
function stepper(field, valHtml) {
  return `<div class="stepper"><button data-act="step" data-field="${field}" data-d="-1" aria-label="Minder">−</button><div class="val">${valHtml}</div><button data-act="step" data-field="${field}" data-d="1" aria-label="Meer">+</button></div>`;
}

function renderLog() {
  const f = form;
  const comps = allComplaints();
  const selComps = Object.keys(f.complaints);
  const glasses = Math.round(f.waterMl / GLASS_ML);
  const backupNag = !editingId && data.entries.length >= 10 &&
    (!data.lastBackup || Date.now() - new Date(data.lastBackup) > 14 * 864e5);

  view.innerHTML = `
    ${backupNag ? `<div class="banner">Je gegevens staan alleen op deze telefoon. Maak af en toe een back-up, dan raak je niets kwijt.<br><button class="ghost" data-act="goto" data-tab="more">Naar back-up</button></div>` : ''}
    ${editingId ? `<div class="editbar"><span>Je past een eerder moment aan</span><button class="ghost" data-act="cancel-edit">Annuleren</button></div>` : ''}
    <label class="when">Wanneer <input type="datetime-local" id="f-ts" value="${f.ts}"></label>

    ${section('mood', '💭', 'Stemming', `
      <div class="lbl">Hoe voel je je?</div>${tiles('mood', MOODS)}
      <div class="lbl">Wat speelt er? (meerdere mag)</div>${chips('feelings', FEELINGS)}`)}

    ${section('energy', '🔋', 'Energie', tiles('energy', ENERGY))}

    ${section('body', '🩹', 'Lichaam', `
      <div class="lbl">Klachten</div>${chips('complaints', comps)}
      <div class="addrow"><input class="field" id="f-newc" placeholder="Andere klacht…" enterkeyhint="done" autocomplete="off"><button class="ghost" data-act="addc">Voeg toe</button></div>
      ${selComps.length ? `<div class="lbl">Hoe erg?</div>${selComps.map(n => `
        <div class="sevrow"><span class="name">${esc(n)}</span><div class="seg">${[1, 2, 3].map(s =>
          `<button class="s${s} ${f.complaints[n] === s ? 'on' : ''}" data-act="sev" data-val="${esc(n)}" data-sev="${s}">${SEV[s]}</button>`).join('')}</div></div>`).join('')}` : ''}`)}

    ${section('sleep', '🌙', 'Slaap', `
      <div class="lbl">Hoeveel uur geslapen?</div>
      ${stepper('sleepHours', f.sleepHours == null ? '<span style="color:var(--text-3)">–</span>' : `${nl(f.sleepHours)} <small>uur</small>`)}
      <div class="lbl">Hoe sliep je?</div>${tiles('sleepQuality', SLEEPQ, true)}`)}

    ${section('food', '🍽️', 'Eten en drinken', `
      <div class="lbl">Gegeten</div>${chips('meals', MEALS)}
      <div class="lbl">Water en thee (glas van ${GLASS_ML} ml)</div>
      ${stepper('waterMl', `${glasses} <small>${glasses === 1 ? 'glas' : 'glazen'} · ${nl(f.waterMl, 0)} ml</small>`)}
      <div class="glasses">${'💧'.repeat(Math.min(glasses, 16))}</div>`)}

    ${section('move', '🚶', 'Bewegen', `
      <div class="lbl">Hoe lang?</div>
      ${stepper('exMin', `${f.exMin} <small>minuten</small>`)}
      <div class="lbl">Wat deed je?</div>${chips('exKinds', EXKINDS)}`)}

    ${section('screen', '📱', 'Schermtijd', `
      <div class="lbl">Totale schermtijd vandaag</div>
      <div class="timefields">
        <input class="field" id="f-sh" inputmode="numeric" pattern="[0-9]*" placeholder="0" value="${esc(f.screenH)}" aria-label="Uren"><span>uur</span>
        <input class="field" id="f-sm" inputmode="numeric" pattern="[0-9]*" placeholder="0" value="${esc(f.screenM)}" aria-label="Minuten"><span>min</span>
      </div>
      <p class="hint">Op je iPhone te vinden via Instellingen › Schermtijd. Vul je het vaker op een dag in, dan telt de hoogste waarde.</p>`)}

    ${section('note', '📝', 'Notitie', `<textarea class="field" id="f-note" placeholder="Wat wil je kwijt?">${esc(f.note)}</textarea>`)}

    <div class="savebar"><button class="primary" data-act="save">${editingId ? 'Wijziging opslaan' : 'Moment opslaan'}</button></div>
    ${editingId ? '' : todayList()}
  `;
}

function todayList() {
  const k = dayKey(new Date());
  const ents = entriesOn(k);
  if (!ents.length) return '';
  return `<h2 class="sec">Vandaag gelogd (${ents.length})</h2>${ents.map(momentCard).join('')}`;
}

/* ============ Momenten ============ */
function entriesOn(k) {
  return data.entries.filter(e => dayKey(new Date(e.ts)) === k).sort((a, b) => a.ts.localeCompare(b.ts));
}
function momentCard(e) {
  const m = e.mood ? moodOf(e.mood) : null;
  const bits = [];
  if (e.energy) bits.push(`Energie: ${ENERGY[e.energy - 1].l.toLowerCase()}`);
  if (e.feelings?.length) bits.push(e.feelings.join(', '));
  if (e.complaints?.length) bits.push('🩹 ' + e.complaints.map(c => `${c.name} (${SEV[c.sev] ? SEV[c.sev].toLowerCase() : '?'})`).join(', '));
  if (e.sleepHours != null || e.sleepQuality) bits.push('🌙 ' + [e.sleepHours != null ? `${nl(e.sleepHours)} uur` : '', e.sleepQuality ? SLEEPQ[e.sleepQuality - 1].l.toLowerCase() : ''].filter(Boolean).join(', '));
  if (e.meals?.length || e.waterMl) bits.push('🍽️ ' + [e.meals?.join(', '), e.waterMl ? `${nl(e.waterMl, 0)} ml` : ''].filter(Boolean).join(', '));
  if (e.exMin || e.exKinds?.length) bits.push('🚶 ' + [e.exMin ? `${e.exMin} min` : '', e.exKinds?.join(', ')].filter(Boolean).join(', '));
  if (e.screenMin != null) bits.push(`📱 ${fmtMin(e.screenMin)}`);
  return `<div class="moment">
    <span class="dotm" style="${m ? `background:${m.c}` : ''}"></span>
    <div class="body">
      <b>${fmtTime(e.ts)}${m ? ` · ${m.e} ${m.l}` : ''}</b>
      ${bits.map(b => `<p>${esc(b)}</p>`).join('')}
      ${e.note ? `<p style="color:var(--text)">“${esc(e.note)}”</p>` : ''}
    </div>
    <div class="acts">
      <button class="ghost" data-act="edit" data-id="${e.id}">Wijzig</button>
      <button class="ghost danger" data-act="del" data-id="${e.id}">Wis</button>
    </div>
  </div>`;
}

/* ============ Dag-samenvatting ============ */
function avg(a) { return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; }
function dayAgg(ents) {
  const pick = f => ents.map(f).filter(v => v != null && v !== '');
  const sleeps = pick(e => e.sleepHours);
  const screens = pick(e => e.screenMin);
  const water = pick(e => e.waterMl);
  const ex = pick(e => e.exMin);
  const comps = {};
  ents.forEach(e => (e.complaints || []).forEach(c => comps[c.name] = Math.max(comps[c.name] || 0, c.sev || 1)));
  return {
    n: ents.length,
    mood: avg(pick(e => e.mood)),
    energy: avg(pick(e => e.energy)),
    sleep: sleeps.length ? Math.max(...sleeps) : null,
    sleepQ: avg(pick(e => e.sleepQuality)),
    screen: screens.length ? Math.max(...screens) : null,
    water: water.length ? water.reduce((s, x) => s + x, 0) : null,
    ex: ex.length ? ex.reduce((s, x) => s + x, 0) : null,
    comps,
  };
}
function groupByDay() {
  const g = {};
  data.entries.forEach(e => { const k = dayKey(new Date(e.ts)); (g[k] = g[k] || []).push(e); });
  Object.values(g).forEach(a => a.sort((x, y) => x.ts.localeCompare(y.ts)));
  return g;
}

/* ============ Kalender ============ */
const now = new Date();
let calY = now.getFullYear(), calM = now.getMonth();
let selDay = dayKey(now);

function renderCal() {
  const byDay = groupByDay();
  const first = new Date(calY, calM, 1);
  const offset = (first.getDay() + 6) % 7;
  const nDays = new Date(calY, calM + 1, 0).getDate();
  const todayK = dayKey(new Date());
  let cells = '';
  for (let i = 0; i < offset; i++) cells += '<span class="day empty"></span>';
  for (let d = 1; d <= nDays; d++) {
    const k = dayKey(new Date(calY, calM, d));
    const ents = byDay[k] || [];
    const moods = ents.map(e => e.mood).filter(Boolean);
    let style = '';
    if (moods.length === 1) style = `background:${moodOf(moods[0]).c}`;
    else if (moods.length > 1) {
      const step = 100 / moods.length;
      style = `background:linear-gradient(to bottom,${moods.map((v, i) => `${moodOf(v).c} ${i * step}% ${(i + 1) * step}%`).join(',')})`;
    }
    const cls = ['day', moods.length ? 'mood' : '', k === todayK ? 'today' : '', k === selDay ? 'sel' : '', k > todayK ? 'future' : ''].join(' ');
    cells += `<button class="${cls}" style="${style}" data-act="day" data-key="${k}" aria-label="${fmtDay(k)}${ents.length ? `, ${ents.length} momenten` : ''}">${d}${ents.length && !moods.length ? '<i class="dotx"></i>' : ''}${ents.length > 1 ? `<span class="cnt">${ents.length}×</span>` : ''}</button>`;
  }

  const monthEnts = data.entries.filter(e => { const d = new Date(e.ts); return d.getFullYear() === calY && d.getMonth() === calM; });
  const mMood = avg(monthEnts.map(e => e.mood).filter(Boolean));
  const loggedDays = new Set(monthEnts.map(e => dayKey(new Date(e.ts)))).size;
  const monthName = first.toLocaleDateString('nl-NL', { month: 'long', year: 'numeric' });

  view.innerHTML = `
    <div class="calnav">
      <button data-act="month" data-d="-1" aria-label="Vorige maand">‹</button>
      <b>${monthName}</b>
      <button data-act="month" data-d="1" aria-label="Volgende maand">›</button>
    </div>
    <div class="wk">${['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'].map(w => `<span>${w}</span>`).join('')}</div>
    <div class="grid">${cells}</div>
    <div class="legend">${MOODS.map(m => `<span><i style="background:${m.c}"></i>${m.e} ${m.l}</span>`).join('')}</div>
    <p class="hint" style="margin:2px 2px 0">Meerdere momenten op een dag worden strepen, van boven (vroeg) naar onder (laat).</p>
    <div class="stats" style="margin-top:14px">
      <div class="stat"><small>Dagen gelogd</small><b>${loggedDays}</b></div>
      <div class="stat"><small>Gem. stemming deze maand</small><b>${mMood ? `${moodOf(mMood).e} ${nl(mMood)}` : '–'}</b></div>
    </div>
    ${dayDetail(selDay, byDay[selDay] || [])}
  `;
}

function dayDetail(k, ents) {
  if (!k) return '';
  const t = fmtDay(k);
  const head = `<h2 class="sec">${t.charAt(0).toUpperCase() + t.slice(1)}</h2>`;
  if (!ents.length) return head + `<p class="hint" style="margin:0 4px">Niets gelogd op deze dag.</p>`;
  const a = dayAgg(ents);
  const tiles = [
    a.mood != null && ['Stemming', `${moodOf(a.mood).e} ${nl(a.mood)}`],
    a.energy != null && ['Energie', nl(a.energy)],
    a.sleep != null && ['Slaap', `${nl(a.sleep)} uur`],
    a.screen != null && ['Schermtijd', fmtMin(a.screen)],
    a.water != null && ['Water', `${nl(a.water, 0)} ml`],
    a.ex != null && ['Bewegen', `${a.ex} min`],
  ].filter(Boolean);
  return head +
    (tiles.length ? `<div class="stats" style="margin-bottom:10px">${tiles.map(([l, v]) => `<div class="stat"><small>${l}</small><b>${v}</b></div>`).join('')}</div>` : '') +
    ents.map(momentCard).join('');
}

/* ============ Grafieken ============ */
let range = 30;
let charts = [];

function lastDays(n) {
  const out = [];
  const t = new Date(); t.setHours(12, 0, 0, 0);
  for (let i = n - 1; i >= 0; i--) { const d = new Date(t); d.setDate(t.getDate() - i); out.push(dayKey(d)); }
  return out;
}
function xLabel(k, i, n) {
  const d = keyToDate(k);
  if (n <= 7) return d.toLocaleDateString('nl-NL', { weekday: 'short' }).replace('.', '');
  const every = n <= 30 ? 7 : 21;
  return (n - 1 - i) % every === 0 ? `${d.getDate()}/${d.getMonth() + 1}` : '';
}

/* Eén lijn- of staafgrafiek als SVG. vals: array (null = geen data) */
function svgChart({ keys, vals, kind, color, colorFn, yMax, yMin = 0, ticks, tickFmt, tipFmt }) {
  const W = Math.max(260, view.clientWidth - 32 - 28), H = 150;
  const L = 34, R = 6, T = 8, B = 22;
  const n = keys.length, iw = W - L - R, ih = H - T - B;
  const slot = iw / n;
  const x = i => L + slot * i + slot / 2;
  const y = v => T + ih - ((v - yMin) / (yMax - yMin)) * ih;
  let g = '<g class="grid">';
  ticks.forEach(t => { g += `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}"/><text class="axis" x="${L - 6}" y="${y(t) + 3.5}" text-anchor="end">${tickFmt(t)}</text>`; });
  g += '</g>';
  let marks = '';
  if (kind === 'bar') {
    const gap = n > 40 ? 1 : 2;
    const bw = Math.max(1.5, slot - gap);
    const r = Math.min(4, bw / 2);
    vals.forEach((v, i) => {
      if (v == null || v <= 0) return;
      const top = y(Math.min(v, yMax)), x0 = L + slot * i + gap / 2, h = T + ih - top;
      const rr = Math.min(r, h);
      marks += `<path d="M${x0},${T + ih} V${top + rr} Q${x0},${top} ${x0 + rr},${top} H${x0 + bw - rr} Q${x0 + bw},${top} ${x0 + bw},${top + rr} V${T + ih} Z" fill="${colorFn ? colorFn(v) : color}"/>`;
    });
  } else {
    let seg = [];
    const segs = [];
    vals.forEach((v, i) => { if (v == null) { if (seg.length) segs.push(seg); seg = []; } else seg.push([x(i), y(v)]); });
    if (seg.length) segs.push(seg);
    segs.forEach(s => { if (s.length > 1) marks += `<polyline points="${s.map(p => p.join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`; });
    const rad = n > 40 ? 3 : 4.5;
    vals.forEach((v, i) => { if (v != null) marks += `<circle cx="${x(i)}" cy="${y(v)}" r="${rad}" fill="${colorFn ? colorFn(v) : color}" stroke="var(--card)" stroke-width="2"/>`; });
  }
  let xl = '';
  keys.forEach((k, i) => { const t = xLabel(k, i, n); if (t) xl += `<text class="axis" x="${x(i)}" y="${H - 6}" text-anchor="middle">${t}</text>`; });
  const id = charts.length;
  charts.push({ keys, vals, x, y, slot, L, n, W, tipFmt, kind, yMax });
  return `<svg viewBox="0 0 ${W} ${H}" height="${H}" data-chart="${id}" role="img">${g}${marks}${xl}<line class="hl" x1="0" x2="0" y1="${T}" y2="${T + ih}" stroke="var(--text-3)" stroke-dasharray="3 3" visibility="hidden"/></svg><div class="tip"></div>`;
}

function chartCard(title, icon, avgText, body) {
  return `<section class="card chart"><h3><span>${icon}</span>${title}</h3><p class="avg">${avgText}</p>${body}</section>`;
}
const noData = '<p class="nodata">Nog geen gegevens in deze periode.</p>';
const has = a => a.some(v => v != null);
function niceMax(m, steps) { for (const s of steps) if (m <= s) return s; return Math.ceil(m / steps[steps.length - 1]) * steps[steps.length - 1]; }

function renderCharts() {
  charts = [];
  const keys = lastDays(range);
  const byDay = groupByDay();
  const aggs = keys.map(k => byDay[k] ? dayAgg(byDay[k]) : null);
  const col = f => aggs.map(a => a ? f(a) : null);
  const mood = col(a => a.mood), energy = col(a => a.energy), sleep = col(a => a.sleep),
    screen = col(a => a.screen), water = col(a => a.water), ex = col(a => a.ex);
  const avgOf = a => avg(a.filter(v => v != null));
  const dayLbl = k => fmtDay(k, { weekday: 'short', day: 'numeric', month: 'short' });

  let html = `<div class="rangesel">${[7, 30, 90].map(r => `<button class="${r === range ? 'on' : ''}" data-act="range" data-r="${r}">${r} dagen</button>`).join('')}</div>`;

  const mAvg = avgOf(mood);
  html += chartCard('Stemming', '💭', mAvg != null ? `Gemiddeld ${moodOf(mAvg).e} ${nl(mAvg)} (1 = slecht, 5 = top)` : 'Gemiddelde per dag',
    has(mood) ? svgChart({ keys, vals: mood, kind: 'line', color: '#b49cff', colorFn: v => moodOf(v).c, yMin: 1, yMax: 5, ticks: [1, 2, 3, 4, 5], tickFmt: t => MOODS[t - 1].e, tipFmt: v => `${moodOf(v).e} ${nl(v)} · ${moodOf(v).l}` }) : noData);

  const eAvg = avgOf(energy);
  html += chartCard('Energie', '🔋', eAvg != null ? `Gemiddeld ${nl(eAvg)} (1 = leeg, 5 = vol)` : 'Gemiddelde per dag',
    has(energy) ? svgChart({ keys, vals: energy, kind: 'line', color: '#4fb8c9', yMin: 1, yMax: 5, ticks: [1, 3, 5], tickFmt: t => t, tipFmt: v => `${nl(v)} · ${ENERGY[Math.round(v) - 1].l}` }) : noData);

  const sAvg = avgOf(sleep);
  html += chartCard('Slaap', '🌙', sAvg != null ? `Gemiddeld ${nl(sAvg)} uur per nacht` : 'Uren per nacht',
    has(sleep) ? svgChart({ keys, vals: sleep, kind: 'bar', color: '#8f73f5', yMax: niceMax(Math.max(...sleep.filter(v => v != null)), [8, 10, 12, 16]), ticks: [0, 4, 8].concat(Math.max(...sleep.filter(v => v != null)) > 8 ? [12] : []), tickFmt: t => `${t}u`, tipFmt: v => `${nl(v)} uur` }) : noData);

  const scAvg = avgOf(screen);
  const scMax = has(screen) ? niceMax(Math.max(...screen.filter(v => v != null)) / 60, [2, 4, 6, 8, 12, 16]) : 4;
  html += chartCard('Schermtijd', '📱', scAvg != null ? `Gemiddeld ${fmtMin(scAvg)} per dag` : 'Totaal per dag',
    has(screen) ? svgChart({ keys, vals: screen.map(v => v == null ? null : v / 60), kind: 'bar', color: '#ef9a4c', yMax: scMax, ticks: [0, scMax / 2, scMax], tickFmt: t => `${nl(t)}u`, tipFmt: v => fmtMin(v * 60) }) : noData);

  const wAvg = avgOf(water);
  const wMax = has(water) ? niceMax(Math.max(...water.filter(v => v != null)), [1000, 1500, 2000, 2500, 3000, 4000]) : 2000;
  html += chartCard('Water en thee', '💧', wAvg != null ? `Gemiddeld ${nl(wAvg, 0)} ml per dag` : 'Totaal per dag',
    has(water) ? svgChart({ keys, vals: water, kind: 'bar', color: '#4fb8c9', yMax: wMax, ticks: [0, wMax / 2, wMax], tickFmt: t => t >= 1000 ? `${nl(t / 1000)}L` : `${t}`, tipFmt: v => `${nl(v, 0)} ml` }) : noData);

  const xAvg = avgOf(ex);
  const xMax = has(ex) ? niceMax(Math.max(...ex.filter(v => v != null)), [30, 60, 90, 120, 180, 240]) : 60;
  html += chartCard('Bewegen', '🚶', xAvg != null ? `Gemiddeld ${Math.round(xAvg)} min op dagen dat je bewoog` : 'Minuten per dag',
    has(ex) ? svgChart({ keys, vals: ex, kind: 'bar', color: '#63d39a', yMax: xMax, ticks: [0, xMax / 2, xMax], tickFmt: t => `${t}`, tipFmt: v => `${v} min` }) : noData);

  /* Klachten: op hoeveel dagen */
  const cc = {};
  aggs.forEach(a => a && Object.keys(a.comps).forEach(n => cc[n] = (cc[n] || 0) + 1));
  const top = Object.entries(cc).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const cMax = top.length ? top[0][1] : 1;
  html += chartCard('Lichamelijke klachten', '🩹', 'Op hoeveel dagen je het had',
    top.length ? top.map(([n, c]) => `<div class="hbar"><span>${esc(n)}</span><span class="bar" style="width:${(c / cMax) * 100}%"></span><span class="n">${c} ${c === 1 ? 'dag' : 'dagen'}</span></div>`).join('') : noData);

  /* Gevoelens */
  const fc = {};
  keys.forEach(k => (byDay[k] || []).forEach(e => (e.feelings || []).forEach(f => fc[f] = (fc[f] || 0) + 1)));
  const ftop = Object.entries(fc).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const fMax = ftop.length ? ftop[0][1] : 1;
  html += chartCard('Gevoelens', '🫧', 'Hoe vaak je het aangaf',
    ftop.length ? ftop.map(([n, c]) => `<div class="hbar"><span>${esc(n)}</span><span class="bar" style="width:${(c / fMax) * 100}%;background:var(--accent)"></span><span class="n">${c}×</span></div>`).join('') : noData);

  html += insights(aggs);
  view.innerHTML = html;
}

function insights(aggs) {
  const lines = [];
  const compare = (test, label, other) => {
    const a = [], b = [];
    aggs.forEach(x => { if (!x || x.mood == null) return; const t = test(x); if (t === true) a.push(x.mood); else if (t === false) b.push(x.mood); });
    if (a.length >= 2 && b.length >= 2) {
      const ma = avg(a), mb = avg(b);
      lines.push(`${label} was je stemming gemiddeld <b>${nl(ma)}</b>, ${other} <b>${nl(mb)}</b>.`);
    }
  };
  compare(x => x.sleep == null ? null : x.sleep >= 7, 'Na 7 uur slaap of meer', 'na minder slaap');
  compare(x => x.screen == null ? null : x.screen <= 180, 'Op dagen met maximaal 3 uur schermtijd', 'met meer schermtijd');
  compare(x => x.ex == null ? false : x.ex >= 20, 'Op dagen dat je 20 minuten of meer bewoog', 'op andere dagen');
  compare(x => Object.keys(x.comps).length > 0, 'Op dagen met lichamelijke klachten', 'zonder klachten');
  if (!lines.length) return `<section class="card insight">💡 Als je een tijdje logt, zie je hier verbanden, bijvoorbeeld tussen slaap en stemming.</section>`;
  return `<section class="card insight"><h3 style="margin:0 0 6px;font-size:15px;color:var(--text)">💡 Wat opvalt</h3>${lines.map(l => `<p style="margin:6px 0">${l}</p>`).join('')}<p class="hint">Dit zijn alleen samenhangen in jouw eigen gegevens, geen oorzaak en gevolg.</p></section>`;
}

/* Tik/schuif over grafiek voor details */
function chartPointer(ev) {
  const svg = ev.target.closest('svg[data-chart]');
  if (!svg) return;
  const c = charts[+svg.dataset.chart];
  const rect = svg.getBoundingClientRect();
  const scale = c.W / rect.width;
  const px = (ev.clientX - rect.left) * scale;
  const i = Math.max(0, Math.min(c.n - 1, Math.floor((px - c.L) / c.slot)));
  const tip = svg.nextElementSibling, hl = svg.querySelector('.hl');
  const v = c.vals[i];
  const lbl = fmtDay(c.keys[i], { weekday: 'short', day: 'numeric', month: 'short' });
  tip.innerHTML = `<small>${lbl}</small>${v == null ? 'Niets gelogd' : esc(c.tipFmt(v))}`;
  const cx = c.x(i);
  hl.setAttribute('x1', cx); hl.setAttribute('x2', cx); hl.setAttribute('visibility', 'visible');
  const card = svg.parentElement;
  const cr = card.getBoundingClientRect();
  const left = rect.left - cr.left + cx / scale;
  const ty = v == null ? c.y(c.kind === 'bar' ? 0 : (c.yMax)) : c.y(Math.min(v, c.yMax));
  tip.style.left = Math.max(70, Math.min(card.clientWidth - 70, left)) + 'px';
  tip.style.top = (rect.top - cr.top + ty / scale - 10) + 'px';
  tip.classList.add('show');
}
function chartLeave(ev) {
  const svg = ev.target.closest('svg[data-chart]');
  if (!svg) return;
  svg.nextElementSibling.classList.remove('show');
  svg.querySelector('.hl').setAttribute('visibility', 'hidden');
}

/* ============ Meer ============ */
function renderMore() {
  const last = data.lastBackup ? new Date(data.lastBackup).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' }) : 'nog nooit';
  const custom = data.customComplaints;
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  view.innerHTML = `
    ${standalone ? '' : `<section class="card morecard">
      <h3>📲 Op je beginscherm zetten</h3>
      <ol><li>Open deze pagina in <b>Safari</b> op je iPhone.</li><li>Tik op de deelknop (vierkantje met pijl omhoog).</li><li>Kies <b>Zet op beginscherm</b> en tik op <b>Voeg toe</b>.</li></ol>
    </section>`}
    <section class="card morecard">
      <h3>🔒 Privé op deze telefoon</h3>
      <p>Alles wat je logt blijft alleen op dit apparaat. Er gaat niets naar internet. Je hebt nu <b>${data.entries.length}</b> ${data.entries.length === 1 ? 'moment' : 'momenten'} gelogd.</p>
    </section>
    <section class="card morecard">
      <h3>💾 Back-up</h3>
      <p>Laatste back-up: <b>${last}</b>. Bewaar het bestand bijvoorbeeld in Bestanden of iCloud Drive. Met "Back-up terugzetten" haal je het weer binnen.</p>
      <div class="btnrow"><button class="ghost" data-act="backup">Back-up maken</button><button class="ghost" data-act="restore">Back-up terugzetten</button></div>
    </section>
    <section class="card morecard">
      <h3>📤 Exporteren</h3>
      <p>Een tabel (CSV) die je opent in Excel, Numbers of Google Spreadsheets, bijvoorbeeld om met je huisarts te bespreken.</p>
      <div class="btnrow"><button class="ghost" data-act="csv">Exporteer als tabel</button></div>
    </section>
    ${custom.length ? `<section class="card morecard">
      <h3>🩹 Eigen klachten</h3>
      <p>Tik om een eigen klacht uit de lijst te halen. Eerder gelogde momenten blijven bewaard.</p>
      <div class="chips">${custom.map(c => `<button class="chip" data-act="rmc" data-val="${esc(c)}">${esc(c)} ✕</button>`).join('')}</div>
    </section>` : ''}
    <section class="card morecard">
      <h3>🗑️ Alles wissen</h3>
      <p>Verwijdert alle gelogde momenten van deze telefoon. Maak eerst een back-up als je twijfelt.</p>
      <div class="btnrow"><button class="ghost danger" data-act="wipe">Alles wissen</button></div>
    </section>
    <section class="card morecard">
      <h3>💜 Even niet goed?</h3>
      <p style="margin:0">Blijf je je langere tijd niet lekker voelen, praat erover met iemand die je vertrouwt of met je huisarts. Wil je anoniem praten: <b>MIND Korrelatie</b> (0900 1450) of de <b>Luisterlijn</b> (088 0767 000). Denk je aan zelfdoding, bel <b>113</b> of 0800 0113 (gratis, dag en nacht).</p>
    </section>
  `;
}

async function shareOrDownload(name, text, type) {
  const file = new File([text], name, { type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return true; }
    catch (e) { if (e.name === 'AbortError') return false; }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}

function toCSV() {
  const q = v => { const s = String(v ?? ''); return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = ['Datum', 'Tijd', 'Stemming (1-5)', 'Stemming', 'Gevoelens', 'Energie (1-5)', 'Klachten', 'Slaap (uur)', 'Slaapkwaliteit (1-5)', 'Gegeten', 'Water (ml)', 'Bewegen (min)', 'Soort beweging', 'Schermtijd (min)', 'Notitie'];
  const rows = [...data.entries].sort((a, b) => a.ts.localeCompare(b.ts)).map(e => {
    const d = new Date(e.ts);
    return [
      `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`, fmtTime(e.ts),
      e.mood ?? '', e.mood ? MOODS[e.mood - 1].l : '', (e.feelings || []).join(', '), e.energy ?? '',
      (e.complaints || []).map(c => `${c.name} (${(SEV[c.sev] || '').toLowerCase()})`).join(', '),
      e.sleepHours != null ? String(e.sleepHours).replace('.', ',') : '', e.sleepQuality ?? '',
      (e.meals || []).join(', '), e.waterMl ?? '', e.exMin ?? '', (e.exKinds || []).join(', '), e.screenMin ?? '', e.note || '',
    ].map(q).join(';');
  });
  return '﻿' + [head.map(q).join(';'), ...rows].join('\r\n');
}

function importBackup(text) {
  let d;
  try { d = JSON.parse(text); } catch (e) { toast('Dit bestand kan ik niet lezen'); return; }
  if (!d || !Array.isArray(d.entries)) { toast('Dit is geen back-up van het logboek'); return; }
  const valid = d.entries.filter(e => e && typeof e.ts === 'string' && !isNaN(new Date(e.ts)));
  const ids = new Set(data.entries.map(e => e.id));
  let added = 0;
  valid.forEach(e => { if (!e.id) e.id = uid(); if (!ids.has(e.id)) { data.entries.push(e); ids.add(e.id); added++; } });
  (d.customComplaints || []).forEach(c => { if (typeof c === 'string' && !data.customComplaints.includes(c)) data.customComplaints.push(c); });
  persist();
  toast(added ? `${added} momenten teruggezet` : 'Alles stond er al in');
  renderMore();
}

/* ============ Navigatie ============ */
let tab = 'log';
const TITLES = { log: 'Loggen', cal: 'Kalender', charts: 'Grafieken', more: 'Meer' };
function setSub() {
  const sub = $('#sub');
  if (tab === 'log') {
    const h = new Date().getHours();
    const g = h < 6 ? 'Goedenacht' : h < 12 ? 'Goedemorgen' : h < 18 ? 'Goedemiddag' : 'Goedenavond';
    sub.textContent = editingId ? 'Moment aanpassen' : `${g}. Hoe gaat het nu?`;
  } else if (tab === 'cal') sub.textContent = 'Elke dag in de kleur van je stemming';
  else if (tab === 'charts') sub.textContent = 'Tik op een grafiek voor details';
  else sub.textContent = 'Back-up, export en info';
}
function render() {
  document.querySelectorAll('.tab').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  $('#title').textContent = editingId && tab === 'log' ? 'Aanpassen' : TITLES[tab];
  setSub();
  ({ log: renderLog, cal: renderCal, charts: renderCharts, more: renderMore })[tab]();
}
function go(t) { tab = t; render(); view.scrollTop = 0; }

document.querySelector('.tabs').addEventListener('click', e => {
  const b = e.target.closest('.tab'); if (b) go(b.dataset.tab);
});

/* ============ Klikken ============ */
view.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act, field = b.dataset.field, val = b.dataset.val;

  switch (act) {
    case 'toggle': {
      const k = b.dataset.key;
      openSecs.has(k) ? openSecs.delete(k) : openSecs.add(k);
      renderLog(); break;
    }
    case 'set': {
      const v = +val; form[field] = form[field] === v ? null : v; renderLog(); break;
    }
    case 'chip': {
      if (field === 'complaints') {
        if (val in form.complaints) delete form.complaints[val]; else form.complaints[val] = 1;
      } else {
        const a = form[field]; const i = a.indexOf(val); i >= 0 ? a.splice(i, 1) : a.push(val);
      }
      renderLog(); break;
    }
    case 'sev': form.complaints[val] = +b.dataset.sev; renderLog(); break;
    case 'addc': {
      const inp = $('#f-newc'); const n = inp.value.trim().replace(/\s+/g, ' ');
      if (!n) { inp.focus(); break; }
      const name = n.charAt(0).toUpperCase() + n.slice(1);
      if (!allComplaints().includes(name)) { data.customComplaints.push(name); persist(); }
      form.complaints[name] = form.complaints[name] || 1;
      renderLog(); break;
    }
    case 'step': {
      const d = +b.dataset.d;
      if (field === 'sleepHours') form.sleepHours = form.sleepHours == null ? 7 : Math.max(0, Math.min(16, form.sleepHours + d * 0.5));
      if (field === 'waterMl') form.waterMl = Math.max(0, form.waterMl + d * GLASS_ML);
      if (field === 'exMin') form.exMin = Math.max(0, Math.min(600, form.exMin + d * 10));
      renderLog(); break;
    }
    case 'save': {
      const entry = formToEntry(form);
      if (isEmpty(entry)) { toast('Vul eerst iets in'); break; }
      if (editingId) {
        const i = data.entries.findIndex(x => x.id === editingId);
        if (i >= 0) data.entries[i] = { ...entry, id: editingId };
      } else data.entries.push({ ...entry, id: uid() });
      if (!persist()) break;
      const wasEdit = !!editingId;
      form = blankForm(); editingId = null; openSecs = new Set(['mood']);
      toast(wasEdit ? 'Aangepast ✓' : 'Opgeslagen ✓');
      if (wasEdit) { selDay = dayKey(new Date(entry.ts)); go('cal'); } else { render(); view.scrollTop = 0; }
      break;
    }
    case 'cancel-edit': form = blankForm(); editingId = null; openSecs = new Set(['mood']); go('cal'); break;
    case 'edit': {
      const en = data.entries.find(x => x.id === b.dataset.id); if (!en) break;
      editingId = en.id; form = entryToForm(en);
      openSecs = new Set(Object.keys(sums).filter(k => sums[k]()));
      if (!openSecs.size) openSecs.add('mood');
      go('log'); break;
    }
    case 'del': {
      if (!confirm('Dit moment wissen?')) break;
      data.entries = data.entries.filter(x => x.id !== b.dataset.id);
      persist(); toast('Gewist'); render(); break;
    }
    case 'goto': go(b.dataset.tab); break;
    case 'month': {
      calM += +b.dataset.d;
      if (calM < 0) { calM = 11; calY--; } if (calM > 11) { calM = 0; calY++; }
      renderCal(); break;
    }
    case 'day': selDay = b.dataset.key; renderCal(); break;
    case 'range': range = +b.dataset.r; renderCharts(); break;
    case 'backup': {
      const d = new Date();
      const ok = await shareOrDownload(`logboek-backup-${dayKey(d)}.json`, JSON.stringify({ app: 'logboek', version: 1, exported: d.toISOString(), entries: data.entries, customComplaints: data.customComplaints }, null, 1), 'application/json');
      if (ok) { data.lastBackup = d.toISOString(); persist(); renderMore(); toast('Back-up gemaakt'); }
      break;
    }
    case 'restore': $('#importFile').click(); break;
    case 'csv': {
      if (!data.entries.length) { toast('Nog niets om te exporteren'); break; }
      await shareOrDownload(`logboek-${dayKey(new Date())}.csv`, toCSV(), 'text/csv');
      break;
    }
    case 'rmc': data.customComplaints = data.customComplaints.filter(c => c !== val); persist(); renderMore(); break;
    case 'wipe': {
      if (!confirm('Weet je zeker dat je ALLES wilt wissen? Dit kan niet ongedaan worden.')) break;
      data = { entries: [], customComplaints: [], lastBackup: null }; persist(); toast('Alles gewist'); renderMore(); break;
    }
  }
});

/* Tekstvelden bijwerken zonder opnieuw te tekenen */
view.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'f-ts') form.ts = t.value;
  else if (t.id === 'f-sh') { t.value = t.value.replace(/\D/g, '').slice(0, 2); form.screenH = t.value; }
  else if (t.id === 'f-sm') { t.value = t.value.replace(/\D/g, '').slice(0, 2); form.screenM = t.value; }
  else if (t.id === 'f-note') form.note = t.value;
  else return;
  updateSummary(t);
});
function updateSummary(t) {
  const card = t.closest('.card'); if (!card) return;
  const key = card.querySelector('.card-head').dataset.key;
  const s = sums[key](); const el = card.querySelector('.sum');
  el.textContent = s || 'Overslaan'; el.classList.toggle('set', !!s);
}
view.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'f-newc') { e.preventDefault(); $('[data-act="addc"]').click(); }
});

view.addEventListener('pointerdown', chartPointer);
view.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.buttons) chartPointer(e); });
view.addEventListener('pointerleave', chartLeave, true);
document.addEventListener('pointerdown', e => {
  if (!e.target.closest('svg[data-chart]')) document.querySelectorAll('.tip.show').forEach(t => { t.classList.remove('show'); t.previousElementSibling.querySelector('.hl').setAttribute('visibility', 'hidden'); });
});

$('#importFile').addEventListener('change', e => {
  const f = e.target.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => importBackup(r.result);
  r.readAsText(f);
  e.target.value = '';
});

let rw;
addEventListener('resize', () => { clearTimeout(rw); rw = setTimeout(() => { if (tab === 'charts') renderCharts(); }, 200); });

/* Tijd bijwerken als je de app later weer opent */
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && tab === 'log' && !editingId) {
    const fresh = blankForm();
    const untouched = JSON.stringify({ ...form, ts: '' }) === JSON.stringify({ ...fresh, ts: '' });
    if (untouched) { form = fresh; render(); }
  }
});

render();

if ('serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
}
