// Devo Reflect service worker. It does two jobs:
//
//  1. Push notifications (daily reminders and Brethren activity): shows them
//     and opens the right page when one is tapped.
//  2. Offline use: keeps a copy of the app (page, scripts, fonts, icons) so it
//     opens with no connection, and keeps each Bible book the reader has
//     downloaded, so the built-in versions read offline too.
//
// How the offline copy works:
//  - Every production build runs scripts/build-precache-manifest.js, which
//    writes /precache-manifest.json and puts a version into BUILD_VERSION
//    below. The manifest lists the app itself ("files") and, separately, the
//    Bible book files ("books"). Because this file's bytes change on each
//    deploy, the browser installs the new worker, which downloads "files"
//    into a cache named for that version and then deletes the old cache.
//  - The Bible books are not downloaded here: the app fetches them as they
//    are needed (and downloads the chosen version in the background), and
//    this worker keeps each one the first time it passes through, in a cache
//    that survives deploys. Book files have the content in their names, so a
//    saved one is never out of date; on each deploy the ones the new build no
//    longer has are deleted.
//  - Pages: network first (so a deploy shows up straight away when online),
//    falling back to the saved copy when the network is down or slow.
//  - Everything else from this site except /api/: saved copy first.
//  - /api/ is never cached: it is live data (chapters from publishers, push).
//
// Roll back: replace this file with one that deletes every cache and calls
// self.registration.unregister() (see docs/offline-mode.md).

// Replaced at build time. In development it stays as written, which switches
// the offline copy off so a dev server is never served stale files.
const BUILD_VERSION = "__BUILD_VERSION__";
const OFFLINE_ENABLED = !BUILD_VERSION.startsWith("__");
const CACHE_PREFIX = "devo-app-";
const CACHE_NAME = CACHE_PREFIX + BUILD_VERSION;
// Bible books, kept across deploys
const BOOKS_CACHE = "devo-books";
// Where the current build's list of book files is kept, to clean up after a deploy
const BOOK_LIST = "/__book-files.json";
// The folder the build puts the app's script and the Bible books in
const SCRIPT_DIR = "/_expo/static/js/web/";
// Give up on the network after this long and use the saved page instead
const NAVIGATION_TIMEOUT_MS = 4000;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      if (OFFLINE_ENABLED) {
        const res = await fetch("/precache-manifest.json?v=" + BUILD_VERSION, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error("precache manifest " + res.status);
        const { files, books } = await res.json();
        const cache = await caches.open(CACHE_NAME);
        // All or nothing: if any file fails, the install fails and the
        // previous worker and its cache keep running until the next try.
        await cache.addAll(files);
        await cache.put(BOOK_LIST, new Response(JSON.stringify(books || [])));
      }
      await self.skipWaiting();
    })(),
  );
});

/** Deletes saved Bible books the new build no longer has. */
async function pruneBooks() {
  const list = await (await caches.open(CACHE_NAME)).match(BOOK_LIST);
  if (!list) return;
  const current = new Set(
    (await list.json()).map((u) => new URL(u, self.location.origin).href),
  );
  const books = await caches.open(BOOKS_CACHE);
  for (const request of await books.keys()) {
    if (!current.has(request.url)) await books.delete(request);
  }
}

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      if (OFFLINE_ENABLED) {
        const names = await caches.keys();
        await Promise.all(
          names
            .filter((n) => n.startsWith(CACHE_PREFIX) && n !== CACHE_NAME)
            .map((n) => caches.delete(n)),
        );
        try {
          await pruneBooks();
        } catch {
          // Leftover books are harmless; try again after the next deploy
        }
      }
      await self.clients.claim();
    })(),
  );
});

async function savedPage() {
  return (
    (await caches.match("/index.html")) ||
    (await caches.match("/")) ||
    Response.error()
  );
}

async function networkFirstPage(request) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NAVIGATION_TIMEOUT_MS);
  try {
    const res = await fetch(request, { signal: controller.signal });
    return res;
  } catch {
    return savedPage();
  } finally {
    clearTimeout(timer);
  }
}

/** Saved copy first; a Bible book fetched for the first time is kept. */
async function savedFirst(request, url) {
  const saved = await caches.match(request);
  if (saved) return saved;
  const res = await fetch(request);
  if (res.ok && res.type !== "opaque" && url.pathname.startsWith(SCRIPT_DIR)) {
    const copy = res.clone();
    caches
      .open(BOOKS_CACHE)
      .then((cache) => cache.put(request, copy))
      .catch(() => {});
  }
  return res;
}

self.addEventListener("fetch", (event) => {
  if (!OFFLINE_ENABLED) return;
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  // The worker file itself and its manifest must always come from the network
  if (url.pathname === "/sw.js" || url.pathname === "/precache-manifest.json") return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirstPage(request));
    return;
  }

  event.respondWith(savedFirst(request, url));
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Devo Reflect", {
      body: data.body || "",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: data.tag,
      // A notification replaces an older one with the same tag; alert anyway,
      // or an undismissed morning reminder makes the evening one silent
      renotify: Boolean(data.tag),
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      // Reuse an open Devo Reflect tab if there is one
      for (const w of windows) {
        if (w.url.startsWith(self.location.origin) && "focus" in w) {
          w.navigate(url);
          return w.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
