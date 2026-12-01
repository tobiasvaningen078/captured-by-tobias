'use strict';
/* ============ Extra verborgen fotopagina, versleuteld in IndexedDB ============ */
const VDB_NAME = 'logboek-m';
const vault = { key: null, items: null, urls: new Map(), viewing: null, viewUrl: null, gen: 0 };

/* --- database --- */
function vdbOpen() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(VDB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('p', { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function vdbAll() {
  const db = await vdbOpen();
  return new Promise((res, rej) => { const r = db.transaction('p').objectStore('p').getAll(); r.onsuccess = () => { db.close(); res(r.result); }; r.onerror = () => { db.close(); rej(r.error); }; });
}
async function vdbWrite(fn) {
  const db = await vdbOpen();
  return new Promise((res, rej) => { const t = db.transaction('p', 'readwrite'); fn(t.objectStore('p')); t.oncomplete = () => { db.close(); res(); }; t.onerror = () => { db.close(); rej(t.error); }; t.onabort = () => { db.close(); rej(t.error); }; });
}
function vaultWipeDb() { try { indexedDB.deleteDatabase(VDB_NAME); } catch (e) { } vaultClear(); }

/* --- sleutel: een willekeurige sleutel, zelf bewaard in het versleutelde deel --- */
async function vaultGetKey() {
  if (vault.key) return vault.key;
  if (!priv.data) throw new Error('vergrendeld');
  if (!priv.data.pk) {
    priv.data.pk = toB64(crypto.getRandomValues(new Uint8Array(32)));
    if (!(await privSave())) throw new Error('opslaan');
  }
  vault.key = await crypto.subtle.importKey('raw', fromB64(priv.data.pk), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  return vault.key;
}
async function vEnc(buf) { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await vaultGetKey(), buf); return { iv, ct }; }
async function vDec(iv, ct) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await vaultGetKey(), ct); }

function vaultClear() {
  vault.gen++;
  vault.urls.forEach(u => URL.revokeObjectURL(u)); vault.urls.clear();
  vault.items = null; vault.key = null;
  closeViewer();
}

/* --- foto verkleinen --- */
function loadImg(file) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file); const i = new Image();
    i.onload = () => { res(i); setTimeout(() => URL.revokeObjectURL(u), 0); };
    i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('afbeelding')); };
    i.src = u;
  });
}
function toJpeg(img, max, square, q) {
  const w = img.naturalWidth, h = img.naturalHeight;
  let sx = 0, sy = 0, sw = w, sh = h;
  if (square) { const s = Math.min(w, h); sx = (w - s) / 2; sy = (h - s) / 2; sw = sh = s; }
  const sc = Math.min(1, max / Math.max(sw, sh));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(sw * sc)); c.height = Math.max(1, Math.round(sh * sc));
  c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('jpeg')), 'image/jpeg', q));
}

/* --- weergave --- */
async function renderVault() {
  const gen = vault.gen;
  if (!vault.items) {
    view.innerHTML = `<p class="lead" style="margin-top:40px;text-align:center">Openen…</p>`;
    try { vault.items = (await vdbAll()).sort((a, b) => b.created.localeCompare(a.created)); }
    catch (e) { vault.items = []; toast('Foto-opslag niet beschikbaar'); }
    if (gen !== vault.gen || !priv.data || priv.view !== 'photos') return;
  }
  const items = vault.items;
  view.innerHTML = `
    <div class="privhead">
      <div><p class="eyebrow">Extra verborgen</p><h1 class="title">Foto's</h1></div>
      <button class="ghost lockbtn" data-act="v-back">‹ Terug</button>
    </div>
    <p class="lead">Versleuteld op deze telefoon. ${items.length} ${items.length === 1 ? 'foto' : "foto's"}.</p>
    <button class="newbtn" data-act="v-add"><span class="plus">+</span><span><b>Foto's toevoegen</b><small>Uit je fotobibliotheek, camera of Bestanden</small></span></button>
    <div id="vprog" class="hint" style="text-align:center;min-height:18px;margin:10px 0 0"></div>
    ${items.length ? `<div class="vgrid">${items.map(it => `<button class="vthumb" data-act="v-open" data-id="${it.id}" aria-label="Foto bekijken"><img alt="" data-id="${it.id}"></button>`).join('')}</div>`
      : '<div class="empty-note" style="margin-top:14px">Nog geen foto\'s.</div>'}
    <section class="mcard" style="margin-top:20px">
      <h3>Goed om te weten</h3>
      <p>Een foto die je hier toevoegt, blijft ook in je gewone fotobibliotheek staan. Wil je hem daar weg, verwijder hem dan zelf in de Foto's-app (en daarna uit "Recent verwijderd").</p>
      <p>Foto's zitten niet in de gewone back-up. Maak hieronder een aparte foto-back-up, die is ook versleuteld. Terugzetten werkt alleen samen met je gewone back-up en je code.</p>
      <div class="btnrow"><button class="ghost" data-act="v-backup">Foto-back-up maken</button><button class="ghost" data-act="v-restore">Terugzetten</button></div>
    </section>`;
  loadThumbs(gen);
}

