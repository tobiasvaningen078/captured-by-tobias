'use strict';
/* Afgespeeld: een eigen "jaaroverzicht" van je Spotify-luistergeschiedenis.
   Alles gebeurt in de browser. Je bestanden gaan nergens naartoe. */

// ---------- hulpjes ----------
const $ = (s, el = document) => el.querySelector(s);
const nf = new Intl.NumberFormat('nl-NL');
const fmt = n => nf.format(Math.round(n));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAGEN = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
const fmtDate = t => new Date(t).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });
const fmtMonth = t => new Date(t).toLocaleDateString('nl-NL', { month: 'long', year: 'numeric' });
const fmtTime = t => new Date(t).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
const MIN = 60000;
const PLAY_MS = 30000; // net als Spotify: pas na 30 seconden telt het als luisterbeurt
const keyOf = (...p) => p.join('\u0001');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- opslag op dit apparaat (IndexedDB) ----------
const idb = {
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('afgespeeld', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  },
  async get(k) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const q = db.transaction('kv').objectStore('kv').get(k);
      q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
    });
  },
  async set(k, v) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const tx = db.transaction('kv', 'readwrite');
      v === undefined ? tx.objectStore('kv').delete(k) : tx.objectStore('kv').put(v, k);
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
    });
  }
};

// ---------- zip uitpakken (zonder extra bibliotheek) ----------
async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function unzipJson(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let e = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  }
  if (e < 0) throw new Error('Dit zip-bestand kon niet gelezen worden.');
  let count = dv.getUint16(e + 10, true), cd = dv.getUint32(e + 16, true);
  if ((cd === 0xffffffff || count === 0xffff) && e >= 20 && dv.getUint32(e - 20, true) === 0x07064b50) {
    const z = Number(dv.getBigUint64(e - 12, true));
    count = Number(dv.getBigUint64(z + 32, true));
    cd = Number(dv.getBigUint64(z + 48, true));
  }
  const dec = new TextDecoder(), out = [];
  let p = cd;
  for (let k = 0; k < count; k++) {
    if (p + 46 > buf.length || dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    let csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    let lho = dv.getUint32(p + 42, true);
    const name = dec.decode(buf.subarray(p + 46, p + 46 + nlen));
    // zip64: grote bestanden
    let x = p + 46 + nlen; const xend = x + xlen;
    while (x + 4 <= xend) {
      const id = dv.getUint16(x, true), sz = dv.getUint16(x + 2, true);
      if (id === 1) {
        let q = x + 4;
        if (usize === 0xffffffff) { usize = Number(dv.getBigUint64(q, true)); q += 8; }
        if (csize === 0xffffffff) { csize = Number(dv.getBigUint64(q, true)); q += 8; }
        if (lho === 0xffffffff) { lho = Number(dv.getBigUint64(q, true)); }
      }
      x += 4 + sz;
    }
    p += 46 + nlen + xlen + clen;
    const base = name.split('/').pop();
    if (!/\.json$/i.test(base) || base.startsWith('.') || name.includes('__MACOSX')) continue;
    if (!/stream/i.test(base)) continue;
    const ln = dv.getUint16(lho + 26, true), lx = dv.getUint16(lho + 28, true);
    const start = lho + 30 + ln + lx;
    const data = buf.subarray(start, start + csize);
    let bytes;
    if (method === 0) bytes = data;
    else if (method === 8) bytes = await inflate(data);
    else continue;
    out.push({ name, text: dec.decode(bytes) });
  }
  return out;
}

// ---------- apparaat herkennen ----------
function platformName(s) {
  s = String(s || '').toLowerCase();
  if (!s) return 'Onbekend';
  if (/web_player|web player|webplayer/.test(s)) return 'Webspeler';
  if (/partner|cast|sonos|_tv|tv |smart ?tv|speaker|alexa|amazon|echo|bose/.test(s)) return 'Speaker of tv';
  if (/playstation|ps4|ps5|xbox/.test(s)) return 'Spelcomputer';
  if (/ios|iphone|ipad|ipod/.test(s)) return 'iPhone of iPad';
  if (/android/.test(s)) return 'Android';
  if (/windows/.test(s)) return 'Windows';
  if (/os x|macos|mac os|osx/.test(s)) return 'Mac';
  if (/linux|chrome/.test(s)) return 'Chromebook of Linux';
  return 'Overig';
}
const LANDEN = new Intl.DisplayNames(['nl'], { type: 'region' });
const landNaam = c => { try { return LANDEN.of(c) || c; } catch { return c; } };

