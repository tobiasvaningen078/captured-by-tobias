// Getekende voorbeeldkleding. Herkenbaar aan het label "Voorbeeld" en met één knop te verwijderen.
import { voorinvulling } from './data.js';
import { bewaar, verwijder } from './db.js';
import { maakThumb } from './foto.js';

// bestand: [categorie, subcategorie, kleuren, extra]
const LIJST = {
  'tshirt-wit': ['boven', 'tshirt', ['wit']],
  'tshirt-zwart': ['boven', 'tshirt', ['zwart']],
  'polo-olijf': ['boven', 'polo', ['olijf']],
  'overhemd-lichtblauw': ['boven', 'overhemd', ['lichtblauw']],
  'overhemd-wit': ['boven', 'overhemd', ['wit']],
  'longsleeve-streep': ['boven', 'longsleeve', ['ecru', 'marine'], { patroon: 'streep' }],
  'sweater-grijs': ['trui', 'sweater', ['grijs']],
  'trui-marine': ['trui', 'trui', ['marine'], { materiaal: 'Wol' }],
  'coltrui-camel': ['trui', 'coltrui', ['camel'], { materiaal: 'Wol' }],
  'hoodie-bordeaux': ['trui', 'hoodie', ['bordeaux']],
  'jeans-blauw': ['broek', 'jeans', ['denim'], { materiaal: 'Denim' }],
  'jeans-zwart': ['broek', 'jeans', ['zwart'], { materiaal: 'Denim' }],
  'chino-beige': ['broek', 'chino', ['beige']],
  'pantalon-antraciet': ['broek', 'pantalon', ['antraciet'], { materiaal: 'Wol' }],
  'kort-zand': ['broek', 'kort', ['beige']],
  'colbert-marine': ['jas', 'colbert', ['marine'], { materiaal: 'Wol' }],
  'bomber-zwart': ['jas', 'bomber', ['zwart']],
  'spijkerjack': ['jas', 'spijkerjack', ['denim'], { materiaal: 'Denim' }],
  'regenjas-olijf': ['jas', 'regenjas', ['olijf'], { materiaal: 'Synthetisch' }],
  'winterjas-marine': ['jas', 'winterjas', ['marine'], { materiaal: 'Synthetisch' }],
  'sneakers-wit': ['schoen', 'sneakers', ['wit'], { materiaal: 'Leer' }],
  'sport-grijs': ['schoen', 'sport', ['grijs'], { materiaal: 'Synthetisch' }],
  'net-bruin': ['schoen', 'net', ['bruin'], { materiaal: 'Leer' }],
  'boots-bruin': ['schoen', 'boots', ['bruin'], { materiaal: 'Leer' }],
  'riem-bruin': ['acc', 'riem', ['bruin'], { materiaal: 'Leer' }],
  'sjaal-grijs': ['acc', 'sjaal', ['grijs'], { materiaal: 'Wol' }],
  'muts-marine': ['acc', 'muts', ['marine'], { materiaal: 'Wol' }],
  'zonnebril': ['acc', 'zonnebril', ['bruin']],
};

export async function laadVoorbeelden() {
  let n = 0;
  for (const [naam, [cat, sub, kleuren, extra]] of Object.entries(LIJST)) {
    const r = await fetch(`voorbeelden/${naam}.png`);
    if (!r.ok) throw new Error('De voorbeeldkleding kon niet worden geladen');
    const cut = { buf: await r.arrayBuffer(), type: 'image/png' };
    const { thumb, verh } = await maakThumb(cut);
    await bewaar({
      id: 'vb-' + naam, voorbeeld: true, status: 'klaar', beeld: 'cut', verh, cat, sub, kleuren, patroon: 'effen',
      materiaal: 'Katoen', merk: '', maat: '', notitie: '', gemaakt: n++, ...voorinvulling(cat, sub), ...extra,
    }, { cut, thumb });
  }
}
export const wisVoorbeelden = items => verwijder(items.filter(i => i.voorbeeld).map(i => i.id));
