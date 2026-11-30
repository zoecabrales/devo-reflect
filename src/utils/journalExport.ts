// A journal as a plain text file anyone can open, oldest entry first.

import type { JournalEntry } from "@/src/services/journal";

/** "YYYY-MM-DD" in Philippine time, the app's calendar. */
const dayOf = (time: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(time);

/** The day an entry is for: the calendar day picked, else the day written. */
export const entryDay = (e: Pick<JournalEntry, "forDate" | "createdAt">) =>
  e.forDate ?? dayOf(e.createdAt);

export function exportFileName(now = Date.now()): string {
  return `devo-reflect-journal-${dayOf(now)}.txt`;
}

export function journalText(entries: JournalEntry[], now = Date.now()): string {
  const sorted = [...entries].sort(
    (a, b) => entryDay(a).localeCompare(entryDay(b)) || a.createdAt - b.createdAt,
  );
  const count = `${sorted.length} entr${sorted.length === 1 ? "y" : "ies"}`;
  const blocks = sorted.map((e) => {
    const lines = [`${entryDay(e)}  ${e.title || "Untitled"}`];
    if (e.tags.length) lines.push(`Tags: ${e.tags.join(", ")}`);
    const verses = e.scripture.map((s) => (s.text ? `${s.ref}\n${s.text}` : s.ref));
    for (const [heading, body] of [
      ["Scripture", verses.join("\n\n")],
      ["Observation", e.observation],
      ["Application", e.application],
      ["Prayer", e.prayer],
    ]) {
      if (body.trim()) lines.push("", heading.toUpperCase(), body.trim());
    }
    return lines.join("\n");
  });
  const rule = `\n\n${"-".repeat(40)}\n\n`;
  const header = `Devo Reflect Journal\nExported ${dayOf(now)} · ${count}`;
  return [header, ...blocks].join(rule) + "\n";
}
