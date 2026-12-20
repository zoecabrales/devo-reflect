import {
  BOARD_DAYS,
  type BoardEntry,
  boardId,
  boardName,
  countDay,
  dayNumber,
  parseEntry,
  type PlantBoard,
  type PlantRanked,
  rankPlants,
} from "@/src/features/leaderboard/boardRules";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from "firebase/firestore";
import { db } from "./firebase";
import { askGarden } from "./garden";

// Firestore path: leaderboard/{boardId(uid)}, one entry per person who joined.
// The rules only let an entry gain today, once, by the server's clock.
// Writes are transactions, which fail when offline rather than wait.

const entryDoc = (uid: string) => doc(db, "leaderboard", boardId(uid));
/** The most entries read to rank the board. */
const READ_LIMIT = 500;

/** The day already counted (or found not to be on the board), per user. */
const settled = new Map<string, number>();
/** Device mark: the board day of the last devotion done here. */
const devotionKey = (uid: string) => `board-devotion-day:${uid}`;

const devotedOn = async (uid: string, day: number) =>
  (await AsyncStorage.getItem(devotionKey(uid))) === String(day);

export async function loadMyEntry(uid: string): Promise<BoardEntry | null> {
  if (!uid) return null;
  return parseEntry(boardId(uid), (await getDoc(entryDoc(uid))).data());
}

/**
 * Joins the board under `rawName`, counting today at once for someone who has
 * already read. Does nothing when already on it (from another device, say).
 */
export async function joinBoard(uid: string, rawName: string): Promise<void> {
  const name = boardName(rawName);
  if (!uid || !name) throw new Error("A name is needed.");
  const today = dayNumber(Date.now());
  const devoted = await devotedOn(uid, today);
  await runTransaction(db, async (tx) => {
    if ((await tx.get(entryDoc(uid))).exists()) return;
    tx.set(entryDoc(uid), {
      name,
      recent: devoted ? [today] : [],
      lastDay: devoted ? today : 0,
      joinedAt: serverTimestamp(),
    });
  });
  settled.delete(uid);
  // The server copies your plants onto the new entry; the app can't
  await askGarden({ action: "boardSync" }).catch((error) =>
    console.warn("Plants not copied to the board:", error),
  );
}

export async function leaveBoard(uid: string): Promise<void> {
  if (!uid) return;
  await runTransaction(db, async (tx) => {
    tx.delete(entryDoc(uid));
  });
  settled.delete(uid);
}

/**
 * leaveBoard for account deletion. Runs whether or not the feature is on, so
 * an entry is never left behind; before the board's rules are deployed the
 * delete is refused, and the account must still be deletable.
 */
export async function deleteBoardData(uid: string): Promise<void> {
  try {
    await leaveBoard(uid);
  } catch (error) {
    if ((error as { code?: string }).code !== "permission-denied") throw error;
  }
  await AsyncStorage.removeItem(devotionKey(uid));
}

/**
 * Counts today for someone on the board. Does nothing for everyone else and
 * after the first time each day.
 */
async function countToday(uid: string): Promise<void> {
  const today = dayNumber(Date.now());
  if (settled.get(uid) === today) return;
  await runTransaction(db, async (tx) => {
    const entry = parseEntry(boardId(uid), (await tx.get(entryDoc(uid))).data());
    const next = entry && countDay(entry, today);
    if (next) tx.update(entryDoc(uid), next);
  });
  settled.set(uid, today);
}

/** A devotion was just done: note it on the device and count it. */
export async function recordDevotion(uid: string): Promise<void> {
  if (!uid) return;
  await AsyncStorage.setItem(devotionKey(uid), String(dayNumber(Date.now())));
  await countToday(uid);
}

/** Counts a devotion from earlier today that did not reach the server. */
export async function retryDevotion(uid: string): Promise<void> {
  if (uid && (await devotedOn(uid, dayNumber(Date.now())))) await countToday(uid);
}

/**
 * The three plant boards, ranked. Only people with a day in the last
 * BOARD_DAYS and a living plant appear. The plants on each entry were copied
 * from the garden by the server (api/garden.ts).
 */
export async function loadBoards(): Promise<Record<PlantBoard, PlantRanked[]>> {
  const today = dayNumber(Date.now());
  const snap = await getDocs(
    query(
      collection(db, "leaderboard"),
      where("lastDay", ">", today - BOARD_DAYS),
      orderBy("lastDay", "desc"),
      limit(READ_LIMIT),
    ),
  );
  const entries = snap.docs
    .map((d) => parseEntry(d.id, d.data()))
    .filter((e): e is BoardEntry => e !== null);
  return {
    oldest: rankPlants(entries, "oldest", today),
    most: rankPlants(entries, "most", today),
    rarest: rankPlants(entries, "rarest", today),
  };
}
