'use strict';
/* ============ Privé-deel: met code, versleuteld opgeslagen ============ */
const PRIV_KEY = 'logboek.c';      /* nietszeggende naam in de opslag */
const PRIV_FAILS = 'logboek.f';
const PRIV_ITER = 600000;          /* zwaarder slot: raden kost veel meer tijd */
const PRIV_IDLE_MS = 2 * 60 * 1000; /* na 2 minuten niets doen: vergrendelen */
/* Oude opslagnamen omzetten naar de nieuwe */
try {
  for (const [o, n] of [['logboek.priv', PRIV_KEY], ['logboek.privFails', PRIV_FAILS]]) {
    const v = localStorage.getItem(o);
    if (v != null) { if (localStorage.getItem(n) == null) localStorage.setItem(n, v); localStorage.removeItem(o); }
  }
} catch (e) { }
const MAST_WAYS = ['Hand', 'Speeltje', 'Met porno', 'Zonder porno', 'Fantasie', 'Onder de douche', 'Anders'];
const FEEL = [
  { v: 1, e: '😞', l: 'Slecht', c: '#b5475a' },
  { v: 2, e: '😕', l: 'Matig', c: '#d9824a' },
  { v: 3, e: '😐', l: 'Neutraal', c: '#a89c8e' },
  { v: 4, e: '🙂', l: 'Goed', c: '#7fb3a0' },
  { v: 5, e: '😌', l: 'Heel goed', c: '#f0c65a' },
];
const LIBIDO = [
  { v: 1, e: '🧊', l: 'Geen', c: '#8fa6c9' },
  { v: 2, e: '🌥️', l: 'Weinig', c: '#a89c8e' },
  { v: 3, e: '🌤️', l: 'Gemiddeld', c: '#e8a35c' },
  { v: 4, e: '☀️', l: 'Veel', c: '#d9824a' },
  { v: 5, e: '🔥', l: 'Heel veel', c: '#b5475a' },
];
const KIND_LABEL = { sex: 'Seks', mast: 'Masturbatie' };

const priv = { key: null, data: null, pin: '', stage: 'enter', firstPin: '', msg: '', busy: false, form: null, lastTouch: 0 };

function privBlankForm() {
  return { kind: 'mast', date: dayKey(new Date()), count: 1, ways: [], feel: null, libido: null, note: '' };
}

/* --- versleuteling --- */
const tEnc = new TextEncoder(), tDec = new TextDecoder();
function toB64(buf) { const a = new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode.apply(null, a.subarray(i, i + 8192)); return btoa(s); }
function fromB64(s) { return Uint8Array.from(atob(s), c => c.charCodeAt(0)); }
async function privDeriveKey(pin, salt, iter = PRIV_ITER) {
  const base = await crypto.subtle.importKey('raw', tEnc.encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function privEncrypt(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, tEnc.encode(JSON.stringify(obj)));
  return { iv: toB64(iv), ct: toB64(ct) };
}
async function privDecrypt(key, blob) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(blob.iv) }, key, fromB64(blob.ct));
  return JSON.parse(tDec.decode(pt));
}
function privStored() { try { return JSON.parse(localStorage.getItem(PRIV_KEY)); } catch (e) { return null; } }

