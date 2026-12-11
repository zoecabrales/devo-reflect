/* global __dirname */
// Browser smoke test: the built web app in a real Chrome, against the local
// Firebase emulators (npm run test:smoke starts them and builds the app).
//
// It signs in, reads a chapter, switches Bible version, then goes offline
// (the server is stopped too) and checks the app still opens and reads.
// It is not a full test of every screen: it catches an app that no longer
// starts, signs in, shows the Bible, or works offline.
//
// Chrome: set CHROME_PATH, otherwise a usual install location is used.

const fs = require("fs");
const http = require("http");
const path = require("path");
const puppeteer = require("puppeteer-core");

const PORT = 5057;
const BASE = `http://localhost:${PORT}`;
const PROJECT = "demo-devo-reflect";
const EMAIL = "smoke@example.test";
const PASSWORD = "smoke-pass-123456";
const ROOT = path.join(__dirname, "..", "..", ".smoke-dist");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ];
  const found = candidates.find((p) => p && fs.existsSync(p));
  if (!found) throw new Error("No Chrome found. Install Chrome or set CHROME_PATH.");
  return found;
}

// Serves the build like Vercel does: files as they are, the app's page for
// any other address, and a 404 for a missing file under /_expo.
const types = {
  ".js": "text/javascript",
  ".html": "text/html",
  ".ttf": "font/ttf",
  ".png": "image/png",
  ".json": "application/json",
  ".ico": "image/x-icon",
};
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split("?")[0]);
  let file = path.join(ROOT, path.normalize(url));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    if (url.startsWith("/_expo/")) {
      res.writeHead(404);
      return res.end();
    }
    file = path.join(ROOT, "index.html");
  }
  const headers = { "content-type": types[path.extname(file)] || "application/octet-stream" };
  if (url.startsWith("/_expo/")) headers["cache-control"] = "public, max-age=31536000, immutable";
  res.writeHead(200, headers);
  fs.createReadStream(file).pipe(res);
});

