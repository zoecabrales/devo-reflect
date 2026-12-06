# Offline Bible reading (web)

The web app saves a copy of itself in the browser, so the built-in Bible versions
(ASV, KJV, WEB, BBE, YLT) can be read with no connection. Each Bible book is its
own file, downloaded as it is read (the app also downloads the whole chosen
version in the background a few seconds after sign-in, see
`downloadVersion` in `src/services/bible.ts`). The service worker keeps every
book that passes through it, so a version reads offline once it has been
downloaded. A version that was never opened or downloaded shows "Could not load
this chapter" offline.

**Works offline:** opening the app, reading the built-in versions, highlights,
underlines, the chosen version, and the reading position (all stored on the device).

**Needs a connection:** ESV, NASB, NKJV and NLT (they keep their own small
licensed cache), the concordance, journal, prayers, bookmarks (the list is
skipped after 2.5 s), reading plan progress, Brethren, sign-in and sign-up.
A user has to sign in once while online; the session then persists.

## How it works

| Piece | Job |
|---|---|
| `scripts/build-precache-manifest.js` | Runs after `expo export` (see `vercel.json`). Writes `dist/precache-manifest.json` with `files` (the app: page, entry script, fonts, icons, about 7 MB) and `books` (the 330 Bible book scripts, about 20 MB, not downloaded up front), and stamps a version into `dist/sw.js`. It fails the build if anything is off, including finding no book files. |
| `public/sw.js` | On install, downloads the manifest's `files` into a cache named for the version. Pages: network first (4 s limit), then the saved page. Other files from this site: saved copy first; a script fetched for the first time from `/_expo/static/js/web/` (a Bible book) is kept in the `devo-books` cache, which survives deploys. On activate it deletes older app caches and any kept book the new build no longer lists. `/api/` is never cached. Push notification handlers are unchanged. |
| `src/services/offline.ts` | `registerAppServiceWorker()` (called from `app/_layout.tsx`, after the page loads) and the `useOnline()` hook. |
| `src/components/OfflineBanner.tsx` | Shows "You're offline" while the browser has no connection. |
| `app/(tabs)/bible-browser.tsx` | Opening a chapter waits at most 2.5 s for the Firestore bookmark list (`src/utils/withTimeout.ts`), because the chapter text is on the device. |

The version is stamped into `sw.js` on every build. This matters: browsers only
install a new worker when the file's bytes change, so without the stamp a deploy
would never refresh the saved copy.

In development (`npm start`) `sw.js` keeps its `__BUILD_VERSION__` placeholder,
which switches the offline copy off so a dev server is never served stale files.

Each deploy downloads about 7 MB into the cache (the app without the books).
Books have a hash of their content in their name, so a kept one is never stale
and is not downloaded again after a deploy unless its text changed. The browser
should revalidate rather than re-download files it already has; check the network
tab the first time on a real deploy.

## Trying it

Automated: `npm test` runs `tests/unit/serviceWorker.test.ts` (the worker's
logic in a simulated environment) and `tests/unit/withTimeout.test.ts`.

By hand, in Chrome (the Claude Code browser pane cannot register service workers):

1. Build and serve: `npx expo export --platform web --output-dir /tmp/dist-offline`,
   then `node scripts/build-precache-manifest.js /tmp/dist-offline`, then
   `npx serve -s /tmp/dist-offline` (localhost counts as secure for service workers).
2. Open the site, sign in, open a Bible chapter.
3. DevTools, Application, Service Workers: the worker is activated. Cache Storage
   has `devo-app-<version>` with about 50 entries, and `devo-books` fills with up
   to 66 entries (the chosen version) a few seconds after sign-in.
4. Tick **Offline** (Network tab), or stop the server, and reload. The app should
   open; pick Bible and read the chosen version (switching to a version that was
   never downloaded shows the load error). The offline banner shows and a chapter
   appears within about 3 s.
5. Clear site data, load once online, go offline straight away and reload (the
   first-visit case).

## Rolling back

If the worker misbehaves in production, ship this as `public/sw.js` (it removes the
saved copy and the worker on every user's next visit), and remove the
`registerAppServiceWorker` call only after most users have picked it up:

```js
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) =>
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.map((n) => caches.delete(n))))
      .then(() => self.registration.unregister())
      .then(() => self.clients.matchAll())
      .then((clients) => clients.forEach((c) => c.navigate(c.url))),
  ),
);
```

This also removes push handling, so users would need to turn notifications on
again; keep the `push` and `notificationclick` handlers in the rollback file if
that matters.

## Limits

- Safari can delete site data after about a week without use unless the app is
  added to the Home Screen. Code can't change that.
- Web only. The iOS and Android builds are untouched.
- Firestore-backed screens are not made offline-capable here.