let privSalt = null;
async function privSave() {
  try {
    const blob = await privEncrypt(priv.key, priv.data);
    const old = privStored();
    localStorage.setItem(PRIV_KEY, JSON.stringify({ v: 2, salt: toB64(privSalt), iter: PRIV_ITER, wipe: !!(old && old.wipe), data: blob }));
    return true;
  } catch (e) { toast('Opslaan mislukt'); return false; }
}
async function privSetPin(pin) {
  privSalt = crypto.getRandomValues(new Uint8Array(16));
  priv.key = await privDeriveKey(pin, privSalt);
  if (!priv.data) priv.data = { entries: [], ways: [] };
  return privSave();
}
async function privUnlock(pin) {
  const st = privStored();
  if (!st) return false;
  try {
    const salt = fromB64(st.salt);
    const iter = st.iter || 250000;
    const key = await privDeriveKey(pin, salt, iter);
    const d = await privDecrypt(key, st.data);
    privSalt = salt; priv.key = key; priv.data = { entries: d.entries || [], ways: d.ways || [], pk: d.pk || null };
    /* Ouder, lichter slot? Dan meteen opnieuw vergrendelen met het zware slot */
    if (iter !== PRIV_ITER && pin.length >= 6) await privSetPin(pin);
    return true;
  } catch (e) { return false; }
}
function privLock() {
  priv.key = null; priv.data = null; priv.pin = ''; priv.firstPin = ''; priv.stage = 'enter'; priv.msg = ''; priv.msgErr = false; priv.form = null; priv.forced = false; privSalt = null;
  priv.view = 'log'; priv.picking = 0;
  if (typeof vaultClear === 'function') vaultClear();
}

/* --- te vaak fout: even wachten --- */
function privFails() { try { return JSON.parse(localStorage.getItem(PRIV_FAILS)) || { n: 0, until: 0 }; } catch (e) { return { n: 0, until: 0 }; } }
function privSetFails(f) { try { localStorage.setItem(PRIV_FAILS, JSON.stringify(f)); } catch (e) { } }

/* ============ Weergave ============ */
function renderPriv() {
  charts = [];
  if (!window.isSecureContext || !window.crypto || !crypto.subtle) {
    view.innerHTML = `<h1 class="title">Niet beschikbaar</h1><p class="lead">Dit werkt alleen via de beveiligde website (https).</p>`;
    return;
  }
  const st = privStored();
  if (priv.data && priv.stage !== 'set1' && priv.stage !== 'set2') return priv.view === 'photos' ? renderVault() : renderPrivOpen();
  if (!st && priv.stage === 'enter') priv.stage = 'set1';
  renderPrivLock();
}

function renderPrivLock() {
  const f = privFails();
  const wait = Math.max(0, Math.ceil((f.until - Date.now()) / 1000));
  const changing = !!priv.data;
  const title = priv.stage === 'set1' ? (changing ? 'Nieuwe code' : 'Kies een code') : priv.stage === 'set2' ? 'Herhaal je code' : 'Code';
  const lead = priv.msg || (priv.stage === 'set1' ? 'Kies 6 cijfers. Onthoud ze goed: zonder code kan niemand, ook jij niet, deze gegevens nog openen.'
    : priv.stage === 'set2' ? 'Tik dezelfde code nog een keer.' : 'Voer je code in.');
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0', 'ok'];
  view.innerHTML = `
    <div class="lock">
      <div class="lock-ic">🔒</div>
      <h1 class="title">${title}</h1>
      <p class="lead ${priv.msgErr ? 'err' : ''}">${esc(lead)}</p>
      <div class="pindots ${priv.shake ? 'shake' : ''}">${[0, 1, 2, 3, 4, 5].map(i => `<i class="${i < priv.pin.length ? 'on' : ''}"></i>`).join('')}</div>
      ${wait ? `<p class="hint" style="text-align:center">Te vaak een foute code. Probeer het over ${wait} seconden opnieuw.</p>` : ''}
      <div class="keypad ${priv.busy || wait ? 'off' : ''}">
        ${keys.map(k => k === 'back' ? `<button class="key fn" data-act="p-key" data-k="back" aria-label="Wis">⌫</button>`
          : k === 'ok' ? (priv.stage === 'enter' ? `<button class="key fn ok ${priv.pin.length >= 4 ? 'ready' : ''}" data-act="p-key" data-k="ok" aria-label="OK">✓</button>` : '<span></span>')
            : `<button class="key" data-act="p-key" data-k="${k}">${k}</button>`).join('')}
      </div>
      ${changing && !priv.forced ? `<button class="ghost" style="margin-top:18px" data-act="p-cancelchange">Annuleren</button>` : ''}
      ${!changing ? `<button class="ghost" style="margin-top:18px" data-act="p-back">Terug</button>` : ''}
      ${!changing && priv.stage === 'enter' && privStored() ? `<button class="linkbtn" data-act="p-forgot">Code vergeten?</button>` : ''}
    </div>`;
  priv.shake = false;
  if (wait) setTimeout(() => { if (tab === 'priv' && !priv.data) renderPriv(); }, 1000);
}

