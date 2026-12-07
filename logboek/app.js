'use strict';

/* ============ Vaste lijsten ============ */
const MOODS = [
  { v: 1, e: '😣', l: 'Slecht', c: '#b5475a' },
  { v: 2, e: '😔', l: 'Somber', c: '#d9824a' },
  { v: 3, e: '😐', l: 'Oké', c: '#a89c8e' },
  { v: 4, e: '🙂', l: 'Goed', c: '#7fb3a0' },
  { v: 5, e: '😄', l: 'Top', c: '#f0c65a' },
];
const ENERGY = [
  { v: 1, e: '🪫', l: 'Leeg', c: '#b5475a' },
  { v: 2, e: '😮‍💨', l: 'Weinig', c: '#d9824a' },
  { v: 3, e: '😐', l: 'Gemiddeld', c: '#a89c8e' },
  { v: 4, e: '🙂', l: 'Goed', c: '#7fb3a0' },
  { v: 5, e: '⚡', l: 'Vol', c: '#f0c65a' },
];
const SLEEPQ = [
  { v: 1, e: '😫', l: 'Slecht', c: '#b5475a' },
  { v: 2, e: '😕', l: 'Onrustig', c: '#d9824a' },
  { v: 3, e: '😐', l: 'Oké', c: '#a89c8e' },
  { v: 4, e: '🙂', l: 'Goed', c: '#7fb3a0' },
  { v: 5, e: '😴', l: 'Heerlijk', c: '#f0c65a' },
];
const FEEL_POS = ['Blij', 'Rustig', 'Ontspannen', 'Tevreden', 'Dankbaar', 'Trots', 'Energiek', 'Opgewekt', 'Verbonden', 'Hoopvol', 'Opgelucht', 'Zelfverzekerd', 'Gemotiveerd', 'Liefdevol', 'Geïnspireerd', 'Uitgerust'];
const FEEL_NEG = ['Gespannen', 'Angstig', 'Onrustig', 'Verdrietig', 'Boos', 'Gefrustreerd', 'Prikkelbaar', 'Onzeker', 'Eenzaam', 'Overprikkeld', 'Leeg', 'Moe'];
const COMPLAINTS = ['Hoofdpijn', 'Buikpijn', 'Misselijk', 'Rugpijn', 'Nekpijn', 'Spierpijn', 'Duizelig', 'Vermoeid', 'Verkouden', 'Hartkloppingen', 'Benauwd'];
const MEALS = ['Ontbijt', 'Lunch', 'Avondeten', 'Tussendoor'];
const EXKINDS = ['Wandelen', 'Fietsen', 'Sporten', 'Fitness', 'Zwemmen', 'Yoga', 'Anders'];
const SEV = ['', 'Licht', 'Matig', 'Erg'];
const GLASS_ML = 250;
const STORE_KEY = 'logboek.v1';

const STEPS = [
  { key: 'mood', title: 'Stemming', q: 'Hoe voel je je op dit moment?' },
  { key: 'energy', title: 'Energie', q: 'Hoeveel energie heb je?' },
  { key: 'body', title: 'Lichaam', q: 'Heb je lichamelijke klachten?' },
  { key: 'sleep', title: 'Slaap', q: 'Hoe heb je geslapen?' },
  { key: 'food', title: 'Eten en drinken', q: 'Wat heb je gegeten en gedronken?' },
  { key: 'move', title: 'Bewegen', q: 'Heb je bewogen?' },
  { key: 'screen', title: 'Schermtijd', q: 'Hoeveel schermtijd had je vandaag in totaal?' },
  { key: 'note', title: 'Notitie', q: 'Wil je nog iets kwijt?' },
];

/* ============ Lijn-icoontjes (één set, 1,5 lijndikte, kleur van de tekst) ============ */
const ICONS = {
  mood: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5s1.3 1.5 3.5 1.5 3.5-1.5 3.5-1.5"/><path d="M9 9.5h.01M15 9.5h.01"/>',
  energy: '<rect x="2.5" y="7" width="16" height="10" rx="2"/><path d="M21.5 11v2M6.5 10.5v3M10 10.5v3"/>',
  body: '<path d="M3 12h4l2.5-6 4 12 2.5-6h5"/>',
  sleep: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>',
  food: '<path d="M4 3v6a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2V3M7 3v18M19 15V3c-2.2 0-4 2-4 5v5c0 1.1.9 2 2 2h2Zm0 0v6"/>',
  move: '<circle cx="13.5" cy="4.5" r="1.8"/><path d="M9 21l2.5-5.5L14 18v3M7 12l3-3.5 3.5 1 2 3 2.5 1M11.5 15.5l1.5-6"/>',
  screen: '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  note: '<path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17v3Z"/><path d="M14 8l2 2"/>',
  feel: '<path d="M12 20s-7.5-4.4-7.5-10A4.5 4.5 0 0 1 12 7.6 4.5 4.5 0 0 1 19.5 10C19.5 15.6 12 20 12 20Z"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-4.5-4.5L7 20"/>',
};
const ic = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;

