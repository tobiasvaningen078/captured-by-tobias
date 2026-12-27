// Weer via Open-Meteo: gratis, zonder account of sleutel.
async function haal(url) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 10000);
  try {
    const r = await fetch(url, { signal: c.signal, referrerPolicy: 'no-referrer' });
    if (!r.ok) throw new Error('status ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

export async function zoekPlaats(naam) {
  const d = await haal('https://geocoding-api.open-meteo.com/v1/search?count=5&language=nl&format=json&name=' + encodeURIComponent(naam.trim()));
  return (d.results || []).map(r => ({ naam: r.name, regio: [r.admin1, r.country].filter(Boolean).join(', '), lat: r.latitude, lon: r.longitude }));
}

export function mijnPlek() {
  return new Promise((ok, fout) => {
    if (!navigator.geolocation) return fout(new Error('Locatie is niet beschikbaar op dit toestel.'));
    navigator.geolocation.getCurrentPosition(
      // Afgerond op ongeveer een kilometer: nauwkeuriger is voor het weer niet nodig.
      p => ok({ naam: 'Mijn locatie', lat: Math.round(p.coords.latitude * 100) / 100, lon: Math.round(p.coords.longitude * 100) / 100 }),
      e => fout(new Error(e.code === 1 ? 'Je hebt geen toestemming gegeven voor je locatie. Vul een plaats in of kies het weer zelf.' : 'Je locatie is niet gevonden. Vul een plaats in of kies het weer zelf.')),
      { timeout: 12000, maximumAge: 1800000 });
  });
}

const datum = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const vandaag = () => datum(new Date());

// ---------- weer op reis ----------
export const VOORUIT = 15; // zoveel dagen na vandaag kan de weerdienst kijken
/** Schuift een datum (jjjj-mm-dd) een aantal dagen en eventueel jaren op. */
export const schuif = (dag, n, jaar = 0) => { const [j, m, d] = dag.split('-').map(Number); return datum(new Date(j + jaar, m - 1, d + n)); };
const gemid = a => a.reduce((x, y) => x + y, 0) / a.length;

// Vat de uren van 8 tot en met 22 uur samen per dag.
function perDag(u) {
  const op = new Map();
  (u?.time || []).forEach((t, i) => {
    const uur = +t.slice(11, 13), dag = t.slice(0, 10);
    if (uur < 8 || uur > 22 || !Number.isFinite(u.temperature_2m?.[i]) || !Number.isFinite(u.apparent_temperature?.[i])) return;
    if (!op.has(dag)) op.set(dag, { echt: [], voelt: [], mm: 0, kans: 0 });
    const d = op.get(dag);
    d.echt.push(u.temperature_2m[i]); d.voelt.push(u.apparent_temperature[i]); d.mm += u.precipitation?.[i] || 0; d.kans = Math.max(d.kans, u.precipitation_probability?.[i] || 0);
  });
  return op;
}

/** Het weer per dag. Voor dagen die nog te ver weg zijn: wat het daar de afgelopen drie jaar rond die datum was. */
export async function reisWeer(plek, van, aantal) {
  const dagen = Array.from({ length: aantal }, (_, i) => schuif(van, i)), grens = schuif(vandaag(), VOORUIT), uit = new Map();
  const vraag = 'hourly=temperature_2m,apparent_temperature,precipitation', waar = `latitude=${plek.lat}&longitude=${plek.lon}&timezone=auto`;
  if (dagen[0] <= grens) {
    const op = perDag((await haal(`https://api.open-meteo.com/v1/forecast?${waar}&${vraag},precipitation_probability&forecast_days=16`)).hourly);
    for (const dag of dagen) { const d = op.get(dag); if (d) uit.set(dag, { bron: 'net', temp: Math.round(gemid(d.voelt)), min: Math.round(Math.min(...d.echt)), max: Math.round(Math.max(...d.echt)), regen: d.mm >= 0.5 && d.kans >= 40 || d.kans >= 65, voor: dag }); }
  }
  const later = dagen.filter(d => !uit.has(d));
  if (later.length) {
    const jaren = (await Promise.allSettled([-1, -2, -3].map(async j => [j, perDag((await haal(`https://archive-api.open-meteo.com/v1/archive?${waar}&${vraag}&start_date=${schuif(later[0], 0, j)}&end_date=${schuif(later.at(-1), 0, j)}`)).hourly)]))).filter(r => r.status === 'fulfilled').map(r => r.value);
    for (const dag of later) {
      const l = jaren.map(([j, op]) => op.get(schuif(dag, 0, j))).filter(Boolean);
      if (!l.length) throw new Error('geen gegevens');
      uit.set(dag, { bron: 'normaal', temp: Math.round(gemid(l.map(d => gemid(d.voelt)))), min: Math.round(gemid(l.map(d => Math.min(...d.echt)))), max: Math.round(gemid(l.map(d => Math.max(...d.echt)))), regen: l.filter(d => d.mm >= 1).length * 2 > l.length, voor: dag });
    }
  }
  return dagen.map(d => uit.get(d));
}

// dag: 'vandaag' of 'morgen'. Telt alleen de uren waarop je de kleding draagt.
export async function haalWeer(plek, dag) {
  const d = await haal(`https://api.open-meteo.com/v1/forecast?latitude=${plek.lat}&longitude=${plek.lon}&hourly=temperature_2m,apparent_temperature,precipitation,precipitation_probability&timezone=auto&forecast_days=3`);
  const nu = new Date(), doel = new Date(nu.getFullYear(), nu.getMonth(), nu.getDate() + (dag === 'morgen' ? 1 : 0)), dd = datum(doel);
  const van = dag === 'morgen' ? 8 : Math.min(21, Math.max(7, nu.getHours())), u = d.hourly;
  const kies = u.time.map((t, i) => i).filter(i => u.time[i].startsWith(dd) && +u.time[i].slice(11, 13) >= van && +u.time[i].slice(11, 13) <= 22);
  const rij = k => kies.map(i => u[k]?.[i]).filter(Number.isFinite);
  const gevoel = rij('apparent_temperature'), echt = rij('temperature_2m'), mm = rij('precipitation'), kans = rij('precipitation_probability');
  if (!gevoel.length || !echt.length) throw new Error('geen gegevens');
  const gem = a => a.reduce((x, y) => x + y, 0) / a.length;
  return {
    bron: 'net', temp: Math.round(gem(gevoel)), min: Math.round(Math.min(...echt)), max: Math.round(Math.max(...echt)),
    regen: mm.reduce((x, y) => x + y, 0) >= 0.5 && Math.max(0, ...kans) >= 40 || Math.max(0, ...kans) >= 65,
    kans: kans.length ? Math.max(...kans) : null, voor: dd, dag, opgehaald: Date.now(),
  };
}
