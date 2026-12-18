// The offline cache: the app itself is fetched fresh when there's a connection (so changes arrive) and from the
// cache when there isn't; map tiles, sky photos, planet maps and the libraries are kept once seen, so the places
// and skies you looked at at home still work in the field with no signal.
const SHELL = 'nsp-shell-v39', TILES = 'nsp-tiles-v1', TILE_MAX = 4000;
const APP = ['./', 'index.html', 'style.css', 'touch.js', 'remote.js', 'app.js', 'detail.js', 'explore.js', 'poi.js', 'space.js', 'eclipse.js', 'lp.js', 'solve.js', 'lib/tz.js',
  'manifest.webmanifest', 'assets/icons/nsp-192.png', 'assets/icons/nsp-512.png', 'assets/icons/nsp-512-maskable.png',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css', 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  'https://cdn.jsdelivr.net/npm/astronomy-engine@2.1.19/astronomy.browser.min.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => Promise.all(APP.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== SHELL && k !== TILES && k !== 'nsp-share').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const isApp = u => u.origin === location.origin && !u.pathname.startsWith('/hips/') && !u.pathname.startsWith('/gaia/') && !u.pathname.includes('/assets/');
const noCache = u => u.pathname.startsWith('/whatis') || /googleapis|gstatic|nominatim|cesium/i.test(u.host);

// Photos shared to the app (Android's Share menu, once it's installed): keep them in a cache, then open the app,
// which picks them up and solves them.
async function takeShare(req) {
  try {
    const form = await req.formData(), files = form.getAll('photos').filter(f => f && f.size), c = await caches.open('nsp-share');
    for (const k of await c.keys()) await c.delete(k);
    for (const [i, f] of files.entries())
      await c.put(new Request(`share/${Date.now()}-${i}`), new Response(f, { headers: { 'content-type': f.type || 'image/jpeg', 'x-name': encodeURIComponent(f.name || `shared-${i + 1}.jpg`) } }));
  } catch (err) { /* open the app anyway; it says nothing came through */ }
  return Response.redirect('./?share=1', 303);
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method === 'POST' && new URL(req.url).pathname.endsWith('/share-target')) { e.respondWith(takeShare(req)); return; }
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (noCache(u)) return;
  if (isApp(u)) {                                            // app files: network first, cache as the fallback
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(r => { if (r.ok) { const cp = r.clone(); caches.open(SHELL).then(c => c.put(req, cp)); } return r; })
      .catch(() => caches.match(req).then(r => r || caches.match('index.html'))));
    return;
  }
  // Everything else (tiles, sky photos, planet maps, libraries): cache first, keep what comes back.
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
    const cp = r.ok ? r.clone() : null;
    if (cp) caches.open(TILES).then(async c => {
      await c.put(req, cp);
      if (Math.random() < 0.02) { const ks = await c.keys(); for (const k of ks.slice(0, Math.max(0, ks.length - TILE_MAX))) c.delete(k); }
    });
    return r;
  })));
});
