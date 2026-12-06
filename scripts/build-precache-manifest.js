// Runs after `expo export --platform web` (see vercel.json buildCommand).
//
// 1. Lists the files of the app in dist/precache-manifest.json, so the service
//    worker (public/sw.js) can save it for offline use. The Bible books (the
//    other scripts in _expo/static/js/web, next to the app's entry script)
//    are listed apart under "books" and not downloaded up front: the app
//    fetches them as they are read, and the worker keeps them as they pass.
// 2. Stamps a version, made from the files' contents, into dist/sw.js. The
//    browser only installs a new worker when sw.js changes, so without this a
//    deploy would never refresh the saved copy.
//
// Exits with an error when anything is off, so a broken build is never
// deployed with a worker that cannot cache.
//
// Usage: node scripts/build-precache-manifest.js [distDir]

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const distDir = path.resolve(process.argv[2] || "dist");
const PLACEHOLDER = "__BUILD_VERSION__";
// Files that must not be saved: the worker itself, this manifest, export notes
const SKIP = new Set(["sw.js", "precache-manifest.json", "metadata.json", ".DS_Store"]);

function fail(message) {
  console.error("build-precache-manifest: " + message);
  process.exit(1);
}

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.isFile() && !SKIP.has(entry.name)) out.push(full);
  }
  return out;
}

if (!fs.existsSync(path.join(distDir, "index.html"))) {
  fail(`${distDir} has no index.html. Run "npx expo export --platform web" first.`);
}
const swPath = path.join(distDir, "sw.js");
if (!fs.existsSync(swPath)) fail("dist/sw.js is missing (it comes from public/sw.js).");
const sw = fs.readFileSync(swPath, "utf8");
if (!sw.includes(PLACEHOLDER)) fail(`dist/sw.js has no ${PLACEHOLDER} placeholder.`);

const allFiles = walk(distDir)
  .map((full) => path.relative(distDir, full).split(path.sep).join("/"))
  .sort();

// Scripts that are not the app's entry script are loaded on demand: the Bible
// books, and the plant artwork (one file per species). Both are handled the
// same way and listed under "books".
const SCRIPT_DIR = "_expo/static/js/web/";
const isBook = (rel) =>
  rel.startsWith(SCRIPT_DIR) && rel.endsWith(".js") && !path.basename(rel).startsWith("entry-");
const files = allFiles.filter((rel) => !isBook(rel));
const bookFiles = allFiles.filter(isBook);
if (bookFiles.length === 0) {
  fail("no Bible book files found in " + SCRIPT_DIR + ": did the book loading change?");
}
if (!files.some((rel) => rel.startsWith(SCRIPT_DIR + "entry-"))) {
  fail("no entry script found in " + SCRIPT_DIR);
}

const hash = crypto.createHash("sha1");
for (const rel of allFiles) {
  const content = fs.readFileSync(path.join(distDir, rel));
  hash.update(rel + ":" + crypto.createHash("sha1").update(content).digest("hex") + "\n");
}
const version = hash.digest("hex").slice(0, 12);

// URLs must be spelled exactly as the browser will request them, or the saved
// copy is never found (e.g. fonts under /assets/node_modules/@expo-google-fonts
// are requested with a literal "@", not "%40"). new URL() applies the same
// rules the browser does.
const toUrl = (rel) => new URL("/" + rel, "http://localhost").pathname;
// "/" is the page itself (the host serves index.html for it).
const urls = ["/", ...files.map(toUrl)];
const bookUrls = bookFiles.map(toUrl);

fs.writeFileSync(
  path.join(distDir, "precache-manifest.json"),
  JSON.stringify({ version, files: urls, books: bookUrls }),
);
fs.writeFileSync(swPath, sw.split(PLACEHOLDER).join(version));

const size = (list) => list.reduce((n, rel) => n + fs.statSync(path.join(distDir, rel)).size, 0);
const mb = (list) => (size(list) / 1048576).toFixed(1);
console.log(
  `build-precache-manifest: version ${version}, ${urls.length} app files (${mb(files)} MB) saved up front, ` +
    `${bookUrls.length} Bible books (${mb(bookFiles)} MB) saved as they are read`,
);
