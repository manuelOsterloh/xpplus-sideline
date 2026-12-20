const CACHE = "sideline-shell-__VERSION__";
const INDEX = "/index.html";
const SHELL_HTML = __INDEX_HTML__;
const INTEGRITY = __ASSETS__;
const ASSETS = Object.keys(INTEGRITY);
// Load the immutable code package once with the worker, even when no page is
// running. An older browser can still install directly using SRI requests.
if (typeof DecompressionStream === "function") importScripts("__CODE_PATH__");
const CODE = self.offlineCode || {};
const coreFile = (url) => url in INTEGRITY && url.startsWith("/_nuxt/") && /\.(js|css)$/.test(url);
const assetRequest = (url) =>
  new Request(url, { cache: "reload", integrity: INTEGRITY[url] });

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(CACHE);
        await populate(cache, ASSETS);
        // Never switch versions automatically during an open game.
      } catch (error) {
        await caches.delete(CACHE);
        throw error;
      }
    })(),
  );
});

// A waiting update has already populated its own cache. Never delete that
// version or a bundle that another tab may still be using.
async function cleanPrevious(bootClient) {
  const keys = await caches.keys();
  const pages = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  if (pages.length && (!bootClient || pages.some((page) => page.id !== bootClient))) return;
  if (self.registration.installing || self.registration.waiting) return;
  await Promise.allSettled(keys
    .filter((name) => name.startsWith("sideline-shell-") && name !== CACHE)
    .map((name) => caches.delete(name)));
}

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      await cleanPrevious();
      await self.clients.claim();
    })(),
  );
});

// Checks can arrive together on activation, reconnect or return to the app.
// Share work and only download missing files of the exact installed version.
let checking;
async function intact(response, url) {
  if (!response?.ok) return false;
  try {
    const bytes = await response.arrayBuffer();
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    return "sha256-" + btoa(String.fromCharCode(...digest)) === INTEGRITY[url];
  } catch {
    return false;
  }
}

// Recover boot files before Vue runs. Waiting for CHECK_READY is too late
// when the file that would send that message cannot load.
async function packedResponse(url) {
  if (url === INDEX) return new Response(SHELL_HTML, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" },
  });
  const compressed = Uint8Array.from(atob(CODE[url]), (c) => c.charCodeAt(0));
  const stream = new Response(compressed).body.pipeThrough(new DecompressionStream("gzip"));
  const type = url.endsWith(".js") ? "text/javascript" : "text/css";
  const response = new Response(await new Response(stream).arrayBuffer(), {
    headers: { "Content-Type": type + "; charset=utf-8" },
  });
  if (!await intact(response.clone(), url)) throw Error("Invalid offline code");
  return response;
}

async function populate(cache, files) {
  const requests = [];
  for (const url of files) {
    if (url === INDEX || CODE[url])
      await cache.put(url, await packedResponse(url));
    else requests.push(assetRequest(url));
  }
  if (requests.length) await cache.addAll(requests);
}

async function cachedEntry(cache, url) {
  try {
    const response = await cache?.match(url);
    if (response && await intact(response.clone(), url)) return response;
  } catch { /* a bad cache entry can also fail while being read */ }
  const replacement = url === INDEX || CODE[url]
    ? await packedResponse(url)
    : await fetch(assetRequest(url));
  try { await cache?.put(url, replacement.clone()); } catch { /* usable even with a full cache */ }
  return replacement;
}

async function ensureReady() {
  const cache = await caches.open(CACHE);
  const matches = await Promise.all(ASSETS.map(async (url) => intact(await cache.match(url), url)));
  const missing = ASSETS.filter((_, i) => !matches[i]);
  if (!missing.length) return true;
  await populate(cache, missing);
  return (await Promise.all(missing.map(async (url) => intact(await cache.match(url), url)))).every(Boolean);
}
self.addEventListener("message", (event) => {
  if (event.data === "ACTIVATE") event.waitUntil(self.skipWaiting());
  if (event.data === "CLEAN_PREVIOUS" && event.source?.id)
    event.waitUntil(cleanPrevious(event.source.id));
  if (event.data === "CHECK_READY") {
    checking ??= ensureReady().catch(() => false).finally(() => { checking = null; });
    event.waitUntil(checking.then((ready) =>
      event.source?.postMessage({ type: "OFFLINE_READY", ready, files: ASSETS.length }),
    ));
  }
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE).catch(() => undefined);
      if (request.mode === "navigate") return cachedEntry(cache, INDEX);
      if (coreFile(url.pathname)) return cachedEntry(cache, url.pathname);
      const cached = await cache?.match(url.pathname);
      if (cached) return cached;
      // Older open clients may still need their content-addressed chunks.
      if (url.pathname.startsWith("/_nuxt/")) {
        const previous = await caches.match(request);
        if (previous) return previous;
      }
      return fetch(request);
    })(),
  );
});