async function privKey(k) {
  if (priv.busy) return;
  const f = privFails();
  if (f.until > Date.now()) return;
  if (k === 'back') { priv.pin = priv.pin.slice(0, -1); priv.msg = ''; priv.msgErr = false; return renderPriv(); }
  if (k !== 'ok') {
    if (priv.pin.length >= 6) return;
    priv.pin += k; priv.msg = ''; priv.msgErr = false;
    renderPriv();
    if (priv.pin.length < 6) return;
  }
  if (priv.stage !== 'enter' && priv.pin.length < 6) { priv.msg = 'Gebruik 6 cijfers.'; priv.msgErr = true; return renderPriv(); }
  if (priv.pin.length < 4) { priv.msg = 'Voer je volledige code in.'; priv.msgErr = true; return renderPriv(); }

  const pin = priv.pin;
  if (priv.stage === 'set1') { priv.firstPin = pin; priv.pin = ''; priv.stage = 'set2'; return renderPriv(); }
  if (priv.stage === 'set2') {
    if (pin !== priv.firstPin) { priv.pin = ''; priv.firstPin = ''; priv.stage = 'set1'; priv.msg = 'De codes waren niet gelijk. Begin opnieuw.'; priv.msgErr = true; priv.shake = true; return renderPriv(); }
    priv.busy = true; renderPriv();
    const ok = await privSetPin(pin);
    priv.busy = false; priv.pin = ''; priv.firstPin = ''; priv.stage = 'enter'; priv.forced = false;
    if (ok) { toast('Code ingesteld 🔒'); privSetFails({ n: 0, until: 0 }); priv.lastTouch = Date.now(); if (!priv.form) priv.form = privBlankForm(); }
    return renderPriv();
  }
  priv.busy = true; renderPriv();
  const ok = await privUnlock(pin);
  priv.busy = false; priv.pin = '';
  if (ok) {
    privSetFails({ n: 0, until: 0 }); priv.msg = ''; priv.form = privBlankForm(); priv.lastTouch = Date.now();
    if (pin.length < 6) { priv.stage = 'set1'; priv.forced = true; priv.msg = 'Voor extra veiligheid: kies een nieuwe code van 6 cijfers.'; }
    return renderPriv();
  }
  const n = f.n + 1;
  const st = privStored();
  if (st && st.wipe && n >= 10) {
    localStorage.removeItem(PRIV_KEY); if (typeof vaultWipeDb === 'function') vaultWipeDb(); privSetFails({ n: 0, until: 0 }); privLock(); priv.stage = 'set1';
    priv.msg = '10 keer een foute code. De gegevens zijn gewist. Kies een nieuwe code.'; priv.msgErr = true;
    return renderPriv();
  }
  const until = n >= 5 ? Date.now() + Math.min(900, 30 * 2 ** (n - 5)) * 1000 : 0;
  privSetFails({ n, until });
  priv.msg = 'Verkeerde code.'; priv.msgErr = true; priv.shake = true;
  renderPriv();
}

function privScale(field, list) {
  return `<div class="scale">${list.map(m =>
    `<button class="sc ${priv.form[field] === m.v ? 'on' : ''}" style="--c:${m.c}" data-act="p-set" data-field="${field}" data-val="${m.v}"><span class="emo">${m.e}</span>${m.l}</button>`).join('')}</div>`;
}