const post = async (url, body) =>
  (
    await fetch(url, {
      method: "POST",
      headers: { authorization: "Bearer owner", "content-type": "application/json" },
      body: JSON.stringify(body),
    })
  ).json();

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`);
}

/** Polls until fn() returns something truthy, or the time is up. */
async function waitFor(fn, ms = 15000) {
  const start = Date.now();
  let last;
  while (Date.now() - start < ms) {
    try {
      last = await fn();
      if (last) return last;
    } catch {
      // The page may be navigating; try again
    }
    await sleep(250);
  }
  return false;
}

(async () => {
  if (!fs.existsSync(path.join(ROOT, "index.html"))) {
    throw new Error(".smoke-dist is missing. Run: node scripts/build-smoke-app.js");
  }
  await new Promise((r) => server.listen(PORT, "127.0.0.1", r));

  // A verified account in the auth emulator
  const auth = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1";
  const user = await post(`${auth}/accounts:signUp?key=demo-key`, {
    email: EMAIL,
    password: PASSWORD,
    displayName: "Smoke",
  });
  if (!user.localId) throw new Error("Could not create the test account: is the auth emulator running?");
  await post(`${auth}/projects/${PROJECT}/accounts:update`, { localId: user.localId, emailVerified: true });

  const browser = await puppeteer.launch({
    executablePath: findChrome(),
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const page = await browser.newPage();
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(String(e).slice(0, 200)));
  await page.setViewport({ width: 390, height: 800 });

  const bodyText = () => page.evaluate(() => document.body.innerText);
  const firstVerse = () =>
    page.evaluate(() => {
      const verse = [...document.querySelectorAll('[role="button"]')]
        .map((e) => e.innerText.replace(/\n+/g, " "))
        .find((x) => /^1 \S/.test(x));
      return verse || "";
    });
  const chapterUrl = (book, chapter) => `/bible-browser?bookId=${book}&chapter=${chapter}`;
  // In the running app (works offline too): switch screens without a page load
  const open = (book, chapter) =>
    page.evaluate((url) => {
      history.pushState(null, "", url);
      dispatchEvent(new PopStateEvent("popstate"));
    }, chapterUrl(book, chapter));
  // A full page load: slower but reliable on a slow machine. Tries again once,
  // since the first load can still be signing in.
  const load = async (book, chapter, text) => {
    for (let attempt = 0; attempt < 2; attempt++) {
      await page.goto(BASE + chapterUrl(book, chapter), { waitUntil: "domcontentloaded" });
      const ok = await waitFor(async () => (await firstVerse()).includes(text), 30000);
      if (ok) return ok;
    }
    return false;
  };
  const clickText = (text) =>
    page.evaluate((text) => {
      const el = [...document.querySelectorAll("div")].filter((e) => e.textContent === text).pop();
      el?.click();
      return !!el;
    }, text);

  try {
    // 1. The app starts and shows the sign-in page
    await page.goto(`${BASE}/sign-in`, { waitUntil: "networkidle2" });
    const inputs = await waitFor(async () => {
      const found = await page.$$("input");
      return found.length >= 2 ? found : false;
    });
    check("sign-in page shows its fields", !!inputs);
    if (!inputs) throw new Error("cannot go on without the sign-in page");

    // 2. Signing in leads to the app
    await inputs[0].type(EMAIL);
    await inputs[1].type(PASSWORD);
    await inputs[1].press("Enter");
    const signedIn = await waitFor(async () => !page.url().includes("/sign-in"), 20000);
    check("signing in leaves the sign-in page", signedIn, page.url().replace(BASE, ""));

    // 3. A chapter of the default version (ASV) opens
    const john = await load("john", 3, "Now there was a man of the Pharisees");
    check("John 3 opens in ASV", !!john, john ? "" : (await bodyText()).replace(/\n+/g, " | ").slice(0, 120));

    // 4. Switching version shows that version's text
    // The version list can open slowly, so each switch is tried again and is
    // only counted once the text on the page has changed.
    const switchVersion = async (current, name, text) => {
      for (let attempt = 0; attempt < 3; attempt++) {
        await clickText(current);
        await sleep(800);
        await clickText(name);
        const shown = await waitFor(async () => (await firstVerse()).includes(text), 8000);
        if (shown) return true;
      }
      return false;
    };
    const kjv = await switchVersion("ASV", "King James Version (1611)", "There was a man of the Pharisees");
    check("switching to KJV shows the KJV text", kjv);
    const asv = await switchVersion("KJV", "American Standard Version (1901)", "Now there was a man of the Pharisees");
    check("switching back to ASV shows the ASV text", asv);

    // 5. The offline copy installs, and the chosen version downloads
    const worker = await waitFor(
      () => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration("/"))?.active),
      20000,
    );
    check("the offline service worker is active", !!worker);
    const books = await waitFor(
      () =>
        page.evaluate(async () => {
          const n = (await (await caches.open("devo-books")).keys()).length;
          return n >= 60 ? n : 0;
        }),
      45000,
    );
    check("the chosen Bible version is saved for offline use", !!books, books ? `${books} books` : "");

    // 6. Offline: the server is gone as well as the connection
    await page.setOfflineMode(true);
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    await page.reload({ waitUntil: "domcontentloaded" });
    const reopened = await waitFor(async () => (await firstVerse()).includes("Now there was a man of the Pharisees"), 20000);
    check("the app reopens offline", !!reopened, reopened ? "" : (await bodyText()).replace(/\n+/g, " | ").slice(0, 150) + " :: " + page.url().replace(BASE, ""));
    await open("psalms", 23);
    const psalm = await waitFor(async () => (await firstVerse()).includes("Jehovah is my shepherd"), 15000);
    check("another chapter reads offline", !!psalm);
    check("the offline notice shows", (await bodyText()).includes("You're offline"));
    check("no page errors", pageErrors.length === 0, pageErrors.slice(0, 2).join(" | "));
  } finally {
    await browser.close();
    server.close();
  }

  const failed = results.filter((r) => !r.ok).length;
  console.log(failed ? `\n${failed} of ${results.length} checks failed` : `\nAll ${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error("smoke test could not run:", e.message);
  process.exit(1);
});
