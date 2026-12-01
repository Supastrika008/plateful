// Plateful's service worker: keeps a copy of the app so it opens from the
// home screen without internet. Pages are fetched fresh when online (so a
// new version shows up) and from the copy when offline; the app's files
// have a new name for every version, so they are served from the copy.
const cachePrefix = "plateful-";
const cacheName = `${cachePrefix}v1`;
const startPage = "./";

/** The app's own files, as named in the page (assets/index-ab12.js and similar). */
function assetsIn(html) {
  return [...new Set([...html.matchAll(/(?:src|href)="\.?\/?(assets\/[^"]+)"/g)].map((match) => `./${match[1]}`))];
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      const response = await fetch(startPage, { cache: "no-cache" });
      await cache.put(startPage, response.clone());
      await cache.addAll(assetsIn(await response.text()));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith(cachePrefix) && name !== cacheName) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

async function freshPage(request) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok) {
      await cache.put(startPage, response.clone());
      // The new version's files, so it also works offline next time.
      await cache.addAll(assetsIn(await response.clone().text())).catch(() => undefined);
    }
    return response;
  } catch {
    return (await cache.match(startPage)) ?? Response.error();
  }
}

async function savedFile(request) {
  const cache = await caches.open(cacheName);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) {
    return;
  }
  event.respondWith(request.mode === "navigate" ? freshPage(request) : savedFile(request));
});
