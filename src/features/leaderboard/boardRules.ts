// Pure rules for the opt-in leaderboard. No Firebase, no React.
// The same limits are enforced by firestore.rules; change both together.
// Spec: docs/superpowers/specs/2026-12-11-devo-plant-leaderboard-design.md

/** The days the board counts over. */
export const BOARD_DAYS = 30;
export const BOARD_NAME_MAX = 30;
/** How many entries are listed. */
export const BOARD_TOP = 20;

const MS_PER_DAY = 86_400_000;
/** The board's day changes at midnight in the Philippines (UTC+8). */
const BOARD_OFFSET_MS = 8 * 3_600_000;

/** The board's number for the day a moment falls on. */
export function dayNumber(ms: number): number {
  return Math.floor((ms + BOARD_OFFSET_MS) / MS_PER_DAY);
}

export interface BoardEntry {
  uid: string;
  name: string;
  /** Day numbers counted, oldest first, at most BOARD_DAYS. */
  recent: number[];
  lastDay: number;
}

/** A saved entry, or null when it is not one. */
export function parseEntry(uid: string, data: Record<string, unknown> | undefined): BoardEntry | null {
  if (!data || typeof data.name !== "string" || !Array.isArray(data.recent)) return null;
  const recent = data.recent.filter((d): d is number => Number.isInteger(d));
  return {
    uid,
    name: data.name,
    recent,
    lastDay: typeof data.lastDay === "number" ? data.lastDay : 0,
  };
}

/** The fields that change when `today` is counted, or null when it already is. */
export function countDay(
  entry: Pick<BoardEntry, "recent" | "lastDay">,
  today: number,
): { recent: number[]; lastDay: number } | null {
  if (entry.lastDay >= today) return null;
  return { recent: [...entry.recent, today].slice(-BOARD_DAYS), lastDay: today };
}

/** How many of the last BOARD_DAYS days, ending `today`, were counted. */
export function scoreOf(entry: Pick<BoardEntry, "recent">, today: number): number {
  const counted = entry.recent.filter((d) => d > today - BOARD_DAYS && d <= today);
  return new Set(counted).size;
}

export interface Ranked {
  uid: string;
  name: string;
  score: number;
  /** 1 is the top. People with the same score share a rank. */
  rank: number;
}

/** Everyone with at least one day, best first. */
export function rankBoard(entries: BoardEntry[], today: number): Ranked[] {
  const scored = entries
    .map((e) => ({ uid: e.uid, name: e.name, score: scoreOf(e, today) }))
    .filter((e) => e.score > 0)
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name) || a.uid.localeCompare(b.uid));
  let rank = 0;
  return scored.map((e, i) => {
    if (i === 0 || e.score < scored[i - 1].score) rank = i + 1;
    return { ...e, rank };
  });
}

/** The name as it will be saved, or null when there is nothing to show. */
export function boardName(raw: string): string | null {
  const name = raw.replace(/\s+/g, " ").trim().slice(0, BOARD_NAME_MAX).trim();
  return name || null;
}
