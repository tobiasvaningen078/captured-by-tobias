'use strict';
/* ============ Maandrapport in het verborgen deel (om te bewaren als pdf) ============ */
const R_MAST = '#4f46e5', R_SEX = '#e5484d';
const R_PAL = ['#4f46e5', '#0ea5a4', '#f59e0b', '#e5484d', '#0284c7', '#8b5cf6', '#db2777'];
const R_WD = ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'];
const R_WD_LONG = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'];

const rThisMonth = () => dayKey(new Date()).slice(0, 7);
const rMonthLabel = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('nl-NL', { month: 'long', year: 'numeric' }); };
const rShift = (ym, d) => { const [y, m] = ym.split('-').map(Number); const t = new Date(y, m - 1 + d, 1); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}`; };
const rFirstMonth = () => priv.data.entries.reduce((min, e) => (e.date && e.date.slice(0, 7) < min ? e.date.slice(0, 7) : min), rThisMonth());
const rTimes = n => `${n}×`;

function rStats(ym) {
  const [y, m] = ym.split('-').map(Number);
  const nDays = new Date(y, m, 0).getDate();
  const today = dayKey(new Date());
  const days = Array.from({ length: nDays }, (_, i) => `${ym}-${pad(i + 1)}`);
  const past = days.filter(k => k <= today);
  const per = {}; days.forEach(k => per[k] = { mast: 0, sex: 0 });
  const all = priv.data.entries.filter(e => e.date && e.date.startsWith(ym + '-') && per[e.date]);
  const done = all.filter(e => (e.count ?? 1) > 0);
  done.forEach(e => per[e.date][e.kind] += e.count ?? 1);
  const tot = k => per[k].mast + per[k].sex;
  const mast = done.filter(e => e.kind === 'mast').reduce((s, e) => s + (e.count ?? 1), 0);
  const sex = done.filter(e => e.kind === 'sex').reduce((s, e) => s + (e.count ?? 1), 0);
  const active = past.filter(k => tot(k) > 0).length;

  /* reeksen: dagen op rij met en zonder */
  let streak = 0, pause = 0, cur = 0, curP = 0;
  past.forEach(k => { if (tot(k) > 0) { cur++; curP = 0; } else { curP++; cur = 0; } streak = Math.max(streak, cur); pause = Math.max(pause, curP); });

  let record = null;
  days.forEach(k => { if (tot(k) > 0 && (!record || tot(k) > tot(record))) record = k; });

  const wd = [0, 0, 0, 0, 0, 0, 0];
  days.forEach(k => wd[(keyToDate(k).getDay() + 6) % 7] += tot(k));

  const ways = {};
  done.filter(e => e.kind === 'mast').forEach(e => (e.ways || []).forEach(w => ways[w] = (ways[w] || 0) + (e.count ?? 1)));

  const sx = done.filter(e => e.kind === 'sex' && e.sex).map(e => e.sex);
  const feel = [0, 0, 0, 0, 0], lib = [0, 0, 0, 0, 0];
  done.forEach(e => { if (e.feel) feel[e.feel - 1]++; });
  all.forEach(e => { if (e.libido) lib[e.libido - 1]++; });

  return { ym, nDays, days, past, per, tot, mast, sex, total: mast + sex, active, streak, pause, record, wd, ways, sx, feel, lib };
}

/* --- grafiekjes --- */
function rDaily(S) {
  const W = 320, H = 130, top = 16, bottom = 18, n = S.nDays, bw = W / n;
  const max = Math.max(2, ...S.days.map(S.tot));
  const y = v => (v / max) * (H - top - bottom);
  let bars = '';
  S.days.forEach((k, i) => {
    const x = i * bw + bw * 0.16, w = bw * 0.68, base = H - bottom;
    const hm = y(S.per[k].mast), hs = y(S.per[k].sex);
    if (hm) bars += `<rect x="${x.toFixed(1)}" y="${(base - hm).toFixed(1)}" width="${w.toFixed(1)}" height="${hm.toFixed(1)}" rx="2" fill="${R_MAST}"/>`;
    if (hs) bars += `<rect x="${x.toFixed(1)}" y="${(base - hm - hs).toFixed(1)}" width="${w.toFixed(1)}" height="${hs.toFixed(1)}" rx="2" fill="${R_SEX}"/>`;
    if (!hm && !hs) bars += `<circle cx="${(x + w / 2).toFixed(1)}" cy="${base - 2}" r="1.2" fill="#cbd5e1"/>`;
    if ((i + 1) % 7 === 1 || i === n - 1) bars += `<text x="${(x + w / 2).toFixed(1)}" y="${H - 4}" text-anchor="middle" class="rax">${i + 1}</text>`;
  });
  const mid = Math.round(max / 2);
  const grid = [max, mid].map(v => `<line x1="0" x2="${W}" y1="${(H - bottom - y(v)).toFixed(1)}" y2="${(H - bottom - y(v)).toFixed(1)}" stroke="#e2e8f0"/><text x="${W}" y="${(H - bottom - y(v) - 3).toFixed(1)}" text-anchor="end" class="rax">${v}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="rsvg rdaily" role="img" aria-label="Aantal keer per dag">${grid}${bars}</svg>`;
}
function rWeekdays(S) {
  const W = 320, H = 130, top = 20, bottom = 20, bw = W / 7, max = Math.max(1, ...S.wd);
  return `<svg viewBox="0 0 ${W} ${H}" class="rsvg" role="img" aria-label="Per dag van de week">${S.wd.map((v, i) => {
    const h = Math.max(4, (v / max) * (H - top - bottom)), x = i * bw + bw * 0.18, w = bw * 0.64;
    return `<rect x="${x.toFixed(1)}" y="${(H - bottom - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${v === max && v ? R_MAST : v ? '#c7d2fe' : '#e2e8f0'}"/>
      <text x="${(x + w / 2).toFixed(1)}" y="${(H - bottom - h - 6).toFixed(1)}" text-anchor="middle" class="rval">${v}</text>
      <text x="${(x + w / 2).toFixed(1)}" y="${H - 5}" text-anchor="middle" class="rax">${R_WD[i]}</text>`;
  }).join('')}</svg>`;
}
function rDonut(pairs) {
  const total = pairs.reduce((s, p) => s + p[1], 0), r = 42, C = 2 * Math.PI * r;
  let off = 0;
  const segs = pairs.map(([, v], i) => { const len = (v / total) * C; const s = `<circle r="${r}" cx="60" cy="60" fill="none" stroke="${R_PAL[i % 7]}" stroke-width="16" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 60 60)"/>`; off += len; return s; }).join('');
  return `<div class="rdonut"><svg viewBox="0 0 120 120" role="img" aria-label="Manieren">${segs}<text x="60" y="58" text-anchor="middle" class="rdn">${total}</text><text x="60" y="74" text-anchor="middle" class="rax">keer</text></svg>
    <ul>${pairs.map(([n, v], i) => `<li><i style="background:${R_PAL[i % 7]}"></i>${esc(n)}<b>${Math.round((v / total) * 100)}%</b></li>`).join('')}</ul></div>`;
}
function rCalendar(S) {
  const today = dayKey(new Date());
  const lead = (keyToDate(S.days[0]).getDay() + 6) % 7;
  const cells = Array.from({ length: lead }, () => '<span class="rcd blank"></span>');
  S.days.forEach((k, i) => {
    const t = S.tot(k), lv = t === 0 ? 0 : t === 1 ? 1 : t === 2 ? 2 : 3;
    const dots = (S.per[k].mast ? `<i style="background:${R_MAST}"></i>` : '') + (S.per[k].sex ? `<i style="background:${R_SEX}"></i>` : '');
    cells.push(`<span class="rcd l${lv} ${k > today ? 'fut' : ''}">${k === S.record ? '<em></em>' : ''}<b>${i + 1}</b><span class="rdots">${dots}</span></span>`);
  });
  return `<div class="rcal">${R_WD.map(d => `<span class="rwd">${d}</span>`).join('')}${cells.join('')}</div>`;
}
function rRows(rows) {
  return rows.map(([emo, label, v, max, color]) => `<div class="rrow"><span class="rrl"><i style="background:${color}"></i>${label}</span><span class="rrb"><span style="width:${max ? Math.max(v ? 6 : 0, (v / max) * 100) : 0}%;background:${color}"></span></span><b>${v}</b></div>`).join('');
}
function rSexBlock(S) {
  const n = S.sx.length;
  if (!n) return '<p class="rnone">Geen seks met extra details in deze maand. Vul het formulier in om hier meer te zien.</p>';
  const cnt = f => S.sx.filter(f).length;
  const rows = [
    ['', 'Penetratie', cnt(s => s.pen === 'ja'), '#e5484d'],
    ['', 'Vaginaal', cnt(s => (s.penTypes || []).includes('Vaginaal')), '#e5484d'],
    ['', 'Anaal', cnt(s => (s.penTypes || []).includes('Anaal')), '#e5484d'],
    ['', 'Pijpen', cnt(s => (s.oral || []).includes('Pijpen')), '#4f46e5'],
    ['', 'Beffen', cnt(s => (s.oral || []).includes('Beffen')), '#4f46e5'],
    ['', 'Partner klaargekomen', cnt(s => s.partnerCame === 'ja'), '#0ea5a4'],
    ['', 'Met speeltje', cnt(s => s.toy === 'met'), '#f59e0b'],
  ];
  return `<p class="rsmall">Van de ${n} ${n === 1 ? 'keer' : 'keren'} dat je details invulde:</p>` +
    rows.map(([e, l, v, c]) => `<div class="rrow"><span class="rrl"><i style="background:${c}"></i>${l}</span><span class="rrb"><span style="width:${(v / n) * 100}%;background:${c}"></span></span><b>${Math.round((v / n) * 100)}%</b></div>`).join('');
}
function rMoodLink(S) {
  const byDay = groupByDay();
  const a = [], b = [];
  S.past.forEach(k => { if (!byDay[k]) return; const mo = dayAgg(byDay[k]).mood; if (mo == null) return; (S.tot(k) > 0 ? a : b).push(mo); });
  if (a.length < 2 || b.length < 2) return '';
  const fa = avg(a), fb = avg(b);
  const word = Math.abs(fa - fb) < 0.25 ? 'ongeveer even goed' : fa > fb ? 'beter' : 'minder goed';
  return `<section class="rcard"><h3><span>08</span>Samenhang met stemming</h3>
    <div class="rvs"><div><b>${nl(fa)}</b><small>op dagen mét</small></div><span>tegen</span><div><b>${nl(fb)}</b><small>op dagen zonder</small></div></div>
    <p class="rsmall">Gemiddelde stemming uit het gewone logboek (1 tot 5). Op dagen dat je iets turfde was je stemming ${word}. Dat is een samenhang, geen oorzaak.</p></section>`;
}
function rFacts(S) {
  const out = [];
  const elapsed = S.past.length || 1;
  if (S.record) out.push(['', `Je recorddag was ${fmtDay(S.record, { weekday: 'long', day: 'numeric', month: 'long' })}, met ${rTimes(S.tot(S.record))}`]);
  const bestWd = S.wd.indexOf(Math.max(...S.wd));
  if (S.total) out.push(['', `Je favoriete dag van de week: ${R_WD_LONG[bestWd]}`]);
  const topWay = Object.entries(S.ways).sort((x, y) => y[1] - x[1])[0];
  if (topWay) out.push(['', `Meest gekozen manier: ${esc(topWay[0].toLowerCase())}`]);
  if (S.streak > 1) out.push(['', `Langste reeks: ${S.streak} dagen op rij`]);
  if (S.pause > 1) out.push(['', `Langste pauze: ${S.pause} dagen`]);
  if (S.total) out.push(['', `Gemiddeld ${nl((S.total / elapsed) * 7)} keer per week`]);
  const happy = S.feel[3] + S.feel[4], feelN = S.feel.reduce((s, v) => s + v, 0);
  if (feelN) out.push(['', `${Math.round((happy / feelN) * 100)}% van de keren voelde je je erna goed of heel goed`]);
  return out;
}

