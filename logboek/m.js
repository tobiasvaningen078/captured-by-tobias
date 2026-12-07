'use strict';
/* ============ Galerij: extra verborgen, tweede slot, foto's en video's versleuteld in IndexedDB ============
   Sleutel van de galerij = SHA-256(deel 1 + deel 2).
   Deel 1 staat in het versleutelde verborgen deel (eerste code nodig).
   Deel 2 staat versleuteld met de galerijcode (tweede code nodig).
   Zonder beide codes is de galerij dus niet te openen. */
const VDB_NAME = 'logboek-m';
const VIDEO_MAX = 300 * 1024 * 1024;   /* 300 MB per video */
const CHUNK = 4 * 1024 * 1024;         /* video's worden in stukken van 4 MB versleuteld */
const vault = { key: null, g2: null, oldKey: null, changing: false, items: null, urls: new Map(), viewing: null, viewUrl: null, gen: 0, tabs: null, tab: 'all', selecting: false, sel: new Set() };
const GAL_TABS = 'logboek.gt';   /* tabjes, versleuteld met de galerijsleutel */

/* --- database --- */
function vdbOpen() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(VDB_NAME, 2);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('p')) db.createObjectStore('p', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('c')) db.createObjectStore('c', { keyPath: 'k' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function vdbAll(store = 'p') {
  const db = await vdbOpen();
  return new Promise((res, rej) => { const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => { db.close(); res(r.result); }; r.onerror = () => { db.close(); rej(r.error); }; });
}
async function vdbGet(store, key) {
  const db = await vdbOpen();
  return new Promise((res, rej) => { const r = db.transaction(store).objectStore(store).get(key); r.onsuccess = () => { db.close(); res(r.result); }; r.onerror = () => { db.close(); rej(r.error); }; });
}
async function vdbWrite(fn, store = 'p') {
  const db = await vdbOpen();
  return new Promise((res, rej) => {
    const t = db.transaction(store, 'readwrite'); fn(t.objectStore(store));
    t.oncomplete = () => { db.close(); res(); }; t.onerror = () => { db.close(); rej(t.error); }; t.onabort = () => { db.close(); rej(t.error); };
  });
}
function vaultWipeDb() {
  try { indexedDB.deleteDatabase(VDB_NAME); } catch (e) { }
  try { localStorage.removeItem(GAL_KEY); localStorage.removeItem(GAL_TABS); localStorage.removeItem(GAL_COUNTS); localStorage.removeItem(GAL_SORT); } catch (e) { }
  vaultClear();
}

/* --- sleutels --- */
function galStored() { try { return JSON.parse(localStorage.getItem(GAL_KEY)); } catch (e) { return null; } }
async function ensurePk() {
  if (!priv.data) throw new Error('vergrendeld');
  if (!priv.data.pk) { priv.data.pk = toB64(rnd(32)); if (!(await privSave())) throw new Error('opslaan'); }
  return fromB64(priv.data.pk);
}
async function galCombine(g2) {
  const pk = await ensurePk();
  const both = new Uint8Array(64); both.set(pk, 0); both.set(g2, 32);
  const h = await crypto.subtle.digest('SHA-256', both);
  return crypto.subtle.importKey('raw', h, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}
/* Foto's van vóór het tweede slot gebruikten alleen deel 1 */
async function galOldKey() {
  if (!vault.oldKey) vault.oldKey = await crypto.subtle.importKey('raw', await ensurePk(), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  return vault.oldKey;
}
async function vEnc(buf) { const iv = rnd(12); const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, vault.key, buf); return { iv, ct }; }
async function vDec(iv, ct, it) { const key = it && it.k === 2 ? vault.key : await galOldKey(); return crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct); }

async function galSet(secret, mode) {
  try {
    await ensurePk();
    const g2 = vault.g2 || rnd(32);
    const salt = rnd(16);
    const k2 = await privDeriveKey(secret, salt);
    const iv = rnd(12);
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k2, g2);
    const old = galStored();
    localStorage.setItem(GAL_KEY, JSON.stringify({ v: 1, mode, salt: toB64(salt), iter: PRIV_ITER, m: !!(old && old.m), g: { iv: toB64(iv), ct: toB64(ct) } }));
    vault.g2 = g2; vault.key = await galCombine(g2);
    await galMigrateOnce();
    return true;
  } catch (e) { return false; }
}
async function galUnlock(secret) {
  const st = galStored(); if (!st) return false;
  try {
    const k2 = await privDeriveKey(secret, fromB64(st.salt), st.iter || PRIV_ITER);
    const g2 = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(st.g.iv) }, k2, fromB64(st.g.ct)));
    vault.g2 = g2; vault.key = await galCombine(g2);
    await galMigrateOnce();
    return true;
  } catch (e) { return false; }
}
async function galMigrateOnce() {
  const st = galStored(); if (!st || st.m) return;
  await galMigrate();
  st.m = true; localStorage.setItem(GAL_KEY, JSON.stringify(st));
}
/* Oude foto's (alleen deel 1) opnieuw versleutelen met de sleutel die beide codes nodig heeft */
async function galMigrate() {
  const all = await vdbAll();
  for (const it of all) {
    if (it.k === 2 || it.type === 'video') continue;
    const old = await galOldKey();
    const full = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: it.iv }, old, it.ct);
    const th = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: it.tiv }, old, it.tct);
    const f = await vEnc(full), t = await vEnc(th);
    await vdbWrite(s => s.put({ ...it, iv: f.iv, ct: f.ct, tiv: t.iv, tct: t.ct, k: 2 }));
  }
}

