// Runs public/sw.js in a simulated service-worker environment (no browser), to
// check the offline copy logic: what it saves, what it serves, and what it
// leaves alone. It does not replace trying the real thing in a browser.
import { readFileSync } from "fs";
import { join } from "path";
import vm from "vm";

const SOURCE = readFileSync(join(__dirname, "../../public/sw.js"), "utf8");
const ORIGIN = "http://app.test";

type Handler = (event: any) => void;

function absolute(input: string | { url: string }): string {
  return new URL(typeof input === "string" ? input : input.url, ORIGIN).href;
}

/** In-memory stand-in for the Cache Storage API. */
function makeCaches() {
  const stores = new Map<string, Map<string, Response>>();
  const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name)!;
    return {
      addAll: async (urls: string[]) => {
        const fetched: [string, Response][] = [];
        for (const u of urls) {
          const res = await (globalThis as any).__fetch(absolute(u));
          if (!res.ok) throw new Error(`addAll ${u} -> ${res.status}`);
          fetched.push([absolute(u), res]);
        }
        fetched.forEach(([u, r]) => store.set(u, r));
      },
      put: async (input: string | { url: string }, res: Response) => {
        store.set(absolute(input), res);
      },
      match: async (input: string | { url: string }) => store.get(absolute(input))?.clone(),
      keys: async () => [...store.keys()].map((url) => ({ url })),
      delete: async (input: string | { url: string }) => store.delete(absolute(input)),
    };
  };
  return {
    stores,
    open,
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
    match: async (input: string | { url: string }) => {
      const key = absolute(input);
      for (const store of stores.values()) {
        const hit = store.get(key);
        if (hit) return hit.clone();
      }
      return undefined;
    },
  };
}

type Net = (url: string) => Response | Promise<Response>;

function loadWorker(version: string, net: Net) {
  const handlers: Record<string, Handler> = {};
  const caches = makeCaches();
  const fetchCalls: string[] = [];
  const doFetch = async (input: string | { url: string }) => {
    const url = absolute(input);
    fetchCalls.push(url);
    return net(url);
  };
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, fn: Handler) => (handlers[type] = fn),
    skipWaiting: jest.fn(async () => {}),
    clients: { claim: jest.fn(async () => {}), matchAll: async () => [] },
    registration: { showNotification: jest.fn() },
  };
  (globalThis as any).__fetch = doFetch;
  const context = vm.createContext({
    self,
    caches,
    fetch: (input: any) => doFetch(input),
    URL,
    Response,
    AbortController,
    setTimeout,
    clearTimeout,
  });
  vm.runInContext(SOURCE.split("__BUILD_VERSION__").join(version), context);

  const lifecycle = async (type: "install" | "activate") => {
    let pending: Promise<unknown> = Promise.resolve();
    handlers[type]({ waitUntil: (p: Promise<unknown>) => (pending = p) });
    await pending;
  };
  const request = (path: string, mode = "no-cors", method = "GET") => {
    let answer: Promise<Response> | undefined;
    handlers.fetch({
      request: { url: ORIGIN + path, mode, method },
      respondWith: (p: Promise<Response>) => (answer = p),
    });
    return answer;
  };
  return { handlers, caches, fetchCalls, self, lifecycle, request };
}

const MANIFEST = {
  version: "v1",
  files: [
    "/",
    "/index.html",
    "/_expo/static/js/web/entry-abc.js",
    "/assets/node_modules/@expo-google-fonts/oswald/700Bold/Oswald_700Bold.ttf",
  ],
  books: ["/_expo/static/js/web/john-aaa.js", "/_expo/static/js/web/psalms-bbb.js"],
};

function okNet(overrides: Record<string, Response> = {}): Net {
  return (url) => {
    const path = new URL(url).pathname;
    if (overrides[path]) return overrides[path];
    if (path === "/precache-manifest.json") return Response.json(MANIFEST);
    return new Response("from network: " + path);
  };
}

describe("service worker: install and activate", () => {
  it("saves every file in the manifest under a versioned cache", async () => {
    const w = loadWorker("v1", okNet());
    await w.lifecycle("install");
    expect([...w.caches.stores.keys()]).toEqual(["devo-app-v1"]);
    const saved = [...w.caches.stores.get("devo-app-v1")!.keys()];
    // The app's files, plus the list of Bible book files kept for cleaning up
    expect(saved).toHaveLength(MANIFEST.files.length + 1);
    // The Bible books are not downloaded up front
    expect(saved.some((u) => u.includes("john-aaa"))).toBe(false);
    expect(w.fetchCalls.some((u) => u.includes("john-aaa"))).toBe(false);
    expect(saved).toContain(
      ORIGIN + "/assets/node_modules/@expo-google-fonts/oswald/700Bold/Oswald_700Bold.ttf",
    );
    expect(w.self.skipWaiting).toHaveBeenCalled();
  });

  it("fails the install if the manifest is missing, keeping the old worker", async () => {
    const w = loadWorker("v1", (url) =>
      new URL(url).pathname === "/precache-manifest.json"
        ? new Response("nope", { status: 404 })
        : new Response("ok"),
    );
    await expect(w.lifecycle("install")).rejects.toThrow();
    expect(w.self.skipWaiting).not.toHaveBeenCalled();
  });

  it("fails the install if any file cannot be downloaded", async () => {
    const w = loadWorker("v1", okNet({ "/index.html": new Response("x", { status: 500 }) }));
    await expect(w.lifecycle("install")).rejects.toThrow();
  });

  it("deletes older app caches on activate and leaves others alone", async () => {
    const w = loadWorker("v2", okNet());
    await w.caches.open("devo-app-v1");
    await w.caches.open("something-else");
    await w.caches.open("devo-app-v2");
    await w.lifecycle("activate");
    expect([...w.caches.stores.keys()].sort()).toEqual(["devo-app-v2", "something-else"]);
    expect(w.self.clients.claim).toHaveBeenCalled();
  });
});