// ---------- bestanden omzetten naar één compacte lijst ----------
function buildData(arrays) {
  const tracks = [], tIdx = new Map();
  const plats = [], pIdx = new Map(), ctrys = [], cIdx = new Map();
  const intern = (list, map, v) => { let i = map.get(v); if (i === undefined) { i = list.length; list.push(v); map.set(v, i); } return i; };
  const trackId = (kind, name, artist, album) => {
    const k = keyOf(kind, artist, name);
    let i = tIdx.get(k);
    if (i === undefined) { i = tracks.length; tracks.push([name, artist, album || '', kind]); tIdx.set(k, i); }
    return i;
  };
  const ext = [], basic = [];
  for (const arr of arrays) {
    const first = arr.find(r => r && typeof r === 'object');
    if (!first) continue;
    if ('ts' in first && 'ms_played' in first) {
      for (const r of arr) {
        if (!r) continue;
        const t = Date.parse(r.ts); const ms = +r.ms_played || 0;
        if (!isFinite(t) || ms <= 0) continue;
        let id;
        if (r.master_metadata_track_name) id = trackId(0, r.master_metadata_track_name, r.master_metadata_album_artist_name || 'Onbekende artiest', r.master_metadata_album_album_name);
        else if (r.episode_name || r.episode_show_name) id = trackId(1, r.episode_name || 'Aflevering', r.episode_show_name || 'Podcast', '');
        else if (r.audiobook_title) id = trackId(2, r.audiobook_chapter_title || r.audiobook_title, r.audiobook_title, '');
        else continue;
        const skipped = r.skipped === true || r.reason_end === 'fwdbtn';
        const f = (skipped ? 1 : 0) | (r.shuffle ? 2 : 0) | 4 | (r.offline ? 8 : 0);
        ext.push([t, ms, id, f, intern(plats, pIdx, platformName(r.platform)), intern(ctrys, cIdx, r.conn_country || 'ZZ')]);
      }
    } else if ('endTime' in first && 'msPlayed' in first) {
      for (const r of arr) {
        if (!r || !r.endTime) continue;
        const t = Date.parse(String(r.endTime).replace(' ', 'T') + (String(r.endTime).length <= 16 ? ':00Z' : 'Z'));
        const ms = +r.msPlayed || 0;
        if (!isFinite(t) || ms <= 0) continue;
        let id;
        if (r.trackName) id = trackId(0, r.trackName, r.artistName || 'Onbekende artiest', '');
        else if (r.episodeName || r.podcastName) id = trackId(1, r.episodeName || 'Aflevering', r.podcastName || 'Podcast', '');
        else continue;
        basic.push([t, ms, id, 0, intern(plats, pIdx, 'Onbekend'), intern(ctrys, cIdx, 'ZZ')]);
      }
    }
  }
  // De uitgebreide geschiedenis is het volledigst. De gewone gaat alleen mee voor wat erna komt.
  let rows = ext;
  if (basic.length) {
    const lastExt = ext.reduce((m, r) => Math.max(m, r[0]), 0);
    rows = ext.concat(basic.filter(r => r[0] > lastExt + MIN));
  }
  if (!rows.length) return null;
  rows.sort((a, b) => a[0] - b[0]);
  const seen = new Set(), keep = [];
  for (const r of rows) { const k = r[0] + '|' + r[1] + '|' + r[2]; if (!seen.has(k)) { seen.add(k); keep.push(r); } }
  const n = keep.length;
  const D = {
    t: new Float64Array(n), ms: new Uint32Array(n), id: new Uint32Array(n), f: new Uint8Array(n),
    p: new Uint16Array(n), c: new Uint16Array(n), tracks, plats, ctrys, hasExt: ext.length > 0, demo: false
  };
  keep.forEach((r, i) => { D.t[i] = r[0]; D.ms[i] = r[1]; D.id[i] = r[2]; D.f[i] = r[3]; D.p[i] = r[4]; D.c[i] = r[5]; });
  return D;
}

async function importFiles(files) {
  const texts = [];
  for (const f of files) {
    if (/\.zip$/i.test(f.name) || /zip/.test(f.type)) texts.push(...await unzipJson(f));
    else if (/\.json$/i.test(f.name) || f.type === 'application/json') texts.push({ name: f.name, text: await f.text() });
  }
  const arrays = [];
  for (const it of texts) {
    try { const a = JSON.parse(it.text); if (Array.isArray(a) && a.length) arrays.push(a); } catch { /* geen luistergeschiedenis */ }
  }
  return buildData(arrays);
}

// ---------- voorbeelddata (verzonnen artiesten) ----------
function demoData() {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const pick = a => a[Math.floor(rnd() * a.length)];
  const artists = [
    ['De Nachtvlinders', ['Polderlicht', 'Laatste trein', 'Zilver in het water', 'Avondrood', 'Tegenwind']],
    ['Mira Valk', ['Glas', 'Ademhalen', 'Ver weg dichtbij', 'Oktober', 'Koortsdroom']],
    ['Sunny Harbour', ['Golden Hour Drive', 'Salt & Sugar', 'Paper Planes', 'Neon Coast']],
    ['Kade 9', ['Dijk op', 'Rotterdam bij nacht', 'Haven', 'Beton en bloemen']],
    ['Luna Ferreira', ['Corazón de vidrio', 'Mar adentro', 'Bailar sola', 'Lento']],
    ['The Quiet Static', ['Low Tide', 'Signals', 'Static Hearts', 'Overgrown']],
    ['Bram Hoekstra', ['Strijen in de mist', 'Wolken boven het land', 'Thuis']],
    ['Velvet Arcade', ['Arcade Love', 'Pixel Moon', 'Replay', 'Insert Coin']],
    ['Noor & de Echo', ['Spiegelzaal', 'Echo', 'Klein geluk', 'Morgen weer']],
    ['Atlas Unit', ['Gravity', 'Northbound', 'Monolith', 'Afterglow']],
    ['Fenna Brouwer', ['Kerstlichtjes', 'Sneeuw op de Maas', 'Winterhart']],
    ['Lowland Echoes', ['Wide Open', 'Flatland', 'Riverbend']],
    ['Juno Park', ['Satellite', 'Daydream', 'Cherry Soda', 'Rewind']],
    ['Orkest Oostwaarts', ['Ouverture', 'Wals voor W.', 'Finale']]
  ];
  const D = { tracks: [], plats: ['iPhone of iPad', 'Chromebook of Linux', 'Webspeler', 'Speaker of tv'], ctrys: ['NL', 'BE', 'ES', 'DE'] };
  const songs = [];
  artists.forEach(([a, list], ai) => list.forEach(s => { songs.push({ id: D.tracks.length, ai }); D.tracks.push([s, a, s + ' (album)', 0]); }));
  const pods = ['De Zorgpodcast', 'Avondpraat', 'Zo Simpel Is Het'].map(p => { const id = D.tracks.length; D.tracks.push(['Aflevering', p, '', 1]); return id; });
  const rows = [];
  const start = Date.UTC(2017, 2, 14), end = Date.UTC(2026, 10, 30);
  for (let day = start; day < end; day += 86400000) {
    const yr = new Date(day).getUTCFullYear() - 2017;
    if (rnd() < 0.12) continue;
    // smaak verschuift per jaar
    const w = artists.map((_, ai) => Math.pow(0.55, Math.abs(((ai + yr * 1.5) % artists.length) - 1.5)) + (ai === 0 ? 0.6 : 0) + (ai === 1 && yr > 4 ? 0.8 : 0) + 0.03);
    const tot = w.reduce((s, v) => s + v, 0);
    const sessions = 1 + Math.floor(rnd() * 3);
    for (let s = 0; s < sessions; s++) {
      let t = day + (6 + Math.floor(rnd() * 17)) * 3600000 + Math.floor(rnd() * 3600000);
      const len = 3 + Math.floor(rnd() * 14);
      if (rnd() < 0.08) { rows.push([t, 600000 + Math.floor(rnd() * 2400000), pick(pods), 4, 0, 0]); continue; }
      for (let k = 0; k < len; k++) {
        let r = rnd() * tot, ai = 0; while (r > w[ai]) { r -= w[ai]; ai++; }
        const opts = songs.filter(x => x.ai === ai);
        const song = opts[Math.floor(Math.pow(rnd(), 1.8) * opts.length)];
        const skip = rnd() < 0.14;
        const ms = skip ? 3000 + Math.floor(rnd() * 25000) : 150000 + Math.floor(rnd() * 90000);
        t += ms;
        const plat = rnd() < 0.7 ? 0 : rnd() < 0.6 ? 1 : rnd() < 0.5 ? 2 : 3;
        const c = (new Date(t).getUTCMonth() === 7 && rnd() < 0.5) ? 2 : rnd() < 0.03 ? 1 : 0;
        rows.push([t, ms, song.id, (skip ? 1 : 0) | (rnd() < 0.4 ? 2 : 0) | 4, plat, c]);
      }
    }
  }
  rows.sort((a, b) => a[0] - b[0]);
  const n = rows.length;
  Object.assign(D, { t: new Float64Array(n), ms: new Uint32Array(n), id: new Uint32Array(n), f: new Uint8Array(n), p: new Uint16Array(n), c: new Uint16Array(n), hasExt: true, demo: true });
  rows.forEach((r, i) => { D.t[i] = r[0]; D.ms[i] = r[1]; D.id[i] = r[2]; D.f[i] = r[3]; D.p[i] = r[4]; D.c[i] = r[5]; });
  return D;
}