async function loadThumbs(gen) {
  for (const it of vault.items || []) {
    if (gen !== vault.gen) return;
    let url = vault.urls.get(it.id);
    if (!url) {
      try { const buf = await vDec(it.tiv, it.tct); url = URL.createObjectURL(new Blob([buf], { type: 'image/jpeg' })); }
      catch (e) { url = ''; }
      if (gen !== vault.gen) { if (url) URL.revokeObjectURL(url); return; }
      vault.urls.set(it.id, url);
    }
    const img = view.querySelector(`img[data-id="${it.id}"]`);
    if (img) { if (url) img.src = url; else img.closest('.vthumb').classList.add('broken'); }
  }
}

/* --- foto's toevoegen --- */
const vInput = document.createElement('input');
vInput.type = 'file'; vInput.accept = 'image/*'; vInput.multiple = true; vInput.hidden = true;
document.body.appendChild(vInput);
vInput.addEventListener('cancel', () => { priv.picking = 0; });
vInput.addEventListener('change', async () => {
  const files = [...vInput.files]; vInput.value = '';
  priv.picking = 0; priv.lastTouch = Date.now();
  if (!files.length) return;
  if (!priv.data) { toast('Vergrendeld. Probeer het opnieuw.'); return; }
  const gen = vault.gen;
  priv.busyVault = true;
  let ok = 0, fail = 0;
  for (let i = 0; i < files.length; i++) {
    if (gen !== vault.gen || !priv.data) break;
    const prog = $('#vprog'); if (prog) prog.textContent = `Foto ${i + 1} van ${files.length} versleutelen…`;
    try {
      const img = await loadImg(files[i]);
      const full = await toJpeg(img, 2048, false, 0.85);
      const thumb = await toJpeg(img, 360, true, 0.72);
      const f = await vEnc(await full.arrayBuffer());
      const t = await vEnc(await thumb.arrayBuffer());
      const item = { id: uid(), created: new Date().toISOString(), iv: f.iv, ct: f.ct, tiv: t.iv, tct: t.ct };
      await vdbWrite(s => s.put(item));
      if (vault.items) vault.items.unshift(item);
      ok++;
    } catch (e) { fail++; }
  }
  priv.busyVault = false; priv.lastTouch = Date.now();
  if (gen !== vault.gen || !priv.data) return;
  toast(fail ? `${ok} toegevoegd, ${fail} mislukt` : `${ok} ${ok === 1 ? 'foto' : "foto's"} toegevoegd 🔒`);
  if (tab === 'priv' && priv.view === 'photos') renderVault();
});

/* --- bekijken --- */
function closeViewer() {
  const v = document.getElementById('viewer'); if (v) v.remove();
  if (vault.viewUrl) URL.revokeObjectURL(vault.viewUrl);
  vault.viewUrl = null; vault.viewing = null;
}
async function openViewer(id) {
  const items = vault.items || []; const idx = items.findIndex(x => x.id === id);
  if (idx < 0) return;
  const it = items[idx];
  const gen = vault.gen;
  let v = document.getElementById('viewer');
  if (!v) { v = document.createElement('div'); v.id = 'viewer'; v.className = 'viewer'; document.body.appendChild(v); }
  v.innerHTML = `
    <div class="vbar"><button class="vbtn" data-act="v-close" aria-label="Sluiten">✕</button><span>${idx + 1} / ${items.length}</span><span style="width:44px"></span></div>
    <div class="vimg"><img alt="" src="${vault.urls.get(id) || ''}"></div>
    <button class="vnav prev" data-act="v-prev" aria-label="Vorige" ${idx === 0 ? 'hidden' : ''}>‹</button>
    <button class="vnav next" data-act="v-next" aria-label="Volgende" ${idx === items.length - 1 ? 'hidden' : ''}>›</button>
    <div class="vfoot"><button class="ghost" data-act="v-share">Bewaar of deel</button><button class="ghost danger" data-act="v-del">Wis</button></div>`;
  vault.viewing = id;
  try {
    const buf = await vDec(it.iv, it.ct);
    if (gen !== vault.gen || vault.viewing !== id) return;
    if (vault.viewUrl) URL.revokeObjectURL(vault.viewUrl);
    vault.viewUrl = URL.createObjectURL(new Blob([buf], { type: 'image/jpeg' }));
    const img = v.querySelector('.vimg img'); if (img) img.src = vault.viewUrl;
  } catch (e) { toast('Deze foto kan niet worden geopend'); }
}
function viewStep(d) {
  const items = vault.items || []; const i = items.findIndex(x => x.id === vault.viewing);
  const n = items[i + d]; if (n) openViewer(n.id);
}
/* vegen in de fotoweergave */
let vsx = null;
document.addEventListener('pointerdown', e => { if (e.target.closest('.vimg')) vsx = e.clientX; }, true);
document.addEventListener('pointerup', e => { if (vsx != null && e.target.closest('.viewer')) { const dx = e.clientX - vsx; if (Math.abs(dx) > 50) viewStep(dx < 0 ? 1 : -1); } vsx = null; }, true);

