'use strict';
/* Service worker v16: atualizacao agressiva. Shell network-first (cache so offline), videos cache-first. */
const CACHE = 'treino-dieta-hiu-v16';
const SHELL = [
  './',
  'index.html',
  'style.css',
  'app.js',
  'manifest.webmanifest',
  'icons/icon.svg'
];

const VIDEOS = [
  'videos/supino-reto.mp4.b64',
  'videos/remada-baixa.mp4.b64',
  'videos/desenvolvimento-halteres.mp4.b64',
  'videos/puxada-frontal.mp4.b64',
  'videos/rosca-direta.mp4.b64',
  'videos/triceps-corda.mp4.b64',
  'videos/agachamento-livre.mp4.b64',
  'videos/leg-press.mp4.b64',
  'videos/cadeira-extensora.mp4.b64',
  'videos/agachamento-bulgaro.mp4.b64',
  'videos/panturrilha-pe.mp4.b64',
  'videos/prancha.mp4.b64',
  'videos/supino-inclinado.mp4.b64',
  'videos/remada-unilateral-maquina.mp4.b64',
  'videos/crucifixo-maquina.mp4.b64',
  'videos/elevacao-lateral.mp4.b64',
  'videos/rosca-martelo.mp4.b64',
  'videos/triceps-testa.mp4.b64',
  'videos/face-pull.mp4.b64',
  'videos/terra-romeno.mp4.b64',
  'videos/hip-thrust.mp4.b64',
  'videos/mesa-flexora.mp4.b64',
  'videos/cadeira-abdutora.mp4.b64',
  'videos/panturrilha-sentado.mp4.b64',
  'videos/esteira-real-v9.mp4.b64',
];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE).then(cache =>
      Promise.allSettled(SHELL.map(u => cache.add(new Request(u, { cache: 'reload' }))))
        .then(() => Promise.allSettled(VIDEOS.map(v => cache.add(v))))
    )
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

const SHELL_RE = /(\/|index\.html|app\.js|style\.css|manifest\.webmanifest)$/;

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const isShell = request.mode === 'navigate' || SHELL_RE.test(url.pathname);
  if (isShell) {
    // Network-first: sempre busca a versao nova; cache apenas como fallback offline.
    event.respondWith(
      fetch(request, { cache: 'no-cache' })
        .then(response => {
          if (response && response.ok) {
            const copy = response.clone();
            const key = request.mode === 'navigate' ? 'index.html' : request;
            caches.open(CACHE).then(cache => cache.put(key, copy));
          }
          return response;
        })
        .catch(() => caches.match(request, { ignoreSearch: true })
          .then(cached => cached || caches.match('index.html')))
    );
    return;
  }

  // Videos e icones: cache-first (offline na academia). Midia trocada DEVE ganhar nome versionado novo (ex.: esteira-real-v9), senao o cache-first serve o arquivo antigo.
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(cached => {
      const network = fetch(request).then(response => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then(cache => cache.put(request, copy));
        }
        return response;
      }).catch(() => cached);
      return cached || network;
    })
  );
});