// ---------- statistieken ----------
let DATA = null, FIRST_SEEN = null;
function firstSeenArtists() {
  if (FIRST_SEEN) return FIRST_SEEN;
  FIRST_SEEN = new Map();
  const { t, ms, id, tracks } = DATA;
  for (let i = 0; i < t.length; i++) {
    const tr = tracks[id[i]];
    if (tr[3] === 0 && ms[i] >= PLAY_MS && !FIRST_SEEN.has(tr[1])) FIRST_SEEN.set(tr[1], t[i]);
  }
  return FIRST_SEEN;
}
function years() {
  const ys = new Set();
  for (let i = 0; i < DATA.t.length; i++) ys.add(new Date(DATA.t[i]).getFullYear());
  return [...ys].sort((a, b) => a - b);
}
const bump = (m, k, ms, play) => { let o = m.get(k); if (!o) { o = { k, ms: 0, plays: 0 }; m.set(k, o); } o.ms += ms; if (play) o.plays++; return o; };
const topN = (m, n, by = 'ms') => [...m.values()].sort((a, b) => b[by] - a[by] || b.ms - a.ms).slice(0, n);

function stats(year) {
  const { t, ms, id, f, p, c, tracks } = DATA;
  const from = year ? new Date(year, 0, 1).getTime() : -Infinity;
  const to = year ? new Date(year + 1, 0, 1).getTime() : Infinity;
  const S = {
    year, totalMs: 0, musicMs: 0, podMs: 0, streams: 0, first: null, firstT: null, lastT: null,
    tracks: new Map(), artists: new Map(), albums: new Map(), shows: new Map(), years: new Map(),
    hours: new Array(24).fill(0), wd: new Array(7).fill(0), days: new Map(), dayTrack: new Map(),
    extN: 0, skips: 0, shuffles: 0, offline: 0, skipTrack: new Map(), plats: new Map(), ctrys: new Map()
  };
  for (let i = 0; i < t.length; i++) {
    const ti = t[i];
    if (ti < from || ti >= to) continue;
    const m = ms[i], tr = tracks[id[i]], kind = tr[3], play = m >= PLAY_MS;
    const d = new Date(ti);
    if (S.firstT === null) S.firstT = ti;
    S.lastT = ti;
    S.totalMs += m;
    S.hours[d.getHours()] += m; S.wd[d.getDay()] += m;
    const dk = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
    S.days.set(dk, (S.days.get(dk) || 0) + m);
    const y = d.getFullYear();
    let Y = S.years.get(y); if (!Y) { Y = { ms: 0, artists: new Map(), tracks: new Map() }; S.years.set(y, Y); }
    Y.ms += m;
    if (f[i] & 4) {
      S.extN++;
      if (f[i] & 1) { S.skips++; if (kind === 0) bump(S.skipTrack, id[i], m, true); }
      if (f[i] & 2) S.shuffles++;
      if (f[i] & 8) S.offline++;
      bump(S.plats, DATA.plats[p[i]], m, false);
      if (DATA.ctrys[c[i]] !== 'ZZ') bump(S.ctrys, DATA.ctrys[c[i]], m, false);
    }
    if (kind === 0) {
      S.musicMs += m;
      if (play) {
        S.streams++;
        if (!S.first) S.first = { t: ti, id: id[i] };
        const dt = dk * 1000000 + id[i];
        S.dayTrack.set(dt, (S.dayTrack.get(dt) || 0) + 1);
      }
      bump(S.tracks, id[i], m, play);
      const a = bump(S.artists, tr[1], m, play);
      (a.songs || (a.songs = new Set())).add(id[i]);
      if (tr[2]) bump(S.albums, keyOf(tr[1], tr[2]), m, play);
      bump(Y.artists, tr[1], m, play);
      bump(Y.tracks, id[i], m, play);
    } else {
      S.podMs += m;
      bump(S.shows, tr[1], m, play);
    }
  }
  if (S.firstT === null) return null;
  // afgeleide waarden
  S.topArtists = topN(S.artists, 50);
  S.topTracks = topN(S.tracks, 50, 'plays');
  S.topAlbums = topN(S.albums, 50);
  S.topShows = topN(S.shows, 50);
  let bigDay = null;
  for (const [k, v] of S.days) if (!bigDay || v > bigDay.ms) bigDay = { k, ms: v };
  S.bigDay = bigDay;
  S.bigDayT = new Date(Math.floor(bigDay.k / 10000), Math.floor(bigDay.k / 100) % 100 - 1, bigDay.k % 100).getTime();
  let rep = null;
  for (const [k, v] of S.dayTrack) if (Math.floor(k / 1000000) === bigDay.k && (!rep || v > rep.n)) rep = { id: k % 1000000, n: v };
  S.bigDayRepeat = rep;
  let obs = null;
  for (const [k, v] of S.dayTrack) if (!obs || v > obs.n) obs = { k: Math.floor(k / 1000000), id: k % 1000000, n: v };
  if (obs) obs.t = new Date(Math.floor(obs.k / 10000), Math.floor(obs.k / 100) % 100 - 1, obs.k % 100).getTime();
  S.obsession = obs;
  // langste reeks dagen achter elkaar
  const dayTs = [...S.days.keys()].map(k => Date.UTC(Math.floor(k / 10000), Math.floor(k / 100) % 100 - 1, k % 100)).sort((a, b) => a - b);
  let best = 1, run = 1, bestEnd = dayTs[0];
  for (let i = 1; i < dayTs.length; i++) {
    run = (dayTs[i] - dayTs[i - 1] === 86400000) ? run + 1 : 1;
    if (run > best) { best = run; bestEnd = dayTs[i]; }
  }
  S.streak = best; S.streakEnd = bestEnd; S.activeDays = dayTs.length;
  S.peakHour = S.hours.indexOf(Math.max(...S.hours));
  S.peakDay = S.wd.indexOf(Math.max(...S.wd));
  // ontdekkingen
  const fs = firstSeenArtists();
  S.newArtists = 0;
  for (const a of S.artists.keys()) { const ft = fs.get(a); if (ft !== undefined && ft >= from && ft < to) S.newArtists++; }
  S.uniqueArtists = [...S.artists.values()].filter(a => a.plays > 0).length;
  S.uniqueTracks = [...S.tracks.values()].filter(a => a.plays > 0).length;
  // trouwste artiest: in de meeste jaren in de top 10
  if (!year && S.years.size >= 3) {
    const cnt = new Map();
    for (const Y of S.years.values()) for (const a of topN(Y.artists, 10)) cnt.set(a.k, (cnt.get(a.k) || 0) + 1);
    let lo = null; for (const [k, n] of cnt) if (!lo || n > lo.n || (n === lo.n && S.artists.get(k).ms > S.artists.get(lo.k).ms)) lo = { k, n };
    S.loyal = lo;
  }
  S.mostSkipped = topN(S.skipTrack, 1, 'plays')[0] || null;
  S.topPlat = topN(S.plats, 1)[0] || null;
  return S;
}

