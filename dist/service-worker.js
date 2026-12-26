const CACHE_NAME = 'abhidhamma-cache-v36';
const VAULT_CACHE_NAME = 'abhidhamma-anki-vault-v1';
const PROTECTED_CACHES = new Set([CACHE_NAME, VAULT_CACHE_NAME]);

// App shell files to cache on install. src/offline-assets.ts holds the same list; a unit test compares them.
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './fonts/GentiumBookPlus-Regular.ttf',
  './fonts/GentiumBookPlus-Italic.ttf',
  './img/logo.png',
  './img/icon-192.png',
  './img/icon-512.png',
  './data/manifest.json',
  './data/search/index.json',
  './data/dictionary/pali_core.json',
  './data/dictionary/common_pali.json',
  './data/srs/abhidhamma_cards.json',
  './data/srs/vocabulary.json',
  './data/srs/abhidhammavatara_dataset.json',
  './data/srs/abhidhammavatara_verses.json',
  './data/srs/abhidhammavatara_words.json',
  './data/srs/abhidhammavatara_skeleton.json',
  './data/srs/abhidhammavatara_synonyms.json',
  './data/srs/abhidhammavatara_hints.json',
  './data/dossiers/sukkhavipassaka.html',
  './js/app.js',
  './js/dictionary.js',
  './js/dossier.js',
  './js/export.js',
  './js/graph.js',
  './js/i18n.js',
  './js/logger.js',
  './js/offline-assets.js',
  './js/reader.js',
  './js/search.js',
  './js/side-panel.js',
  './js/selection.js',
  './js/srs.js',
  './js/a11y.js',
  './js/state.js',
  './js/tree.js',
  './js/types.js',
  './js/ai-feature/debate-scenarios.js',
  './js/ai-feature/ui.js',
  './js/ontology/cetasika.js',
  './js/ontology/citta.js',
  './js/ontology/commentary.js',
  './js/ontology/formal_logic.js',
  './js/ontology/kathavatthu.js',
  './js/ontology/kathavatthu_logic.js',
  './js/ontology/sampayoganaya.js',
  './js/abhidhamma-srs/types.js',
  './js/abhidhamma-srs/scheduler.js',
  './js/abhidhamma-srs/offline-store.js',
  './js/abhidhamma-srs/ui.js',
  './js/mnemonic-lab/data.js',
  './js/mnemonic-lab/nary-chapters-data.js',
  './js/mnemonic-lab/chapters/ch0-synthesis.js',
  './js/mnemonic-lab/chapters/ch2-laws.js',
  './js/mnemonic-lab/chapters/ch2-sangaha.js',
  './js/mnemonic-lab/chapters/ch3-pakinnaka.js',
  './js/mnemonic-lab/chapters/ch4-vithi.js',
  './js/mnemonic-lab/chapters/ch5-vithimutta.js',
  './js/mnemonic-lab/chapters/ch6-rupa.js',
  './js/mnemonic-lab/chapters/ch7-granular.js',
  './js/mnemonic-lab/chapters/ch7-samuccaya.js',
  './js/mnemonic-lab/chapters/ch8-paccaya.js',
  './js/mnemonic-lab/chapters/ch9-kammatthana.js',
  './js/mnemonic-lab/chapters/mula-supplements.js',
  './js/mnemonic-lab/engine.js',
  './js/mnemonic-lab/ui.js',
  './js/abhidhammavatara/types.js',
  './js/abhidhammavatara/i18n.js',
  './js/abhidhammavatara/loader.js',
  './js/abhidhammavatara/storage.js',
  './js/abhidhammavatara/study-engine.js',
  './js/abhidhammavatara/game-engine.js',
  './js/abhidhammavatara/study-view.js',
  './js/abhidhammavatara/game-view.js',
  './js/abhidhammavatara/synthesis-types.js',
  './js/abhidhammavatara/synthesis-catalog-dhammas.js',
  './js/abhidhammavatara/synthesis-catalog.js',
  './js/abhidhammavatara/synthesis-engine.js',
  './js/abhidhammavatara/synthesis-challenge.js',
  './js/abhidhammavatara/synthesis-challenge-view.js',
  './js/abhidhammavatara/verse-quest-engine.js',
  './js/abhidhammavatara/verse-quest-types.js',
  './js/abhidhammavatara/verse-quest-view.js',
  './js/abhidhammavatara/reading-view.js',
  './js/abhidhammavatara/skeleton-engine.js',
  './js/abhidhammavatara/tetrad-engine.js',
  './js/abhidhammavatara/confusion-engine.js',
  './js/abhidhammavatara/synthesis-view.js',
  './js/abhidhammavatara/ui.js',
  './js/abhidhammavatara/anki-engine.js',
  './js/abhidhammavatara/anki-view.js',
  './js/abhidhammavatara/anki-choice.js',
  './js/abhidhammavatara/synonyms.js',
];

