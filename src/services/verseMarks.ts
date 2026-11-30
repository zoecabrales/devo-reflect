// Verse highlights and underlines, synced across a user's devices.
//
// The device copy comes first: reading and changing marks never waits for the
// network, so they work offline. Each change is kept as "pending" until the
// server confirms it, then Firestore and other devices have it too. If two
// devices change the same verse, the change uploaded last wins.
//
// Device storage, one entry per account so people sharing a device don't see
// each other's marks. Marks made before syncing existed were stored without an
// account; the first account to sync on that device takes them over. The old
// entries are left in place, so an older version of the app still finds them.

import {
  applyPending,
  bookWrites,
  highlightField,
  importChanges,
  inBook,
  legacyMarks,
  Marks,
  marksFromBookDoc,
  Pending,
  underlineField,
} from "@/src/utils/verseMarks";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  collection,
  deleteField,
  doc,
  getDocFromServer,
  getDocsFromServer,
  setDoc,
} from "firebase/firestore";
import { auth, db } from "./firebase";

export const LEGACY_HIGHLIGHTS_KEY = "@highlighted_verses";
export const LEGACY_UNDERLINES_KEY = "@underlined_verses";
/** Set to the account that took over the old device-only marks. */
export const IMPORT_KEY = "@verse_marks_imported";
export const storeKey = (uid: string) => `@verse_marks:${uid}`;

const COLLECTION = "verse-marks";

interface Store {
  /** As last confirmed by the server */
  synced: Marks;
  pending: Pending;
  /** Goes up with every confirmed change (see pull) */
  rev: number;
}

const currentUid = () => auth.currentUser?.uid ?? "";

// ── Device copy ──────────────────────────────────────────────────────────────

// Reads and writes run one after another, so quick taps on several verses
// can't overwrite each other's changes
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task);
  queue = result.catch(() => {});
  return result;
}

async function readStore(uid: string): Promise<Store> {
  const empty: Store = { synced: {}, pending: {}, rev: 0 };
  const raw = await AsyncStorage.getItem(storeKey(uid));
  if (!raw) return empty;
  try {
    return { ...empty, ...(JSON.parse(raw) as Partial<Store>) };
  } catch {
    return empty;
  }
}

const writeStore = (uid: string, store: Store) =>
  AsyncStorage.setItem(storeKey(uid), JSON.stringify(store));

async function readLegacy(): Promise<Marks> {
  return legacyMarks(
    await AsyncStorage.getItem(LEGACY_HIGHLIGHTS_KEY),
    await AsyncStorage.getItem(LEGACY_UNDERLINES_KEY),
  );
}

/** What the signed-in user sees. */
function loadMarks(): Promise<Marks> {
  const uid = currentUid();
  return inTurn(async () => {
    const store = await readStore(uid);
    // Until the old marks have been taken over, keep showing them
    const imported = await AsyncStorage.getItem(IMPORT_KEY);
    const base = imported ? store.synced : { ...(await readLegacy()), ...store.synced };
    return applyPending(base, store.pending);
  });
}

let changeCount = 0;
const nextChange = () => Date.now() * 1000 + (changeCount++ % 1000);

async function change(fields: string[], v: string | null): Promise<void> {
  const uid = currentUid();
  if (!uid || fields.length === 0) return;
  await inTurn(async () => {
    const store = await readStore(uid);
    for (const field of fields) store.pending[field] = { v, n: nextChange() };
    await writeStore(uid, store);
  });
  // Upload in the background: offline, this finishes once back online
  flush(uid).catch(warn);
}

// ── Highlights and underlines ────────────────────────────────────────────────

/** Returns a map of verseKey → hex color string */
export async function loadHighlights(): Promise<Map<string, string>> {
  const marks = await loadMarks();
  return new Map(
    Object.entries(marks)
      .filter(([field]) => field.startsWith("h:"))
      .map(([field, color]) => [field.slice(2), color]),
  );
}

export async function loadUnderlines(): Promise<Set<string>> {
  const marks = await loadMarks();
  return new Set(
    Object.keys(marks)
      .filter((field) => field.startsWith("u:"))
      .map((field) => field.slice(2)),
  );
}

/** Highlights the given verses in one colour, or clears them (null). */
export function setHighlights(keys: string[], color: string | null): Promise<void> {
  return change(keys.map(highlightField), color);
}

/** Underlines (on = true) or clears the underline of the given verse keys. */
export function setUnderlines(keys: string[], on: boolean): Promise<void> {
  return change(keys.map(underlineField), on ? "1" : null);
}