// ---------- het verhaal (slides) ----------
const trName = i => DATA.tracks[i][0];
const trArtist = i => DATA.tracks[i][1];
const mins = ms => Math.round(ms / MIN);

function personality(h) {
  if (h >= 5 && h < 12) return ['Ochtendmens', 'Jij begint de dag met muziek. Koffie en een goed nummer.'];
  if (h >= 12 && h < 18) return ['Middagluisteraar', 'Muziek is jouw brandstof voor de middag.'];
  if (h >= 18 && h < 23) return ['Avondmens', 'Als de dag erop zit, gaat het volume omhoog.'];
  return ['Nachtbraker', 'Als de rest slaapt, druk jij nog op afspelen.'];
}

function buildSlides(S) {
  const all = !S.year;
  const per = all ? 'sinds ' + new Date(S.firstT).getFullYear() : 'in ' + S.year;
  const slides = [];
  const add = (theme, html, dur = 7500) => slides.push({ theme, html, dur });

  add('t1', `
    <p class="kick rise" style="--i:0">Afgespeeld</p>
    <h1 class="mega rise" style="--i:1">${all ? 'Al jouw muziek.<br>Sinds dag één.' : `Jouw ${S.year}<br>in muziek.`}</h1>
    <p class="lead rise" style="--i:2">${all ? `Van ${esc(fmtMonth(S.firstT))} tot ${esc(fmtMonth(S.lastT))}.` : 'Eens kijken wat er dit jaar voorbijkwam.'}</p>
    <p class="hint rise" style="--i:3">Tik rechts voor verder, links voor terug. Houd vast om te pauzeren.</p>`, 6000);

  const days = S.totalMs / 86400000;
  const perDay = S.totalMs / MIN / Math.max(1, Math.round((S.lastT - S.firstT) / 86400000) + 1);
  add('t2', `
    <p class="kick rise" style="--i:0">Je luisterde ${esc(per)}</p>
    <p class="huge rise" style="--i:1"><span data-count="${mins(S.totalMs)}">0</span></p>
    <p class="big rise" style="--i:2">minuten</p>
    <p class="lead rise" style="--i:3">Dat is ${fmt(Math.floor(days))} ${Math.floor(days) === 1 ? 'dag' : 'dagen'} en ${fmt((days % 1) * 24)} uur aan één stuk. Gemiddeld ${fmt(perDay)} minuten per dag.</p>
    <p class="small rise" style="--i:4">${fmt(S.streams)} keer een nummer afgespeeld (langer dan 30 seconden).</p>`);

  if (S.first) add('t3', `
    <p class="kick rise" style="--i:0">${all ? 'Waar het allemaal begon' : `Je eerste nummer van ${S.year}`}</p>
    <div class="disc rise" style="--i:1"><span></span></div>
    <h2 class="title rise" style="--i:2">${esc(trName(S.first.id))}</h2>
    <p class="big2 rise" style="--i:3">${esc(trArtist(S.first.id))}</p>
    <p class="lead rise" style="--i:4">${esc(DAGEN[new Date(S.first.t).getDay()])} ${esc(fmtDate(S.first.t))}, om ${esc(fmtTime(S.first.t))}.</p>`);

  const A = S.topArtists[0];
  if (A) {
    const ft = firstSeenArtists().get(A.k);
    add('t4', `
      <p class="kick rise" style="--i:0">Jouw nummer 1 artiest ${esc(per)}</p>
      <h1 class="mega fit rise" style="--i:1">${esc(A.k)}</h1>
      <p class="lead rise" style="--i:2"><b data-count="${mins(A.ms)}">0</b> minuten. ${fmt(A.plays)} keer afgespeeld, ${fmt(A.songs.size)} verschillende nummers.</p>
      ${ft ? `<p class="small rise" style="--i:3">Voor het eerst gehoord op ${esc(fmtDate(ft))}.</p>` : ''}`);
    add('t5', `
      <p class="kick rise" style="--i:0">Jouw top 5 artiesten</p>
      <ol class="rank">${S.topArtists.slice(0, 5).map((a, i) => `
        <li class="rise" style="--i:${i + 1}"><span class="n">${i + 1}</span><span class="nm"><b>${esc(a.k)}</b><small>${fmt(mins(a.ms))} minuten</small></span></li>`).join('')}
      </ol>`);
  }

  const T = S.topTracks[0];
  if (T && T.plays) {
    add('t6', `
      <p class="kick rise" style="--i:0">Jouw nummer 1 nummer ${esc(per)}</p>
      <div class="disc rise" style="--i:1"><span></span></div>
      <h1 class="mega fit rise" style="--i:2">${esc(trName(T.k))}</h1>
      <p class="big2 rise" style="--i:3">${esc(trArtist(T.k))}</p>
      <p class="lead rise" style="--i:4"><b data-count="${T.plays}">0</b> keer afgespeeld. Samen ${fmt(mins(T.ms))} minuten.</p>`);
    add('t3', `
      <p class="kick rise" style="--i:0">Jouw top 5 nummers</p>
      <ol class="rank">${S.topTracks.slice(0, 5).map((x, i) => `
        <li class="rise" style="--i:${i + 1}"><span class="n">${i + 1}</span><span class="nm"><b>${esc(trName(x.k))}</b><small>${esc(trArtist(x.k))} · ${fmt(x.plays)}×</small></span></li>`).join('')}
      </ol>`);
  }

  const AL = S.topAlbums[0];
  if (AL) {
    const [art, alb] = AL.k.split('\u0001');
    add('t2', `
      <p class="kick rise" style="--i:0">Het album dat je grijsdraaide</p>
      <div class="sleeve rise" style="--i:1"><span>${esc(alb.slice(0, 1))}</span></div>
      <h2 class="title rise" style="--i:2">${esc(alb)}</h2>
      <p class="big2 rise" style="--i:3">${esc(art)}</p>
      <p class="lead rise" style="--i:4">${fmt(mins(AL.ms))} minuten, ${fmt(AL.plays)} nummers afgespeeld.</p>`);
  }

  if (all && S.years.size >= 2) {
    const ys = [...S.years.entries()].sort((a, b) => a[0] - b[0]);
    const max = Math.max(...ys.map(([, Y]) => Y.ms));
    const bestY = ys.reduce((b, y) => (y[1].ms > b[1].ms ? y : b));
    add('t5', `
      <p class="kick rise" style="--i:0">Jaar na jaar</p>
      <h2 class="title rise" style="--i:1">${bestY[0]} was jouw muziekjaar.</h2>
      <div class="years rise" style="--i:2">${ys.map(([y, Y], i) => {
        const ta = topN(Y.artists, 1)[0];
        return `<div class="yr"><span class="yl">${y}</span><span class="yb"><i style="--w:${(Y.ms / max * 100).toFixed(1)}%;--d:${i * 90}ms"></i></span><span class="ya">${esc(ta ? ta.k : '')}</span></div>`;
      }).join('')}</div>
      <p class="small rise" style="--i:3">Balk = minuten per jaar, met je topartiest van dat jaar.</p>`, 9000);
  }

  const [pn, pt] = personality(S.peakHour);
  const hmax = Math.max(...S.hours);
  add('t4', `
    <p class="kick rise" style="--i:0">Jouw luisterklok</p>
    <h1 class="mega fit rise" style="--i:1">${pn}</h1>
    <p class="lead rise" style="--i:2">${pt} Je luistert het meest rond ${S.peakHour}:00 uur, en op ${DAGEN[S.peakDay]}.</p>
    <div class="clock rise" style="--i:3">${S.hours.map((h, i) => `<i class="${i === S.peakHour ? 'pk' : ''}" style="--h:${(h / hmax * 100).toFixed(1)}%;--d:${i * 30}ms"></i>`).join('')}</div>
    <div class="clockl rise" style="--i:3"><span>0u</span><span>6u</span><span>12u</span><span>18u</span><span>23u</span></div>`);

  add('t6', `
    <p class="kick rise" style="--i:0">Jouw drukste dag</p>
    <h2 class="title rise" style="--i:1">${esc(DAGEN[new Date(S.bigDayT).getDay()])}<br>${esc(fmtDate(S.bigDayT))}</h2>
    <p class="lead rise" style="--i:2"><b data-count="${mins(S.bigDay.ms)}">0</b> minuten muziek op één dag.${S.bigDayRepeat ? ` Op repeat: <b>${esc(trName(S.bigDayRepeat.id))}</b> (${S.bigDayRepeat.n}×).` : ''}</p>
    <p class="small rise" style="--i:3">Je langste reeks: <b>${fmt(S.streak)} dagen</b> achter elkaar muziek, tot ${esc(fmtDate(S.streakEnd))}. In totaal luisterde je op ${fmt(S.activeDays)} dagen.</p>`);

  if (S.obsession && S.obsession.n >= 5) add('t1', `
    <p class="kick rise" style="--i:0">Even helemaal verslaafd</p>
    <h1 class="mega fit rise" style="--i:1">${esc(trName(S.obsession.id))}</h1>
    <p class="big2 rise" style="--i:2">${esc(trArtist(S.obsession.id))}</p>
    <p class="lead rise" style="--i:3">Op ${esc(fmtDate(S.obsession.t))} draaide je dit nummer <b>${S.obsession.n} keer</b>. Op één dag.</p>`);

  add('t3', `
    <p class="kick rise" style="--i:0">Ontdekken</p>
    <div class="trio">
      <div class="rise" style="--i:1"><b data-count="${S.uniqueArtists}">0</b><span>artiesten</span></div>
      <div class="rise" style="--i:2"><b data-count="${S.uniqueTracks}">0</b><span>verschillende nummers</span></div>
      ${all ? '' : `<div class="rise" style="--i:3"><b data-count="${S.newArtists}">0</b><span>nieuwe artiesten ontdekt in ${S.year}</span></div>`}
    </div>
    ${all && S.loyal ? `<p class="lead rise" style="--i:4">Trouwste artiest: <b>${esc(S.loyal.k)}</b>. ${S.loyal.n} jaar lang in je top 10.</p>` : ''}`);

  if (S.extN > 50) {
    const sk = S.skips / S.extN * 100, sh = S.shuffles / S.extN * 100;
    const ms = S.mostSkipped && S.mostSkipped.plays >= 5 ? S.mostSkipped : null;
    const landen = [...S.ctrys.keys()];
    add('t5', `
      <p class="kick rise" style="--i:0">Jouw gewoontes</p>
      <div class="trio">
        <div class="rise" style="--i:1"><b>${fmt(sh)}%</b><span>op shuffle</span></div>
        <div class="rise" style="--i:2"><b>${fmt(sk)}%</b><span>doorgeskipt</span></div>
      </div>
      ${ms ? `<p class="lead rise" style="--i:3">Meest doorgeskipt: <b>${esc(trName(ms.k))}</b> van ${esc(trArtist(ms.k))} (${fmt(ms.plays)}×). Waarom staat ie er nog in?</p>` : ''}
      ${S.topPlat ? `<p class="small rise" style="--i:4">Meestal geluisterd via: <b>${esc(S.topPlat.k)}</b>.${landen.length > 1 ? ` Je luisterde in ${landen.length} landen: ${esc(landen.slice(0, 6).map(landNaam).join(', '))}.` : ''}</p>` : ''}`);
  }

  const P = S.topShows[0];
  if (P && S.podMs > 30 * MIN) add('t2', `
    <p class="kick rise" style="--i:0">Even geen muziek</p>
    <h2 class="title rise" style="--i:1">Je luisterde ${fmt(mins(S.podMs))} minuten naar podcasts.</h2>
    <p class="lead rise" style="--i:2">Favoriet: <b>${esc(P.k)}</b>, ${fmt(mins(P.ms))} minuten.</p>`);

  slides.push({ theme: 't0', dur: Infinity, summary: true, html: summaryHtml(S, per) });
  return slides;
}

