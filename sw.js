// Front Page offline reading: keep the last edition so the app opens with no signal (subway, flights).
// Network first for everything; the cache is only a fallback. Same-site files only, never pictures
// from other sites. Story threads you opened are kept too (the newest 150). Saved stories' offline
// copies (fp-read-*) are written by the page itself and never cleared here.
const CACHE = "fp-v1", THREADS = "fp-threads-v1";
self.addEventListener("install", e => { self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => ![CACHE, THREADS].includes(k) && !k.startsWith("fp-read")).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
async function trim(name, max) {
  const c = await caches.open(name), keys = await c.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - max))) await c.delete(k);
}
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  const thread = url.pathname.includes("/data/d/");
  const key = url.origin + url.pathname;  // stories.json?t=… is one entry
  e.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res.ok) {
        const copy = res.clone();
        e.waitUntil(caches.open(thread ? THREADS : CACHE).then(c => c.put(key, copy)).then(() => thread && trim(THREADS, 150)));
      }
      return res;
    } catch (err) {
      const hit = await caches.match(key) || (req.mode === "navigate" && await caches.match(url.origin + url.pathname.replace(/[^/]*$/, "")));
      if (hit) return hit;
      throw err;
    }
  })());
});