function privDays() {
  const pd = {};
  priv.data.entries.forEach(e => {
    const d = pd[e.date] || (pd[e.date] = { sex: 0, mast: 0, porn: false, nopornMast: false });
    const c = e.count ?? 1;
    d[e.kind] += c;
    if (e.kind === 'mast' && c > 0) { if ((e.ways || []).includes('Met porno')) d.porn = true; else d.nopornMast = true; }
  });
  return pd;
}

function privCorrelations() {
  const pd = privDays();
  const byDay = groupByDay();
  const agg = k => byDay[k] ? dayAgg(byDay[k]) : null;
  const next = k => { const d = keyToDate(k); d.setDate(d.getDate() + 1); return dayKey(d); };
  const days = lastDays(90);
  const metrics = [
    ['Stemming die dag', k => agg(k)?.mood, v => nl(v)],
    ['Energie die dag', k => agg(k)?.energy, v => nl(v)],
    ['Stemming de dag erna', k => agg(next(k))?.mood, v => nl(v)],
    ['Energie de dag erna', k => agg(next(k))?.energy, v => nl(v)],
    ['Slaap de nacht erna', k => agg(next(k))?.sleep, v => `${nl(v)} u`],
  ];
  const cmp = (isWith, isWithout) => metrics.map(([label, get, fmt]) => {
    const a = [], b = [];
    days.forEach(k => { if (k >= dayKey(new Date()) && label.includes('erna')) return; const v = get(k); if (v == null) return; if (isWith(k)) a.push(v); else if (isWithout(k)) b.push(v); });
    return [label, a.length >= 2 ? fmt(avg(a)) : '–', b.length >= 2 ? fmt(avg(b)) : '–', a.length, b.length];
  });
  const table = (title, colA, colB, rowsData) => {
    const any = rowsData.some(r => r[1] !== '–' && r[2] !== '–');
    return `<div class="sub">${title}</div>
      <table class="ctab"><thead><tr><th></th><th>${colA}</th><th>${colB}</th></tr></thead><tbody>
      ${rowsData.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}
      </tbody></table>${any ? '' : '<p class="hint">Nog te weinig gegevens om te vergelijken. Log een paar weken, ook in het gewone deel.</p>'}`;
  };
  return table('Masturbatie', 'Wel', 'Niet', cmp(k => pd[k]?.mast > 0, k => !(pd[k]?.mast > 0)))
    + table('Seks', 'Wel', 'Niet', cmp(k => pd[k]?.sex > 0, k => !(pd[k]?.sex > 0)))
    + table('Masturbatie met of zonder porno', 'Met', 'Zonder', cmp(k => !!pd[k]?.porn, k => !pd[k]?.porn && !!pd[k]?.nopornMast));
}