function summaryHtml(S, per) {
  return `
    <div class="card rise" style="--i:0">
      <p class="kick">Afgespeeld · ${esc(S.year || per)}</p>
      <div class="cols">
        <div><h3>Top artiesten</h3><ol>${S.topArtists.slice(0, 5).map(a => `<li>${esc(a.k)}</li>`).join('')}</ol></div>
        <div><h3>Top nummers</h3><ol>${S.topTracks.slice(0, 5).map(x => `<li>${esc(trName(x.k))}</li>`).join('')}</ol></div>
      </div>
      <div class="cols foot">
        <div><h3>Minuten</h3><b>${fmt(mins(S.totalMs))}</b></div>
        <div><h3>Luistertype</h3><b>${personality(S.peakHour)[0]}</b></div>
      </div>
    </div>
    <div class="acts rise" style="--i:1">
      <button class="btn light" data-act="save">Bewaar als afbeelding</button>
      <button class="btn ghost" data-act="again">Opnieuw</button>
      <button class="btn ghost" data-act="close">Klaar</button>
    </div>`;
}

// ---------- deelafbeelding ----------
function drawShare(S) {
  const W = 1080, H = 1920, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#2a1a6e'); grad.addColorStop(0.55, '#15102e'); grad.addColorStop(1, '#3b0f3a');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  g.fillStyle = '#ff5fa2'; g.beginPath(); g.arc(W - 120, 260, 260, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#c8f53b'; g.beginPath(); g.arc(W + 30, H + 30, 160, 0, Math.PI * 2); g.fill();
  const font = (w, s) => `${w} ${s}px "Avenir Next", "Segoe UI", Roboto, system-ui, sans-serif`;
  const fit = (txt, max) => { let s = String(txt); if (g.measureText(s).width <= max) return s; while (s.length > 1 && g.measureText(s + '…').width > max) s = s.slice(0, -1); return s + '…'; };
  g.fillStyle = '#f4efe6';
  g.font = font(700, 40); g.fillText('AFGESPEELD', 90, 140);
  g.font = font(900, 110); g.fillText(S.year ? String(S.year) : 'Alle jaren', 90, 300);
  if (!S.year) { g.font = font(500, 44); g.fillText(`${new Date(S.firstT).getFullYear()} t/m ${new Date(S.lastT).getFullYear()}`, 90, 370); }
  const list = (title, items, y) => {
    g.font = font(700, 40); g.fillStyle = '#c8f53b'; g.fillText(title.toUpperCase(), 90, y);
    items.forEach((it, i) => {
      g.fillStyle = '#ff5fa2'; g.font = font(900, 60); g.fillText(String(i + 1), 90, y + 100 + i * 96);
      g.fillStyle = '#f4efe6'; g.font = font(800, 58); g.fillText(fit(it, W - 260), 170, y + 100 + i * 96);
    });
  };
  list('Top artiesten', S.topArtists.slice(0, 5).map(a => a.k), 520);
  list('Top nummers', S.topTracks.slice(0, 5).map(x => trName(x.k)), 1100);
  g.fillStyle = '#c8f53b'; g.font = font(700, 40); g.fillText('MINUTEN', 90, 1730); g.fillText('LUISTERTYPE', 500, 1730);
  g.fillStyle = '#f4efe6'; g.font = font(900, 66); g.fillText(fmt(mins(S.totalMs)), 90, 1815); g.fillText(fit(personality(S.peakHour)[0], 480), 500, 1815);
  return new Promise(res => cv.toBlob(res, 'image/png'));
}
async function saveImage(S) {
  const blob = await drawShare(S);
  const name = `afgespeeld-${S.year || 'alles'}.png`;
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Afgespeeld' }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// ---------- verhaal-speler ----------
const story = $('#story'), stage = $('#stage'), bars = $('#bars');
let ST = null;

function openStory(year) {
  const S = stats(year);
  if (!S) return;
  const slides = buildSlides(S);
  ST = { S, year, slides, i: 0, el: 0, paused: false, last: performance.now(), raf: 0 };
  bars.innerHTML = slides.map(() => '<span><i></i></span>').join('');
  story.hidden = false;
  document.body.classList.add('noscroll');
  show(0);
  ST.raf = requestAnimationFrame(tick);
}
function closeStory() {
  if (!ST) return;
  cancelAnimationFrame(ST.raf);
  ST = null;
  story.hidden = true;
  document.body.classList.remove('noscroll');
}
function show(i) {
  ST.i = Math.max(0, Math.min(ST.slides.length - 1, i));
  ST.el = 0;
  const sl = ST.slides[ST.i];
  story.className = 'story ' + sl.theme;
  stage.innerHTML = `<div class="slide">${sl.html}<div class="deco"><span></span><span></span></div></div>`;
  [...bars.children].forEach((b, k) => { b.firstChild.style.width = k < ST.i ? '100%' : '0%'; });
  fitText();
  runCounters();
}
function fitText() {
  for (const el of stage.querySelectorAll('.fit')) {
    let size = parseFloat(getComputedStyle(el).fontSize);
    const maxW = el.parentElement.clientWidth;
    let guard = 30;
    while (guard-- && (el.scrollWidth > maxW + 1 || el.offsetHeight > size * 3.4) && size > 24) {
      size *= 0.92; el.style.fontSize = size + 'px';
    }
    if (el.scrollWidth > maxW + 1) el.classList.add('broken');
  }
}
function runCounters() {
  const els = stage.querySelectorAll('[data-count]');
  const t0 = performance.now(), dur = reduceMotion ? 0 : 1600;
  const step = now => {
    const k = dur ? Math.min(1, (now - t0 - 250) / dur) : 1;
    const e = k <= 0 ? 0 : 1 - Math.pow(1 - k, 3);
    els.forEach(el => { el.textContent = fmt(+el.dataset.count * e); });
    if (k < 1 && ST) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function tick(now) {
  if (!ST) return;
  const dt = now - ST.last; ST.last = now;
  const sl = ST.slides[ST.i];
  if (!ST.paused && isFinite(sl.dur)) {
    ST.el += dt;
    if (ST.el >= sl.dur) { if (ST.i < ST.slides.length - 1) show(ST.i + 1); }
  }
  const bar = bars.children[ST.i];
  if (bar) bar.firstChild.style.width = (isFinite(sl.dur) ? Math.min(100, ST.el / sl.dur * 100) : 100) + '%';
  ST.raf = requestAnimationFrame(tick);
}
let pressT = 0, pressX = 0;
stage.addEventListener('pointerdown', e => {
  if (!ST || e.target.closest('button')) return;
  pressT = performance.now(); pressX = e.clientX; ST.paused = true; story.classList.add('held');
});
const release = e => {
  if (!ST || !pressT) return;
  const held = performance.now() - pressT; pressT = 0;
  ST.paused = false; story.classList.remove('held');
  if (e.type === 'pointerup' && held < 300) {
    const r = stage.getBoundingClientRect();
    if (pressX - r.left < r.width / 3) show(ST.i - 1); else if (ST.i < ST.slides.length - 1) show(ST.i + 1);
  }
};
stage.addEventListener('pointerup', release);
stage.addEventListener('pointercancel', release);
stage.addEventListener('pointerleave', release);
stage.addEventListener('contextmenu', e => e.preventDefault());
stage.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]');
  if (!b || !ST) return;
  const act = b.dataset.act;
  if (act === 'close') closeStory();
  else if (act === 'again') show(0);
  else if (act === 'save') { b.disabled = true; b.textContent = 'Even bezig…'; try { await saveImage(ST.S); } finally { b.disabled = false; b.textContent = 'Bewaar als afbeelding'; } }
});
$('#close').addEventListener('click', closeStory);
document.addEventListener('keydown', e => {
  if (!ST) return;
  if (e.key === 'Escape') closeStory();
  else if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); show(ST.i + 1); }
  else if (e.key === 'ArrowLeft') show(ST.i - 1);
});
document.addEventListener('visibilitychange', () => { if (ST) { ST.paused = document.hidden; ST.last = performance.now(); } });
addEventListener('resize', () => { if (ST) fitText(); });

