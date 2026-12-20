import { LEADERBOARD_ENABLED } from "@/src/constants/features";
import { emitWatered } from "@/src/features/garden/wateredEvents";
import { parseGarden } from "@/src/features/garden/gardenParse";
import { serverToday } from "@/src/features/garden/gardenActions";
import { isGardenDead, type Garden } from "@/src/features/garden/gardenRules";
import { withTimeout } from "@/src/utils/withTimeout";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { doc, getDoc } from "firebase/firestore";
import { reportError } from "./errorReports";
import { auth, db } from "./firebase";
import { recordDevotion, retryDevotion } from "./leaderboard";

// The garden is kept by the server (api/garden.ts, saved at gardens/{uid}). The
// app reads it and asks the server for each change, so a device can't choose a
// seed's species or add growth. Only watering works offline: the days are kept
// on the device and sent later, within a short grace window.
const API_BASE = process.env.EXPO_PUBLIC_API_BASE_URL ?? "";

/** What the server answers to a garden request. */
export interface GardenReply {
  garden: Garden | null;
  /** False when the request changed nothing. */
  changed: boolean;
  /** For gifts: "ok", "full" or "gone". */
  result?: string;
}

/** Asks the server for a garden action. Rejects when it can't be reached or refuses. */
export async function askGarden(body: Record<string, unknown>): Promise<GardenReply> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error("Not signed in");
  const response = await fetch(`${API_BASE}/api/garden`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`The garden server answered ${response.status}`);
  const data = (await response.json()) as { garden?: Record<string, unknown>; changed?: boolean; result?: string };
  return { garden: parseGarden(data.garden), changed: data.changed ?? true, result: data.result };
}

/**
 * Deletes the login and the garden together, on the server (api/account.ts).
 * The garden can't be deleted on its own, or someone could replant for a new
 * seed. Needs a sign-in from the last few minutes, so the token is refreshed
 * after the password check.
 */
export async function deleteAccountOnServer(): Promise<void> {
  const token = await auth.currentUser?.getIdToken(true);
  if (!token) throw new Error("Not signed in");
  const response = await fetch(`${API_BASE}/api/account`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ action: "delete" }),
  });
  if (!response.ok) throw new Error(`The account server answered ${response.status}`);
}

// Firestore path: gardens/{uid}, written only by the server. A garden saved by
// an earlier version (users/{uid}/garden/main) is not used.
const serverGardenDoc = (uid: string) => doc(db, "gardens", uid);

/** Waterings that could not be saved (offline), as "YYYY-MM-DD" keys. */
const pendingKey = (uid: string) => `garden:pending:${uid}`;

/** How long a watering may take before it is kept for later instead. */
const SAVE_TIMEOUT_MS = 8000;

/** The day each user was last synced, so repeat acts skip the server. */
const syncedToday = new Map<string, string>();

/** The user's garden, or null when nothing has been planted. */
export async function loadGarden(uid: string): Promise<Garden | null> {
  if (!uid) return null;
  return parseGarden((await getDoc(serverGardenDoc(uid))).data());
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
  if (!today && pending.length === 0) return false;

  const reply = await withTimeout<GardenReply | null>(
    askGarden({ action: "water", dates: pending.slice(-7), ...(today ? {} : { today: false }) }),
    SAVE_TIMEOUT_MS,
    null,
  );

  if (reply === null) {
    // Offline or too slow: keep today for the next attempt
    const alreadyKept = !today || pending.includes(today);
    if (!alreadyKept) {
      await AsyncStorage.setItem(pendingKey(uid), JSON.stringify([...pending, today]));
    }
    return !alreadyKept;
  }

  await AsyncStorage.removeItem(pendingKey(uid));
  // Skip the server for the rest of the day only once the garden is really
  // watered. A dead garden is not, so it is checked again after replanting
  // (here or on another device).
  const garden = reply.garden;
  if (today && garden && garden.lastWateredOn && !isGardenDead(garden, serverToday(Date.now()))) {
    syncedToday.set(uid, today);
  }
  return !!today && reply.changed;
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
    if (await syncGarden(uid, serverToday(Date.now()))) emitWatered();
  } catch (error) {
    console.warn("Garden not watered", error);
    reportError(error);
  }
}

/** Runs a garden action; the garden as saved, or null when nothing changed. */
async function change(uid: string, body: Record<string, unknown>): Promise<Garden | null> {
  if (!uid) return null;
  const reply = await askGarden(body);
  return reply.changed ? reply.garden : null;
}

/** Collects the seed a plant has ready into the pouch. */
export const collectSeedFrom = (uid: string, plantId: string) =>
  change(uid, { action: "collect", plantId });

/** Plants the pouch seed at `index` in an empty spot. */
export async function plantSeedFromPouch(uid: string, index: number): Promise<Garden | null> {
  const saved = await change(uid, { action: "plant", index });
  // A seed planted in an empty garden can still be watered today
  if (saved) syncedToday.delete(uid);
  return saved;
}

/** Trades a full pouch for one random seed. */
export const tradeSeedPouch = (uid: string) => change(uid, { action: "trade" });

/** Removes one plant that has died; the others and the pouch are kept. */
export const removePlant = (uid: string, plantId: string) =>
  change(uid, { action: "remove", plantId });

/**
 * Removes the plants of a dead garden; the pouch is kept. The next watering
 * plants a new random seed unless one is planted from the pouch first.
 */
export async function clearGarden(uid: string): Promise<Garden | null> {
  const saved = await change(uid, { action: "clear" });
  await AsyncStorage.removeItem(pendingKey(uid));
  syncedToday.delete(uid);
  return saved;
}
