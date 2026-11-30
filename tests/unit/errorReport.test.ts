import { cleanReport, isNoise, scrubMessage } from "@/src/utils/errorReport";

const raw = {
  kind: "crash",
  message: "x.map is not a function",
  stack: "TypeError: x.map is not a function\n at y (https://site/_expo/static/js/web/entry-0123456789abcdef0123456789abcdef.js:1:2)",
  screen: "/journal",
  build: "entry-0123456789abcdef0123456789abcdef.js",
  userAgent: "Chrome",
};

describe("cleanReport", () => {
  it("keeps an ordinary report, stack and build included", () => {
    expect(cleanReport(raw)).toEqual(raw);
  });

  it("removes addresses, user ids, quoted text, keys and query strings", () => {
    const r = cleanReport({
      ...raw,
      message:
        'No access to users/AbC123xyz/journal for pat@example.com: "my private prayer for the family" token abcdefghijklmnopqrstuvwxyz012345',
      stack: "at https://site/bible-browser?bookId=john&chapter=3:1:2\n connectionRequests/u1_pat@example.com",
      screen: "/concordance?word=grief",
    })!;
    expect(r.message).toBe('No access to users/[id]/journal for [email]: "[text]" token [long]');
    expect(r.stack).not.toMatch(/bookId|example\.com|u1_/);
    expect(r.screen).toBe("/concordance");
  });

  it("removes the text a JSON error quotes", () => {
    expect(scrubMessage(`Unexpected token 'H', "Hello my"... is not valid JSON`)).not.toContain("Hello");
  });

  it("limits long fields", () => {
    const r = cleanReport({ ...raw, message: "no ".repeat(500), stack: "at x\n".repeat(2000) })!;
    expect(r.message).toHaveLength(300);
    expect(r.stack.length).toBeLessThanOrEqual(3000);
  });

  it("refuses input that isn't a report", () => {
    for (const bad of [null, "text", {}, { ...raw, kind: "other" }, { ...raw, message: 5 }]) {
      expect(cleanReport(bad)).toBeNull();
    }
  });
});

it("ignores connection problems and browser noise", () => {
  for (const m of ["Script error.", "Failed to fetch", "Load failed", "Failed to get document because the client is offline.", "ResizeObserver loop limit exceeded"]) {
    expect(isNoise(m)).toBe(true);
  }
  expect(isNoise("x.map is not a function")).toBe(false);
});

describe("reportError", () => {
  const send = jest.fn(async () => new Response(null, { status: 204 }));
  let reportError: typeof import("@/src/services/errorReports").reportError;
  const dev = (globalThis as { __DEV__?: boolean }).__DEV__;

  beforeEach(() => {
    send.mockClear();
    Object.assign(globalThis, {
      __DEV__: false,
      fetch: send,
      document: { querySelector: () => ({ getAttribute: () => "/_expo/static/js/web/entry-abc.js" }) },
    });
    Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { pathname: "/home" } } });
    jest.isolateModules(() => {
      reportError = require("@/src/services/errorReports").reportError;
    });
  });
  afterAll(() => {
    Object.assign(globalThis, { __DEV__: dev });
    delete (globalThis as { document?: unknown }).document;
    delete (globalThis as { window?: unknown }).window;
  });

  it("sends each error once, and only a few per visit", () => {
    for (let i = 0; i < 3; i++) reportError(new Error("boom"), "crash");
    expect(send).toHaveBeenCalledTimes(1);
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/error");
    expect(JSON.parse(init.body as string)).toMatchObject({ kind: "crash", message: "boom", screen: "/home", build: "entry-abc.js" });

    for (let i = 0; i < 10; i++) reportError(new Error(`other ${i}`));
    expect(send).toHaveBeenCalledTimes(5);
  });

  it("catches uncaught errors from this site only", () => {
    const handlers: Record<string, (event: unknown) => void> = {};
    Object.assign(window, {
      location: { pathname: "/home", origin: "https://site" },
      addEventListener: (name: string, handler: (event: unknown) => void) => {
        handlers[name] = handler;
      },
    });
    jest.isolateModules(() => {
      require("@/src/services/errorReports").watchForErrors();
    });
    handlers.error({ filename: "chrome-extension://abc/x.js", error: new Error("extension") });
    expect(send).not.toHaveBeenCalled();

    handlers.error({ filename: "https://site/_expo/entry.js", error: new Error("uncaught") });
    handlers.unhandledrejection({ reason: new Error("unhandled") });
    const sentKinds = send.mock.calls.map((call) => {
      const body = JSON.parse((call as unknown as [string, RequestInit])[1].body as string);
      return [body.kind, body.message];
    });
    expect(sentKinds).toEqual([
      ["error", "uncaught"],
      ["promise", "unhandled"],
    ]);
  });

  it("stays quiet for noise and while developing", () => {
    reportError(new TypeError("Failed to fetch"));
    Object.assign(globalThis, { __DEV__: true });
    reportError(new Error("boom"));
    expect(send).not.toHaveBeenCalled();
  });
});