// ---------- startscherm ----------
const home = $('#home');
let listState = { year: 0, tab: 'artists' };

const ICON_UP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M5 20h14"/></svg>';
const ICON_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>';

function uploadControl(label, cls) {
  return `<label class="btn ${cls} upload">${ICON_UP}<span>${label}</span><input type="file" id="file" accept=".zip,.json,application/zip,application/json" multiple></label>`;
}

function howTo(open) {
  return `
  <details class="how" ${open ? 'open' : ''}>
    <summary>Hoe kom ik aan mijn bestanden?</summary>
    <ol>
      <li>Ga in je browser naar <b>spotify.com/account/privacy</b> en log in.</li>
      <li>Scroll naar <b>Je gegevens downloaden</b>. Vink alleen <b>Uitgebreide streaminggeschiedenis</b> (Extended streaming history) aan en vraag de gegevens aan. Bevestig daarna via de mail die Spotify stuurt.</li>
      <li>Spotify mailt je een downloadlink. Dat duurt meestal een paar dagen, maximaal 30 dagen.</li>
      <li>Download het zip-bestand en kies het hier met de knop. Je mag het zip-bestand kiezen of de losse JSON-bestanden.</li>
    </ol>
    <p>Kan het niet wachten? Kies dan <b>Accountgegevens</b>: die komen sneller, maar bevatten alleen het laatste jaar.</p>
  </details>`;
}

