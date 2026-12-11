import { emitWatered } from "@/src/features/garden/wateredEvents";
import { waterAll, type Garden, type Plant } from "@/src/features/garden/gardenRules";
import { dateKeyOf } from "@/src/utils/dateKey";
import { withTimeout } from "@/src/utils/withTimeout";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  deleteDoc,
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  type DocumentData,
} from "firebase/firestore";
import { db } from "./firebase";

// Firestore path: users/{uid}/garden/main
// One document per user. `plants` is a list so more can be added later
// without changing existing data. Health and stage are never stored; they
// are worked out from lastWateredOn and growthDays when shown.
function gardenDoc(uid: string) {
  return doc(db, "users", uid, "garden", "main");
}

/** Waterings that could not be saved (offline), as "YYYY-MM-DD" keys. */
const pendingKey = (uid: string) => `garden:pending:${uid}`;

/** How long a watering may take before it is kept for later instead. */
const SAVE_TIMEOUT_MS = 8000;

/** The day each user was last synced, so repeat acts skip Firestore. */
const syncedToday = new Map<string, string>();

function parseGarden(data: DocumentData | undefined): Garden | null {
  if (!data || typeof data.lastWateredOn !== "string") return null;
  const plants = Array.isArray(data.plants) ? (data.plants as Plant[]) : [];
  return { lastWateredOn: data.lastWateredOn, plants };
}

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
        // merge: a later version may keep more fields in this document
        tx.set(
          ref,
          { ...result.garden, updatedAt: serverTimestamp() },
          { merge: true },
        );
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

/**
 * Called after a devotional act (journal entry, reading-plan day, memory
 * verse review, 30 seconds on a chapter). Waters the garden if today has
 * not counted yet. Never throws: a watering problem must not break the act
 * that triggered it.
 */
export async function waterFromActivity(uid: string): Promise<void> {
  if (!uid) return;
  try {
    if (await syncGarden(uid, dateKeyOf(Date.now()))) emitWatered();
  } catch (error) {
    console.warn("Garden not watered", error);
  }
}

/** Removes a dead garden. The next watering plants a new random seed. */
export async function clearGarden(uid: string): Promise<void> {
  if (!uid) return;
  await deleteDoc(gardenDoc(uid));
  await AsyncStorage.removeItem(pendingKey(uid));
  syncedToday.delete(uid);
}
