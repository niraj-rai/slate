/* The app's service worker — generated at build time from sw-template.js (see vite.config.ts). */
const VERSION = '__VERSION__';
// where the app is served from: '/', or a folder such as '/slate/'
const BASE = '__BASE__';
// the app shell: page, entry code and styles, fonts and icons — enough to open offline
const PRECACHE = __PRECACHE__;
// every file of this build, so files from older builds can be dropped
const ALL = new Set(__ALL__);
const SHELL = `xd-shell-${VERSION}`;
const RUNTIME = 'xd-runtime';
// servers often send `Vary: Origin`; module scripts carry an Origin header the precache requests lack
const MATCH = { ignoreVary: true };

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)));
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key.startsWith('xd-shell-') && key !== SHELL) await caches.delete(key);
      // lazily cached chunks (icon packs, layout engine…) from older builds
      const runtime = await caches.open(RUNTIME);
      for (const req of await runtime.keys()) if (!ALL.has(new URL(req.url).pathname)) await runtime.delete(req);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // APIs and imports go straight to the network

  // pages: the newest version when online, the cached app when offline
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(async () => (await caches.match(url.pathname === `${BASE}oauth-callback.html` ? req : `${BASE}index.html`, MATCH)) || Response.error()),
    );
    return;
  }

  // built files have content hashes, so a cached copy never goes stale
  if (url.pathname.startsWith(`${BASE}assets/`)) {
    event.respondWith(
      caches.match(req, MATCH).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(RUNTIME).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  // icons, manifest and other public files: cached copy now, refreshed in the background
  event.respondWith(
    caches.match(req, MATCH).then((hit) => {
      const fresh = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(RUNTIME).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => hit || Response.error());
      event.waitUntil(fresh.then(() => {}, () => {}));
      return hit || fresh;
    }),
  );
});
