// Alle vaste lijsten van de app: categorieën, kleuren, gelegenheden enzovoort.

export const GELEGENHEDEN = [
  { id: 'werk', naam: 'Werk', bij: 'je werk' },
  { id: 'school', naam: 'School', bij: 'school' },
  { id: 'vrij', naam: 'Vrije tijd', bij: 'je vrije tijd' },
  { id: 'eten', naam: 'Uit eten', bij: 'uit eten' },
  { id: 'feest', naam: 'Feest', bij: 'een feest' },
];

export const SEIZOENEN = [
  { id: 'lente', naam: 'Lente' }, { id: 'zomer', naam: 'Zomer' },
  { id: 'herfst', naam: 'Herfst' }, { id: 'winter', naam: 'Winter' },
];

export const WARMTES = [
  { id: 1, naam: 'Licht' }, { id: 2, naam: 'Gemiddeld' }, { id: 3, naam: 'Warm' },
];

export const PATRONEN = [
  { id: 'effen', naam: 'Effen' }, { id: 'streep', naam: 'Streep', de: 'De streep' },
  { id: 'ruit', naam: 'Ruit', de: 'De ruit' }, { id: 'print', naam: 'Print of logo', de: 'De print' },
  { id: 'motief', naam: 'Motief', de: 'Het motief' },
];

// Hoe een kledingstuk valt. bijv: de vorm in een zin ("de ruime jeans").
export const PASVORMEN = [
  { id: 'strak', naam: 'Strak', bijv: 'strakke' }, { id: 'normaal', naam: 'Normaal', bijv: '' },
  { id: 'ruim', naam: 'Ruim', bijv: 'ruime' }, { id: 'baggy', naam: 'Baggy', bijv: 'baggy' },
];
export const heeftPasvorm = cat => ['boven', 'trui', 'broek', 'jas'].includes(cat);

// Hoe vaak je het draagt. Dit kies je zelf, de app houdt niets bij.
export const DRAAG = [{ id: 'vaak', naam: 'Favoriet' }, { id: 'gewoon', naam: 'Gewoon' }, { id: 'weinig', naam: 'Draag ik weinig' }];
export const draagt = i => i.draag || 'gewoon';

export const MATERIALEN = ['Katoen', 'Denim', 'Corduroy', 'Wol', 'Linnen', 'Leer', 'Suède', 'Canvas', 'Fleece', 'Synthetisch', 'Anders'];

// bijv: de vorm in een zin ("het witte overhemd"). neutraal: past bij bijna alles.
export const KLEUREN = [
  { id: 'zwart', naam: 'Zwart', hex: '#1d1d1f', bijv: 'zwarte', neutraal: 1, fam: 'grijs' },
  { id: 'antraciet', naam: 'Antraciet', hex: '#45484c', bijv: 'antraciete', neutraal: 1, fam: 'grijs' },
  { id: 'grijs', naam: 'Grijs', hex: '#8a8d90', bijv: 'grijze', neutraal: 1, fam: 'grijs' },
  { id: 'lichtgrijs', naam: 'Lichtgrijs', hex: '#c3c5c7', bijv: 'lichtgrijze', neutraal: 1, fam: 'grijs' },
  { id: 'wit', naam: 'Wit', hex: '#f6f6f4', bijv: 'witte', neutraal: 1, fam: 'wit' },
  { id: 'ecru', naam: 'Gebroken wit', hex: '#e8dfcc', bijv: 'gebroken witte', neutraal: 1, fam: 'aarde' },
  { id: 'beige', naam: 'Beige', hex: '#cbb793', bijv: 'beige', neutraal: 1, fam: 'aarde' },
  { id: 'camel', naam: 'Camel', hex: '#b58852', bijv: 'camelkleurige', neutraal: 1, fam: 'aarde' },
  { id: 'bruin', naam: 'Bruin', hex: '#67432c', bijv: 'bruine', neutraal: 1, fam: 'aarde' },
  { id: 'marine', naam: 'Marineblauw', hex: '#1f2b45', bijv: 'marineblauwe', neutraal: 1, fam: 'blauw' },
  { id: 'denim', naam: 'Jeansblauw', hex: '#4c6a8b', bijv: 'blauwe', neutraal: 1, fam: 'blauw' },
  { id: 'blauw', naam: 'Blauw', hex: '#2c5cab', bijv: 'blauwe', fam: 'blauw' },
  { id: 'lichtblauw', naam: 'Lichtblauw', hex: '#a8c3df', bijv: 'lichtblauwe', fam: 'blauw' },
  { id: 'turquoise', naam: 'Turquoise', hex: '#3d9997', bijv: 'turquoise', fam: 'turquoise' },
  { id: 'olijf', naam: 'Olijfgroen', hex: '#5e6340', bijv: 'olijfgroene', fam: 'groen' },
  { id: 'groen', naam: 'Groen', hex: '#2f6b45', bijv: 'groene', fam: 'groen' },
  { id: 'bordeaux', naam: 'Bordeauxrood', hex: '#6a1f2d', bijv: 'bordeauxrode', fam: 'rood' },
  { id: 'rood', naam: 'Rood', hex: '#bf2f2d', bijv: 'rode', fam: 'rood' },
  { id: 'roze', naam: 'Roze', hex: '#e2a7b0', bijv: 'roze', fam: 'roze' },
  { id: 'oranje', naam: 'Oranje', hex: '#db792d', bijv: 'oranje', fam: 'oranje' },
  { id: 'geel', naam: 'Geel', hex: '#e4bf43', bijv: 'gele', fam: 'geel' },
  { id: 'paars', naam: 'Paars', hex: '#6a4b8a', bijv: 'paarse', fam: 'paars' },
];

