'use strict';
/* ============ Privé-deel: met code, versleuteld opgeslagen ============ */
const PRIV_KEY = 'logboek.c';      /* nietszeggende naam in de opslag */
const PRIV_FAILS = 'logboek.f';
const PRIV_ITER = 600000;          /* zwaarder slot: raden kost veel meer tijd */
const PRIV_IDLE_MS = 2 * 60 * 1000; /* na 2 minuten niets doen: vergrendelen */
const GAL_KEY = 'logboek.g', GAL_FAILS = 'logboek.gf';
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

const priv = { key: null, data: null, mode: 'pin', changing: false, form: null, lastTouch: 0, view: 'log', picking: 0 };

function privBlankForm() {
  return { kind: 'mast', date: dayKey(new Date()), count: 1, ways: [], feel: null, libido: null, note: '', pen: null, penTypes: [], oral: [], partnerCame: null, toy: null };
}

/* --- seks: extra keuzes --- */
const PEN_TYPES = ['Vaginaal', 'Anaal'];
const ORAL_TYPES = ['Pijpen', 'Beffen'];
const CAME_LABEL = { ja: 'Partner klaargekomen', nee: 'Partner niet klaargekomen', onbekend: 'Partner klaargekomen: weet ik niet' };
function sexSummary(sx) {
  if (!sx) return [];
  const out = [];
  if (sx.pen === 'ja') out.push('Penetratie' + (sx.penTypes?.length ? `: ${sx.penTypes.join(' en ').toLowerCase()}` : ''));
  if (sx.pen === 'nee') out.push('Geen penetratie');
  if (sx.oral?.length) out.push(sx.oral.join(', '));
  if (sx.partnerCame) out.push(CAME_LABEL[sx.partnerCame]);
  if (sx.toy) out.push(sx.toy === 'met' ? 'Met speeltje' : 'Zonder speeltje');
  return out;
}
function privSeg(field, opts) {
  return `<div class="kindsel">${opts.map(([v, l]) => `<button class="${priv.form[field] === v ? 'on' : ''}" data-act="p-opt" data-field="${field}" data-val="${v}">${l}</button>`).join('')}</div>`;
}
function privMulti(field, list) {
  return `<div class="chips">${list.map(n => `<button class="chip ${priv.form[field].includes(n) ? 'on' : ''}" data-act="p-multi" data-field="${field}" data-val="${n}">${n}</button>`).join('')}</div>`;
}

/* --- turven: elke tik is meteen één keer vandaag --- */
function tallyMarks(n) {
  if (!n) return '<span class="tally-none">Nog niets vandaag</span>';
  let out = '';
  for (let g = 0; g < Math.ceil(n / 5); g++) {
    const k = Math.min(5, n - g * 5);
    let lines = '';
    for (let i = 0; i < Math.min(k, 4); i++) lines += `<line x1="${5 + i * 7}" y1="3" x2="${5 + i * 7}" y2="25"/>`;
    if (k === 5) lines += '<line x1="1" y1="22" x2="30" y2="6"/>';
    out += `<svg class="tally-g" viewBox="0 0 32 28" aria-hidden="true">${lines}</svg>`;
  }
  return out;
}
const tallyDayKey = () => priv.tallyDay || dayKey(new Date());
function tallyDayLabel() {
  const k = tallyDayKey(), t = new Date(); const y = new Date(); y.setDate(t.getDate() - 1);
  if (k === dayKey(t)) return 'Vandaag';
  if (k === dayKey(y)) return 'Gisteren';
  return cap(fmtDay(k, { weekday: 'short', day: 'numeric', month: 'short' }));
}
function tallyToday(kind) {
  const k = tallyDayKey();
  return priv.data.entries.filter(e => e.date === k && e.kind === kind).reduce((s, e) => s + (e.count ?? 1), 0);
}
function tallyBox(kind) {
  const n = tallyToday(kind);
  const k = tallyDayKey();
  const canUndo = priv.data.entries.some(e => e.date === k && e.kind === kind && e.quick);
  return `<div class="tallybox">
      <div class="tally-h"><span>${KIND_LABEL[kind]}</span><b>${n}×</b></div>
      <div class="tally-marks" aria-label="${n} keer">${tallyMarks(n)}</div>
      <div class="tally-btns">
        <button class="ghost tally-add" data-act="p-tally" data-k="${kind}" aria-label="${KIND_LABEL[kind]} plus één">+1</button>
        <button class="ghost tally-undo" data-act="p-untally" data-k="${kind}" aria-label="Laatste tik weghalen" ${canUndo ? '' : 'disabled'}>−1</button>
      </div>
    </div>`;
}