CODES.gal = {
  icon: 'image', stored: () => galStored(), failsKey: GAL_FAILS,
  titles: { set1: 'Kies een galerijcode', change: 'Nieuwe galerijcode', set2: 'Herhaal de galerijcode', enter: 'Galerijcode' },
  setLead: 'Dit is een tweede slot, alleen voor de galerij. Kies iets anders dan je eerste code.',
  changing: () => !!vault.key,
  set: (secret, mode) => galSet(secret, mode),
  unlock: secret => galUnlock(secret),
  onSet() { vault.changing = false; priv.lastTouch = Date.now(); },
  onUnlock() { priv.lastTouch = Date.now(); },
  cancel() { vault.changing = false; },
  back() { priv.view = 'log'; vaultClear(); renderPriv(); view.scrollTop = 0; },
  forgotText: "Zonder galerijcode zijn de foto's en video's niet meer te openen. Galerij wissen en een nieuwe galerijcode instellen? De rest blijft bewaard.",
  wipe() { vaultWipeDb(); try { localStorage.removeItem(GAL_FAILS); } catch (e) { } },
};

function vaultClear() {
  vault.gen++;
  vault.urls.forEach(u => URL.revokeObjectURL(u)); vault.urls.clear();
  vault.items = null; vault.key = null; vault.g2 = null; vault.oldKey = null; vault.changing = false;
  vault.tabs = null; vault.counts = null; vault.tab = 'all'; vault.selecting = false; vault.sel.clear(); vault.justAdded = 0;
  closePicker(); closeDrawer();
  closeViewer();
}

/* --- afbeeldingen verkleinen --- */
function loadImg(file) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file); const i = new Image();
    i.onload = () => { res(i); setTimeout(() => URL.revokeObjectURL(u), 0); };
    i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('afbeelding')); };
    i.src = u;
  });
}
function toJpeg(src, max, square, q) {
  const w = src.naturalWidth || src.videoWidth || src.width, h = src.naturalHeight || src.videoHeight || src.height;
  let sx = 0, sy = 0, sw = w, sh = h;
  if (square) { const s = Math.min(w, h); sx = (w - s) / 2; sy = (h - s) / 2; sw = sh = s; }
  const sc = Math.min(1, max / Math.max(sw, sh));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(sw * sc)); c.height = Math.max(1, Math.round(sh * sc));
  c.getContext('2d').drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('jpeg')), 'image/jpeg', q));
}
function placeholderThumb() {
  const c = document.createElement('canvas'); c.width = c.height = 360;
  const g = c.getContext('2d'); g.fillStyle = '#2a2420'; g.fillRect(0, 0, 360, 360);
  g.fillStyle = '#bcae9e'; g.beginPath(); g.moveTo(150, 120); g.lineTo(250, 180); g.lineTo(150, 240); g.closePath(); g.fill();
  return new Promise(res => c.toBlob(res, 'image/jpeg', 0.8));
}
function videoThumb(file) {
  return new Promise(res => {
    const u = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    let done = false;
    const finish = async ok => {
      if (done) return; done = true;
      let blob = null;
      try { if (ok && v.videoWidth) blob = await toJpeg(v, 360, true, 0.72); } catch (e) { }
      if (!blob) blob = await placeholderThumb();
      const dur = isFinite(v.duration) ? v.duration : 0;
      v.removeAttribute('src'); try { v.load(); } catch (e) { }
      URL.revokeObjectURL(u);
      res({ blob, dur });
    };
    v.onloadeddata = () => { try { v.currentTime = Math.min(1, (v.duration || 2) / 2); } catch (e) { finish(true); } };
    v.onseeked = () => finish(true);
    v.onerror = () => finish(false);
    setTimeout(() => finish(true), 8000);
    v.src = u;
  });
}
const fmtDur = s => { s = Math.round(s || 0); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const fmtMB = b => `${nl(b / 1048576, b < 10485760 ? 1 : 0)} MB`;

/* --- tabjes --- */
async function galTabsLoad() {
  try {
    const raw = JSON.parse(localStorage.getItem(GAL_TABS));
    if (!raw) return [];
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(raw.iv) }, vault.key, fromB64(raw.ct));
    return JSON.parse(tDec.decode(pt));
  } catch (e) { return []; }
}
async function galTabsSave() {
  const iv = rnd(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, vault.key, tEnc.encode(JSON.stringify(vault.tabs)));
  localStorage.setItem(GAL_TABS, JSON.stringify({ iv: toB64(iv), ct: toB64(ct) }));
}
/* --- turven per foto/video: aantallen versleuteld met de galerijsleutel --- */
const GAL_COUNTS = 'logboek.gn', GAL_SORT = 'logboek.gs';
async function galCountsLoad() {
  try {
    const raw = JSON.parse(localStorage.getItem(GAL_COUNTS));
    if (!raw) return {};
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(raw.iv) }, vault.key, fromB64(raw.ct));
    return JSON.parse(tDec.decode(pt)) || {};
  } catch (e) { return {}; }
}
async function galCountsSave() {
  const iv = rnd(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, vault.key, tEnc.encode(JSON.stringify(vault.counts || {})));
  localStorage.setItem(GAL_COUNTS, JSON.stringify({ iv: toB64(iv), ct: toB64(ct) }));
}
const countOf = id => (vault.counts && vault.counts[id]) || 0;
const SORTS = { new: 'Nieuwste eerst', most: 'Meest geturfd', least: 'Minst geturfd' };
function galSort() { try { const s = localStorage.getItem(GAL_SORT); return SORTS[s] ? s : 'new'; } catch (e) { return 'new'; } }
function tallyIcon() { return '<svg viewBox="0 0 16 12" aria-hidden="true"><path d="M2 1v10M5 1v10M8 1v10M11 1v10M0.5 9.5 13.5 2.5"/></svg>'; }