/* --- back-up van foto's --- */
async function vaultBackup() {
  const all = await vdbAll();
  if (!all.length) { toast("Nog geen foto's"); return; }
  const out = all.map(it => ({ id: it.id, created: it.created, iv: toB64(it.iv), ct: toB64(it.ct), tiv: toB64(it.tiv), tct: toB64(it.tct) }));
  await shareOrDownload(`logboek-m-${dayKey(new Date())}.json`, JSON.stringify({ app: 'logboek-m', v: 1, items: out }), 'application/json');
}
const vRestoreInput = document.createElement('input');
vRestoreInput.type = 'file'; vRestoreInput.accept = 'application/json,.json'; vRestoreInput.hidden = true;
document.body.appendChild(vRestoreInput);
vRestoreInput.addEventListener('cancel', () => { priv.picking = 0; });
vRestoreInput.addEventListener('change', () => {
  const f = vRestoreInput.files[0]; vRestoreInput.value = ''; priv.picking = 0; priv.lastTouch = Date.now();
  if (!f || !priv.data) return;
  const r = new FileReader();
  r.onload = async () => {
    let d; try { d = JSON.parse(r.result); } catch (e) { toast('Dit bestand kan ik niet lezen'); return; }
    if (!d || d.app !== 'logboek-m' || !Array.isArray(d.items)) { toast('Dit is geen foto-back-up'); return; }
    const have = new Set((await vdbAll()).map(x => x.id));
    const add = d.items.filter(x => x && x.id && !have.has(x.id));
    await vdbWrite(s => add.forEach(x => s.put({ id: x.id, created: x.created, iv: fromB64(x.iv), ct: fromB64(x.ct).buffer, tiv: fromB64(x.tiv), tct: fromB64(x.tct).buffer })));
    vault.items = null;
    toast(add.length ? `${add.length} foto's teruggezet` : 'Alles stond er al in');
    if (tab === 'priv' && priv.view === 'photos') renderVault();
  };
  r.readAsText(f);
});

/* --- klikken --- */
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act^="v-"]');
  if (!b) return;
  switch (b.dataset.act) {
    case 'v-back': priv.view = 'log'; closeViewer(); renderPriv(); view.scrollTop = 0; break;
    case 'v-add': priv.picking = Date.now(); vInput.click(); break;
    case 'v-open': openViewer(b.dataset.id); break;
    case 'v-close': closeViewer(); break;
    case 'v-prev': viewStep(-1); break;
    case 'v-next': viewStep(1); break;
    case 'v-share': {
      if (!vault.viewUrl) break;
      const blob = await (await fetch(vault.viewUrl)).blob();
      priv.picking = Date.now();
      await shareOrDownload(`foto-${dayKey(new Date())}.jpg`, blob, 'image/jpeg');
      priv.picking = 0; priv.lastTouch = Date.now();
      break;
    }
    case 'v-del': {
      if (!confirm('Deze foto wissen?')) break;
      const id = vault.viewing;
      const items = vault.items || []; const i = items.findIndex(x => x.id === id);
      await vdbWrite(s => s.delete(id));
      const u = vault.urls.get(id); if (u) URL.revokeObjectURL(u); vault.urls.delete(id);
      items.splice(i, 1);
      const nxt = items[i] || items[i - 1];
      if (nxt) openViewer(nxt.id); else closeViewer();
      renderVault(); toast('Gewist'); break;
    }
    case 'v-backup': priv.picking = Date.now(); try { await vaultBackup(); } finally { priv.picking = 0; priv.lastTouch = Date.now(); } break;
    case 'v-restore': priv.picking = Date.now(); vRestoreInput.click(); break;
  }
});
