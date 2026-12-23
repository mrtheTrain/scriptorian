/*
 * Scriptorian's service worker: the app opens offline, and every chapter, dictionary page and
 * insight you have opened stays readable without a connection.
 *
 * - Pages: network first, so a new deploy shows at once; the last copy of the app when offline.
 * - The logo and the manifest: the same.
 * - /assets/ (hashed file names, never change): cache first.
 * - Data (/scriptures, /dictionary, /stats, /insights, /summaries, /easton, /hymns, /chapters, /games): network first, so a
 *   correction shows at once; the saved copy when offline, or when the network takes longer than WAIT.
 * - The search model and its vectors (/models, /embeddings; large, seldom changed): the saved copy at once, refreshed
 *   in the background.
 * Nothing from other sites (sign-in, Firestore, the study companion) is touched.
 */
const VERSION = "v7";
const SHELL = `shell-${VERSION}`;
const ASSETS = `assets-${VERSION}`;
const DATA = `data-${VERSION}`;
const DATA_PATHS = ["/scriptures/", "/dictionary/", "/stats/", "/insights/", "/summaries/", "/easton/", "/embeddings/", "/models/", "/originals/", "/hymns/", "/chapters/", "/games/"];
const SHELL_FILES = ["/favicon.svg", "/manifest.webmanifest"];
const LARGE_PATHS = ["/embeddings/", "/models/"];
/** How long to wait for the network, in milliseconds, before showing the saved copy of a data file. */
const WAIT = 1000;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((c) => c.addAll(["/", ...SHELL_FILES, "/scriptures/index.json"]))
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

  if (SHELL_FILES.includes(url.pathname)) {
    event.respondWith(fetch(req).catch(() => caches.match(url.pathname, { cacheName: SHELL }).then((r) => r || Response.error())));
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
          // "no-cache" asks the server whether the browser's own copy is still current; if it is, nothing is downloaded.
          const fresh = fetch(req, { cache: "no-cache" })
            .then((res) => {
              if (res.ok) c.put(req, res.clone());
              return res.ok || !hit ? res : hit;
            })
            .catch(() => hit || Response.error());
          if (!hit) return fresh;
          event.waitUntil(fresh.then(() => undefined, () => undefined));
          if (LARGE_PATHS.some((p) => url.pathname.startsWith(p))) return hit;
          return Promise.race([fresh, new Promise((done) => setTimeout(() => done(hit), WAIT))]);
        }),
      ),
    );
  }
});
