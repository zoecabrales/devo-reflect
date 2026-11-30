// Verse highlights and underlines: the shapes kept on the device and in
// Firestore, and how they are combined. Plain logic only; saving and syncing
// is in src/services/verseMarks.ts.
//
// A "field" names one mark: "h:john-3-16" (highlight, value = colour) or
// "u:john-3-16" (underline, value = "1"). In Firestore each book is one
// document, users/{uid}/verse-marks/{bookId}:
//   { highlights: { "3-16": "#FFD966" }, underlines: { "3-16": true } }

export type Marks = Record<string, string>;

/**
 * A change not yet confirmed by the server. v = null removes the mark; n tells
 * apart two changes to the same mark.
 */
export type Pending = Record<string, { v: string | null; n: number }>;

export interface BookDoc {
  highlights?: Record<string, unknown>;
  underlines?: Record<string, unknown>;
}

export const highlightField = (verseKey: string) => `h:${verseKey}`;
export const underlineField = (verseKey: string) => `u:${verseKey}`;

/** "h:1-john-3-16" → its parts; null for anything else. */
export function parseField(field: string) {
  const m = /^([hu]):(.+)-(\d+-\d+)$/.exec(field);
  if (!m) return null;
  return { kind: m[1] as "h" | "u", bookId: m[2], verse: m[3] };
}

export function inBook(field: string, bookId: string): boolean {
  return parseField(field)?.bookId === bookId;
}

/** Marks with the changes applied on top. */
export function applyPending(marks: Marks, pending: Pending): Marks {
  const next = { ...marks };
  for (const [field, { v }] of Object.entries(pending)) {
    if (v === null) delete next[field];
    else next[field] = v;
  }
  return next;
}

/** The marks in one Firestore book document. Unexpected values are skipped. */
export function marksFromBookDoc(bookId: string, data: BookDoc): Marks {
  const marks: Marks = {};
  for (const [verse, color] of Object.entries(data.highlights ?? {})) {
    if (typeof color === "string") marks[highlightField(`${bookId}-${verse}`)] = color;
  }
  for (const [verse, on] of Object.entries(data.underlines ?? {})) {
    if (on === true) marks[underlineField(`${bookId}-${verse}`)] = "1";
  }
  return marks;
}

/** Pending changes grouped into one write per book. */
export function bookWrites(pending: Pending) {
  const books = new Map<
    string,
    {
      fields: string[];
      highlights: Record<string, string | null>;
      underlines: Record<string, true | null>;
    }
  >();
  for (const [field, { v }] of Object.entries(pending)) {
    const p = parseField(field);
    if (!p) continue;
    let book = books.get(p.bookId);
    if (!book) {
      book = { fields: [], highlights: {}, underlines: {} };
      books.set(p.bookId, book);
    }
    book.fields.push(field);
    if (p.kind === "h") book.highlights[p.verse] = v;
    else book.underlines[p.verse] = v === null ? null : true;
  }
  return books;
}

/**
 * Marks saved before syncing existed (on this device only), as changes to
 * upload. A mark the account already has, or has changed since, is left alone.
 */
export function importChanges(
  legacy: Marks,
  synced: Marks,
  pending: Pending,
  n: number,
): Pending {
  const changes: Pending = {};
  for (const [field, v] of Object.entries(legacy)) {
    if (!(field in synced) && !(field in pending) && parseField(field)) {
      changes[field] = { v, n };
    }
  }
  return changes;
}

/** The old device-only storage ([key, colour] pairs and a list of keys). */
export function legacyMarks(highlights: string | null, underlines: string | null): Marks {
  const marks: Marks = {};
  const parse = (raw: string | null): unknown[] => {
    try {
      const value = JSON.parse(raw ?? "[]");
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  };
  for (const entry of parse(highlights)) {
    if (!Array.isArray(entry)) continue;
    const [key, color] = entry;
    if (typeof key === "string" && typeof color === "string") {
      marks[highlightField(key)] = color;
    }
  }
  for (const key of parse(underlines)) {
    if (typeof key === "string") marks[underlineField(key)] = "1";
  }
  return marks;
}