const alles = ['werk', 'school', 'vrij', 'eten', 'feest'];
const dagelijks = ['werk', 'school', 'vrij'];
// w: warmte, g: gelegenheden, f: hoe netjes (1 sportief, 5 formeel), art: lidwoord, mv: meervoud, regen: regenbestendig
const s = (id, naam, art, w, f, g, extra) => ({ id, naam, art, w, f, g, ...extra });

export const CATEGORIEEN = [
  { id: 'boven', naam: 'Bovenstukken', een: 'bovenstuk', subs: [
    s('tshirt', 'T-shirt', 'het', 1, 2, dagelijks),
    s('polo', 'Poloshirt', 'het', 1, 3, ['werk', 'school', 'vrij', 'eten']),
    s('overhemd', 'Overhemd', 'het', 2, 4, alles),
    s('longsleeve', 'Longsleeve', 'de', 2, 2, dagelijks),
    s('tanktop', 'Tanktop', 'de', 1, 1, ['vrij']),
    s('sportshirt', 'Sportshirt', 'het', 1, 1, ['vrij']),
  ] },
  { id: 'trui', naam: 'Truien en vesten', een: 'trui of vest', subs: [
    s('trui', 'Gebreide trui', 'de', 2, 3, alles),
    s('sweater', 'Sweater', 'de', 2, 2, dagelijks),
    s('hoodie', 'Hoodie', 'de', 2, 1, ['school', 'vrij']),
    s('coltrui', 'Coltrui', 'de', 3, 4, alles),
    s('vest', 'Vest', 'het', 2, 3, alles),
    s('cardigan', 'Cardigan', 'de', 2, 3, alles),
    s('spencer', 'Spencer', 'de', 1, 4, alles, { sei: ['lente', 'herfst', 'winter'] }),
    s('fleece', 'Fleecetrui', 'de', 3, 1, ['school', 'vrij']),
  ] },
  { id: 'broek', naam: 'Broeken', een: 'broek', subs: [
    s('jeans', 'Jeans', 'de', 2, 2, alles),
    s('chino', 'Chino', 'de', 2, 3, alles),
    s('cord', 'Corduroybroek', 'de', 2, 3, alles, { mat: 'Corduroy' }),
    s('pantalon', 'Pantalon', 'de', 2, 5, ['werk', 'eten', 'feest']),
    s('cargo', 'Cargobroek', 'de', 2, 2, dagelijks),
    s('jogging', 'Joggingbroek', 'de', 2, 1, ['vrij']),
    s('kort', 'Korte broek', 'de', 1, 2, ['school', 'vrij']),
  ] },
  { id: 'jas', naam: 'Jassen', een: 'jas', subs: [
    s('overshirt', 'Overshirt', 'het', 1, 2, ['werk', 'school', 'vrij', 'eten']),
    s('spijkerjack', 'Spijkerjack', 'het', 1, 2, ['school', 'vrij', 'eten', 'werk']),
    s('bomber', 'Bomberjack', 'het', 2, 2, alles),
    s('leren', 'Leren jas', 'de', 2, 3, alles),
    s('colbert', 'Colbert', 'het', 1, 5, ['werk', 'eten', 'feest']),
    s('bodywarmer', 'Bodywarmer', 'de', 2, 2, dagelijks),
    s('zomerjas', 'Zomerjas', 'de', 1, 2, alles, { sei: ['lente', 'zomer'] }),
    s('tussenjas', 'Tussenjas', 'de', 2, 3, alles, { sei: ['lente', 'herfst'] }),
    s('regenjas', 'Regenjas', 'de', 2, 3, alles, { regen: 1 }),
    s('mantel', 'Lange mantel', 'de', 3, 5, ['werk', 'eten', 'feest']),
    s('winterjas', 'Winterjas', 'de', 3, 3, alles, { regen: 1 }),
  ] },
  { id: 'schoen', naam: 'Schoenen', een: 'schoenen', subs: [
    s('sneakers', 'Sneakers', 'de', 2, 2, alles, { mv: 1 }),
    s('net', 'Nette schoenen', 'de', 2, 5, ['werk', 'eten', 'feest'], { mv: 1 }),
    s('loafers', 'Loafers', 'de', 1, 4, ['werk', 'eten', 'feest'], { mv: 1 }),
    s('boots', 'Boots', 'de', 3, 3, alles, { mv: 1, regen: 1 }),
    s('sport', 'Sportschoenen', 'de', 1, 1, ['vrij', 'school'], { mv: 1 }),
    s('slippers', 'Slippers of sandalen', 'de', 1, 1, ['vrij'], { mv: 1 }),
  ] },
  { id: 'acc', naam: 'Accessoires', een: 'accessoire', subs: [
    s('riem', 'Riem', 'de', 1, 4, alles),
    s('horloge', 'Horloge', 'het', 1, 4, alles),
    s('sjaal', 'Sjaal', 'de', 3, 3, alles),
    s('muts', 'Muts', 'de', 3, 2, dagelijks),
    s('pet', 'Pet', 'de', 1, 1, ['school', 'vrij']),
    s('zonnebril', 'Zonnebril', 'de', 1, 2, dagelijks),
    s('stropdas', 'Stropdas', 'de', 1, 5, ['eten', 'feest', 'werk']),
    s('handschoenen', 'Handschoenen', 'de', 3, 3, alles, { mv: 1 }),
    s('tas', 'Tas', 'de', 1, 3, alles),
    s('sieraad', 'Sieraad', 'het', 1, 3, alles),
  ] },
];