/* ============ Opslag ============ */
function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      return { entries: Array.isArray(d.entries) ? d.entries : [], customComplaints: d.customComplaints || [], customFeelings: Array.isArray(d.customFeelings) ? d.customFeelings : [], lastBackup: d.lastBackup || null };
    }
  } catch (e) { /* leeg beginnen */ }
  return { entries: [], customComplaints: [], customFeelings: [], lastBackup: null };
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
const sheet = $('#sheet');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const keyToDate = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const localInput = d => `${dayKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const nl = (n, dec = 1) => Number(n).toLocaleString('nl-NL', { maximumFractionDigits: dec });
const fmtMin = m => { m = Math.round(m); const h = Math.floor(m / 60), r = m % 60; return h ? (r ? `${h} u ${r} min` : `${h} u`) : `${r} min`; };
const fmtTime = iso => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const fmtDay = (k, opts = { weekday: 'long', day: 'numeric', month: 'long' }) => keyToDate(k).toLocaleDateString('nl-NL', opts);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const moodOf = v => MOODS[Math.round(v) - 1];
/* Gevoelens: fijn of lastig, inclusief eigen gevoelens */
const allFeel = pos => [...(pos ? FEEL_POS : FEEL_NEG), ...data.customFeelings.filter(f => f.pos === pos && !FEEL_POS.includes(f.name) && !FEEL_NEG.includes(f.name)).map(f => f.name)];
const isPosFeeling = n => FEEL_POS.includes(n) || data.customFeelings.some(f => f.name === n && f.pos);
const allComplaints = () => [...COMPLAINTS, ...data.customComplaints.filter(c => !COMPLAINTS.includes(c))];
const ICON_EDIT = '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4z"/></svg>';
const ICON_DEL = '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>';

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
let step = 0;

function entryToForm(e) {
  const complaints = {};
  (e.complaints || []).forEach(c => complaints[c.name] = c.sev);
  return {
    ts: localInput(new Date(e.ts)), mood: e.mood ?? null, feelings: [...(e.feelings || [])], energy: e.energy ?? null,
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
const filled = {
  mood: () => form.mood != null || form.feelings.length > 0,
  energy: () => form.energy != null,
  body: () => Object.keys(form.complaints).length > 0,
  sleep: () => form.sleepHours != null || form.sleepQuality != null,
  food: () => form.meals.length > 0 || form.waterMl > 0,
  move: () => form.exMin > 0 || form.exKinds.length > 0,
  screen: () => form.screenH !== '' || form.screenM !== '',
  note: () => form.note.trim() !== '',
};

/* ============ Bouwstenen ============ */
function rows(field, list) {
  return `<div class="rows">${list.map(m =>
    `<button class="row ${form[field] === m.v ? 'on' : ''}" style="--c:${m.c}" data-act="set" data-field="${field}" data-val="${m.v}"><span class="emo">${m.e}</span>${m.l}<span class="sw"></span></button>`).join('')}</div>`;
}
function scale(field, list) {
  return `<div class="scale">${list.map(m =>
    `<button class="sc ${form[field] === m.v ? 'on' : ''}" style="--c:${m.c}" data-act="set" data-field="${field}" data-val="${m.v}"><span class="emo">${m.e}</span>${m.l}</button>`).join('')}</div>`;
}
function chips(field, list, cls = '') {
  const sel = form[field];
  const isOn = n => Array.isArray(sel) ? sel.includes(n) : n in sel;
  return `<div class="chips ${cls}">${list.map(n =>
    `<button class="chip ${isOn(n) ? 'on' : ''}" data-act="chip" data-field="${field}" data-val="${esc(n)}">${esc(n)}</button>`).join('')}</div>`;
}
function counter(field, valHtml) {
  return `<div class="counter"><button data-act="inc" data-field="${field}" data-d="-1" aria-label="Minder">−</button><div class="val">${valHtml}</div><button data-act="inc" data-field="${field}" data-d="1" aria-label="Meer">+</button></div>`;
}

const stepBody = {
  mood: () => {
    /* Bij een sombere stemming staan de lastige gevoelens bovenaan, anders de fijne */
    const groups = [['Fijn', allFeel(true), 'pos'], ['Lastig', allFeel(false), 'neg']];
    if (form.mood != null && form.mood <= 2) groups.reverse();
    return `${rows('mood', MOODS)}
      <div class="sub">Wat speelt er? Meerdere mag.</div>
      ${groups.map(([t, list, cls]) => `<div class="feelhead ${cls}">${t}</div>${chips('feelings', list, cls)}`).join('')}
      <div class="addrow"><input class="field" id="f-newf" placeholder="Ander gevoel…" enterkeyhint="done" autocomplete="off"><button class="ghost" data-act="addf" data-pos="1">+ Fijn</button><button class="ghost" data-act="addf" data-pos="0">+ Lastig</button></div>`;
  },
  energy: () => scale('energy', ENERGY),
  body: () => {
    const sel = Object.keys(form.complaints);
    return `${chips('complaints', allComplaints())}
      <div class="addrow"><input class="field" id="f-newc" placeholder="Andere klacht…" enterkeyhint="done" autocomplete="off"><button class="ghost" data-act="addc">Voeg toe</button></div>
      ${sel.length ? `<div class="sub">Hoe erg?</div>${sel.map(n => `
        <div class="sevrow"><span class="name">${esc(n)}</span><div class="seg">${[1, 2, 3].map(s =>
          `<button class="s${s} ${form.complaints[n] === s ? 'on' : ''}" data-act="sev" data-val="${esc(n)}" data-sev="${s}">${SEV[s]}</button>`).join('')}</div></div>`).join('')}` : ''}`;
  },
  sleep: () => `<div class="sub" style="margin-top:0">Aantal uur</div>
    ${counter('sleepHours', form.sleepHours == null ? '<span style="color:var(--text-3)">–</span><small>tik op +</small>' : `${nl(form.sleepHours)}<small>uur</small>`)}
    <div class="sub">Kwaliteit</div>${scale('sleepQuality', SLEEPQ)}`,
  food: () => {
    const g = Math.round(form.waterMl / GLASS_ML);
    return `<div class="sub" style="margin-top:0">Gegeten</div>${chips('meals', MEALS)}
      <div class="sub">Water en thee</div>
      ${counter('waterMl', `${nl(form.waterMl, 0)} ml<small>${g} ${g === 1 ? 'glas' : 'glazen'} van ${GLASS_ML} ml</small>`)}
      <div class="drops">${'<i></i>'.repeat(Math.min(g, 20))}</div>`;
  },
  move: () => `<div class="sub" style="margin-top:0">Hoe lang</div>${counter('exMin', `${form.exMin}<small>minuten</small>`)}
    <div class="sub">Wat deed je?</div>${chips('exKinds', EXKINDS)}`,
  screen: () => `<div class="timefields">
      <input class="field" id="f-sh" inputmode="numeric" pattern="[0-9]*" placeholder="0" value="${esc(form.screenH)}" aria-label="Uren"><span>uur</span>
      <input class="field" id="f-sm" inputmode="numeric" pattern="[0-9]*" placeholder="0" value="${esc(form.screenM)}" aria-label="Minuten"><span>min</span>
    </div>
    <p class="hint">Op je iPhone te vinden via Instellingen › Schermtijd. Vul je het vaker op een dag in, dan telt de hoogste waarde.</p>`,
  note: () => `<textarea class="field" id="f-note" placeholder="Schrijf hier wat je bezighoudt…">${esc(form.note)}</textarea>`,
};

/* ============ Log-scherm ============ */
function openSheet(entry) {
  if (entry) { editingId = entry.id; form = entryToForm(entry); const i = STEPS.findIndex(s => filled[s.key]()); step = i < 0 ? 0 : i; }
  else { editingId = null; form = blankForm(); step = 0; }
  $('#sheetTitle').textContent = editingId ? 'Moment aanpassen' : 'Nieuw moment';
  $('#f-ts').value = form.ts;
  renderSheet(true);
  sheet.classList.add('open');
  sheet.setAttribute('aria-hidden', 'false');
}
function closeSheet() {
  sheet.classList.remove('open');
  sheet.setAttribute('aria-hidden', 'true');
  document.activeElement && document.activeElement.blur && document.activeElement.blur();
}
function renderSheet(anim) {
  const s = STEPS[step];
  $('#steps').innerHTML = STEPS.map((x, i) =>
    `<button class="stepb ${i === step ? 'cur' : ''} ${filled[x.key]() ? 'done' : ''}" data-act="gostep" data-i="${i}" aria-label="${x.title}">${ic(x.key)}</button>`).join('');
  const body = $('#sheetBody');
  const keep = anim ? 0 : body.scrollTop;
  body.innerHTML = `<div class="${anim ? 'step-anim' : ''}"><h2>${s.title}</h2><p class="q">${s.q} Alles is optioneel.</p>${stepBody[s.key]()}</div>`;
  body.scrollTop = keep;
  const last = step === STEPS.length - 1;
  $('#sheetFoot').innerHTML = `
    ${step > 0 ? `<button class="btn prev" data-act="prev" aria-label="Vorige">‹</button>` : ''}
    ${last ? `<button class="btn go" data-act="save">${editingId ? 'Wijziging opslaan' : 'Opslaan'}</button>`
      : `<button class="btn next" data-act="next">Volgende: ${STEPS[step + 1].title.toLowerCase()} ›</button>`}`;
  if (anim) { const cur = $('#steps .cur'); cur && cur.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }
}
function goStep(i) {
  step = Math.max(0, Math.min(STEPS.length - 1, i));
  renderSheet(true);
  $('#sheetBody').scrollTop = 0;
}

/* ============ Momenten ============ */
function entriesOn(k) {
  return data.entries.filter(e => dayKey(new Date(e.ts)) === k).sort((a, b) => a.ts.localeCompare(b.ts));
}
function momentBits(e) {
  const bits = [];
  if (e.energy) bits.push(['energy', ENERGY[e.energy - 1].l]);
  if (e.feelings?.length) bits.push(['feel', e.feelings.join(', ')]);
  if (e.complaints?.length) bits.push(['body', e.complaints.map(c => `${c.name} (${(SEV[c.sev] || '?').toLowerCase()})`).join(', ')]);
  if (e.sleepHours != null || e.sleepQuality) bits.push(['sleep', [e.sleepHours != null ? `${nl(e.sleepHours)} uur` : '', e.sleepQuality ? SLEEPQ[e.sleepQuality - 1].l.toLowerCase() : ''].filter(Boolean).join(', ')]);
  if (e.meals?.length || e.waterMl) bits.push(['food', [e.meals?.join(', '), e.waterMl ? `${nl(e.waterMl, 0)} ml` : ''].filter(Boolean).join(', ')]);
  if (e.exMin || e.exKinds?.length) bits.push(['move', [e.exMin ? `${e.exMin} min` : '', e.exKinds?.join(', ')].filter(Boolean).join(', ')]);
  if (e.screenMin != null) bits.push(['screen', fmtMin(e.screenMin)]);
  return bits;
}
function timeline(ents) {
  return `<div class="tl">${ents.map(e => {
    const m = e.mood ? moodOf(e.mood) : null;
    return `<div class="tl-item">
      <span class="tl-time">${fmtTime(e.ts)}</span>
      <span class="tl-dot" style="${m ? `background:${m.c};border-color:${m.c}` : ''}"></span>
      <div class="tl-card">
        <div class="head">${m ? `${m.e} ${m.l}` : '<span style="color:var(--text-3)">Moment</span>'}
          <span class="acts">
            <button class="icon-btn" data-act="edit" data-id="${e.id}" aria-label="Aanpassen">${ICON_EDIT}</button>
            <button class="icon-btn" data-act="del" data-id="${e.id}" aria-label="Wissen">${ICON_DEL}</button>
          </span>
        </div>
        ${momentBits(e).map(([k, t]) => `<p class="mrow">${ic(k)}<span>${esc(t)}</span></p>`).join('')}
        ${e.note ? `<p class="note">“${esc(e.note)}”</p>` : ''}
      </div>
    </div>`;
  }).join('')}</div>`;
}

/* ============ Dag-samenvatting ============ */
function avg(a) { return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; }
function dayAgg(ents) {
  const pick = f => ents.map(f).filter(v => v != null && v !== '');
  const sleeps = pick(e => e.sleepHours), screens = pick(e => e.screenMin), water = pick(e => e.waterMl), ex = pick(e => e.exMin);
  const comps = {};
  ents.forEach(e => (e.complaints || []).forEach(c => comps[c.name] = Math.max(comps[c.name] || 0, c.sev || 1)));
  return {
    n: ents.length,
    mood: avg(pick(e => e.mood)), energy: avg(pick(e => e.energy)),
    sleep: sleeps.length ? Math.max(...sleeps) : null, sleepQ: avg(pick(e => e.sleepQuality)),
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
function daybar(ents) {
  const moods = ents.map(e => e.mood).filter(Boolean);
  if (!moods.length) return '<div class="daybar empty"><i></i></div>';
  return `<div class="daybar">${moods.map(v => `<i style="background:${moodOf(v).c}"></i>`).join('')}</div>`;
}
function quickTiles(a) {
  const t = [
    ['Stemming', a && a.mood != null ? `${moodOf(a.mood).e} ${nl(a.mood)}` : null],
    ['Slaap', a && a.sleep != null ? `${nl(a.sleep)} uur` : null],
    ['Water', a && a.water != null ? `${nl(a.water, 0)} ml` : null],
    ['Schermtijd', a && a.screen != null ? fmtMin(a.screen) : null],
    ['Bewegen', a && a.ex != null ? `${a.ex} min` : null],
    ['Energie', a && a.energy != null ? `${ENERGY[Math.round(a.energy) - 1].e} ${nl(a.energy)}` : null],
  ];
  return `<div class="quick">${t.map(([l, v]) => `<div class="qt ${v ? '' : 'dim'}"><small>${l}</small><b>${v || '–'}</b></div>`).join('')}</div>`;
}

/* ============ Vandaag ============ */
function renderToday() {
  const k = dayKey(new Date());
  const ents = entriesOn(k);
  const h = new Date().getHours();
  const g = h < 6 ? 'Goedenacht' : h < 12 ? 'Goedemorgen' : h < 18 ? 'Goedemiddag' : 'Goedenavond';
  const backupNag = data.entries.length >= 10 && (!data.lastBackup || Date.now() - new Date(data.lastBackup) > 14 * 864e5);
  view.innerHTML = `
    <p class="eyebrow">${cap(fmtDay(k, { weekday: 'long' }))}</p>
    <h1 class="title secret">${fmtDay(k, { day: 'numeric', month: 'long' })}</h1>
    <p class="lead">${g}. ${ents.length ? `Je hebt vandaag ${ents.length} ${ents.length === 1 ? 'moment' : 'momenten'} gelogd.` : 'Hoe gaat het met je?'}</p>
    ${daybar(ents)}
    <button class="newbtn" data-act="new"><span class="plus">+</span><span><b>Nieuw moment</b><small>Leg vast hoe het nu gaat</small></span></button>
    ${backupNag ? `<div class="banner">Je gegevens staan alleen op deze telefoon. Maak af en toe een back-up, dan raak je niets kwijt.<br><button class="ghost" data-act="goto" data-tab="more">Naar back-up</button></div>` : ''}
    <h2 class="sec">Je dag tot nu toe</h2>
    ${quickTiles(ents.length ? dayAgg(ents) : null)}
    <h2 class="sec">Tijdlijn</h2>
    ${ents.length ? timeline(ents) : '<div class="empty-note">Nog niets gelogd vandaag.</div>'}
  `;
}

/* ============ Kalender ============ */
const now0 = new Date();
let calY = now0.getFullYear(), calM = now0.getMonth();
let selDay = dayKey(now0);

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
      const st = 360 / moods.length;
      style = `background:conic-gradient(${moods.map((v, i) => `${moodOf(v).c} ${i * st}deg ${(i + 1) * st}deg`).join(',')})`;
    }
    const cls = ['day', moods.length ? 'mood' : '', k === todayK ? 'today' : '', k === selDay ? 'sel' : '', k > todayK ? 'future' : ''].join(' ');
    cells += `<button class="${cls}" style="${style}" data-act="day" data-key="${k}" aria-label="${fmtDay(k)}${ents.length ? `, ${ents.length} momenten` : ''}">${d}${ents.length && !moods.length ? '<i class="dotx"></i>' : ''}</button>`;
  }
  const monthEnts = data.entries.filter(e => { const d = new Date(e.ts); return d.getFullYear() === calY && d.getMonth() === calM; });
  const mMood = avg(monthEnts.map(e => e.mood).filter(Boolean));
  const loggedDays = new Set(monthEnts.map(e => dayKey(new Date(e.ts)))).size;
  const sel = byDay[selDay] || [];

  view.innerHTML = `
    <p class="eyebrow">Kalender</p>
    <div class="calnav">
      <h1 class="title">${first.toLocaleDateString('nl-NL', { month: 'long' })} <span style="color:var(--text-3)">${calY}</span></h1>
      <button data-act="month" data-d="-1" aria-label="Vorige maand">‹</button>
      <button data-act="month" data-d="1" aria-label="Volgende maand">›</button>
    </div>
    <div class="wk">${['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'].map(w => `<span>${w}</span>`).join('')}</div>
    <div class="grid">${cells}</div>
    <div class="legend">${MOODS.map(m => `<span><i style="background:${m.c}"></i>${m.l}</span>`).join('')}</div>
    <p class="hint">Meerdere momenten op een dag? Dan wordt het rondje verdeeld in taartpunten.</p>
    <div class="pair">
      <div class="qt"><small>Dagen gelogd</small><b>${loggedDays}</b></div>
      <div class="qt"><small>Gem. stemming</small><b>${mMood ? `${moodOf(mMood).e} ${nl(mMood)}` : '–'}</b></div>
    </div>
    <h2 class="sec">${cap(fmtDay(selDay))}</h2>
    ${sel.length ? `${daybar(sel)}${quickTiles(dayAgg(sel))}<div style="height:18px"></div>${timeline(sel)}`
      : `<div class="empty-note">Niets gelogd op deze dag.${selDay <= todayK ? '<br><br><button class="ghost" data-act="newon">Moment toevoegen</button>' : ''}</div>`}
  `;
}

/* ============ Inzicht (grafieken) ============ */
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
function svgChart({ keys, vals, kind, color, colorFn, yMax, yMin = 0, ticks, tickFmt, tipFmt }) {
  const W = Math.max(260, view.clientWidth - 40 - 32), H = 150;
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
      marks += `<path d="M${x0},${T + ih} V${top + rr} Q${x0},${top} ${x0 + rr},${top} H${x0 + bw - rr} Q${x0 + bw},${top} ${x0 + bw},${top + rr} V${T + ih} Z" fill="${colorFn ? colorFn(v, i) : color}"/>`;
    });
  } else {
    let seg = []; const segs = [];
    vals.forEach((v, i) => { if (v == null) { if (seg.length) segs.push(seg); seg = []; } else seg.push([x(i), y(v)]); });
    if (seg.length) segs.push(seg);
    segs.forEach(s => { if (s.length > 1) marks += `<polyline points="${s.map(p => p.join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`; });
    const rad = n > 40 ? 3 : 4.5;
    vals.forEach((v, i) => { if (v != null) marks += `<circle cx="${x(i)}" cy="${y(v)}" r="${rad}" fill="${colorFn ? colorFn(v, i) : color}" stroke="var(--surface)" stroke-width="2"/>`; });
  }
  let xl = '';
  keys.forEach((k, i) => { const t = xLabel(k, i, n); if (t) xl += `<text class="axis" x="${x(i)}" y="${H - 6}" text-anchor="middle">${t}</text>`; });
  const id = charts.length;
  charts.push({ keys, vals, x, y, slot, L, n, W, tipFmt, kind, yMax });
  return `<svg viewBox="0 0 ${W} ${H}" height="${H}" data-chart="${id}" role="img">${g}${marks}${xl}<line class="hl" x1="0" x2="0" y1="${T}" y2="${T + ih}" stroke="var(--text-3)" stroke-dasharray="3 3" visibility="hidden"/></svg><div class="tip"></div>`;
}
/* Staven neutraal, alleen vandaag (de laatste staaf) in het accent */
const barTone = n => (v, i) => i === n - 1 ? '#e8a35c' : '#5f5952';
const chartCard = (title, avgText, body) => `<section class="chart"><h3>${title}</h3><p class="avg">${avgText}</p>${body}</section>`;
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
  const maxOf = a => Math.max(...a.filter(v => v != null));

  let html = `<p class="eyebrow">Inzicht</p><h1 class="title">Hoe het ging</h1><p class="lead">Tik op een grafiek om een dag te bekijken.</p>
    <div class="rangesel">${[7, 30, 90].map(r => `<button class="${r === range ? 'on' : ''}" data-act="range" data-r="${r}">${r} dagen</button>`).join('')}</div>`;

  html += insights(aggs);

  const mAvg = avgOf(mood);
  html += chartCard('Stemming', mAvg != null ? `Gemiddeld <b>${moodOf(mAvg).e} ${nl(mAvg)}</b> op een schaal van 1 tot 5` : 'Gemiddelde per dag',
    has(mood) ? svgChart({ keys, vals: mood, kind: 'line', color: '#5f5952', colorFn: v => moodOf(v).c, yMin: 1, yMax: 5, ticks: [1, 2, 3, 4, 5], tickFmt: t => MOODS[t - 1].e, tipFmt: v => `${moodOf(v).e} ${nl(v)} · ${moodOf(v).l}` }) : noData);

  const eAvg = avgOf(energy);
  html += chartCard('Energie', eAvg != null ? `Gemiddeld <b>${nl(eAvg)}</b> (1 is leeg, 5 is vol)` : 'Gemiddelde per dag',
    has(energy) ? svgChart({ keys, vals: energy, kind: 'line', color: '#8a847a', yMin: 1, yMax: 5, ticks: [1, 3, 5], tickFmt: t => t, tipFmt: v => `${nl(v)} · ${ENERGY[Math.round(v) - 1].l}` }) : noData);

  const sAvg = avgOf(sleep);
  const sMax = has(sleep) ? niceMax(maxOf(sleep), [8, 10, 12, 16]) : 8;
  html += chartCard('Slaap', sAvg != null ? `Gemiddeld <b>${nl(sAvg)} uur</b> per nacht` : 'Uren per nacht',
    has(sleep) ? svgChart({ keys, vals: sleep, kind: 'bar', color: '#5f5952', colorFn: barTone(keys.length), yMax: sMax, ticks: [0, sMax / 2, sMax], tickFmt: t => `${t}u`, tipFmt: v => `${nl(v)} uur` }) : noData);

  const scAvg = avgOf(screen);
  const scMax = has(screen) ? niceMax(maxOf(screen) / 60, [2, 4, 6, 8, 12, 16]) : 4;
  html += chartCard('Schermtijd', scAvg != null ? `Gemiddeld <b>${fmtMin(scAvg)}</b> per dag` : 'Totaal per dag',
    has(screen) ? svgChart({ keys, vals: screen.map(v => v == null ? null : v / 60), kind: 'bar', color: '#5f5952', colorFn: barTone(keys.length), yMax: scMax, ticks: [0, scMax / 2, scMax], tickFmt: t => `${nl(t)}u`, tipFmt: v => fmtMin(v * 60) }) : noData);

  const wAvg = avgOf(water);
  const wMax = has(water) ? niceMax(maxOf(water), [1000, 1500, 2000, 2500, 3000, 4000]) : 2000;
  html += chartCard('Water en thee', wAvg != null ? `Gemiddeld <b>${nl(wAvg, 0)} ml</b> per dag` : 'Totaal per dag',
    has(water) ? svgChart({ keys, vals: water, kind: 'bar', color: '#5f5952', colorFn: barTone(keys.length), yMax: wMax, ticks: [0, wMax / 2, wMax], tickFmt: t => t >= 1000 ? `${nl(t / 1000)}L` : `${t}`, tipFmt: v => `${nl(v, 0)} ml` }) : noData);

  const xAvg = avgOf(ex);
  const xMax = has(ex) ? niceMax(maxOf(ex), [30, 60, 90, 120, 180, 240]) : 60;
  html += chartCard('Bewegen', xAvg != null ? `Gemiddeld <b>${Math.round(xAvg)} min</b> op dagen dat je bewoog` : 'Minuten per dag',
    has(ex) ? svgChart({ keys, vals: ex, kind: 'bar', color: '#5f5952', colorFn: barTone(keys.length), yMax: xMax, ticks: [0, xMax / 2, xMax], tickFmt: t => `${t}`, tipFmt: v => `${v} min` }) : noData);

  const cc = {};
  aggs.forEach(a => a && Object.keys(a.comps).forEach(n => cc[n] = (cc[n] || 0) + 1));
  const top = Object.entries(cc).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const cMax = top.length ? top[0][1] : 1;
  html += chartCard('Lichamelijke klachten', 'Op hoeveel dagen je het had',
    top.length ? top.map(([n, c]) => `<div class="hbar"><span>${esc(n)}</span><span class="bar" style="width:${(c / cMax) * 100}%;background:#5f5952"></span><span class="n">${c} ${c === 1 ? 'dag' : 'dagen'}</span></div>`).join('') : noData);

  const fc = {};
  keys.forEach(k => (byDay[k] || []).forEach(e => (e.feelings || []).forEach(f => fc[f] = (fc[f] || 0) + 1)));
  const ftop = Object.entries(fc).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const fMax = ftop.length ? ftop[0][1] : 1;
  const fPos = Object.entries(fc).filter(([n]) => isPosFeeling(n)).reduce((s, [, c]) => s + c, 0);
  const fNeg = Object.values(fc).reduce((s, c) => s + c, 0) - fPos;
  html += chartCard('Gevoelens', ftop.length ? `<span class="fdot pos"></span>Fijn ${fPos}× · <span class="fdot neg"></span>Lastig ${fNeg}×` : 'Hoe vaak je het aangaf',
    ftop.length ? `${fPos + fNeg ? `<div class="fbal"><i class="pos" style="flex:${fPos}"></i><i class="neg" style="flex:${fNeg}"></i></div>` : ''}${ftop.map(([n, c]) => `<div class="hbar"><span>${esc(n)}</span><span class="bar" style="width:${(c / fMax) * 100}%;background:${isPosFeeling(n) ? '#7fb3a0' : '#d9824a'}"></span><span class="n">${c}×</span></div>`).join('')}` : noData);

  view.innerHTML = html;
}

