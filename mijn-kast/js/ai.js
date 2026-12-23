// De koppeling met Claude: sleutel, verbruik en één functie om iets te vragen.
// De sleutel staat alleen in de opslag van dit toestel. Hij zit niet in de back-up en niet in de code.
import * as db from './db.js';

const MODEL = 'claude-opus-5-6';
const PRIJS = { in: 4, schrijf: 5, lees: 0.2, uit: 20 }; // dollar per miljoen tekens (tokens)
let sleutel = '', klant = null;

export async function beginAi() { sleutel = (await db.leesMeta('aiSleutel')) || ''; }
export const aiAan = () => !!sleutel;
export const sleutelEind = () => sleutel.slice(-4);
export async function wisSleutel() { sleutel = ''; klant = null; await db.zetMeta('aiSleutel', ''); }

/** Fout met een tekst die je zo op het scherm kunt zetten. */
export class AiFout extends Error {}

async function maakKlant(k) {
  let Anthropic;
  try { ({ default: Anthropic } = await import('../vendor/anthropic-1.25.0.mjs')); } catch (e) { console.warn(e); throw new AiFout('Hiervoor is internet nodig. Probeer het zo nog eens.'); }
  // De browser mag rechtstreeks bij Claude: het is je eigen sleutel op je eigen toestel.
  return { Anthropic, api: new Anthropic({ apiKey: k, dangerouslyAllowBrowser: true, timeout: 120000, maxRetries: 1 }) };
}

function vertaal(e, A) {
  if (e instanceof AiFout) return e;
  console.warn(e);
  const tekst = String(e?.error?.error?.message || e?.message || ''), code = e?.error?.error?.details?.error_code;
  if (/credit balance/i.test(tekst) || e?.status === 402) return new AiFout('Je tegoed bij Claude is op. Koop nieuw tegoed op platform.claude.com, bij Billing.');
  if (/API usage limits/i.test(tekst) || code === 'enforced_spend_limit_reached') return new AiFout('Je maandlimiet bij Claude is bereikt. De rest van de app werkt gewoon door.');
  if (e instanceof A.AuthenticationError) return new AiFout('Deze sleutel werkt niet (meer). Vervang hem bij de instellingen van de stylist.');
  if (e instanceof A.PermissionDeniedError || e instanceof A.NotFoundError) return new AiFout('Deze sleutel mag het gekozen Claude-model niet gebruiken. Maak een nieuwe sleutel op platform.claude.com.');
  if (e instanceof A.RateLimitError) return new AiFout('Even te veel vragen achter elkaar. Wacht een minuut en probeer het opnieuw.');
  if (e instanceof A.APIConnectionTimeoutError) return new AiFout('Het duurde te lang. Probeer het nog eens.');
  if (e instanceof A.APIConnectionError) return new AiFout('Geen verbinding met Claude. Controleer je internet en laat de app open tijdens het wachten.');
  if (e?.status >= 500) return new AiFout('Claude is nu te druk of heeft een storing. Probeer het later nog eens.');
  return new AiFout('Dat lukte niet. Probeer het nog eens.');
}

/** Controleert de sleutel (dit kost niets) en bewaart hem alleen als hij werkt. */
export async function zetSleutel(invoer) {
  const k = invoer.replace(/\s+/g, '');
  if (!k.startsWith('sk-ant-') || k.startsWith('sk-ant-admin')) throw new AiFout('Dit is geen gewone API-sleutel. Die begint met sk-ant-api.');
  const n = await maakKlant(k);
  try { await n.api.models.retrieve(MODEL); } catch (e) { throw e instanceof n.Anthropic.AuthenticationError ? new AiFout('Claude herkent deze sleutel niet. Kopieer hem opnieuw en let op dat hij compleet is.') : vertaal(e, n.Anthropic); }
  await db.zetMeta('aiSleutel', k);
  sleutel = k; klant = n;
}

const maandNu = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}`; };
export async function verbruik() {
  const v = await db.leesMeta('aiVerbruik');
  return v?.maand === maandNu() ? v : { maand: maandNu(), kosten: 0, aantal: 0 };
}
async function telMee(u) {
  if (!u) return;
  const kosten = ((u.input_tokens || 0) * PRIJS.in + (u.cache_creation_input_tokens || 0) * PRIJS.schrijf + (u.cache_read_input_tokens || 0) * PRIJS.lees + (u.output_tokens || 0) * PRIJS.uit) / 1e6;
  const v = await verbruik();
  await db.zetMeta('aiVerbruik', { ...v, kosten: v.kosten + kosten, aantal: v.aantal + 1 });
}

/**
 * Stelt één vraag en geeft het antwoord als gecontroleerde gegevens.
 * keur(antwoord) geeft het opgeschoonde antwoord terug, of gooit een Error met uitleg. Dan mag Claude het één keer verbeteren.
 */
export async function vraagAi({ systeem, berichten, vorm, moeite = 'low', keur = x => x }) {
  if (!sleutel) throw new AiFout('Er is nog geen sleutel ingesteld.');
  klant ||= await maakKlant(sleutel);
  const { api, Anthropic } = klant;
  let lijst = berichten;
  for (let poging = 0; ; poging++) {
    let r;
    try {
      r = await api.beta.messages.create({
        model: MODEL, max_tokens: 8000, system: systeem, messages: lijst, cache_control: { type: 'ephemeral' },
        output_config: { effort: moeite, format: { type: 'json_schema', schema: vorm } },
        // Weigert het model onterecht, dan neemt een ander Claude-model het vanzelf over.
        betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      });
    } catch (e) { throw vertaal(e, Anthropic); }
    await telMee(r.usage).catch(e => console.warn(e));
    if (r.stop_reason === 'refusal') throw new AiFout('Hier geeft Claude geen antwoord op. Stel je vraag anders.');
    const tekst = r.content.filter(b => b.type === 'text').at(-1)?.text || '';
    let mis;
    if (r.stop_reason === 'end_turn') { try { return keur(JSON.parse(tekst)); } catch (e) { mis = e.message; } }
    console.warn('Antwoord afgekeurd', r.stop_reason, mis);
    if (poging) throw new AiFout('Het antwoord klopte niet met je kast, dus ik laat het niet zien. Probeer het nog eens.');
    if (mis && tekst) lijst = [...berichten, { role: 'assistant', content: tekst }, { role: 'user', content: `Dit antwoord klopt niet: ${mis} Geef het hele antwoord opnieuw, verbeterd.` }];
  }
}
