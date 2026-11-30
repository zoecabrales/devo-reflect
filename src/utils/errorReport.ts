// What an error report may contain, shared by the app (src/services/
// errorReports.ts) and the server (api/error.ts), which applies it again.
// Relative imports only: the server can't use "@/".
//
// A report says what broke and where, never who: no account, and anything that
// looks like an email address, a user id, a key or quoted text is removed.

export type ErrorKind = "crash" | "error" | "promise";

export interface ErrorReport {
  /** crash = a screen couldn't be shown; the others went uncaught */
  kind: ErrorKind;
  message: string;
  stack: string;
  /** The page's path, without anything after "?" */
  screen: string;
  /** Which build of the app */
  build: string;
  userAgent: string;
}

const LIMITS = { message: 300, stack: 3000, screen: 100, build: 80, userAgent: 200 };

/** Removes email addresses, user ids in paths and query strings. */
function scrubCommon(text: string): string {
  return text
    .replace(/[^\s/"'<>()]+@[^\s/"'<>()]+\.[a-z]{2,}/gi, "[email]")
    .replace(/\b(users|connections|connectionRequests|sharedVerses)\/[^\s/"')]+/g, "$1/[id]")
    .replace(/[?#][^\s:)]*=[^\s:)]*/g, "");
}

/** The message may quote what someone typed, so quoted text goes too. */
export function scrubMessage(text: string): string {
  return scrubCommon(text)
    // JSON errors quote the text they couldn't read, however short
    .replace(/".*"(?=(\.\.\.)? is not valid JSON)/s, '"[text]"')
    .replace(/(["'`])(?:(?!\1).){20,}\1/g, "$1[text]$1")
    .replace(/[A-Za-z0-9_-]{24,}(\.[A-Za-z0-9_-]+)*/g, "[long]");
}

const field = (value: unknown, limit: number) =>
  typeof value === "string" ? value.slice(0, limit) : "";

/** A clean report from untrusted input, or null if there is nothing to say. */
export function cleanReport(input: unknown): ErrorReport | null {
  if (!input || typeof input !== "object") return null;
  const r = input as Record<string, unknown>;
  const kind = (["crash", "error", "promise"] as const).find((k) => k === r.kind);
  // Cut generously before scrubbing, so a cut can't leave half an address
  const message = scrubMessage(field(r.message, 2000)).slice(0, LIMITS.message);
  if (!kind || !message.trim()) return null;
  return {
    kind,
    message,
    stack: scrubCommon(field(r.stack, 8000)).slice(0, LIMITS.stack),
    screen: field(r.screen, 500).split(/[?#]/)[0].slice(0, LIMITS.screen),
    build: field(r.build, LIMITS.build),
    userAgent: field(r.userAgent, LIMITS.userAgent),
  };
}

/** Errors that say nothing about a fault in the app. */
export function isNoise(message: string): boolean {
  return /^script error\.?$|resizeobserver loop|failed to fetch|load failed|networkerror|network request failed|client is offline|unavailable|loading module .* failed|aborterror|the operation was aborted/i.test(
    message,
  );
}
