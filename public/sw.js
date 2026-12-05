const CACHE_NAME = 'doczi-pwa-shell-v2';
const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/manifest.json',
  '/icon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png'
];

const OFFLINE_FALLBACK_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="#7048F8" />
  <title>Doczi — Offline</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #FAF9FF;
      color: #1D1645;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      padding: 24px;
      box-sizing: border-box;
    }
    .card {
      max-width: 360px;
      width: 100%;
      background: #FFFFFF;
      border: 1px solid rgba(29, 22, 69, 0.12);
      border-radius: 24px;
      padding: 28px 24px;
      text-align: center;
      box-shadow: 0 12px 32px rgba(29, 22, 69, 0.08);
    }
    .logo {
      width: 56px;
      height: 56px;
      border-radius: 16px;
      background: linear-gradient(135deg, #7C56FF, #5C32E8);
      color: #FFFFFF;
      font-weight: 800;
      font-size: 24px;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0 auto 16px;
    }
    h1 {
      font-size: 20px;
      margin: 0 0 8px;
    }
    p {
      font-size: 13px;
      line-height: 1.5;
      color: #6B6785;
      margin: 0 0 20px;
    }
    button {
      width: 100%;
      height: 44px;
      border: none;
      border-radius: 14px;
      background: #7048F8;
      color: #FFFFFF;
      font-weight: 700;
      font-size: 14px;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="logo">D</div>
    <h1>You're Offline</h1>
    <p>Doczi could not reach the network right now. Reconnect to the internet and tap Retry to open your workspace.</p>
    <button onclick="window.location.reload()">Retry Connection</button>
  </div>
</body>
</html>`;

/**
 * Checks whether a request or URL touches private user documents, Firebase tokens,
 * authentication endpoints, or confidential data that must NEVER be placed in public caches.
 */
function isConfidentialOrBypassRequest(request, url) {
  if (request.method !== 'GET') return true;
  if (url.origin !== self.location.origin) return true;

  // Never cache requests carrying Authorization or custom auth headers
  if (request.headers.get('Authorization') || request.headers.get('X-Firebase-Auth')) {
    return true;
  }

  const lowerPath = url.pathname.toLowerCase();
  const lowerSearch = url.search.toLowerCase();

  // Never cache API endpoints, Firebase Auth/Firestore paths, tokens, or generated Office documents
  if (
    lowerPath.startsWith('/api/') ||
    lowerPath.includes('firestore') ||
    lowerPath.includes('identitytoolkit') ||
    lowerPath.includes('securetoken') ||
    lowerPath.includes('__/auth') ||
    lowerPath.includes('__/firebase') ||
    lowerPath.endsWith('.docx') ||
    lowerPath.endsWith('.xlsx') ||
    lowerPath.endsWith('.zip') ||
    lowerSearch.includes('token=') ||
    lowerSearch.includes('oobcode=') ||
    lowerSearch.includes('apikey=')
  ) {
    return true;
  }

  return false;
}

function isCacheableStaticResponse(response) {
  if (!response || response.status !== 200 || response.type !== 'basic') {
    return false;
  }
  const cacheControl = (response.headers.get('Cache-Control') || '').toLowerCase();
  if (cacheControl.includes('no-store') || cacheControl.includes('private')) {
    return false;
  }
  return true;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Strict privacy guard: never intercept or cache confidential user data, tokens, or documents
  if (isConfidentialOrBypassRequest(request, url)) {
    return;
  }

  // Navigation requests: network-first with cached app shell and offline HTML fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (isCacheableStaticResponse(response)) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy));
          }
          return response;
        })
        .catch(() =>
          caches
            .match('/index.html')
            .then((cached) => cached || caches.match('/'))
            .then(
              (cached) =>
                cached ||
                new Response(OFFLINE_FALLBACK_HTML, {
                  status: 200,
                  headers: { 'Content-Type': 'text/html; charset=utf-8' }
                })
            )
        )
    );
    return;
  }

  // Static shell assets (Vite hashed bundles in /assets/, icons, fonts, manifest)
  const isStaticShellAsset =
    PRECACHE_ASSETS.includes(url.pathname) ||
    url.pathname.startsWith('/assets/') ||
    request.destination === 'script' ||
    request.destination === 'style' ||
    request.destination === 'image' ||
    request.destination === 'font' ||
    request.destination === 'manifest';

  if (isStaticShellAsset) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (isCacheableStaticResponse(response)) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
  }
});
