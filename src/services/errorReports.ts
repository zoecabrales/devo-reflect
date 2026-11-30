// Tells the developer when something in the app breaks: screen crashes and
// errors nothing else handled. Sent to /api/error without the account (see
// src/utils/errorReport.ts for what is left out). Off while developing.

import { cleanReport, ErrorKind, isNoise } from "@/src/utils/errorReport";

const API_BASE = process.env.EXPO_PUBLIC_API_BASE_URL ?? "";
/** A broken screen can throw over and over: send little. */
const MAX_PER_VISIT = 5;
const sent = new Set<string>();

const inBrowser = () => typeof document !== "undefined";

/** The name of the app file in use, which changes with every release. */
function currentBuild(): string {
  if (!inBrowser()) return "app";
  const script = document.querySelector?.('script[src*="/entry-"]');
  return script?.getAttribute("src")?.split("/").pop() ?? "";
}

/** Sends one error. Never throws, and never reports its own failure. */
export function reportError(error: unknown, kind: ErrorKind = "error"): void {
  try {
    if (typeof __DEV__ !== "undefined" && __DEV__) return;
    // The phone apps need the site's address; a browser calls its own site
    if (!inBrowser() && !API_BASE) return;
    const e = error as { message?: unknown; stack?: unknown } | null;
    const message = String(e?.message ?? error);
    if (isNoise(message)) return;
    const report = cleanReport({
      kind,
      message,
      stack: String(e?.stack ?? ""),
      screen: inBrowser() ? window.location.pathname : "",
      build: currentBuild(),
      userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "",
    });
    if (!report) return;
    const key = `${report.kind} ${report.message}`;
    if (sent.has(key) || sent.size >= MAX_PER_VISIT) return;
    sent.add(key);
    fetch(`${API_BASE}/api/error`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(report),
      keepalive: true, // Still sent if the page is closing
    }).catch(() => {});
  } catch {
    // Reporting must never make things worse
  }
}

let watching = false;

/** In a browser, reports errors nothing else caught. */
export function watchForErrors(): void {
  if (watching || !inBrowser() || !window.addEventListener) return;
  watching = true;
  window.addEventListener("error", (event) => {
    // Only this site's own code, not browser extensions
    if (event.filename && !event.filename.startsWith(window.location.origin)) return;
    reportError(event.error ?? event.message, "error");
  });
  window.addEventListener("unhandledrejection", (event) =>
    reportError(event.reason, "promise"),
  );
}