function renderPrivOpen() {
  if (!priv.form) priv.form = privBlankForm();
  const f = priv.form;
  const ways = [...MAST_WAYS, ...priv.data.ways.filter(w => !MAST_WAYS.includes(w))];
  const pd = privDays();
  const keys = lastDays(30);
  const sumIn = (kind, n) => lastDays(n).reduce((s, k) => s + (pd[k]?.[kind] || 0), 0);
  const sexV = keys.map(k => pd[k]?.sex || null), mastV = keys.map(k => pd[k]?.mast || null);
  const maxV = Math.max(2, ...keys.map(k => Math.max(pd[k]?.sex || 0, pd[k]?.mast || 0)));
  const wc = {};
  priv.data.entries.filter(e => e.kind === 'mast' && e.date >= keys[0]).forEach(e => (e.ways || []).forEach(w => wc[w] = (wc[w] || 0) + 1));
  const wtop = Object.entries(wc).sort((a, b) => b[1] - a[1]);
  const wMax = wtop.length ? wtop[0][1] : 1;
  const recent = [...priv.data.entries].sort((a, b) => (b.date + b.created).localeCompare(a.date + a.created)).slice(0, 20);

  view.innerHTML = `
    <div class="privhead">
      <div><p class="eyebrow">Verborgen</p><h1 class="title secret2">Alleen voor jou</h1></div>
      <button class="ghost lockbtn" data-act="p-lock">🔒 Vergrendel</button>
    </div>
    <p class="lead">Versleuteld opgeslagen. Vergrendelt vanzelf als je weggaat, de app sluit of 2 minuten niets doet.</p>

    <section class="mcard">
      <div class="kindsel">
        <button class="${f.kind === 'mast' ? 'on' : ''}" data-act="p-kind" data-k="mast">Masturbatie</button>
        <button class="${f.kind === 'sex' ? 'on' : ''}" data-act="p-kind" data-k="sex">Seks</button>
      </div>
      <div class="sub">Datum</div>
      <input type="date" class="field" id="p-date" value="${f.date}" max="${dayKey(new Date())}">
      <div class="sub">Hoe vaak</div>
      ${`<div class="counter"><button data-act="p-inc" data-d="-1" aria-label="Minder">−</button><div class="val">${f.count}<small>${f.count === 0 ? 'keer, niet gedaan' : 'keer'}</small></div><button data-act="p-inc" data-d="1" aria-label="Meer">+</button></div>`}
      ${f.kind === 'mast' && f.count > 0 ? `<div class="sub">Op welke manier?</div>
        <div class="chips">${ways.map(w => `<button class="chip ${f.ways.includes(w) ? 'on' : ''}" data-act="p-way" data-val="${esc(w)}">${esc(w)}</button>`).join('')}</div>
        <div class="addrow"><input class="field" id="p-neww" placeholder="Andere manier…" autocomplete="off" enterkeyhint="done"><button class="ghost" data-act="p-addway">Voeg toe</button></div>` : ''}
      ${f.count > 0 ? `<div class="sub">Hoe voelde je je erna?</div>${privScale('feel', FEEL)}` : ''}
      <div class="sub">Hoeveel zin had je?</div>${privScale('libido', LIBIDO)}
      <div class="sub">Notitie</div>
      <input class="field" id="p-note" placeholder="Optioneel" value="${esc(f.note)}" autocomplete="off">
      <button class="btn go" style="width:100%;margin-top:16px" data-act="p-save">Opslaan</button>
    </section>

    <h2 class="sec">Overzicht</h2>
    <div class="quick">
      <div class="qt"><small>Masturbatie</small><b>${sumIn('mast', 7)}×</b><em>afgelopen 7 dagen</em></div>
      <div class="qt"><small>Seks</small><b>${sumIn('sex', 7)}×</b><em>afgelopen 7 dagen</em></div>
      <div class="qt"><small>Masturbatie</small><b>${sumIn('mast', 30)}×</b><em>afgelopen 30 dagen</em></div>
      <div class="qt"><small>Seks</small><b>${sumIn('sex', 30)}×</b><em>afgelopen 30 dagen</em></div>
    </div>
    <div style="height:12px"></div>
    ${chartCard('Masturbatie', 'Aantal keer per dag, laatste 30 dagen',
      mastV.some(v => v) ? svgChart({ keys, vals: mastV, kind: 'bar', color: '#e8a35c', yMax: maxV, ticks: [0, maxV], tickFmt: t => t, tipFmt: v => `${v}×` }) : noData)}
    ${chartCard('Seks', 'Aantal keer per dag, laatste 30 dagen',
      sexV.some(v => v) ? svgChart({ keys, vals: sexV, kind: 'bar', color: '#b5475a', yMax: maxV, ticks: [0, maxV], tickFmt: t => t, tipFmt: v => `${v}×` }) : noData)}
    ${chartCard('Manieren', 'Masturbatie, laatste 30 dagen',
      wtop.length ? wtop.map(([n, c]) => `<div class="hbar"><span>${esc(n)}</span><span class="bar" style="width:${(c / wMax) * 100}%;background:#e8a35c"></span><span class="n">${c}×</span></div>`).join('') : noData)}

    <section class="insight">
      <h3>Verbanden</h3>
      <p>Gemiddelden uit het gewone deel van de app (stemming en energie van 1 tot 5), over de laatste 90 dagen.</p>
      ${privCorrelations()}
      <p class="hint">Dagen met 0 keer, en dagen waarop je hier niets logde, tellen als "niet". Dit zijn samenhangen in jouw eigen gegevens, geen oorzaak en gevolg.</p>
    </section>

    <h2 class="sec">Laatst gelogd</h2>
    ${recent.length ? recent.map(e => `
      <div class="plog">
        <div><b>${KIND_LABEL[e.kind]}${(e.count ?? 1) === 0 ? ' · niet gedaan' : (e.count ?? 1) > 1 ? ` · ${e.count}×` : ''}</b>
          <p>${cap(fmtDay(e.date, { weekday: 'short', day: 'numeric', month: 'short' }))}${e.ways?.length ? ` · ${esc(e.ways.join(', '))}` : ''}${e.feel ? ` · ${FEEL[e.feel - 1].e}` : ''}${e.libido ? ` · ${LIBIDO[e.libido - 1].e}` : ''}</p>
          ${e.note ? `<p class="note">${esc(e.note)}</p>` : ''}</div>
        <button class="icon-btn" data-act="p-del" data-id="${e.id}" aria-label="Wissen">${ICON_DEL}</button>
      </div>`).join('') : '<div class="empty-note">Nog niets gelogd.</div>'}

    <section class="mcard" style="margin-top:20px">
      <h3>Beveiliging</h3>
      <p>Openen: houd op Vandaag de grote datum ingedrukt. Je back-up via Meer bevat dit deel ook, nog steeds versleuteld.</p>
      <div class="btnrow">
        <button class="ghost" data-act="p-change">Code wijzigen</button>
        <button class="ghost" data-act="p-csv">Exporteer als tabel</button>
      </div>
      <div class="toggle-row">
        <div><b>Wissen na 10 foute codes</b><p>Raadt iemand 10 keer fout, dan wordt alles hier gewist. Ook als jij dat zelf bent.</p></div>
        <button class="switch ${privStored()?.wipe ? 'on' : ''}" data-act="p-wipetoggle" role="switch" aria-checked="${!!privStored()?.wipe}" aria-label="Wissen na 10 foute codes"><i></i></button>
      </div>
      <p class="hint">Een export als tabel is niet versleuteld. Bewaar dat bestand dus goed of verwijder het na gebruik.</p>
    </section>
  `;
}

