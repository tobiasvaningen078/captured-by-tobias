// Haalt de app eerst van internet (altijd de nieuwste versie) en anders uit de opslag.
// De grote bestanden voor het uitknippen en de stylist veranderen niet en komen meteen uit de opslag.
const CACHE = 'mijn-kast-v1';
const SCHIL = ['./', 'app.css', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'fonts/archivo.woff2',
  ...['ai', 'app', 'backup', 'bewaard', 'collage', 'data', 'db', 'egaal', 'formulier', 'foto', 'google', 'inpakken', 'kaart', 'kast', 'kenner', 'knip-worker', 'knippen', 'koffer', 'netter', 'outfits', 'rand', 'regels', 'store', 'stylist', 'tegoed', 'ui', 'voorbeelden', 'wachtrij', 'weer'].map(n => `js/${n}.js`)];
const GROOT = ['vendor/ort.wasm.min.js', 'vendor/ort-wasm-simd.wasm', 'vendor/u2netp.onnx', 'vendor/anthropic-1.25.0.mjs'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE)
  .then(c => c.addAll(SCHIL.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(k => Promise.all(k.filter(n => n.startsWith('mijn-kast-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));

// Vult aan wat ontbreekt. Andere apps op hetzelfde adres kunnen de opslag namelijk legen.
self.addEventListener('message', e => {
  if (e.data !== 'bijvullen') return;
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    for (const f of [...SCHIL, ...GROOT]) if (!await c.match(f)) await c.add(f).catch(() => {});
  })());
});

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), groot = u.pathname.includes('/vendor/');
    if (groot) { const hit = await c.match(e.request); if (hit) return hit; }
    try {
      const stop = new AbortController(), t = groot ? 0 : setTimeout(() => stop.abort(), 4000);
      const r = await fetch(e.request, groot ? {} : { cache: 'no-cache', signal: stop.signal });
      clearTimeout(t);
      if (r.ok) e.waitUntil(c.put(e.request, r.clone()));
      return r;
    } catch { return await c.match(e.request, { ignoreSearch: true }) || Response.error(); }
  })());
});