function insights(aggs) {
  const lines = [];
  const compare = (test, label, other) => {
    const a = [], b = [];
    aggs.forEach(x => { if (!x || x.mood == null) return; const t = test(x); if (t === true) a.push(x.mood); else if (t === false) b.push(x.mood); });
    if (a.length >= 2 && b.length >= 2) lines.push(`${label} was je stemming gemiddeld <b>${nl(avg(a))}</b>, ${other} <b>${nl(avg(b))}</b>.`);
  };
  compare(x => x.sleep == null ? null : x.sleep >= 7, 'Na 7 uur slaap of meer', 'na minder slaap');
  compare(x => x.screen == null ? null : x.screen <= 180, 'Op dagen met maximaal 3 uur schermtijd', 'met meer schermtijd');
  compare(x => x.ex == null ? false : x.ex >= 20, 'Op dagen dat je 20 minuten of meer bewoog', 'op andere dagen');
  compare(x => Object.keys(x.comps).length > 0, 'Op dagen met lichamelijke klachten', 'zonder klachten');
  if (!lines.length) return `<section class="insight"><h3>Wat opvalt</h3><p>Als je een tijdje logt, zie je hier verbanden, bijvoorbeeld tussen slaap en stemming.</p></section>`;
  return `<section class="insight"><h3>Wat opvalt</h3>${lines.map(l => `<p>${l}</p>`).join('')}<p class="hint">Dit zijn alleen samenhangen in jouw eigen gegevens, geen oorzaak en gevolg.</p></section>`;
}

