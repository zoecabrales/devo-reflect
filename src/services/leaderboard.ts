import {
  BOARD_DAYS,
  type BoardEntry,
  boardName,
  countDay,
  dayNumber,
  parseEntry,
  type Ranked,
  rankBoard,
} from "@/src/features/leaderboard/boardRules";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import { db } from "./firebase";

// Firestore path: leaderboard/{uid}, one entry per person who joined.
// The rules only let an entry gain today, once, by the server's clock.

const entryDoc = (uid: string) => doc(db, "leaderboard", uid);
/** The most entries read to rank the board. */
const READ_LIMIT = 500;

/** The day already counted (or found not to be on the board), per user. */
const settled = new Map<string, number>();

export async function loadMyEntry(uid: string): Promise<BoardEntry | null> {
  if (!uid) return null;
  return parseEntry(uid, (await getDoc(entryDoc(uid))).data());
}

/**
 * Joins the board under `rawName`. `devotedToday` counts today at once, for
 * someone who has already read before joining.
 */
export async function joinBoard(uid: string, rawName: string, devotedToday: boolean): Promise<void> {
  const name = boardName(rawName);
  if (!uid || !name) throw new Error("A name is needed.");
  const today = dayNumber(Date.now());
  await setDoc(entryDoc(uid), {
    name,
    recent: devotedToday ? [today] : [],
    lastDay: devotedToday ? today : 0,
    joinedAt: serverTimestamp(),
  });
  settled.delete(uid);
}

export async function leaveBoard(uid: string): Promise<void> {
  if (!uid) return;
  await deleteDoc(entryDoc(uid));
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
}

/**
 * Counts today for someone on the board. Does nothing for everyone else and
 * after the first time each day.
 */
export async function countToday(uid: string): Promise<void> {
  if (!uid) return;
  const today = dayNumber(Date.now());
  if (settled.get(uid) === today) return;
  await runTransaction(db, async (tx) => {
    const entry = parseEntry(uid, (await tx.get(entryDoc(uid))).data());
    const next = entry && countDay(entry, today);
    if (next) tx.update(entryDoc(uid), next);
  });
  settled.set(uid, today);
}

/** The board, ranked. Only people with a day in the last BOARD_DAYS appear. */
export async function loadBoard(): Promise<Ranked[]> {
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
  return rankBoard(entries, today);
}
