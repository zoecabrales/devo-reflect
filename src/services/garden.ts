import { LEADERBOARD_ENABLED } from "@/src/constants/features";
import { emitWatered } from "@/src/features/garden/wateredEvents";
import { parseGarden } from "@/src/features/garden/gardenParse";
import { waterAll, type Garden } from "@/src/features/garden/gardenRules";
import {
  clearPlants,
  collectSeed,
  plantSeed,
  removeDeadPlant,
  tradePouch,
} from "@/src/features/garden/gardenSeeds";
import { dateKeyOf } from "@/src/utils/dateKey";
import { withTimeout } from "@/src/utils/withTimeout";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  type Transaction,
} from "firebase/firestore";
import { reportError } from "./errorReports";
import { db } from "./firebase";
import { recordDevotion, retryDevotion } from "./leaderboard";

// Firestore path: users/{uid}/garden/main
// One document per user, holding up to five plants and a pouch of seeds.
// Health and stage are never stored; they are worked out from lastWateredOn
// and growthDays when shown. `pouch` and the per-plant seed fields were added
// later and are missing from older documents.
export function gardenDoc(uid: string) {
  return doc(db, "users", uid, "garden", "main");
}

/** Saves a garden as part of a transaction. */
export function writeGarden(tx: Transaction, uid: string, garden: Garden): void {
  // merge: a later version may keep more fields in this document
  tx.set(gardenDoc(uid), { ...garden, updatedAt: serverTimestamp() }, { merge: true });
}

/** Waterings that could not be saved (offline), as "YYYY-MM-DD" keys. */
const pendingKey = (uid: string) => `garden:pending:${uid}`;

/** How long a watering may take before it is kept for later instead. */
const SAVE_TIMEOUT_MS = 8000;

/** The day each user was last synced, so repeat acts skip Firestore. */
const syncedToday = new Map<string, string>();

/** The user's garden, or null when nothing has been planted. */
export async function loadGarden(uid: string): Promise<Garden | null> {
  if (!uid) return null;
  const snap = await getDoc(gardenDoc(uid));
  return parseGarden(snap.data());
}

async function readPending(uid: string): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(pendingKey(uid));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((d) => typeof d === "string") : [];
  } catch {
    return [];
  }
}

/**
 * Saves any waterings kept from offline days, plus `today` when given.
 * Returns true when `today` counted as a new watering. If the save fails,
 * the dates are kept on the device and tried again next time.
 */
export async function syncGarden(uid: string, today?: string): Promise<boolean> {
  if (!uid) return false;
  if (today && syncedToday.get(uid) === today) return false;
  // On app start: a devotion done offline earlier today reaches the board now
  if (!today && LEADERBOARD_ENABLED) onBoard(retryDevotion(uid));
  const pending = await readPending(uid);
  const dates = today ? [...pending, today] : pending;
  if (dates.length === 0) return false;

  const ref = gardenDoc(uid);
  const saved = await withTimeout<{
    watered: string[];
    lastWateredOn: string;
  } | null>(
    runTransaction(db, async (tx) => {
      const current = parseGarden((await tx.get(ref)).data());
      const result = waterAll(current, dates, Math.random);
      if (result.watered.length > 0 && result.garden) {
        writeGarden(tx, uid, result.garden);
      }
      return {
        watered: result.watered,
        lastWateredOn: result.garden?.lastWateredOn ?? "",
      };
    }),
    SAVE_TIMEOUT_MS,
    null,
  );

  if (saved === null) {
    // Offline or too slow: keep the dates for the next attempt
    const alreadyKept = !today || pending.includes(today);
    if (!alreadyKept) {
      await AsyncStorage.setItem(pendingKey(uid), JSON.stringify(dates));
    }
    return !alreadyKept;
  }

  await AsyncStorage.removeItem(pendingKey(uid));
  // Skip Firestore for the rest of the day only once today is really
  // watered. A dead garden is not, so it is checked again after replanting
  // (here or on another device).
  if (today && saved.lastWateredOn >= today) syncedToday.set(uid, today);
  return !!today && saved.watered.includes(today);
}

/** Watches a leaderboard count: it must never get in the garden's way. */
function onBoard(counting: Promise<void>): void {
  counting.catch((error) => {
    console.warn("Leaderboard day not counted", error);
    // Offline, or refused (kept off the board, or a wrong device clock):
    // expected, so not reported
    const code = (error as { code?: string }).code;
    if (code !== "unavailable" && code !== "permission-denied") reportError(error);
  });
}

/**
 * Called after a devotional act (journal entry, reading-plan day, memory
 * verse review, 30 seconds on a chapter). Waters the garden if today has
 * not counted yet. Never throws: a watering problem must not break the act
 * that triggered it.
 */
export async function waterFromActivity(uid: string): Promise<void> {
  if (!uid) return;
  // The board counts devotions, not growth: a dead garden still counts
  if (LEADERBOARD_ENABLED) onBoard(recordDevotion(uid));
  try {
    if (await syncGarden(uid, dateKeyOf(Date.now()))) emitWatered();
  } catch (error) {
    console.warn("Garden not watered", error);
    reportError(error);
  }
}

/**
 * Changes the saved garden with one of the pure rules, which returns the new
 * garden or null when the change is not allowed. Returns the garden as saved,
 * or null when nothing changed. Throws when it cannot be saved (offline).
 */
async function changeGarden(
  uid: string,
  change: (garden: Garden | null) => Garden | null,
): Promise<Garden | null> {
  if (!uid) return null;
  const ref = gardenDoc(uid);
  return runTransaction(db, async (tx) => {
    const next = change(parseGarden((await tx.get(ref)).data()));
    if (next) writeGarden(tx, uid, next);
    return next;
  });
}

/** Collects the seed a plant has ready into the pouch. */
export function collectSeedFrom(uid: string, plantId: string): Promise<Garden | null> {
  const today = dateKeyOf(Date.now());
  return changeGarden(uid, (g) => (g ? collectSeed(g, plantId, today, Math.random) : null));
}

/** Plants the pouch seed at `index` in an empty spot. */
export async function plantSeedFromPouch(uid: string, index: number): Promise<Garden | null> {
  const today = dateKeyOf(Date.now());
  const saved = await changeGarden(uid, (g) => plantSeed(g, index, today, Math.random));
  // A seed planted in an empty garden can still be watered today
  if (saved) syncedToday.delete(uid);
  return saved;
}

/** Trades a full pouch for one random seed. */
export function tradeSeedPouch(uid: string): Promise<Garden | null> {
  return changeGarden(uid, (g) => (g ? tradePouch(g, Math.random) : null));
}

/** Removes one plant that has died; the others and the pouch are kept. */
export function removePlant(uid: string, plantId: string): Promise<Garden | null> {
  const today = dateKeyOf(Date.now());
  return changeGarden(uid, (g) => (g ? removeDeadPlant(g, plantId, today) : null));
}

/**
 * Removes the plants of a dead garden; the pouch is kept. The next watering
 * plants a new random seed unless one is planted from the pouch first.
 */
export async function clearGarden(uid: string): Promise<Garden | null> {
  if (!uid) return null;
  const saved = await changeGarden(uid, (g) => (g ? clearPlants(g) : null));
  await AsyncStorage.removeItem(pendingKey(uid));
  syncedToday.delete(uid);
  return saved;
}