function privCSV() {
  const q = v => { const s = String(v ?? ''); return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = ['Datum', 'Soort', 'Aantal', 'Manier', 'Gevoel erna (1-5)', 'Zin (1-5)', 'Notitie'];
  const out = [...priv.data.entries].sort((a, b) => a.date.localeCompare(b.date)).map(e => {
    const [y, m, d] = e.date.split('-');
    return [`${d}-${m}-${y}`, KIND_LABEL[e.kind], e.count ?? 1, (e.ways || []).join(', '), e.feel ?? '', e.libido ?? '', e.note || ''].map(q).join(';');
  });
  return '﻿' + [head.join(';'), ...out].join('\r\n');
}

/* ============ Klikken ============ */
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act^="p-"]');
  if (!b) return;
  const act = b.dataset.act;
  switch (act) {
    case 'p-key': privKey(b.dataset.k); break;
    case 'p-lock': privLock(); go('today'); toast('Vergrendeld'); break;
    case 'p-back': privLock(); go('today'); break;
    case 'p-wipetoggle': {
      const st = privStored(); if (!st) break;
      if (!st.wipe && !confirm('Na 10 foute codes wordt alles hier definitief gewist. Aanzetten?')) break;
      st.wipe = !st.wipe; localStorage.setItem(PRIV_KEY, JSON.stringify(st)); renderPriv(); break;
    }
    case 'p-forgot':
      if (!confirm('Zonder code zijn deze gegevens niet meer te openen. Wil je ze wissen en een nieuwe code instellen? De rest van de app blijft bewaard.')) break;
      localStorage.removeItem(PRIV_KEY); if (typeof vaultWipeDb === 'function') vaultWipeDb(); privSetFails({ n: 0, until: 0 }); privLock(); priv.stage = 'set1'; renderPriv(); toast('Gewist'); break;
    case 'p-change': priv.stage = 'set1'; priv.pin = ''; priv.msg = ''; renderPriv(); break;
    case 'p-cancelchange': priv.stage = 'enter'; priv.pin = ''; priv.firstPin = ''; priv.msg = ''; renderPriv(); break;
    case 'p-kind': priv.form.kind = b.dataset.k; renderPriv(); break;
    case 'p-inc': priv.form.count = Math.max(0, Math.min(20, priv.form.count + +b.dataset.d)); renderPriv(); break;
    case 'p-set': { const v = +b.dataset.val, fld = b.dataset.field; priv.form[fld] = priv.form[fld] === v ? null : v; renderPriv(); break; }
    case 'p-way': { const a = priv.form.ways, v = b.dataset.val, i = a.indexOf(v); i >= 0 ? a.splice(i, 1) : a.push(v); renderPriv(); break; }
    case 'p-addway': {
      const inp = $('#p-neww'); const n = cap(inp.value.trim().replace(/\s+/g, ' '));
      if (!n) { inp.focus(); break; }
      if (!MAST_WAYS.includes(n) && !priv.data.ways.includes(n)) { priv.data.ways.push(n); await privSave(); }
      if (!priv.form.ways.includes(n)) priv.form.ways.push(n);
      renderPriv(); break;
    }
    case 'p-save': {
      const f = priv.form;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date)) { toast('Kies een datum'); break; }
      priv.data.entries.push({ id: uid(), created: new Date().toISOString(), date: f.date, kind: f.kind, count: f.count, ways: f.kind === 'mast' && f.count > 0 ? [...f.ways] : [], feel: f.count > 0 ? f.feel : null, libido: f.libido, note: f.note.trim() });
      if (await privSave()) { priv.form = { ...privBlankForm(), kind: f.kind }; renderPriv(); view.scrollTop = 0; toast('Opgeslagen 🔒'); }
      break;
    }
    case 'p-del':
      if (!confirm('Dit wissen?')) break;
      priv.data.entries = priv.data.entries.filter(x => x.id !== b.dataset.id);
      await privSave(); renderPriv(); toast('Gewist'); break;
    case 'p-csv':
      if (!priv.data.entries.length) { toast('Nog niets om te exporteren'); break; }
      await shareOrDownload(`logboek-prive-${dayKey(new Date())}.csv`, privCSV(), 'text/csv'); break;
  }
});
view.addEventListener('input', e => {
  if (!priv.form) return;
  if (e.target.id === 'p-date') priv.form.date = e.target.value;
  if (e.target.id === 'p-note') priv.form.note = e.target.value;
});
view.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'p-neww') { e.preventDefault(); $('[data-act="p-addway"]').click(); }
});
/* Vergrendelen zodra de app naar de achtergrond gaat, en terug naar Vandaag */
function privHide() {
  /* Tijdens het kiezen van foto's niet vergrendelen (de fotokiezer kan de app kort verbergen) */
  if (priv.picking && Date.now() - priv.picking < 180000) return;
  if (tab === 'priv') { privLock(); go('today'); }
  else if (priv.data || priv.pin) privLock();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') privHide(); });
addEventListener('pagehide', privHide);
/* Na 2 minuten zonder aanraken vergrendelen */
['pointerdown', 'keydown', 'scroll'].forEach(ev => document.addEventListener(ev, () => { if (priv.data) priv.lastTouch = Date.now(); }, { capture: true, passive: true }));
setInterval(() => {
  if (priv.data && !priv.picking && !priv.busyVault && Date.now() - priv.lastTouch > PRIV_IDLE_MS) { privLock(); if (tab === 'priv') { go('today'); toast('Vergrendeld'); } }
}, 10000);