function chartPointer(ev) {
  const svg = ev.target.closest && ev.target.closest('svg[data-chart]');
  if (!svg) return;
  const c = charts[+svg.dataset.chart];
  const rect = svg.getBoundingClientRect();
  const scale = c.W / rect.width;
  const px = (ev.clientX - rect.left) * scale;
  const i = Math.max(0, Math.min(c.n - 1, Math.floor((px - c.L) / c.slot)));
  const tip = svg.nextElementSibling, hl = svg.querySelector('.hl');
  const v = c.vals[i];
  tip.innerHTML = `<small>${fmtDay(c.keys[i], { weekday: 'short', day: 'numeric', month: 'short' })}</small>${v == null ? 'Niets gelogd' : esc(c.tipFmt(v))}`;
  const cx = c.x(i);
  hl.setAttribute('x1', cx); hl.setAttribute('x2', cx); hl.setAttribute('visibility', 'visible');
  const card = svg.parentElement, cr = card.getBoundingClientRect();
  const ty = v == null ? c.y(c.kind === 'bar' ? 0 : c.yMax) : c.y(Math.min(v, c.yMax));
  tip.style.left = Math.max(70, Math.min(card.clientWidth - 70, rect.left - cr.left + cx / scale)) + 'px';
  tip.style.top = (rect.top - cr.top + ty / scale - 10) + 'px';
  tip.classList.add('show');
}
function hideTips() {
  document.querySelectorAll('.tip.show').forEach(t => { t.classList.remove('show'); t.previousElementSibling.querySelector('.hl').setAttribute('visibility', 'hidden'); });
}