function renderHome(msg) {
  if (!DATA) {
    home.innerHTML = `
      <header class="hero">
        <p class="kick">Afgespeeld</p>
        <h1>Al je muziek.<br><em>Sinds dag één.</em></h1>
        <p class="sub">Je eigen jaaroverzicht, maar dan over álle jaren dat je Spotify hebt. Met je topartiesten, je nummer 1, je luisterklok en meer.</p>
        <div class="row">
          ${uploadControl('Kies je Spotify-bestanden', 'primary')}
          <button class="btn ghost" id="demo">Probeer met voorbeelddata</button>
        </div>
        ${msg ? `<p class="msg">${esc(msg)}</p>` : ''}
        <p class="note">Je bestanden blijven op je eigen apparaat. Er wordt niets verstuurd.</p>
      </header>
      ${howTo(true)}`;
    bindHome();
    return;
  }
  const ys = years();
  const firstT = DATA.t[0], lastT = DATA.t[DATA.t.length - 1];
  home.innerHTML = `
    ${DATA.demo ? `<div class="demo">Je bekijkt verzonnen voorbeelddata. ${uploadControl('Laad je eigen bestanden', 'small')}</div>` : ''}
    <header class="hero">
      <p class="kick">Afgespeeld</p>
      <h1>${ys.length > 1 ? `${ys[0]} tot nu.` : `Jouw ${ys[0]}.`}<br><em>${fmt(DATA.t.length)} keer op play.</em></h1>
      <p class="sub">Je geschiedenis loopt van ${esc(fmtDate(firstT))} tot ${esc(fmtDate(lastT))}.${DATA.hasExt ? '' : ' Dit is de korte geschiedenis. Vraag de uitgebreide aan voor al je jaren.'}</p>
      <button class="btn primary big" data-story="0">${ICON_PLAY}<span>Speel je verhaal af</span></button>
      ${msg ? `<p class="msg">${esc(msg)}</p>` : ''}
    </header>
    <section class="block">
      <h2>Of kies één jaar</h2>
      <div class="chips">${ys.slice().reverse().map(y => `<button class="chip" data-story="${y}">${y}</button>`).join('')}</div>
    </section>
    <section class="block" id="lists"></section>
    <section class="block foot">
      ${DATA.demo ? '' : uploadControl('Andere bestanden laden', 'ghost')}
      <button class="btn ghost" id="wipe">${DATA.demo ? 'Terug naar begin' : 'Wis gegevens van dit apparaat'}</button>
      ${DATA.hasExt ? '' : howTo(false)}
    </section>`;
  bindHome();
  renderLists();
}

