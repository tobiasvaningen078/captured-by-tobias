// Opslag op het toestel zelf (IndexedDB). Foto's staan los van de gegevens,
// zodat de kast ook met honderden foto's snel opent.
// Foto's worden als kale bytes bewaard: dat is op iPhones betrouwbaarder dan Blobs.
const NAAM = 'mijn-kast';
let dbp;

function open() {
  if (!dbp) dbp = new Promise((ok, fout) => {
    const r = indexedDB.open(NAAM, 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('items', { keyPath: 'id' });
      d.createObjectStore('fotos');
      d.createObjectStore('meta');
    };
    r.onsuccess = () => {
      const d = r.result;
      d.onclose = () => { dbp = null; };
      d.onversionchange = () => { d.close(); dbp = null; };
      ok(d);
    };
    r.onerror = () => { dbp = null; fout(r.error); };
  });
  return dbp;
}

async function doe(stores, modus, werk) {
  let d = await open(), tx;
  // iOS kan de verbinding verbreken als de app lang op de achtergrond stond.
  try { tx = d.transaction(stores, modus); } catch { dbp = null; d = await open(); tx = d.transaction(stores, modus); }
  return new Promise((ok, fout) => {
    let uit;
    tx.oncomplete = () => ok(uit && 'result' in uit ? uit.result : undefined);
    tx.onerror = tx.onabort = () => fout(tx.error || new Error('Opslaan is afgebroken'));
    uit = werk(...stores.map(x => tx.objectStore(x)));
  });
}

export const alleItems = () => doe(['items'], 'readonly', i => i.getAll());
export const leesItem = id => doe(['items'], 'readonly', i => i.get(id));
export const leesFoto = sleutel => doe(['fotos'], 'readonly', f => f.get(sleutel));
export const leesMeta = sleutel => doe(['meta'], 'readonly', m => m.get(sleutel));
export const zetMeta = (sleutel, waarde) => doe(['meta'], 'readwrite', m => { m.put(waarde, sleutel); });

// Item en foto's in één keer: óf alles staat erin, óf niets.
// fotos: { orig, cut, thumb } met { buf, type }, of null om te wissen.
export const bewaar = (item, fotos = {}) => doe(['items', 'fotos'], 'readwrite', (i, f) => {
  i.put(item);
  for (const [soort, foto] of Object.entries(fotos)) foto ? f.put(foto, item.id + '/' + soort) : f.delete(item.id + '/' + soort);
});

// Wijzigt alleen de genoemde velden, zodat de wachtrij en het formulier elkaar niet overschrijven.
export const wijzig = (id, velden, fotos = {}) => doe(['items', 'fotos'], 'readwrite', (i, f) => {
  const r = i.get(id);
  r.onsuccess = () => {
    if (!r.result) return; // intussen verwijderd
    i.put({ ...r.result, ...velden });
    for (const [soort, foto] of Object.entries(fotos)) foto ? f.put(foto, id + '/' + soort) : f.delete(id + '/' + soort);
  };
});

export const verwijder = ids => doe(['items', 'fotos'], 'readwrite', (i, f) => {
  for (const id of ids) { i.delete(id); f.delete(IDBKeyRange.bound(id + '/', id + '/\uffff')); }
});

export const nieuwId = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
export async function vraagBlijvend() { try { return await navigator.storage?.persist?.(); } catch { return false; } }
