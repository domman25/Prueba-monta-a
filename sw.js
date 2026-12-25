// Guarda la app y los mapas vistos para usarlos sin cobertura
const APP = 'rutas-app-17', MAPAS = 'rutas-mapas-1';
const LEAFLET = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/';
const BASE = ['./', 'index.html', 'extras.js', 'mejoras.js', 'nuevas.js', 'final.js', 'orden.js', 'monte.js', 'mas.js', 'grupo.js', 'cuenta.js', 'fuentes.js',
  'fuentes/barlow-latin-400.woff2', 'fuentes/barlow-latin-600.woff2', 'fuentes/barlow-latin-700.woff2',
  'fuentes/barlow-condensed-600.woff2', 'fuentes/barlow-condensed-700.woff2', LEAFLET + 'leaflet.min.js', LEAFLET + 'leaflet.min.css'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(BASE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin === location.origin) {
    // Primero internet, para ver siempre la última versión. Con mala señal, a los 4 s la copia guardada
    const red = fetch(e.request).then(r => {
      if (r.ok) { const copia = r.clone(); caches.open(APP).then(c => c.put(e.request, copia)); }
      return r;
    });
    const copia = () => caches.match(e.request, { ignoreSearch: true });
    const lenta = new Promise(r => setTimeout(r, 4000)).then(copia).then(g => g || red);
    e.respondWith(Promise.race([red, lenta]).catch(copia));
  } else if (url.hostname === 'cdnjs.cloudflare.com' ||
             url.hostname.endsWith('opentopomap.org') || url.hostname === 'tile.waymarkedtrails.org' || url.pathname.startsWith('/wmts/')) {
    const nombre = url.hostname === 'cdnjs.cloudflare.com' ? APP : MAPAS;
    e.respondWith(caches.match(e.request).then(guardado => guardado || fetch(e.request).then(r => {
      if (r.ok) {
        const copia = r.clone();
        caches.open(nombre).then(async c => {
          await c.put(e.request, copia);
          if (nombre !== MAPAS) return;
          const claves = await c.keys();
          await Promise.all(claves.slice(0, Math.max(0, claves.length - 1500)).map(k => c.delete(k)));
        });
      }
      return r;
    })));
  }
});