// ── Syncing ──────────────────────────────────────────────────────────────────

const listeners = new Set<() => void>();

/** Called after marks arrive from the server. Returns an unsubscribe. */
export function onMarksSynced(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const warn = (error: unknown) => console.warn("Verse marks not synced yet", error);

/** Uploads pending changes. Resolves when the server has confirmed them. */
export async function flush(uid: string): Promise<void> {
  const { pending } = await inTurn(() => readStore(uid));
  const writes = [...bookWrites(pending)].map(async ([bookId, book]) => {
    const map = (values: Record<string, string | true | null>) =>
      Object.fromEntries(
        Object.entries(values).map(([verse, v]) => [verse, v ?? deleteField()]),
      );
    // An empty map in a merge write would replace the stored one, so a map
    // with no changes is left out
    await setDoc(
      doc(db, "users", uid, COLLECTION, bookId),
      {
        ...(Object.keys(book.highlights).length ? { highlights: map(book.highlights) } : {}),
        ...(Object.keys(book.underlines).length ? { underlines: map(book.underlines) } : {}),
      },
      { merge: true },
    );
    await inTurn(async () => {
      const store = await readStore(uid);
      for (const field of book.fields) {
        const sent = pending[field];
        // Changed again since: that change is still waiting
        if (store.pending[field]?.n !== sent.n) continue;
        if (sent.v === null) delete store.synced[field];
        else store.synced[field] = sent.v;
        delete store.pending[field];
        store.rev++;
      }
      await writeStore(uid, store);
    });
  });
  await Promise.all(writes);
}

/** Replaces the device copy of one book, or of all books, with the server's. */
async function pull(uid: string, bookId?: string, retry = true): Promise<void> {
  const { rev } = await inTurn(() => readStore(uid));
  const remote: Marks = {};
  if (bookId) {
    const snap = await getDocFromServer(doc(db, "users", uid, COLLECTION, bookId));
    Object.assign(remote, marksFromBookDoc(bookId, snap.data() ?? {}));
  } else {
    const snap = await getDocsFromServer(collection(db, "users", uid, COLLECTION));
    for (const d of snap.docs) Object.assign(remote, marksFromBookDoc(d.id, d.data()));
  }
  const stale = await inTurn(async () => {
    const store = await readStore(uid);
    // A change was confirmed while we were asking: the answer may predate it
    if (store.rev !== rev) return true;
    const kept = bookId
      ? Object.entries(store.synced).filter(([field]) => !inBook(field, bookId))
      : [];
    store.synced = { ...Object.fromEntries(kept), ...remote };

    // First full sync on this device: take over the old device-only marks
    const takeOver = !bookId && !(await AsyncStorage.getItem(IMPORT_KEY));
    if (takeOver) {
      const old = await readLegacy();
      Object.assign(
        store.pending,
        importChanges(old, store.synced, store.pending, nextChange()),
      );
    }
    await writeStore(uid, store);
    // Marked only after the changes are saved, so nothing is lost if the app
    // closes in between
    if (takeOver) await AsyncStorage.setItem(IMPORT_KEY, uid);
    return false;
  });
  if (stale) {
    if (retry) await pull(uid, bookId, false);
    return;
  }
  listeners.forEach((listener) => listener());
}

/** The first full sync since the app opened, shared by whoever asks. */
let fullSync: { uid: string; done: Promise<void> } | null = null;

/**
 * Brings the device up to date: all books the first time after the app opens,
 * then just the given book. Never throws; offline, it tries again next time.
 */
export async function syncVerseMarks(bookId?: string): Promise<void> {
  const uid = currentUid();
  if (!uid) return;
  try {
    if (fullSync?.uid !== uid) {
      const attempt = { uid, done: pull(uid) };
      fullSync = attempt;
      attempt.done.catch(() => {
        if (fullSync === attempt) fullSync = null;
      });
      await attempt.done;
    } else {
      await fullSync.done;
      if (bookId) await pull(uid, bookId);
    }
    await flush(uid);
  } catch (error) {
    warn(error);
  }
}

/** Removes this device's copy of an account's marks (account deletion). */
export function clearDeviceMarks(uid: string): Promise<void> {
  return inTurn(async () => {
    fullSync = null;
    await AsyncStorage.multiRemove([
      storeKey(uid),
      IMPORT_KEY,
      LEGACY_HIGHLIGHTS_KEY,
      LEGACY_UNDERLINES_KEY,
    ]);
  });
}