const kaart = lijst => new Map(lijst.map(x => [x.id, x]));
// De indeling die je in de kast ziet. Bovenstukken en truien zijn verdeeld per soort. Voor de outfits blijven het gewoon 'boven' en 'trui'.
const vak = (cat, id, naam, subs) => ({ id: cat + '-' + id, naam, cat, subs });
export const VAKKEN = [
  vak('boven', 'tshirt', 'T-shirts', ['tshirt']), vak('boven', 'lang', 'Lange mouwen', ['longsleeve']), vak('boven', 'polo', 'Poloshirts', ['polo']),
  vak('boven', 'overhemd', 'Overhemden', ['overhemd']), vak('boven', 'tanktop', 'Tanktops', ['tanktop']), vak('boven', 'sport', 'Sportshirts', ['sportshirt']),
  vak('trui', 'trui', 'Truien', ['trui', 'sweater', 'coltrui', 'spencer', 'fleece']), vak('trui', 'hoodie', 'Hoodies', ['hoodie']), vak('trui', 'vest', 'Vesten', ['vest', 'cardigan']),
  ...CATEGORIEEN.filter(c => c.id !== 'boven' && c.id !== 'trui').map(c => ({ id: c.id, naam: c.naam, cat: c.id, subs: c.subs.map(x => x.id) })),
];
export const vakVan = i => VAKKEN.find(v => v.cat === i.cat && v.subs.includes(i.sub)) || VAKKEN.find(v => v.cat === i.cat);

const kl = kaart(KLEUREN), ca = kaart(CATEGORIEEN), ge = kaart(GELEGENHEDEN), pa = kaart(PATRONEN), pv = kaart(PASVORMEN);
const su = new Map(CATEGORIEEN.flatMap(c => c.subs.map(x => [c.id + '/' + x.id, x])));
export const kleur = id => kl.get(id);
export const categorie = id => ca.get(id);
export const gelegenheid = id => ge.get(id);
export const patroon = id => pa.get(id);
export const pasvorm = item => pv.get(item.pasvorm || 'normaal');
export const materiaalBij = (cat, subId) => su.get(cat + '/' + subId)?.mat || '';
export const sub = item => su.get(item.cat + '/' + item.sub);

export function seizoenenBijWarmte(cat, w) {
  if (cat === 'broek' || cat === 'schoen') return w === 1 ? ['lente', 'zomer'] : w === 3 ? ['herfst', 'winter'] : ['lente', 'zomer', 'herfst', 'winter'];
  if (cat === 'boven') return ['lente', 'zomer', 'herfst', 'winter'];
  if (cat === 'acc') return w === 3 ? ['herfst', 'winter'] : ['lente', 'zomer', 'herfst', 'winter'];
  return w === 1 ? ['lente', 'zomer', 'herfst'] : w === 3 ? ['herfst', 'winter'] : ['lente', 'herfst', 'winter'];
}

// Vaste invulling die bij een subcategorie hoort, zodat er weinig te tikken overblijft.
export function voorinvulling(cat, subId) {
  const x = su.get(cat + '/' + subId);
  if (!x) return {};
  const sei = x.sei ? [...x.sei] : subId === 'kort' || subId === 'slippers' || subId === 'tanktop' ? ['zomer'] : seizoenenBijWarmte(cat, x.w);
  return { warmte: x.w, gelegenheden: [...x.g], seizoenen: sei, regen: !!x.regen };
}