async function precacheAllData() {
  try {
    const cache = await caches.open(CACHE_NAME);
    const res = await fetch('./data/manifest.json');
    if (!res.ok) return;
    const manifest = await res.json();

    const urlsToCache = [];
    if (manifest.groups) {
      for (const group of Object.values(manifest.groups)) {
        for (const work of group) {
          if (work.parts) {
            for (const part of Object.values(work.parts)) {
              if (part.files) {
                for (const file of part.files) {
                  urlsToCache.push(`./data/works/${work.id}/${file}`);
                }
              }
            }
          }
        }
      }
    }

    const BATCH_SIZE = 3;
    for (let i = 0; i < urlsToCache.length; i += BATCH_SIZE) {
      const batch = urlsToCache.slice(i, i + BATCH_SIZE);
      await Promise.all(batch.map(url =>
        cache.match(url).then(existing => {
          if (existing) return;
          return fetch(url).then(r => {
            if (r.ok) return cache.put(url, r);
          });
        }).catch(() => {})
      ));
    }
  } catch (err) {
    console.error('[SW] Precache error:', err);
  }
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(CORE_ASSETS).catch((err) => { console.error('[SW] Install cache failed:', err); });
    })
  );
});

// The page asks for the corpus once it is idle. waitUntil keeps this worker alive for the download; started from
// "install" without it, the browser could stop the worker half-way.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'precache-corpus') event.waitUntil(precacheAllData());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    let deletedOld = false;
    for (const name of cacheNames) {
      if (!PROTECTED_CACHES.has(name)) {
        deletedOld = true;
        await caches.delete(name);
      }
    }
    await self.clients.claim();
    if (deletedOld) {
      const windowClients = await self.clients.matchAll({ type: 'window' });
      for (const client of windowClients) {
        try {
          await client.navigate(client.url);
        } catch {
          // ignore if navigation not allowed
        }
      }
    }
  })());
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  if (!event.request.url.startsWith('http')) return;

  const url = new URL(event.request.url);
  if (url.pathname.endsWith('/_offline_vault/abhidhamma-anki-progress.json')) {
    event.respondWith(
      caches.open(VAULT_CACHE_NAME).then((c) => c.match(event.request)).then((hit) => {
        if (hit) return hit;
        return new Response('null', { status: 404, headers: { 'Content-Type': 'application/json' } });
      })
    );
    return;
  }
  const isLocalhost = url.hostname === 'localhost' || url.hostname === '127.0.0.1';

  // Network-first on localhost or for app code/HTML/SRS deck so updates appear immediately
  if (isLocalhost || url.pathname.endsWith('.js') || url.pathname.endsWith('.css') || url.pathname.endsWith('.html') || url.pathname.endsWith('abhidhamma_cards.json') || url.pathname === '/') {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse.ok) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseClone);
            });
          }
          return networkResponse;
        })
        // Exact version first: ignoring "?v=" at once could pair a module with another release's.
        .catch(async () => (await caches.match(event.request)) ?? caches.match(event.request, { ignoreSearch: true }))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        fetch(event.request).then((networkResponse) => {
          if (networkResponse.ok) {
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, networkResponse);
            });
          }
        }).catch(() => {});
        return cachedResponse;
      }

      return fetch(event.request).then((networkResponse) => {
        if (networkResponse.ok) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });
        }
        return networkResponse;
      }).catch(() => {
        if (event.request.headers.get('accept')?.includes('text/html')) {
          return caches.match('./index.html', { ignoreSearch: true });
        }
      });
    })
  );
});