/* ============ Meer ============ */
function renderMore() {
  const last = data.lastBackup ? new Date(data.lastBackup).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' }) : 'nog nooit';
  const custom = data.customComplaints;
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  view.innerHTML = `
    <p class="eyebrow">Meer</p><h1 class="title">Instellingen</h1><p class="lead">Back-up, export en info.</p>
    ${standalone ? '' : `<section class="mcard"><h3>Op je beginscherm zetten</h3>
      <ol><li>Open deze pagina in <b>Safari</b> op je iPhone.</li><li>Tik op de deelknop (vierkantje met pijl omhoog).</li><li>Kies <b>Zet op beginscherm</b> en tik op <b>Voeg toe</b>.</li></ol></section>`}
    <section class="mcard"><h3>Alleen op deze telefoon</h3>
      <p style="margin:0">Alles wat je logt blijft alleen op dit apparaat. Er gaat niets naar internet. Je hebt nu <b>${data.entries.length}</b> ${data.entries.length === 1 ? 'moment' : 'momenten'} gelogd.</p></section>
    <section class="mcard"><h3>Back-up</h3>
      <p>Laatste back-up: <b>${last}</b>. Bewaar het bestand bijvoorbeeld in Bestanden of iCloud Drive. Met "Terugzetten" haal je het weer binnen.</p>
      <div class="btnrow"><button class="ghost" data-act="backup">Back-up maken</button><button class="ghost" data-act="restore">Terugzetten</button></div></section>
    <section class="mcard"><h3>Exporteren</h3>
      <p>Een tabel (CSV) die je opent in Excel, Numbers of Google Spreadsheets, bijvoorbeeld om met je huisarts te bespreken.</p>
      <div class="btnrow"><button class="ghost" data-act="csv">Exporteer als tabel</button></div></section>
    ${data.customFeelings.length ? `<section class="mcard"><h3>Eigen gevoelens</h3>
      <p>Tik om een eigen gevoel uit de lijst te halen. Eerder gelogde momenten blijven bewaard.</p>
      <div class="chips">${data.customFeelings.map(f => `<button class="chip" data-act="rmf" data-val="${esc(f.name)}"><i class="fdot ${f.pos ? 'pos' : 'neg'}"></i>${esc(f.name)} ✕</button>`).join('')}</div></section>` : ''}
    ${custom.length ? `<section class="mcard"><h3>Eigen klachten</h3>
      <p>Tik om een eigen klacht uit de lijst te halen. Eerder gelogde momenten blijven bewaard.</p>
      <div class="chips">${custom.map(c => `<button class="chip" data-act="rmc" data-val="${esc(c)}">${esc(c)} ✕</button>`).join('')}</div></section>` : ''}
    <section class="mcard"><h3>Alles wissen</h3>
      <p>Verwijdert alles wat je hebt gelogd van deze telefoon. Maak eerst een back-up als je twijfelt.</p>
      <div class="btnrow"><button class="ghost danger" data-act="wipe">Alles wissen</button></div></section>
    <section class="mcard soft"><h3>Even niet goed?</h3>
      <p style="margin:0">Blijf je je langere tijd niet lekker voelen, praat erover met iemand die je vertrouwt of met je huisarts. Wil je anoniem praten: <b>MIND Korrelatie</b> (0900 1450) of de <b>Luisterlijn</b> (088 0767 000). Denk je aan zelfdoding, bel <b>113</b> of 0800 0113 (gratis, dag en nacht).</p></section>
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
  const out = [...data.entries].sort((a, b) => a.ts.localeCompare(b.ts)).map(e => {
    const d = new Date(e.ts);
    return [
      `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`, fmtTime(e.ts),
      e.mood ?? '', e.mood ? MOODS[e.mood - 1].l : '', (e.feelings || []).join(', '), e.energy ?? '',
      (e.complaints || []).map(c => `${c.name} (${(SEV[c.sev] || '').toLowerCase()})`).join(', '),
      e.sleepHours != null ? String(e.sleepHours).replace('.', ',') : '', e.sleepQuality ?? '',
      (e.meals || []).join(', '), e.waterMl ?? '', e.exMin ?? '', (e.exKinds || []).join(', '), e.screenMin ?? '', e.note || '',
    ].map(q).join(';');
  });
  return '﻿' + [head.map(q).join(';'), ...out].join('\r\n');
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
  (d.customFeelings || []).forEach(f => { if (f && typeof f.name === 'string' && !data.customFeelings.some(x => x.name === f.name)) data.customFeelings.push({ name: f.name, pos: !!f.pos }); });
  const extra = d.c || d.priv;
  if (extra && extra.salt && extra.data && !localStorage.getItem('logboek.c') && !localStorage.getItem('logboek.priv')) {
    localStorage.setItem('logboek.c', JSON.stringify(extra));
    if (d.g && d.g.salt && d.g.g && !localStorage.getItem('logboek.g')) localStorage.setItem('logboek.g', JSON.stringify(d.g));
  }
  persist();
  toast(added ? `${added} momenten teruggezet` : 'Alles stond er al in');
  renderMore();
}

/* ============ Navigatie ============ */
let tab = 'today';
function render() {
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  ({ today: renderToday, cal: renderCal, charts: renderCharts, more: renderMore, priv: () => renderPriv() })[tab]();
}
function go(t) { if (tab === 'priv' && t !== 'priv' && typeof privLock === 'function') privLock(); tab = t; render(); view.scrollTop = 0; }
$('.nav').addEventListener('click', e => { const b = e.target.closest('.nav-btn'); if (b) go(b.dataset.tab); });

/* ============ Klikken (overal) ============ */
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act, field = b.dataset.field, val = b.dataset.val;

  switch (act) {
    /* log-scherm */
    case 'new': openSheet(); break;
    case 'newon': {
      openSheet();
      const t = new Date(); const d = keyToDate(selDay); d.setHours(t.getHours(), t.getMinutes());
      form.ts = localInput(d); $('#f-ts').value = form.ts; break;
    }
    case 'close': closeSheet(); break;
    case 'gostep': goStep(+b.dataset.i); break;
    case 'next': goStep(step + 1); break;
    case 'prev': goStep(step - 1); break;
    case 'set': { const v = +val; form[field] = form[field] === v ? null : v; renderSheet(); break; }
    case 'chip': {
      if (field === 'complaints') { if (val in form.complaints) delete form.complaints[val]; else form.complaints[val] = 1; }
      else { const a = form[field]; const i = a.indexOf(val); i >= 0 ? a.splice(i, 1) : a.push(val); }
      renderSheet(); break;
    }
    case 'sev': form.complaints[val] = +b.dataset.sev; renderSheet(); break;
    case 'addf': {
      const inp = $('#f-newf'); const n = inp.value.trim().replace(/\s+/g, ' ').slice(0, 30);
      if (!n) { inp.focus(); break; }
      const name = cap(n), pos = b.dataset.pos === '1';
      if (!FEEL_POS.includes(name) && !FEEL_NEG.includes(name) && !data.customFeelings.some(f => f.name === name)) { data.customFeelings.push({ name, pos }); persist(); }
      if (!form.feelings.includes(name)) form.feelings.push(name);
      renderSheet(); break;
    }
    case 'rmf': data.customFeelings = data.customFeelings.filter(f => f.name !== val); persist(); renderMore(); break;
    case 'addc': {
      const inp = $('#f-newc'); const n = inp.value.trim().replace(/\s+/g, ' ');
      if (!n) { inp.focus(); break; }
      const name = cap(n);
      if (!allComplaints().includes(name)) { data.customComplaints.push(name); persist(); }
      form.complaints[name] = form.complaints[name] || 1;
      renderSheet(); break;
    }
    case 'inc': {
      const d = +b.dataset.d;
      if (field === 'sleepHours') form.sleepHours = form.sleepHours == null ? 7 : Math.max(0, Math.min(16, form.sleepHours + d * 0.5));
      if (field === 'waterMl') form.waterMl = Math.max(0, form.waterMl + d * GLASS_ML);
      if (field === 'exMin') form.exMin = Math.max(0, Math.min(600, form.exMin + d * 10));
      renderSheet(); break;
    }
    case 'save': {
      const entry = formToEntry(form);
      if (isEmpty(entry)) { toast('Vul eerst iets in'); break; }
      const wasEdit = !!editingId;
      if (wasEdit) { const i = data.entries.findIndex(x => x.id === editingId); if (i >= 0) data.entries[i] = { ...entry, id: editingId }; }
      else data.entries.push({ ...entry, id: uid() });
      if (!persist()) break;
      editingId = null;
      closeSheet();
      if (tab === 'cal') selDay = dayKey(new Date(entry.ts));
      render();
      toast(wasEdit ? 'Aangepast ✓' : 'Opgeslagen ✓');
      break;
    }
    /* momenten */
    case 'edit': { const en = data.entries.find(x => x.id === b.dataset.id); if (en) openSheet(en); break; }
    case 'del': {
      if (!confirm('Dit moment wissen?')) break;
      data.entries = data.entries.filter(x => x.id !== b.dataset.id);
      persist(); toast('Gewist'); render(); break;
    }
    case 'goto': go(b.dataset.tab); break;
    /* kalender */
    case 'month': { calM += +b.dataset.d; if (calM < 0) { calM = 11; calY--; } if (calM > 11) { calM = 0; calY++; } renderCal(); break; }
    case 'day': selDay = b.dataset.key; renderCal(); break;
    /* inzicht */
    case 'range': range = +b.dataset.r; renderCharts(); break;
    /* meer */
    case 'backup': {
      const d = new Date();
      const ok = await shareOrDownload(`logboek-backup-${dayKey(d)}.json`, JSON.stringify({ app: 'logboek', version: 1, exported: d.toISOString(), entries: data.entries, customComplaints: data.customComplaints, customFeelings: data.customFeelings, c: (() => { try { return JSON.parse(localStorage.getItem('logboek.c')); } catch (e) { return null; } })(), g: (() => { try { return JSON.parse(localStorage.getItem('logboek.g')); } catch (e) { return null; } })() }, null, 1), 'application/json');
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
      data = { entries: [], customComplaints: [], customFeelings: [], lastBackup: null }; persist(); try { ['logboek.c', 'logboek.f', 'logboek.g', 'logboek.gf', 'logboek.gt', 'logboek.gn', 'logboek.gs', 'logboek.priv', 'logboek.privFails'].forEach(k => localStorage.removeItem(k)); } catch (e) { } if (typeof vaultWipeDb === 'function') vaultWipeDb(); toast('Alles gewist'); renderMore(); break;
    }
  }
});

/* Tekstvelden bijwerken zonder opnieuw te tekenen */
sheet.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'f-ts') form.ts = t.value;
  else if (t.id === 'f-sh') { t.value = t.value.replace(/\D/g, '').slice(0, 2); form.screenH = t.value; }
  else if (t.id === 'f-sm') { t.value = t.value.replace(/\D/g, '').slice(0, 2); form.screenM = t.value; }
  else if (t.id === 'f-note') form.note = t.value;
  else return;
  const cur = $('#steps .cur');
  if (cur) cur.classList.toggle('done', filled[STEPS[step].key]());
});
sheet.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'f-newc') { e.preventDefault(); $('[data-act="addc"]').click(); }
  if (e.key === 'Enter' && e.target.id === 'f-newf') { e.preventDefault(); $(`[data-act="addf"][data-pos="${form.mood != null && form.mood <= 2 ? 0 : 1}"]`).click(); }
});

view.addEventListener('pointerdown', chartPointer);

/* Geheim gebaar: datum op Vandaag 1,2 seconde ingedrukt houden */
let lpTimer = null, lpX = 0, lpY = 0;
const lpCancel = () => { clearTimeout(lpTimer); lpTimer = null; };
view.addEventListener('pointerdown', e => {
  const t = e.target.closest('.title.secret, .title.secret2');
  if (!t) return;
  lpX = e.clientX; lpY = e.clientY;
  lpCancel();
  lpTimer = setTimeout(() => {
    lpTimer = null; try { navigator.vibrate && navigator.vibrate(15); } catch (er) { }
    if (t.classList.contains('secret2')) { if (priv.data) { priv.view = 'photos'; renderPriv(); view.scrollTop = 0; } }
    else go('priv');
  }, 1200);
});
view.addEventListener('pointermove', e => { if (lpTimer && Math.hypot(e.clientX - lpX, e.clientY - lpY) > 12) lpCancel(); });
['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => view.addEventListener(ev, lpCancel));
view.addEventListener('scroll', lpCancel, { passive: true });
view.addEventListener('contextmenu', e => { if (e.target.closest('.title.secret, .title.secret2')) e.preventDefault(); });
view.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.buttons) chartPointer(e); });
document.addEventListener('pointerdown', e => { if (!(e.target.closest && e.target.closest('svg[data-chart]'))) hideTips(); });

$('#importFile').addEventListener('change', e => {
  const f = e.target.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => importBackup(r.result);
  r.readAsText(f);
  e.target.value = '';
});

let rw;
addEventListener('resize', () => { clearTimeout(rw); rw = setTimeout(() => { if (tab === 'charts') renderCharts(); }, 200); });

/* Bij terugkomen in de app: Vandaag verversen */
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !sheet.classList.contains('open')) render();
});

render();

if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !reloaded && !sheet.classList.contains('open')) { reloaded = true; location.reload(); }
  });
  addEventListener('load', () => navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => { }));
  /* Bij elke keer openen kijken of er een nieuwe versie is */
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => { });
  });
}
