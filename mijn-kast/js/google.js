// De koppeling met Google voor "Maak netter": sleutel, verbruik en één functie om een foto te laten bewerken.
// De sleutel staat alleen in de opslag van dit toestel. Hij zit niet in de back-up en niet in de code.
import * as db from './db.js';
import { AiFout } from './ai.js';
import { trekAf, isOp } from './tegoed.js';

const MODEL = 'gemini-nano-banana-2.1', ADRES = 'https://generativelanguage.googleapis.com/v1beta/models/' + MODEL;
const PRIJS = { in: 1.5, denk: 7.5, beeld: 30 }; // dollar per miljoen tekens (tokens)
const wacht = ms => new Promise(r => setTimeout(r, ms));

export const leesSleutel = async () => (await db.leesMeta('googleSleutel')) || '';
export const wisSleutel = () => db.zetMeta('googleSleutel', '');

async function haal(url, sleutel, body, stop) {
  const klok = AbortSignal.timeout(180000);
  let r, j;
  const af = new AbortController(), door = () => af.abort();
  klok.addEventListener('abort', door); stop?.addEventListener('abort', door);
  try {
    r = await fetch(url, { method: body ? 'POST' : 'GET', headers: { 'x-goog-api-key': sleutel, ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body), signal: af.signal });
    j = await r.json().catch(() => ({}));
  } catch (e) {
    console.warn(e);
    throw new AiFout(klok.aborted ? 'Het duurde te lang. Probeer het nog eens.' : 'Geen verbinding met Google. Controleer je internet en laat de app open tijdens het wachten.');
  }
  if (r.ok) return j;
  const t = String(j.error?.message || ''), reden = (j.error?.details || []).map(x => x.reason).join(' ');
  console.warn('Google', r.status, reden, t);
  const fout = new AiFout(
    /API_KEY_INVALID|API_KEY_EXPIRED/.test(reden) || r.status === 401 ? 'Google herkent deze sleutel niet (meer). Kopieer hem opnieuw of maak een nieuwe.'
      : /spend(ing)?[ -]?(cap|limit)/i.test(t) ? 'Je maandlimiet bij Google is bereikt. De rest van de app werkt gewoon door.'
      : /prepay|credits?\b.*(deplet|exhaust|run out)|insufficient/i.test(t) || r.status === 402 ? 'Je tegoed bij Google is op. Koop nieuw tegoed in Google AI Studio, bij Billing.'
      : /free[_ ]?tier|limit: 0|billing/i.test(t) ? 'Bij deze sleutel staat betalen nog niet aan. Regel dat in Google AI Studio, bij Billing.'
      : r.status === 429 ? 'Even te veel foto\'s achter elkaar. Wacht een minuut en probeer het opnieuw.'
      : r.status === 403 || r.status === 404 ? 'Deze sleutel mag deze fotobewerking niet gebruiken. Maak een nieuwe sleutel in Google AI Studio.'
      : r.status >= 500 ? 'Google is nu te druk of heeft een storing. Probeer het later nog eens.' : 'Dat lukte niet. Probeer het nog eens.');
  fout.druk = r.status === 503;
  if (/tegoed bij Google is op/.test(fout.message)) await isOp();
  throw fout;
}

/** Controleert de sleutel (dit kost niets) en bewaart hem alleen als hij werkt. */
export async function zetSleutel(invoer) {
  const k = invoer.replace(/\s+/g, '');
  if (k.startsWith('sk-ant-')) throw new AiFout('Dit is je Claude-sleutel. Hier hoort de sleutel van Google.');
  if (!/^[\w.-]{20,}$/.test(k)) throw new AiFout('Dit is geen complete sleutel. Kopieer hem opnieuw.');
  await haal(ADRES, k);
  await db.zetMeta('googleSleutel', k);
}

const maandNu = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}`; };
export async function verbruik() {
  const v = await db.leesMeta('googleVerbruik');
  return v?.maand === maandNu() ? v : { maand: maandNu(), kosten: 0, aantal: 0 };
}
async function telMee(u) {
  if (!u) return;
  const beeld = (u.candidatesTokensDetails || []).filter(x => x.modality === 'IMAGE').reduce((s, x) => s + (x.tokenCount || 0), 0);
  const tekst = Math.max(0, (u.candidatesTokenCount || 0) - beeld) + (u.thoughtsTokenCount || 0);
  const v = await verbruik(), kosten = ((u.promptTokenCount || 0) * PRIJS.in + tekst * PRIJS.denk + beeld * PRIJS.beeld) / 1e6;
  await db.zetMeta('googleVerbruik', { ...v, kosten: v.kosten + kosten, aantal: v.aantal + 1 });
  await trekAf(kosten);
}

/** Stuurt één foto (base64-JPEG) met een opdracht en geeft de nieuwe foto terug als { buf, type }. */
export async function bewerk(data, opdracht, stop) {
  const sleutel = await leesSleutel();
  if (!sleutel) throw new AiFout('Er is nog geen sleutel ingesteld.');
  const body = { contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'image/jpeg', data } }, { text: opdracht }] }], generationConfig: { responseModalities: ['IMAGE'], imageConfig: { imageSize: '1K' } } };
  let j;
  try { j = await haal(ADRES + ':generateContent', sleutel, body, stop); }
  catch (e) { if (!e.druk || stop?.aborted) throw e; await wacht(3000); j = await haal(ADRES + ':generateContent', sleutel, body, stop); }
  await telMee(j.usageMetadata).catch(e => console.warn(e));
  const k = j.candidates?.[0], beeld = (k?.content?.parts || []).filter(p => p.inlineData?.data && !p.thought).at(-1)?.inlineData;
  if (!beeld) {
    const reden = j.promptFeedback?.blockReason || k?.finishReason;
    console.warn('Geen foto', reden);
    throw new AiFout(/SAFETY|PROHIBITED|BLOCKLIST|RECITATION/.test(reden) ? 'Google wil deze foto niet bewerken. Probeer het met een andere foto.' : 'Google gaf geen foto terug. Probeer het nog eens.');
  }
  return { buf: Uint8Array.from(atob(beeld.data), c => c.charCodeAt(0)).buffer, type: beeld.mimeType || 'image/png' };
}