/* Tabjes altijd op alfabetische volgorde (hoofdletters en cijfers slim gesorteerd) */
const sortedTabs = () => [...(vault.tabs || [])].sort((a, b) => a.name.localeCompare(b.name, 'nl', { sensitivity: 'base', numeric: true }));
const curTab = () => vault.tab !== 'all' && (vault.tabs || []).some(t => t.id === vault.tab) ? vault.tab : undefined;
function visibleItems() {
  const items = vault.items || [];
  const list = vault.tab === 'all' ? [...items] : items.filter(i => i.tab === vault.tab);
  const s = galSort();
  const byNew = (a, b) => b.created.localeCompare(a.created);
  if (s === 'most') list.sort((a, b) => countOf(b.id) - countOf(a.id) || byNew(a, b));
  else if (s === 'least') list.sort((a, b) => countOf(a.id) - countOf(b.id) || byNew(a, b));
  else list.sort(byNew);
  return list;
}
async function setItemsTab(ids, tabId) {
  const set = new Set(ids);
  const changed = (vault.items || []).filter(i => set.has(i.id));
  changed.forEach(i => { if (tabId) i.tab = tabId; else delete i.tab; });
  await vdbWrite(s => changed.forEach(i => s.put(i)));
}
async function newTab() {
  const name = (prompt('Naam van het nieuwe tabje') || '').trim().slice(0, 40);
  if (!name) return null;
  const t = { id: uid(), name };
  vault.tabs.push(t); await galTabsSave();
  return t;
}

/* --- keuzelijst (verplaatsen, tabje beheren) --- */
function closePicker() { const p = document.getElementById('vpicker'); if (p) p.remove(); }
function showPicker(title, options) {
  closePicker();
  const p = document.createElement('div'); p.id = 'vpicker'; p.className = 'vpicker';
  p.innerHTML = `<div class="vpick-sheet"><h3>${esc(title)}</h3>${options.map((o, i) => `<button class="vpick-opt ${o.danger ? 'danger' : ''} ${o.on ? 'on' : ''}" data-pick="${i}">${esc(o.label)}</button>`).join('')}<button class="vpick-opt cancel" data-pick="x">Annuleren</button></div>`;
  p.addEventListener('click', async e => {
    if (e.target === p) return closePicker();
    const b = e.target.closest('[data-pick]'); if (!b) return;
    closePicker();
    if (b.dataset.pick !== 'x') await options[+b.dataset.pick].run();
  });
  document.body.appendChild(p);
}
function moveChooser(ids) {
  const opts = sortedTabs().map(t => ({ label: t.name, run: () => doMove(ids, t.id) }));
  opts.push({ label: '+ Nieuw tabje', run: async () => { const t = await newTab(); if (t) await doMove(ids, t.id); } });
  opts.push({ label: 'Uit tabje halen (alleen in Alles)', run: () => doMove(ids, null) });
  showPicker(ids.length === 1 ? 'Verplaats naar tabje' : `${ids.length} verplaatsen naar tabje`, opts);
}
async function doMove(ids, tabId) {
  await setItemsTab(ids, tabId);
  const name = tabId ? vault.tabs.find(t => t.id === tabId)?.name : 'Alles';
  toast(`Verplaatst naar ${name}`);
  vault.selecting = false; vault.sel.clear();
  if (vault.viewing && !visibleItems().some(i => i.id === vault.viewing)) closeViewer();
  if (document.getElementById('viewer')) openViewer(vault.viewing);
  renderVault();
}

/* --- zijmenu met alle tabjes --- */
function closeDrawer() {
  const d = document.getElementById('vdrawer'); if (!d) return;
  d.classList.remove('open'); setTimeout(() => d.remove(), 260);
}
function openDrawer() {
  if (!vault.key || !vault.items || !vault.tabs) return;
  closeDrawer(); const old = document.getElementById('vdrawer'); if (old) old.remove();
  const all = vault.items, cnt = id => all.filter(i => i.tab === id).length;
  const d = document.createElement('div'); d.id = 'vdrawer'; d.className = 'vdrawer';
  d.innerHTML = `<nav class="vdrawer-panel" aria-label="Tabjes">
      <div class="vdrawer-head"><b>Tabjes</b><button class="vbtn" data-act="v-drawerclose" aria-label="Sluiten">✕</button></div>
      <button class="vd-item ${vault.tab === 'all' ? 'on' : ''}" data-act="v-dtab" data-id="all"><span>Alles</span><em>${all.length}</em></button>
      <div class="vd-list">${sortedTabs().map(t => `<button class="vd-item ${vault.tab === t.id ? 'on' : ''}" data-act="v-dtab" data-id="${t.id}"><span>${esc(t.name)}</span><em>${cnt(t.id)}</em></button>`).join('') || '<p class="hint" style="padding:4px 14px">Nog geen eigen tabjes.</p>'}</div>
      <button class="vd-new" data-act="v-dnew">+ Nieuw tabje</button>
    </nav>`;
  d.addEventListener('click', e => { if (e.target === d) closeDrawer(); });
  document.body.appendChild(d);
  requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add('open')));
}
/* Vegen: vanaf de linkerrand naar rechts opent, naar links veegt dicht */
let dsx = null, dsy = 0;
document.addEventListener('pointerdown', e => {
  const inGal = tab === 'priv' && priv.view === 'photos' && vault.key && !document.getElementById('viewer') && !document.getElementById('vpicker');
  const d = document.getElementById('vdrawer');
  if (d && d.classList.contains('open')) { dsx = e.clientX; dsy = e.clientY; dsx = -dsx; return; }
  dsx = inGal && e.clientX < 28 ? e.clientX : null; dsy = e.clientY;
}, true);
document.addEventListener('pointerup', e => {
  if (dsx == null) return;
  const dy = Math.abs(e.clientY - dsy);
  if (dsx < 0) { if (-dsx - e.clientX > 60 && dy < 80) closeDrawer(); }
  else if (e.clientX - dsx > 60 && dy < 80) openDrawer();
  dsx = null;
}, true);

