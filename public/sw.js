/*
 * Scriptorian's service worker: the app opens offline, and every chapter, dictionary page and
 * insight you have opened stays readable without a connection.
 *
 * - Pages: network first, so a new deploy shows at once; the last copy of the app when offline.
 * - /assets/ (hashed file names, never change): cache first.
 * - Data (/scriptures, /dictionary, /stats, /insights, /summaries, /easton, /hymns, /chapters): served from the cache
 *   at once and refreshed in the background.
 * Nothing from other sites (sign-in, Firestore, the study companion) is touched.
 */
const VERSION = "v5";
const SHELL = `shell-${VERSION}`;
const ASSETS = `assets-${VERSION}`;
const DATA = `data-${VERSION}`;
const DATA_PATHS = ["/scriptures/", "/dictionary/", "/stats/", "/insights/", "/summaries/", "/easton/", "/embeddings/", "/models/", "/originals/", "/hymns/", "/chapters/"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((c) => c.addAll(["/", "/favicon.svg", "/manifest.webmanifest", "/scriptures/index.json"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  const keep = new Set([SHELL, ASSETS, DATA]);
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => !keep.has(n)).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/__/")) return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(SHELL).then((c) => c.put("/", copy));
          }
          return res;
        })
        .catch(() => caches.match("/", { cacheName: SHELL }).then((r) => r || Response.error())),
    );
    return;
  }

  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(
      caches.open(ASSETS).then((c) =>
        c.match(req).then(
          (hit) =>
            hit ||
            fetch(req).then((res) => {
              if (res.ok) c.put(req, res.clone());
              return res;
            }),
        ),
      ),
    );
    return;
  }

  if (DATA_PATHS.some((p) => url.pathname.startsWith(p))) {
    event.respondWith(
      caches.open(DATA).then((c) =>
        c.match(req).then((hit) => {
          const fresh = fetch(req)
            .then((res) => {
              if (res.ok) c.put(req, res.clone());
              return res;
            })
            .catch(() => hit || Response.error());
          if (hit) {
            event.waitUntil(fresh.then(() => undefined, () => undefined));
            return hit;
          }
          return fresh;
        }),
      ),
    );
  }
});