function renderLists() {
  const box = $('#lists');
  if (!box) return;
  const S = stats(listState.year || 0) || stats(0);
  const tabs = [['artists', 'Artiesten'], ['tracks', 'Nummers'], ['albums', 'Albums'], ['shows', 'Podcasts']];
  let rows = [];
  if (listState.tab === 'artists') rows = S.topArtists.map(a => [a.k, `${fmt(a.plays)}× afgespeeld`, `${fmt(mins(a.ms))} min`]);
  if (listState.tab === 'tracks') rows = S.topTracks.map(x => [trName(x.k), trArtist(x.k), `${fmt(x.plays)}×`]);
  if (listState.tab === 'albums') rows = S.topAlbums.map(a => { const [ar, al] = a.k.split('\u0001'); return [al, ar, `${fmt(mins(a.ms))} min`]; });
  if (listState.tab === 'shows') rows = S.topShows.map(a => [a.k, `${fmt(a.plays)} ${a.plays === 1 ? 'aflevering' : 'afleveringen'}`, `${fmt(mins(a.ms))} min`]);
  box.innerHTML = `
    <h2>Toplijsten</h2>
    <div class="tools">
      <div class="seg" role="tablist">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${listState.tab === k}" data-tab="${k}">${l}</button>`).join('')}</div>
      <select id="yearSel" aria-label="Periode"><option value="0">Alle jaren</option>${years().slice().reverse().map(y => `<option value="${y}" ${listState.year === y ? 'selected' : ''}>${y}</option>`).join('')}</select>
    </div>
    ${rows.length ? `<ol class="list">${rows.map((r, i) => `<li><span class="n">${i + 1}</span><span class="nm"><b>${esc(r[0])}</b><small>${esc(r[1])}</small></span><span class="v">${esc(r[2])}</span></li>`).join('')}</ol>`
      : `<p class="empty">${listState.tab === 'albums' && !DATA.hasExt ? 'Albums staan alleen in de uitgebreide geschiedenis.' : 'Niets gevonden in deze periode.'}</p>`}`;
  box.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { listState.tab = b.dataset.tab; renderLists(); }));
  $('#yearSel').addEventListener('change', e => { listState.year = +e.target.value; renderLists(); });
}

function bindHome() {
  home.querySelectorAll('input[type=file]').forEach(inp => inp.addEventListener('change', onFiles));
  home.querySelectorAll('[data-story]').forEach(b => b.addEventListener('click', () => openStory(+b.dataset.story)));
  const demo = $('#demo');
  if (demo) demo.addEventListener('click', () => { setData(demoData()); renderHome(); });
  const wipe = $('#wipe');
  if (wipe) wipe.addEventListener('click', async () => {
    if (!DATA.demo && !confirm('Je luistergeschiedenis van dit apparaat wissen? Je kunt de bestanden later opnieuw laden.')) return;
    await idb.set('data', undefined).catch(() => {});
    setData(null); renderHome();
  });
}

function setData(D) { DATA = D; FIRST_SEEN = null; listState = { year: 0, tab: 'artists' }; }

async function onFiles(e) {
  const files = [...e.target.files];
  if (!files.length) return;
  home.insertAdjacentHTML('afterbegin', '<div class="busy"><span class="spin"></span>Bestanden lezen…</div>');
  await new Promise(r => setTimeout(r, 30));
  let D = null, err = '';
  try { D = await importFiles(files); } catch (x) { err = x.message || String(x); }
  if (!D) {
    renderHome(err || 'In deze bestanden zat geen luistergeschiedenis. Kies het zip-bestand van Spotify, of de bestanden die beginnen met "Streaming_History" of "StreamingHistory".');
    return;
  }
  setData(D);
  try { await idb.set('data', D); } catch { /* opslaan mislukt, werkt deze keer toch */ }
  renderHome();
}

// ---------- start ----------
(async () => {
  try { const D = await idb.get('data'); if (D && D.t && D.t.length) setData(D); } catch { /* geen opslag */ }
  renderHome();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