function rHeadline(S) {
  if (!S.total) return ['Een rustige maand', ''];
  return [`${S.total} keer in totaal, op ${S.active} van de ${S.past.length} dagen`, ''];
}

function renderReport() {
  if (!priv.rMonth) priv.rMonth = rThisMonth();
  const S = rStats(priv.rMonth), P = rStats(rShift(priv.rMonth, -1));
  const [head, emo] = rHeadline(S);
  const diff = (a, b) => a === b ? '<span class="rdf eq">gelijk aan vorige maand</span>' : `<span class="rdf ${a > b ? 'up' : 'down'}">${a > b ? '+' : '−'}${Math.abs(a - b)} t.o.v. vorige maand</span>`;
  const wayPairs = Object.entries(S.ways).sort((x, y) => y[1] - x[1]);
  const feelMax = Math.max(...S.feel), libMax = Math.max(...S.lib);
  const facts = rFacts(S);
  const moodHtml = rMoodLink(S);
  const canPrev = priv.rMonth > rFirstMonth(), canNext = priv.rMonth < rThisMonth();

  view.innerHTML = `
    <div class="rbar noprint">
      <button class="ghost small" data-act="r-back">‹ Terug</button>
      <div class="rmonth">
        <button class="ghost small" data-act="r-m" data-d="-1" aria-label="Vorige maand" ${canPrev ? '' : 'disabled'}>‹</button>
        <span>${cap(rMonthLabel(priv.rMonth))}</span>
        <button class="ghost small" data-act="r-m" data-d="1" aria-label="Volgende maand" ${canNext ? '' : 'disabled'}>›</button>
      </div>
    </div>
    <button class="btn go rpdf noprint" data-act="r-print">Bewaar als pdf</button>
    <p class="hint noprint rhint">Kies daarna rechtsboven de deelknop en dan <b>Bewaar in Bestanden</b>. Let op: die pdf is niet versleuteld.</p>

    <article class="report">
      <header class="rhead">
        <div class="rhead-top"><span>Maandrapport</span><span>Privé</span></div>
        <h1>${cap(rMonthLabel(priv.rMonth))}</h1>
        <p class="rtag">${head}</p>
      </header>

      <div class="rstats">
        <div class="rst" style="--c:${R_MAST}"><small>Masturbatie</small><b>${S.mast}<span> keer</span></b>${diff(S.mast, P.mast)}</div>
        <div class="rst" style="--c:${R_SEX}"><small>Seks</small><b>${S.sex}<span> keer</span></b>${diff(S.sex, P.sex)}</div>
        <div class="rst" style="--c:#0ea5a4"><small>Actieve dagen</small><b>${S.active}<span>/${S.past.length || S.nDays}</span></b><span class="rdf eq">${S.past.length ? Math.round((S.active / S.past.length) * 100) : 0}% van de dagen</span></div>
        <div class="rst" style="--c:#f59e0b"><small>Langste reeks</small><b>${S.streak}<span> ${S.streak === 1 ? 'dag' : 'dagen'}</span></b><span class="rdf eq">achter elkaar</span></div>
      </div>

      <section class="rcard"><h3><span>01</span>Kalender</h3>${rCalendar(S)}
        <div class="rleg"><span><i style="background:${R_MAST}"></i>Masturbatie</span><span><i style="background:${R_SEX}"></i>Seks</span><span><i class="rrec"></i>Recorddag</span><span>Donkerder is vaker</span></div></section>

      <section class="rcard"><h3><span>02</span>Verloop per dag</h3>${S.total ? rDaily(S) : '<p class="rnone">Nog niets geturfd in deze maand.</p>'}
        <div class="rleg"><span><i style="background:${R_MAST}"></i>Masturbatie</span><span><i style="background:${R_SEX}"></i>Seks</span></div></section>

      <div class="rtwo">
        <section class="rcard"><h3><span>03</span>Per dag van de week</h3>${rWeekdays(S)}</section>
        <section class="rcard"><h3><span>04</span>Manieren</h3>${wayPairs.length ? rDonut(wayPairs) : '<p class="rnone">Geen manieren ingevuld in deze maand.</p>'}</section>
      </div>

      <section class="rcard"><h3><span>05</span>Seks in detail</h3>${rSexBlock(S)}</section>

      <div class="rtwo">
        <section class="rcard"><h3><span>06</span>Gevoel erna</h3>
          ${feelMax ? rRows(FEEL.map(f => [f.e, f.l, S.feel[f.v - 1], feelMax, f.c])) : '<p class="rnone">Nog geen gevoel ingevuld.</p>'}</section>
        <section class="rcard"><h3><span>07</span>Zin</h3>
          ${libMax ? rRows(LIBIDO.map(f => [f.e, f.l, S.lib[f.v - 1], libMax, f.c])) : '<p class="rnone">Nog geen zin ingevuld.</p>'}</section>
      </div>

      ${moodHtml}

      ${facts.length ? `<section class="rcard rfacts"><h3><span>${moodHtml ? '09' : '08'}</span>Kerncijfers</h3><ul>${facts.map(([, t]) => `<li>${t}</li>`).join('')}</ul></section>` : ''}

      <footer class="rfoot"><span>Mijn Logboek</span><span>Gemaakt op ${fmtDay(dayKey(new Date()), { day: 'numeric', month: 'long', year: 'numeric' })}</span></footer>
    </article>`;
}

function rPrint() {
  /* Het printvenster mag het verborgen deel niet vergrendelen */
  priv.picking = Date.now();
  const old = document.title;
  document.title = `Rapport ${rMonthLabel(priv.rMonth)}`;
  const done = () => { document.title = old; priv.picking = 0; priv.lastTouch = Date.now(); removeEventListener('afterprint', done); };
  addEventListener('afterprint', done);
  try { window.print(); } catch (e) { done(); toast('Bewaren als pdf lukt hier niet. Maak anders een screenshot.'); }
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act^="r-"]');
  if (!b || !priv.data) return;
  switch (b.dataset.act) {
    case 'r-open': priv.view = 'report'; priv.rMonth = rThisMonth(); renderPriv(); view.scrollTop = 0; break;
    case 'r-back': priv.view = 'log'; renderPriv(); view.scrollTop = 0; break;
    case 'r-m': {
      const n = rShift(priv.rMonth, +b.dataset.d);
      if (n > rThisMonth() || n < rFirstMonth()) break;
      priv.rMonth = n; renderPriv(); break;
    }
    case 'r-print': rPrint(); break;
  }
});
