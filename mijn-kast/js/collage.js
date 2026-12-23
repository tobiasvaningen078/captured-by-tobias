// Bepaalt waar elk kledingstuk in de collage komt. Maten in procenten van de breedte (100 breed, 125 hoog).
// Per plek: x, y, breedte, hoogte van het vak, en welk stuk bovenop ligt (z).
const VAKKEN = {
  '': { boven: [5, 7, 54, 54, 3], broek: [54, 26, 41, 90, 2], schoen: [8, 88, 40, 30, 4], acc: [14, 64, 24, 21, 5] },
  trui: { trui: [3, 5, 53, 52, 4], boven: [46, 4, 49, 48, 2], broek: [55, 41, 38, 80, 3], schoen: [9, 91, 39, 28, 5], acc: [15, 62, 26, 25, 6] },
  jas: { jas: [3, 4, 54, 58, 4], boven: [47, 4, 49, 48, 2], broek: [56, 41, 38, 80, 3], schoen: [9, 92, 39, 28, 5], acc: [15, 65, 25, 24, 6] },
  beide: { jas: [2, 3, 50, 55, 4], boven: [53, 3, 44, 42, 2], trui: [29, 38, 45, 44, 5], broek: [62, 38, 36, 82, 3], schoen: [25, 91, 38, 29, 6], acc: [4, 64, 23, 26, 7] },
};
export const HOOGTE = 125;

export function leg(outfit, spiegel) {
  const v = VAKKEN[outfit.jas && outfit.trui ? 'beide' : outfit.jas ? 'jas' : outfit.trui ? 'trui' : ''];
  return Object.entries(v).filter(([p]) => outfit[p]).map(([plek, [x, y, b, h, z]]) => {
    const r = outfit[plek].verh || 0.8; let w = b, hh = b / r;
    if (hh > h) { hh = h; w = h * r; }
    if (outfit[plek].sub === 'kort' && hh > 48) { w *= 48 / hh; hh = 48; }
    if (outfit[plek].sub === 'zonnebril' && w > 21) { hh *= 21 / w; w = 21; }
    let l = x + (b - w) / 2; const t = ['schoen', 'acc'].includes(plek) ? y + (h - hh) / 2 : y;
    if (spiegel) l = 100 - l - w;
    return { plek, l, t, w, h: hh, z };
  });
}