/* --- weergave --- */
async function renderVault() {
  const gen = vault.gen;
  if (!vault.items) {
    view.innerHTML = `<p class="lead" style="margin-top:40px;text-align:center">Openen…</p>`;
    try { vault.items = (await vdbAll()).sort((a, b) => b.created.localeCompare(a.created)); }
    catch (e) { vault.items = []; toast('Opslag niet beschikbaar'); }
    if (gen !== vault.gen || !priv.data || priv.view !== 'photos' || !vault.key) return;
  }
  if (!vault.counts) {
    vault.counts = await galCountsLoad();
    if (gen !== vault.gen || !vault.key) return;
  }
  if (!vault.tabs) {
    vault.tabs = await galTabsLoad();
    if (gen !== vault.gen || !vault.key) return;
  }
  if (vault.tab !== 'all' && !vault.tabs.some(t => t.id === vault.tab)) vault.tab = 'all';
  const all = vault.items;
  const items = visibleItems();
  const nV = all.filter(i => i.type === 'video').length, nP = all.length - nV;
  const cnt = id => all.filter(i => i.tab === id).length;
  const curName = vault.tabs.find(t => t.id === vault.tab)?.name;
  const st = galStored();
  view.innerHTML = `
    <div class="privhead">
      <div class="vhead-l"><button class="vmenu" data-act="v-drawer" aria-label="Menu met tabjes"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button><div><p class="eyebrow">Extra verborgen</p><h1 class="title">Galerij</h1></div></div>
      <button class="ghost lockbtn" data-act="v-back">${ic('lock')}Sluit</button>
    </div>
    <p class="lead">Versleuteld met beide codes. ${nP} ${nP === 1 ? 'foto' : "foto's"}, ${nV} ${nV === 1 ? 'video' : "video's"}.</p>
    <button class="newbtn" data-act="v-add"><span class="plus">+</span><span><b>Toevoegen${curName ? ` aan ${esc(curName)}` : ''}</b><small>Foto's en video's uit je bibliotheek, camera of Bestanden</small></span></button>
    <div id="vprog" class="hint" style="text-align:center;min-height:20px;margin:8px 0 0"></div>
    ${vault.justAdded ? `<div class="vadded">
      <p><b>${vault.justAdded} toegevoegd.</b> Ze staan nog in je Foto's-app. Een webapp mag daar niets wissen, dus verwijder ze daar zelf, en daarna uit "Recent verwijderd".</p>
      <div class="btnrow"><a class="ghost" href="photos-redirect://" data-act="v-openphotos">Open Foto's</a><button class="ghost" data-act="v-addedok">Klaar</button></div>
    </div>` : ''}
    <div class="vtabhead">
      <button class="vtabtitle" data-act="v-drawer" aria-label="Tabje kiezen"><h2 class="sec" style="margin:0">${vault.tab === 'all' ? 'Overzicht van alles' : esc(curName)}</h2><span class="caret">▾</span></button>
      <span>
        ${vault.tab !== 'all' ? `<button class="ghost small" data-act="v-tabmenu" aria-label="Tabje beheren">⋯</button>` : ''}
        ${items.length > 1 ? `<button class="ghost small" data-act="v-sort" aria-label="Sorteren: ${SORTS[galSort()]}" title="Sorteren"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16M3.5 16.5 7 20l3.5-3.5M17 20V4M13.5 7.5 17 4l3.5 3.5"/></svg></button>` : ''}
        ${items.length ? `<button class="ghost small" data-act="v-select">${vault.selecting ? 'Klaar' : 'Selecteer'}</button>` : ''}
      </span>
    </div>
    ${vault.selecting ? `<div class="vselbar"><span>${vault.sel.size} geselecteerd</span><button class="ghost small" data-act="v-selall">${vault.sel.size === items.length ? 'Niets' : 'Alles'}</button><button class="ghost small" data-act="v-selmove" ${vault.sel.size ? '' : 'disabled'}>Verplaats</button><button class="ghost small danger" data-act="v-seldel" ${vault.sel.size ? '' : 'disabled'}>Wis</button></div>` : ''}
    ${items.length ? `<div class="vgrid ${vault.selecting ? 'selecting' : ''}">${items.map(it => `<button class="vthumb ${it.type === 'video' ? 'video' : ''} ${vault.sel.has(it.id) ? 'picked' : ''}" data-act="v-open" data-id="${it.id}" aria-label="${it.type === 'video' ? 'Video' : 'Foto'} bekijken"><img alt="" data-id="${it.id}">${it.type === 'video' ? `<span class="vdur">▶ ${fmtDur(it.dur)}</span>` : ''}${countOf(it.id) ? `<span class="vtally" aria-label="${countOf(it.id)} keer geturfd">${tallyIcon()}${countOf(it.id)}</span>` : ''}${vault.selecting ? '<i class="vcheck"></i>' : ''}</button>`).join('')}</div>`
      : `<div class="empty-note" style="margin-top:14px">${vault.tab === 'all' ? 'Nog niets toegevoegd.' : 'Dit tabje is nog leeg. Tik op Toevoegen, of verplaats iets hierheen vanuit Alles.'}</div>`}
    <section class="mcard" style="margin-top:20px">
      <h3>Goed om te weten</h3>
      <p>Wat je hier toevoegt, blijft ook in je gewone fotobibliotheek staan. Wil je het daar weg, verwijder het dan zelf in de Foto's-app en daarna uit "Recent verwijderd".</p>
      <p>Video's tot ${VIDEO_MAX / 1048576} MB per stuk. De galerij gaat op slot zodra je hem verlaat.</p>
      <div class="btnrow"><button class="ghost" data-act="v-change">${st?.mode === 'pass' ? 'Galerijwachtwoord' : 'Galerijcode'} wijzigen</button></div>
    </section>
    <section class="mcard">
      <h3>Back-up van de galerij</h3>
      <p>Een apart bestand, volledig versleuteld. Terugzetten kan alleen met je gewone back-up en beide codes. Bij veel video's kan het bestand groot worden.</p>
      <div class="btnrow"><button class="ghost" data-act="v-backup">Back-up maken</button><button class="ghost" data-act="v-restore">Terugzetten</button></div>
    </section>`;
  loadThumbs(gen);
}

async function loadThumbs(gen) {
  for (const it of visibleItems()) {
    if (gen !== vault.gen) return;
    let url = vault.urls.get(it.id);
    if (url === undefined) {
      try { const buf = await vDec(it.tiv, it.tct, it); url = URL.createObjectURL(new Blob([buf], { type: 'image/jpeg' })); }
      catch (e) { url = ''; }
      if (gen !== vault.gen) { if (url) URL.revokeObjectURL(url); return; }
      vault.urls.set(it.id, url);
    }
    const img = view.querySelector(`img[data-id="${it.id}"]`);
    if (img) { if (url) img.src = url; else img.closest('.vthumb').classList.add('broken'); }
  }
}

/* --- toevoegen --- */
const vInput = document.createElement('input');
vInput.type = 'file'; vInput.accept = 'image/*,video/*'; vInput.multiple = true; vInput.hidden = true;
document.body.appendChild(vInput);
vInput.addEventListener('cancel', () => { priv.picking = 0; });

async function addPhoto(file) {
  const img = await loadImg(file);
  const full = await toJpeg(img, 2048, false, 0.85);
  const thumb = await toJpeg(img, 360, true, 0.72);
  const f = await vEnc(await full.arrayBuffer());
  const t = await vEnc(await thumb.arrayBuffer());
  const item = { id: uid(), created: new Date().toISOString(), type: 'photo', k: 2, tab: curTab(), iv: f.iv, ct: f.ct, tiv: t.iv, tct: t.ct };
  await vdbWrite(s => s.put(item));
  return item;
}
async function addVideo(file, onProg, gen) {
  if (file.size > VIDEO_MAX) throw new Error('te groot');
  const { blob, dur } = await videoThumb(file);
  const id = uid();
  const parts = Math.max(1, Math.ceil(file.size / CHUNK));
  try {
    for (let i = 0; i < parts; i++) {
      if (gen !== vault.gen || !vault.key) throw new Error('vergrendeld');
      const buf = await file.slice(i * CHUNK, (i + 1) * CHUNK).arrayBuffer();
      const e = await vEnc(buf);
      await vdbWrite(s => s.put({ k: `${id}:${i}`, iv: e.iv, ct: e.ct }), 'c');
      onProg((i + 1) / parts);
    }
    const t = await vEnc(await blob.arrayBuffer());
    const item = { id, created: new Date().toISOString(), type: 'video', k: 2, tab: curTab(), mime: file.type || 'video/mp4', size: file.size, dur, parts, tiv: t.iv, tct: t.ct };
    await vdbWrite(s => s.put(item));
    return item;
  } catch (err) {
    try { await vdbWrite(s => { for (let i = 0; i < parts; i++) s.delete(`${id}:${i}`); }, 'c'); } catch (e) { }
    throw err;
  }
}

vInput.addEventListener('change', async () => {
  const files = [...vInput.files]; vInput.value = '';
  priv.picking = 0; priv.lastTouch = Date.now();
  if (!files.length) return;
  if (!priv.data || !vault.key) { toast('Vergrendeld. Probeer het opnieuw.'); return; }
  const gen = vault.gen;
  priv.busyVault = true;
  let ok = 0, fail = 0, big = 0;
  for (let i = 0; i < files.length; i++) {
    if (gen !== vault.gen || !vault.key) break;
    const file = files[i];
    const label = `${i + 1} van ${files.length}`;
    const prog = t => { const p = $('#vprog'); if (p) p.textContent = t; priv.lastTouch = Date.now(); };
    try {
      let item;
      if ((file.type || '').startsWith('video/') || /\.(mov|mp4|m4v|3gp)$/i.test(file.name)) {
        if (file.size > VIDEO_MAX) { big++; continue; }
        prog(`Video ${label} versleutelen…`);
        item = await addVideo(file, f => prog(`Video ${label} versleutelen… ${Math.round(f * 100)}%`), gen);
      } else {
        prog(`Foto ${label} versleutelen…`);
        item = await addPhoto(file);
      }
      if (vault.items && gen === vault.gen) vault.items.unshift(item);
      ok++;
    } catch (e) { fail++; }
  }
  priv.busyVault = false; priv.lastTouch = Date.now();
  if (gen !== vault.gen || !vault.key) return;
  let msg = `${ok} toegevoegd`;
  if (fail) msg += `, ${fail} mislukt`;
  if (big) msg += `, ${big} te groot (max ${VIDEO_MAX / 1048576} MB)`;
  if (ok) vault.justAdded = (vault.justAdded || 0) + ok;
  toast(msg);
  if (tab === 'priv' && priv.view === 'photos') renderVault();
});

/* --- bekijken --- */
function closeViewer() {
  const v = document.getElementById('viewer');
  if (v) { const vid = v.querySelector('video'); if (vid) { try { vid.pause(); vid.removeAttribute('src'); vid.load(); } catch (e) { } } v.remove(); }
  if (vault.viewUrl) URL.revokeObjectURL(vault.viewUrl);
  vault.viewUrl = null; vault.viewing = null;
  priv.busyVault = false;
}
async function openViewer(id) {
  const items = visibleItems(); const idx = items.findIndex(x => x.id === id);
  if (idx < 0) return;
  const it = items[idx];
  const gen = vault.gen;
  closeViewer();
  const v = document.createElement('div'); v.id = 'viewer'; v.className = 'viewer'; document.body.appendChild(v);
  const isVid = it.type === 'video';
  v.innerHTML = `
    <div class="vbar"><button class="vbtn" data-act="v-close" aria-label="Sluiten">✕</button><span>${idx + 1} / ${items.length}${isVid ? ` · ${fmtMB(it.size || 0)}` : ''}</span><span style="width:44px"></span></div>
    <div class="vimg">${isVid ? `<div class="vload">Video ontsleutelen…</div>` : `<img alt="" src="${vault.urls.get(id) || ''}">`}</div>
    <button class="vnav prev" data-act="v-prev" aria-label="Vorige" ${idx === 0 ? 'hidden' : ''}>‹</button>
    <button class="vnav next" data-act="v-next" aria-label="Volgende" ${idx === items.length - 1 ? 'hidden' : ''}>›</button>
    <div class="vtallyrow"><span>Geturfd <b id="vtn">${countOf(id)}×</b></span><button class="ghost small" data-act="v-untally" aria-label="Eén eraf">−1</button><button class="ghost small vt-add" data-act="v-tally" aria-label="Eén erbij">+1</button></div>
    <div class="vfoot"><button class="ghost" data-act="v-share">Bewaar</button><button class="ghost" data-act="v-move">Tabje${it.tab ? ': ' + esc((vault.tabs || []).find(t => t.id === it.tab)?.name || '') : ''}</button><button class="ghost danger" data-act="v-del">Wis</button></div>`;
  vault.viewing = id;
  try {
    let blob;
    if (isVid) {
      priv.busyVault = true;
      const parts = [];
      for (let i = 0; i < it.parts; i++) {
        if (gen !== vault.gen || vault.viewing !== id) return;
        const rec = await vdbGet('c', `${id}:${i}`);
        parts.push(await vDec(rec.iv, rec.ct, it));
        const l = v.querySelector('.vload'); if (l) l.textContent = `Video ontsleutelen… ${Math.round((i + 1) / it.parts * 100)}%`;
        priv.lastTouch = Date.now();
      }
      blob = new Blob(parts, { type: it.mime || 'video/mp4' });
      priv.busyVault = false;
    } else {
      blob = new Blob([await vDec(it.iv, it.ct, it)], { type: 'image/jpeg' });
    }
    if (gen !== vault.gen || vault.viewing !== id) return;
    vault.viewUrl = URL.createObjectURL(blob);
    const box = v.querySelector('.vimg');
    if (isVid) box.innerHTML = `<video controls playsinline preload="auto" src="${vault.viewUrl}"></video>`;
    else { const img = box.querySelector('img'); if (img) img.src = vault.viewUrl; }
  } catch (e) { priv.busyVault = false; toast('Dit kan niet worden geopend'); }
}
function viewStep(d) {
  const items = visibleItems(); const i = items.findIndex(x => x.id === vault.viewing);
  const n = items[i + d]; if (n) openViewer(n.id);
}
let vsx = null;
document.addEventListener('pointerdown', e => { vsx = e.target.closest('.vimg img') ? e.clientX : null; }, true);
document.addEventListener('pointerup', e => { if (vsx != null && e.target.closest('.viewer')) { const dx = e.clientX - vsx; if (Math.abs(dx) > 50) viewStep(dx < 0 ? 1 : -1); } vsx = null; }, true);

async function vaultDelete(it) {
  await vdbWrite(s => s.delete(it.id));
  if (it.type === 'video') await vdbWrite(s => { for (let i = 0; i < it.parts; i++) s.delete(`${it.id}:${i}`); }, 'c');
}

/* --- back-up: één versleuteld bestand (ook de inhoudsopgave is versleuteld) --- */
async function vaultBackup() {
  const all = await vdbAll();
  if (!all.length) { toast('Nog niets om te bewaren'); return; }
  const header = { app: 'logboek-m', v: 2, tabs: vault.tabs || [], counts: vault.counts || await galCountsLoad(), items: [] };
  const parts = [];
  for (const it of all) {
    const h = { id: it.id, created: it.created, type: it.type || 'photo', k: it.k || 1, tab: it.tab, tiv: toB64(it.tiv), tlen: it.tct.byteLength };
    parts.push(it.tct);
    if (it.type === 'video') {
      Object.assign(h, { mime: it.mime, size: it.size, dur: it.dur, parts: it.parts, chunks: [] });
      for (let i = 0; i < it.parts; i++) { const rec = await vdbGet('c', `${it.id}:${i}`); h.chunks.push({ iv: toB64(rec.iv), len: rec.ct.byteLength }); parts.push(rec.ct); }
    } else { h.iv = toB64(it.iv); h.len = it.ct.byteLength; parts.push(it.ct); }
    header.items.push(h);
  }
  const hiv = rnd(12);
  const hct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: hiv }, vault.key, tEnc.encode(JSON.stringify(header))));
  const pre = new Uint8Array(8); pre.set(tEnc.encode('LBM2')); new DataView(pre.buffer).setUint32(4, 12 + hct.length);
  const blob = new Blob([pre, hiv, hct, ...parts], { type: 'application/octet-stream' });
  await shareOrDownload(`logboek-m-${dayKey(new Date())}.lbm`, blob, 'application/octet-stream');
}
async function vaultRestore(file) {
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (tDec.decode(head.slice(0, 4)) !== 'LBM2') return vaultRestoreOld(file);
  const len = new DataView(head.buffer).getUint32(4);
  const hb = new Uint8Array(await file.slice(8, 8 + len).arrayBuffer());
  let header;
  try { header = JSON.parse(tDec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: hb.slice(0, 12) }, vault.key, hb.slice(12)))); }
  catch (e) { toast('Deze back-up hoort bij andere codes'); return; }
  const have = new Set((await vdbAll()).map(x => x.id));
  let off = 8 + len, added = 0;
  const p = $('#vprog');
  for (const [n, h] of header.items.entries()) {
    if (p) p.textContent = `Terugzetten ${n + 1} van ${header.items.length}…`;
    priv.lastTouch = Date.now();
    const tct = await file.slice(off, off + h.tlen).arrayBuffer(); off += h.tlen;
    const item = { id: h.id, created: h.created, type: h.type, k: h.k === 2 ? 2 : undefined, tiv: fromB64(h.tiv), tct };
    if (h.tab) item.tab = h.tab;
    if (h.type === 'video') {
      Object.assign(item, { mime: h.mime, size: h.size, dur: h.dur, parts: h.parts });
      for (let i = 0; i < h.chunks.length; i++) {
        const c = h.chunks[i]; const ct = await file.slice(off, off + c.len).arrayBuffer(); off += c.len;
        if (!have.has(h.id)) await vdbWrite(s => s.put({ k: `${h.id}:${i}`, iv: fromB64(c.iv), ct }), 'c');
      }
    } else { item.iv = fromB64(h.iv); item.ct = await file.slice(off, off + h.len).arrayBuffer(); off += h.len; }
    if (!have.has(h.id)) { await vdbWrite(s => s.put(item)); added++; }
  }
  if (p) p.textContent = '';
  if (header.counts && typeof header.counts === 'object') {
    if (!vault.counts) vault.counts = await galCountsLoad();
    for (const [id, n] of Object.entries(header.counts)) if (Number.isFinite(n) && n > (vault.counts[id] || 0)) vault.counts[id] = Math.min(9999, Math.floor(n));
    await galCountsSave();
  }
  if (Array.isArray(header.tabs)) {
    if (!vault.tabs) vault.tabs = await galTabsLoad();
    header.tabs.forEach(t => { if (t && t.id && !vault.tabs.some(x => x.id === t.id)) vault.tabs.push({ id: t.id, name: String(t.name || 'Tabje').slice(0, 40) }); });
    await galTabsSave();
  }
  vault.items = null;
  toast(added ? `${added} teruggezet` : 'Alles stond er al in');
}
async function vaultRestoreOld(file) {
  let d; try { d = JSON.parse(await file.text()); } catch (e) { toast('Dit bestand kan ik niet lezen'); return; }
  if (!d || d.app !== 'logboek-m' || !Array.isArray(d.items)) { toast('Dit is geen galerij-back-up'); return; }
  const have = new Set((await vdbAll()).map(x => x.id));
  const add = d.items.filter(x => x && x.id && !have.has(x.id));
  await vdbWrite(s => add.forEach(x => s.put({ id: x.id, created: x.created, type: 'photo', iv: fromB64(x.iv), ct: fromB64(x.ct).buffer, tiv: fromB64(x.tiv), tct: fromB64(x.tct).buffer })));
  await galMigrate();
  vault.items = null;
  toast(add.length ? `${add.length} teruggezet` : 'Alles stond er al in');
}
const vRestoreInput = document.createElement('input');
vRestoreInput.type = 'file'; vRestoreInput.hidden = true;
document.body.appendChild(vRestoreInput);
vRestoreInput.addEventListener('cancel', () => { priv.picking = 0; });
vRestoreInput.addEventListener('change', async () => {
  const f = vRestoreInput.files[0]; vRestoreInput.value = ''; priv.picking = 0; priv.lastTouch = Date.now();
  if (!f || !vault.key) return;
  priv.busyVault = true;
  try { await vaultRestore(f); } catch (e) { toast('Terugzetten mislukt'); }
  priv.busyVault = false; priv.lastTouch = Date.now();
  if (tab === 'priv' && priv.view === 'photos' && vault.key) renderVault();
});

/* --- klikken --- */
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act^="v-"]');
  if (!b) return;
  switch (b.dataset.act) {
    case 'v-back': CODES.gal.back(); break;
    case 'v-tally': case 'v-untally': {
      const id = vault.viewing; if (!id || !vault.counts) break;
      const n = Math.max(0, countOf(id) + (b.dataset.act === 'v-tally' ? 1 : -1));
      if (n) vault.counts[id] = n; else delete vault.counts[id];
      await galCountsSave();
      const el = document.getElementById('vtn'); if (el) el.textContent = `${n}×`;
      renderVault(); break;
    }
    case 'v-sort':
      showPicker('Sorteren', Object.entries(SORTS).map(([k, l]) => ({ label: (galSort() === k ? '✓ ' : '') + l, on: galSort() === k, run: () => { try { localStorage.setItem(GAL_SORT, k); } catch (e) { } renderVault(); view.scrollTop = 0; } })));
      break;
    case 'v-addedok': vault.justAdded = 0; renderVault(); break;
    case 'v-openphotos': vault.justAdded = 0; break;
    case 'v-add': priv.picking = Date.now(); vInput.click(); break;
    case 'v-open':
      if (vault.selecting) { const id = b.dataset.id; vault.sel.has(id) ? vault.sel.delete(id) : vault.sel.add(id); renderVault(); }
      else openViewer(b.dataset.id);
      break;
    case 'v-drawer': openDrawer(); break;
    case 'v-drawerclose': closeDrawer(); break;
    case 'v-dtab': vault.tab = b.dataset.id; vault.selecting = false; vault.sel.clear(); closeDrawer(); renderVault(); view.scrollTop = 0; break;
    case 'v-dnew': { closeDrawer(); const t = await newTab(); if (t) { vault.tab = t.id; vault.selecting = false; vault.sel.clear(); renderVault(); } break; }
    case 'v-tab': vault.tab = b.dataset.id; vault.selecting = false; vault.sel.clear(); renderVault(); break;
    case 'v-newtab': { const t = await newTab(); if (t) { vault.tab = t.id; vault.selecting = false; vault.sel.clear(); renderVault(); } break; }
    case 'v-tabmenu': {
      const t = vault.tabs.find(x => x.id === vault.tab); if (!t) break;
      showPicker(t.name, [
        { label: 'Naam wijzigen', run: async () => { const n = (prompt('Nieuwe naam', t.name) || '').trim().slice(0, 40); if (n) { t.name = n; await galTabsSave(); renderVault(); } } },
        { label: 'Tabje verwijderen', danger: true, run: async () => {
          if (!confirm(`Tabje "${t.name}" verwijderen? De foto's en video's blijven bewaard in Alles.`)) return;
          await setItemsTab((vault.items || []).filter(i => i.tab === t.id).map(i => i.id), null);
          vault.tabs = vault.tabs.filter(x => x.id !== t.id); await galTabsSave(); vault.tab = 'all'; renderVault(); toast('Tabje verwijderd');
        } },
      ]);
      break;
    }
    case 'v-select': vault.selecting = !vault.selecting; vault.sel.clear(); renderVault(); break;
    case 'v-selall': { const vis = visibleItems(); if (vault.sel.size === vis.length) vault.sel.clear(); else vis.forEach(i => vault.sel.add(i.id)); renderVault(); break; }
    case 'v-selmove': if (vault.sel.size) moveChooser([...vault.sel]); break;
    case 'v-seldel': {
      if (!vault.sel.size || !confirm(`${vault.sel.size} ${vault.sel.size === 1 ? 'item' : 'items'} definitief wissen?`)) break;
      const del = (vault.items || []).filter(i => vault.sel.has(i.id));
      for (const it of del) { await vaultDelete(it); const u = vault.urls.get(it.id); if (u) URL.revokeObjectURL(u); vault.urls.delete(it.id); }
      vault.items = vault.items.filter(i => !vault.sel.has(i.id));
      if (vault.counts) { del.forEach(it => delete vault.counts[it.id]); await galCountsSave(); }
      toast(`${del.length} gewist`); vault.sel.clear(); vault.selecting = false; renderVault(); break;
    }
    case 'v-move': if (vault.viewing) moveChooser([vault.viewing]); break;
    case 'v-close': closeViewer(); break;
    case 'v-prev': viewStep(-1); break;
    case 'v-next': viewStep(1); break;
    case 'v-change': vault.changing = true; codeReset('gal', 'set1'); renderPriv(); view.scrollTop = 0; break;
    case 'v-share': {
      if (!vault.viewUrl) break;
      const it = (vault.items || []).find(x => x.id === vault.viewing);
      const blob = await (await fetch(vault.viewUrl)).blob();
      const ext = it?.type === 'video' ? ((it.mime || '').includes('quicktime') ? 'mov' : 'mp4') : 'jpg';
      priv.picking = Date.now();
      await shareOrDownload(`${it?.type === 'video' ? 'video' : 'foto'}-${dayKey(new Date())}.${ext}`, blob, blob.type);
      priv.picking = 0; priv.lastTouch = Date.now();
      break;
    }
    case 'v-del': {
      if (!confirm('Dit wissen?')) break;
      const vis = visibleItems(); const i = vis.findIndex(x => x.id === vault.viewing);
      if (i < 0) break;
      const it = vis[i];
      await vaultDelete(it);
      const u = vault.urls.get(it.id); if (u) URL.revokeObjectURL(u); vault.urls.delete(it.id);
      vault.items = vault.items.filter(x => x.id !== it.id);
      if (vault.counts && vault.counts[it.id]) { delete vault.counts[it.id]; await galCountsSave(); }
      const after = visibleItems();
      const nxt = after[i] || after[i - 1];
      if (nxt) openViewer(nxt.id); else closeViewer();
      renderVault(); toast('Gewist'); break;
    }
    case 'v-backup': priv.picking = Date.now(); priv.busyVault = true; try { await vaultBackup(); } catch (er) { toast('Back-up mislukt'); } finally { priv.picking = 0; priv.busyVault = false; priv.lastTouch = Date.now(); } break;
    case 'v-restore': priv.picking = Date.now(); vRestoreInput.click(); break;
  }
});