describe("service worker: serving requests", () => {
  async function installed(net: Net = okNet()) {
    const w = loadWorker("v1", net);
    await w.lifecycle("install");
    w.fetchCalls.length = 0;
    return w;
  }

  it("serves saved files without touching the network", async () => {
    const w = await installed();
    const res = await w.request("/_expo/static/js/web/entry-abc.js");
    expect(await res!.text()).toBe("from network: /_expo/static/js/web/entry-abc.js");
    expect(w.fetchCalls).toEqual([]);
  });

  it("finds a font whose URL contains a literal @", async () => {
    const w = await installed();
    const res = await w.request(
      "/assets/node_modules/@expo-google-fonts/oswald/700Bold/Oswald_700Bold.ttf",
    );
    expect(res).toBeDefined();
    expect(w.fetchCalls).toEqual([]);
  });

  it("falls back to the network for files it did not save", async () => {
    const w = await installed();
    const res = await w.request("/something-new.png");
    expect(await res!.text()).toBe("from network: /something-new.png");
    expect(w.fetchCalls).toEqual([ORIGIN + "/something-new.png"]);
  });

  it("never handles /api/ requests", async () => {
    const w = await installed();
    expect(w.request("/api/chapter?x=1")).toBeUndefined();
  });

  it("never handles non-GET requests, the worker file or its manifest", async () => {
    const w = await installed();
    expect(w.request("/anything", "no-cors", "POST")).toBeUndefined();
    expect(w.request("/sw.js")).toBeUndefined();
    expect(w.request("/precache-manifest.json")).toBeUndefined();
  });

  it("ignores other sites", async () => {
    const w = await installed();
    let answered = false;
    w.handlers.fetch({
      request: { url: "https://example.com/x.js", mode: "no-cors", method: "GET" },
      respondWith: () => (answered = true),
    });
    expect(answered).toBe(false);
  });

  it("opens pages from the network when online", async () => {
    const w = await installed(okNet({ "/home": new Response("fresh page") }));
    const res = await w.request("/home", "navigate");
    expect(await res!.text()).toBe("fresh page");
  });

  it("opens the saved page when the network is down", async () => {
    const w = await installed();
    const offline = loadWorker("v1", () => {
      throw new TypeError("Failed to fetch");
    });
    // Reuse the saved files from the installed worker
    offline.caches.stores.set("devo-app-v1", w.caches.stores.get("devo-app-v1")!);
    const res = await offline.request("/bible/john", "navigate");
    expect(await res!.text()).toBe("from network: /index.html");
  });
});

describe("service worker: Bible books", () => {
  const JOHN = "/_expo/static/js/web/john-aaa.js";

  async function installed(net: Net = okNet()) {
    const w = loadWorker("v1", net);
    await w.lifecycle("install");
    w.fetchCalls.length = 0;
    return w;
  }

  it("fetches a book the first time and keeps it", async () => {
    const w = await installed();
    const first = await w.request(JOHN);
    expect(await first!.text()).toBe("from network: " + JOHN);
    expect(w.fetchCalls).toEqual([ORIGIN + JOHN]);
    // Saving happens in the background; let it finish
    await new Promise((r) => setTimeout(r, 0));
    expect([...w.caches.stores.get("devo-books")!.keys()]).toEqual([ORIGIN + JOHN]);
  });

  it("serves a kept book with no connection", async () => {
    const w = await installed();
    await w.request(JOHN);
    await new Promise((r) => setTimeout(r, 0));
    w.fetchCalls.length = 0;
    const res = await w.request(JOHN);
    expect(await res!.text()).toBe("from network: " + JOHN);
    expect(w.fetchCalls).toEqual([]);
  });

  it("keeps nothing from a failed download", async () => {
    const w = await installed(okNet({ [JOHN]: new Response("gone", { status: 404 }) }));
    const res = await w.request(JOHN);
    expect(res).toBeDefined();
    await new Promise((r) => setTimeout(r, 0));
    expect(w.caches.stores.has("devo-books")).toBe(false);
  });

  it("only keeps scripts, not other files fetched at run time", async () => {
    const w = await installed();
    await w.request("/something-new.png");
    await new Promise((r) => setTimeout(r, 0));
    expect(w.caches.stores.has("devo-books")).toBe(false);
  });

  it("after a deploy, deletes kept books the new build no longer has", async () => {
    const w = loadWorker("v2", okNet());
    await w.lifecycle("install");
    const kept = await w.caches.open("devo-books");
    await kept.put(ORIGIN + JOHN, new Response("current"));
    await kept.put(ORIGIN + "/_expo/static/js/web/john-old.js", new Response("old"));
    await w.lifecycle("activate");
    expect([...w.caches.stores.get("devo-books")!.keys()]).toEqual([ORIGIN + JOHN]);
  });
});

describe("service worker: development build", () => {
  it("does not save or serve anything when the version is unstamped", async () => {
    const w = loadWorker("__BUILD_VERSION__", okNet());
    await w.lifecycle("install");
    expect(w.fetchCalls).toEqual([]);
    expect(w.caches.stores.size).toBe(0);
    expect(w.request("/index.html", "navigate")).toBeUndefined();
  });
});