/* --- versleuteling --- */
const tEnc = new TextEncoder(), tDec = new TextDecoder();
function toB64(buf) { const a = buf instanceof Uint8Array ? buf : new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode.apply(null, a.subarray(i, i + 8192)); return btoa(s); }
function fromB64(s) { return Uint8Array.from(atob(s), c => c.charCodeAt(0)); }
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
async function privDeriveKey(secret, salt, iter = PRIV_ITER) {
  const base = await crypto.subtle.importKey('raw', tEnc.encode(secret), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function privEncrypt(key, obj) {
  const iv = rnd(12);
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
    localStorage.setItem(PRIV_KEY, JSON.stringify({ v: 3, mode: priv.mode, salt: toB64(privSalt), iter: PRIV_ITER, wipe: !!(old && old.wipe), data: blob }));
    return true;
  } catch (e) { toast('Opslaan mislukt'); return false; }
}
async function privSetPin(secret, mode = 'pin') {
  try {
    privSalt = rnd(16);
    priv.key = await privDeriveKey(secret, privSalt);
    priv.mode = mode;
    if (!priv.data) priv.data = { entries: [], ways: [], pk: null };
    return await privSave();
  } catch (e) { return false; }
}
async function privUnlock(secret) {
  const st = privStored();
  if (!st) return false;
  try {
    const salt = fromB64(st.salt);
    const iter = st.iter || 250000;
    const key = await privDeriveKey(secret, salt, iter);
    const d = await privDecrypt(key, st.data);
    privSalt = salt; priv.key = key; priv.mode = st.mode || 'pin';
    priv.data = { entries: d.entries || [], ways: d.ways || [], pk: d.pk || null };
    /* Ouder, lichter slot? Dan meteen opnieuw vergrendelen met het zware slot */
    if (iter !== PRIV_ITER && (priv.mode === 'pass' || secret.length >= 6)) await privSetPin(secret, priv.mode);
    return true;
  } catch (e) { return false; }
}
function privLock() {
  priv.key = null; priv.data = null; priv.form = null; priv.changing = false; privSalt = null;
  priv.view = 'log'; priv.picking = 0; priv.tallyDay = null; priv.rMonth = null;
  codeReset(null);
  if (typeof vaultClear === 'function') vaultClear();
}

/* ============ Codescherm: gedeeld door het verborgen deel en de galerij ============ */
const code = { ctx: null, val: '', stage: 'enter', first: '', mode: 'pin', msg: '', err: false, shake: false, busy: false, forced: false };
function codeReset(ctx, stage = 'enter') { Object.assign(code, { ctx, val: '', stage, first: '', mode: 'pin', msg: '', err: false, shake: false, busy: false, forced: false }); }
function codeFails(C) { try { return JSON.parse(localStorage.getItem(C.failsKey)) || { n: 0, until: 0 }; } catch (e) { return { n: 0, until: 0 }; } }
function codeSetFails(C, f) { try { localStorage.setItem(C.failsKey, JSON.stringify(f)); } catch (e) { } }
const CODES = {
  priv: {
    icon: 'lock', stored: () => privStored(), failsKey: PRIV_FAILS,
    titles: { set1: 'Kies een code', change: 'Nieuwe code', set2: 'Herhaal je code', enter: 'Code' },
    setLead: 'Onthoud hem goed: zonder code kan niemand, ook jij niet, deze gegevens nog openen.',
    changing: () => !!priv.data,
    set: (secret, mode) => privSetPin(secret, mode),
    unlock: secret => privUnlock(secret),
    onSet() { priv.changing = false; if (!priv.form) priv.form = privBlankForm(); priv.lastTouch = Date.now(); },
    onUnlock(secret, st) {
      priv.form = privBlankForm(); priv.lastTouch = Date.now();
      if ((st.mode || 'pin') === 'pin' && secret.length < 6) {
        priv.changing = true; codeReset('priv', 'set1'); code.forced = true;
        code.msg = 'Voor extra veiligheid: kies een nieuwe code van 6 cijfers, of een wachtwoord.';
      }
    },
    cancel() { priv.changing = false; },
    back() { privLock(); go('today'); },
    forgotText: 'Zonder code zijn deze gegevens en de galerij niet meer te openen. Wissen en een nieuwe code instellen? De rest van de app blijft bewaard.',
    wipe() {
      [PRIV_KEY, PRIV_FAILS, 'logboek.g', 'logboek.gf'].forEach(k => localStorage.removeItem(k));
      if (typeof vaultWipeDb === 'function') vaultWipeDb();
      privLock();
    },
  },
};

function renderCode() {
  const C = CODES[code.ctx];
  const st = C.stored();
  if (code.stage === 'enter' && !st) code.stage = 'set1';
  const f = codeFails(C);
  const wait = Math.max(0, Math.ceil((f.until - Date.now()) / 1000));
  const changing = C.changing();
  const mode = code.stage === 'enter' ? (st?.mode || 'pin') : code.mode;
  const pin = mode === 'pin';
  const title = code.stage === 'set1' ? (changing ? C.titles.change : C.titles.set1) : code.stage === 'set2' ? C.titles.set2 : C.titles.enter;
  const lead = code.msg || (code.stage === 'set1' ? (pin ? 'Kies 6 cijfers. ' : 'Kies een wachtwoord van minimaal 8 tekens. ') + C.setLead
    : code.stage === 'set2' ? (pin ? 'Tik dezelfde code nog een keer.' : 'Typ hetzelfde wachtwoord nog een keer.')
      : (pin ? 'Voer je code in.' : 'Voer je wachtwoord in.'));
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0', 'ok'];
  view.innerHTML = `
    <div class="lock">
      <div class="lock-ic">${ic(C.icon)}</div>
      <h1 class="title">${title}</h1>
      <p class="lead ${code.err ? 'err' : ''}">${esc(lead)}</p>
      ${pin ? `
        <div class="pindots ${code.shake ? 'shake' : ''}">${[0, 1, 2, 3, 4, 5].map(i => `<i class="${i < code.val.length ? 'on' : ''}"></i>`).join('')}</div>
        ${wait ? `<p class="hint" style="text-align:center">Te vaak fout. Probeer het over ${wait} seconden opnieuw.</p>` : ''}
        <div class="keypad ${code.busy || wait ? 'off' : ''}">
          ${keys.map(k => k === 'back' ? `<button class="key fn" data-act="c-key" data-k="back" aria-label="Wis">⌫</button>`
            : k === 'ok' ? (code.stage === 'enter' ? `<button class="key fn ok ${code.val.length >= 4 ? 'ready' : ''}" data-act="c-key" data-k="ok" aria-label="OK">✓</button>` : '<span></span>')
              : `<button class="key" data-act="c-key" data-k="${k}">${k}</button>`).join('')}
        </div>` : `
        <form class="passform ${code.shake ? 'shake' : ''}" data-form="c-pass" autocomplete="off">
          <input class="field" id="c-pass" type="password" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go" aria-label="Wachtwoord" ${code.busy || wait ? 'disabled' : ''}>
          <button class="btn go" type="submit" ${code.busy || wait ? 'disabled' : ''}>${code.stage === 'enter' ? 'Open' : 'Verder'}</button>
        </form>
        ${wait ? `<p class="hint" style="text-align:center">Te vaak fout. Probeer het over ${wait} seconden opnieuw.</p>` : ''}`}
      ${code.busy ? '<p class="hint" style="text-align:center">Even geduld…</p>' : ''}
      ${code.stage === 'set1' ? `<button class="linkbtn" data-act="c-mode">${pin ? 'Liever een wachtwoord (sterker)' : 'Liever 6 cijfers'}</button>` : ''}
      ${changing && !code.forced ? `<button class="ghost" style="margin-top:14px" data-act="c-cancel">Annuleren</button>` : ''}
      ${!changing ? `<button class="ghost" style="margin-top:14px" data-act="c-back">Terug</button>` : ''}
      ${!changing && code.stage === 'enter' && st ? `<button class="linkbtn" data-act="c-forgot">Vergeten?</button>` : ''}
    </div>`;
  code.shake = false;
  if (!pin && !code.busy && !wait) { const i = $('#c-pass'); if (i) setTimeout(() => i.focus(), 50); }
  if (wait) { const ctx = code.ctx; setTimeout(() => { if (tab === 'priv' && code.ctx === ctx) renderPriv(); }, 1000); }
}
function codeErr(msg) { code.msg = msg; code.err = true; code.busy = false; renderPriv(); }

async function codeKey(k) {
  if (code.busy) return;
  const C = CODES[code.ctx];
  if (codeFails(C).until > Date.now()) return;
  if (k === 'back') { code.val = code.val.slice(0, -1); code.msg = ''; code.err = false; return renderPriv(); }
  if (k !== 'ok') {
    if (code.val.length >= 6) return;
    code.val += k; code.msg = ''; code.err = false;
    renderPriv();
    if (code.val.length < 6) return;
  }
  const v = code.val; code.val = '';
  return codeSubmit(v);
}

async function codeSubmit(secret) {
  const ctx = code.ctx, C = CODES[ctx];
  const f = codeFails(C);
  if (f.until > Date.now() || code.busy) return;
  const st = C.stored();
  const mode = code.stage === 'enter' ? (st?.mode || 'pin') : code.mode;
  if (code.stage !== 'enter') {
    if (mode === 'pin' && !/^\d{6}$/.test(secret)) return codeErr('Gebruik 6 cijfers.');
    if (mode === 'pass' && secret.length < 8) return codeErr('Gebruik minimaal 8 tekens.');
  } else if (!secret || (mode === 'pin' && secret.length < 4)) return codeErr('Voer je volledige code in.');

  if (code.stage === 'set1') { code.first = secret; code.stage = 'set2'; code.msg = ''; code.err = false; return renderPriv(); }
  if (code.stage === 'set2') {
    if (secret !== code.first) { code.first = ''; code.stage = 'set1'; code.shake = true; return codeErr('Ze waren niet gelijk. Begin opnieuw.'); }
    code.busy = true; renderPriv();
    const ok = await C.set(secret, mode);
    if (code.ctx !== ctx) return;
    codeReset(ctx);
    if (ok) { codeSetFails(C, { n: 0, until: 0 }); toast(mode === 'pin' ? 'Code ingesteld' : 'Wachtwoord ingesteld'); C.onSet && C.onSet(); }
    else toast('Instellen mislukt');
    return renderPriv();
  }
  code.busy = true; renderPriv();
  const ok = await C.unlock(secret);
  if (code.ctx !== ctx) return;
  code.busy = false;
  if (ok) { codeSetFails(C, { n: 0, until: 0 }); codeReset(ctx); C.onUnlock && C.onUnlock(secret, st); return renderPriv(); }
  const n = f.n + 1;
  if (privStored()?.wipe && n >= 10) {
    C.wipe(); codeSetFails(C, { n: 0, until: 0 });
    if (ctx === 'priv') { codeReset('priv', 'set1'); }
    else { codeReset(ctx, 'set1'); }
    code.err = true; code.msg = '10 keer fout. De gegevens zijn gewist. Kies een nieuwe code.';
    return renderPriv();
  }
  codeSetFails(C, { n, until: n >= 5 ? Date.now() + Math.min(900, 30 * 2 ** (n - 5)) * 1000 : 0 });
  code.shake = true;
  codeErr(mode === 'pin' ? 'Verkeerde code.' : 'Verkeerd wachtwoord.');
}

/* ============ Weergave ============ */
function renderPriv() {
  charts = [];
  if (!window.isSecureContext || !window.crypto || !crypto.subtle) {
    view.innerHTML = `<h1 class="title">Niet beschikbaar</h1><p class="lead">Dit werkt alleen via de beveiligde website (https).</p>`;
    return;
  }
  if (!priv.data || priv.changing) {
    if (code.ctx !== 'priv') codeReset('priv', priv.changing ? 'set1' : 'enter');
    return renderCode();
  }
  if (priv.view === 'photos' && typeof renderVault === 'function') {
    if (!vault.key || vault.changing) {
      if (code.ctx !== 'gal') codeReset('gal', vault.changing ? 'set1' : 'enter');
      return renderCode();
    }
    if (code.ctx) codeReset(null);
    return renderVault();
  }
  if (code.ctx) codeReset(null);
  if (priv.view === 'report' && typeof renderReport === 'function') return renderReport();
  renderPrivOpen();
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
      <button class="ghost lockbtn" data-act="p-lock">${ic('lock')}Vergrendel</button>
    </div>
    <p class="lead">Versleuteld opgeslagen. Vergrendelt vanzelf als je weggaat, de app sluit of 2 minuten niets doet.</p>

    <section class="mcard">
      <h3>Turven</h3>
      <div class="tallyday">
        <button class="ghost small" data-act="p-tday" data-d="-1" aria-label="Dag eerder">‹</button>
        <label class="tallydate"><span>${tallyDayLabel()}</span><input type="date" id="p-tdate" value="${tallyDayKey()}" max="${dayKey(new Date())}" aria-label="Kies een dag om te turven"></label>
        <button class="ghost small" data-act="p-tday" data-d="1" aria-label="Dag later" ${tallyDayKey() >= dayKey(new Date()) ? 'disabled' : ''}>›</button>
      </div>
      <div class="tallyrow">${tallyBox('mast')}${tallyBox('sex')}</div>
      <p class="hint" style="margin-top:12px">Elke tik op +1 telt meteen als één keer op de gekozen dag. Met ‹ en › of door op de dag te tikken, turf je met terugwerkende kracht. Wil je meer vastleggen, gebruik dan het formulier hieronder.</p>
    </section>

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
      ${f.kind === 'sex' && f.count > 0 ? `
        <div class="sub">Penetratie</div>${privSeg('pen', [['ja', 'Ja'], ['nee', 'Nee']])}
        ${f.pen === 'ja' ? `<div class="sub">Hoe</div>${privMulti('penTypes', PEN_TYPES)}` : ''}
        <div class="sub">Oraal</div>${privMulti('oral', ORAL_TYPES)}
        <div class="sub">Is je partner klaargekomen?</div>${privSeg('partnerCame', [['ja', 'Ja'], ['nee', 'Nee'], ['onbekend', 'Weet ik niet']])}
        <div class="sub">Speeltje</div>${privSeg('toy', [['met', 'Met'], ['zonder', 'Zonder']])}` : ''}
      ${f.count > 0 ? `<div class="sub">Hoe voelde je je erna?</div>${privScale('feel', FEEL)}` : ''}
      <div class="sub">Hoeveel zin had je?</div>${privScale('libido', LIBIDO)}
      <div class="sub">Notitie</div>
      <input class="field" id="p-note" placeholder="Optioneel" value="${esc(f.note)}" autocomplete="off">
      <button class="btn go" style="width:100%;margin-top:16px" data-act="p-save">Opslaan</button>
    </section>

    <button class="rpromo" data-act="r-open">
      <span class="rpe" aria-hidden="true">🎉</span>
      <span><b>Maandrapport</b><small>Kleurrijk overzicht per maand, te bewaren als pdf</small></span>
      <span class="rpa" aria-hidden="true">›</span>
    </button>

    <h2 class="sec">Overzicht</h2>
    <div class="quick">
      <div class="qt"><small>Masturbatie</small><b>${sumIn('mast', 7)}×</b><em>afgelopen 7 dagen</em></div>
      <div class="qt"><small>Seks</small><b>${sumIn('sex', 7)}×</b><em>afgelopen 7 dagen</em></div>
      <div class="qt"><small>Masturbatie</small><b>${sumIn('mast', 30)}×</b><em>afgelopen 30 dagen</em></div>
      <div class="qt"><small>Seks</small><b>${sumIn('sex', 30)}×</b><em>afgelopen 30 dagen</em></div>
    </div>
    <div style="height:12px"></div>
    ${chartCard('Masturbatie', 'Aantal keer per dag, laatste 30 dagen',
      mastV.some(v => v) ? svgChart({ keys, vals: mastV, kind: 'bar', color: '#5f5952', colorFn: barTone(keys.length), yMax: maxV, ticks: [0, maxV], tickFmt: t => t, tipFmt: v => `${v}×` }) : noData)}
    ${chartCard('Seks', 'Aantal keer per dag, laatste 30 dagen',
      sexV.some(v => v) ? svgChart({ keys, vals: sexV, kind: 'bar', color: '#5f5952', colorFn: barTone(keys.length), yMax: maxV, ticks: [0, maxV], tickFmt: t => t, tipFmt: v => `${v}×` }) : noData)}
    ${chartCard('Manieren', 'Masturbatie, laatste 30 dagen',
      wtop.length ? wtop.map(([n, c]) => `<div class="hbar"><span>${esc(n)}</span><span class="bar" style="width:${(c / wMax) * 100}%;background:#5f5952"></span><span class="n">${c}×</span></div>`).join('') : noData)}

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
          <p>${cap(fmtDay(e.date, { weekday: 'short', day: 'numeric', month: 'short' }))}${e.ways?.length ? ` · ${esc(e.ways.join(', '))}` : ''}${e.feel ? ` · ${FEEL[e.feel - 1].e}` : ''}${e.libido ? ` · ${LIBIDO[e.libido - 1].e}` : ''}${e.quick ? ' · geturfd' : ''}</p>
          ${e.sex && sexSummary(e.sex).length ? `<p>${esc(sexSummary(e.sex).join(' · '))}</p>` : ''}
          ${e.note ? `<p class="note">${esc(e.note)}</p>` : ''}</div>
        <button class="icon-btn" data-act="p-del" data-id="${e.id}" aria-label="Wissen">${ICON_DEL}</button>
      </div>`).join('') : '<div class="empty-note">Nog niets gelogd.</div>'}

    <section class="mcard" style="margin-top:20px">
      <h3>Beveiliging</h3>
      <ol class="layers">
        <li><b>Verborgen:</b> alleen te openen door de datum op Vandaag ingedrukt te houden.</li>
        <li><b>${priv.mode === 'pass' ? 'Wachtwoord' : 'Code van 6 cijfers'}:</b> versleutelt alles hier.</li>
        <li><b>Galerij:</b> nog een keer verborgen (houd "Alleen voor jou" ingedrukt) en met een eigen tweede code.</li>
        <li><b>Raden kost tijd:</b> na 5 fouten een oplopende wachttijd.</li>
        <li><b>Vanzelf op slot:</b> bij sluiten, weggaan of 2 minuten niets doen.</li>
      </ol>
      <div class="btnrow" style="margin-top:12px">
        <button class="ghost" data-act="p-change">${priv.mode === 'pass' ? 'Wachtwoord' : 'Code'} wijzigen</button>
        <button class="ghost" data-act="p-csv">Exporteer als tabel</button>
      </div>
      <div class="toggle-row">
        <div><b>Wissen na 10 foute pogingen</b><p>Geldt voor beide sloten. Raadt iemand 10 keer fout, dan wordt dat deel gewist. Ook als jij dat zelf bent.</p></div>
        <button class="switch ${privStored()?.wipe ? 'on' : ''}" data-act="p-wipetoggle" role="switch" aria-checked="${!!privStored()?.wipe}" aria-label="Wissen na 10 foute pogingen"><i></i></button>
      </div>
      <p class="hint">Een export als tabel is niet versleuteld. Bewaar dat bestand dus goed of verwijder het na gebruik. Je back-up via Meer bevat dit deel wel versleuteld.</p>
    </section>
  `;
}

function privCSV() {
  const q = v => { const s = String(v ?? ''); return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = ['Datum', 'Soort', 'Aantal', 'Manier', 'Penetratie', 'Soort penetratie', 'Oraal', 'Partner klaargekomen', 'Speeltje', 'Gevoel erna (1-5)', 'Zin (1-5)', 'Notitie'];
  const out = [...priv.data.entries].sort((a, b) => a.date.localeCompare(b.date)).map(e => {
    const [y, m, d] = e.date.split('-');
    const sx = e.sex || {};
    return [`${d}-${m}-${y}`, KIND_LABEL[e.kind], e.count ?? 1, (e.ways || []).join(', '), sx.pen || '', (sx.penTypes || []).join(', '), (sx.oral || []).join(', '), sx.partnerCame === 'onbekend' ? 'weet niet' : (sx.partnerCame || ''), sx.toy || '', e.feel ?? '', e.libido ?? '', e.note || ''].map(q).join(';');
  });
  return '﻿' + [head.join(';'), ...out].join('\r\n');
}

/* ============ Klikken ============ */
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act^="p-"]');
  if (!b) return;
  const act = b.dataset.act;
  switch (act) {
    case 'p-lock': privLock(); go('today'); toast('Vergrendeld'); break;
    case 'p-wipetoggle': {
      const st = privStored(); if (!st) break;
      if (!st.wipe && !confirm('Na 10 foute pogingen wordt dat deel definitief gewist. Aanzetten?')) break;
      st.wipe = !st.wipe; localStorage.setItem(PRIV_KEY, JSON.stringify(st)); renderPriv(); break;
    }
    case 'p-change': priv.changing = true; codeReset('priv', 'set1'); renderPriv(); view.scrollTop = 0; break;
    case 'p-kind': priv.form.kind = b.dataset.k; renderPriv(); break;
    case 'p-inc': priv.form.count = Math.max(0, Math.min(20, priv.form.count + +b.dataset.d)); renderPriv(); break;
    case 'p-set': { const v = +b.dataset.val, fld = b.dataset.field; priv.form[fld] = priv.form[fld] === v ? null : v; renderPriv(); break; }
    case 'p-opt': { const fld = b.dataset.field, v = b.dataset.val; priv.form[fld] = priv.form[fld] === v ? null : v; if (fld === 'pen' && priv.form.pen !== 'ja') priv.form.penTypes = []; renderPriv(); break; }
    case 'p-multi': { const a = priv.form[b.dataset.field], v = b.dataset.val, i = a.indexOf(v); i >= 0 ? a.splice(i, 1) : a.push(v); renderPriv(); break; }
    case 'p-tday': {
      const d = keyToDate(tallyDayKey()); d.setDate(d.getDate() + +b.dataset.d);
      const k = dayKey(d); if (k > dayKey(new Date())) break;
      priv.tallyDay = k === dayKey(new Date()) ? null : k;
      const st = view.scrollTop; renderPriv(); view.scrollTop = st; break;
    }
    case 'p-tally': {
      const kind = b.dataset.k;
      priv.data.entries.push({ id: uid(), created: new Date().toISOString(), date: tallyDayKey(), kind, count: 1, ways: [], feel: null, libido: null, note: '', quick: true });
      if (await privSave()) { const st = view.scrollTop; renderPriv(); view.scrollTop = st; toast(`${KIND_LABEL[kind]}: ${tallyToday(kind)}× ${tallyDayLabel() === 'Vandaag' ? 'vandaag' : tallyDayLabel() === 'Gisteren' ? 'gisteren' : 'op ' + tallyDayLabel().toLowerCase()}`); }
      break;
    }
    case 'p-untally': {
      const kind = b.dataset.k, k = tallyDayKey();
      const q = priv.data.entries.filter(e => e.date === k && e.kind === kind && e.quick).sort((x, y) => (x.created || '').localeCompare(y.created || ''));
      if (!q.length) break;
      const last = q[q.length - 1];
      priv.data.entries = priv.data.entries.filter(e => e.id !== last.id);
      if (await privSave()) { const st = view.scrollTop; renderPriv(); view.scrollTop = st; toast('Laatste tik weggehaald'); }
      break;
    }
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
      priv.data.entries.push({ id: uid(), created: new Date().toISOString(), date: f.date, kind: f.kind, count: f.count, ways: f.kind === 'mast' && f.count > 0 ? [...f.ways] : [], feel: f.count > 0 ? f.feel : null, libido: f.libido, note: f.note.trim(),
        ...(f.kind === 'sex' && f.count > 0 && (f.pen || f.oral.length || f.partnerCame || f.toy) ? { sex: { pen: f.pen, penTypes: f.pen === 'ja' ? [...f.penTypes] : [], oral: [...f.oral], partnerCame: f.partnerCame, toy: f.toy } } : {}) });
      if (await privSave()) { priv.form = { ...privBlankForm(), kind: f.kind }; renderPriv(); view.scrollTop = 0; toast('Opgeslagen'); }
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
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act^="c-"]');
  if (!b || !code.ctx) return;
  const C = CODES[code.ctx];
  switch (b.dataset.act) {
    case 'c-key': codeKey(b.dataset.k); break;
    case 'c-mode': code.mode = code.mode === 'pin' ? 'pass' : 'pin'; code.msg = ''; code.err = false; code.val = ''; renderPriv(); break;
    case 'c-cancel': { const ctx = code.ctx; codeReset(null); C.cancel && C.cancel(); renderPriv(); break; }
    case 'c-back': C.back(); break;
    case 'c-forgot': {
      if (!confirm(C.forgotText)) break;
      const ctx = code.ctx; C.wipe(); codeSetFails(C, { n: 0, until: 0 });
      if (ctx === 'priv') { codeReset('priv', 'set1'); } else { codeReset(ctx, 'set1'); }
      renderPriv(); toast('Gewist'); break;
    }
  }
});
view.addEventListener('submit', e => {
  if (e.target.dataset.form !== 'c-pass') return;
  e.preventDefault();
  const i = $('#c-pass'); const v = i ? i.value : ''; if (i) i.value = '';
  codeSubmit(v);
});
view.addEventListener('change', e => {
  if (e.target.id !== 'p-tdate' || !priv.data) return;
  const v = e.target.value, today = dayKey(new Date());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || v > today) return;
  priv.tallyDay = v === today ? null : v;
  const st = view.scrollTop; renderPriv(); view.scrollTop = st;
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
  else if (priv.data || code.ctx) privLock();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') privHide(); });
addEventListener('pagehide', privHide);
/* Na 2 minuten zonder aanraken vergrendelen */
['pointerdown', 'keydown', 'scroll'].forEach(ev => document.addEventListener(ev, () => { if (priv.data) priv.lastTouch = Date.now(); }, { capture: true, passive: true }));
setInterval(() => {
  if (priv.data && !priv.picking && !priv.busyVault && Date.now() - priv.lastTouch > PRIV_IDLE_MS) { privLock(); if (tab === 'priv') { go('today'); toast('Vergrendeld'); } }
}, 10000);
