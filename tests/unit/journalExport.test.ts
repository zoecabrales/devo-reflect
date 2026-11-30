import type { JournalEntry } from "@/src/services/journal";
import { entryDay, exportFileName, journalText } from "@/src/utils/journalExport";

// 2026-11-29 20:00 UTC is already 30 November in the Philippines
const LATE = Date.UTC(2026, 10, 29, 20);

const entry = (over: Partial<JournalEntry>): JournalEntry => ({
  id: "1",
  title: null,
  scripture: [],
  observation: "",
  application: "",
  prayer: "",
  tags: [],
  bookId: null,
  chapter: null,
  forDate: null,
  createdAt: LATE,
  updatedAt: LATE,
  ...over,
});

it("dates entries by the picked day, else the Philippine day written", () => {
  expect(entryDay(entry({}))).toBe("2026-11-30");
  expect(entryDay(entry({ forDate: "2026-11-01" }))).toBe("2026-11-01");
  expect(exportFileName(LATE)).toBe("devo-reflect-journal-2026-11-30.txt");
});

it("writes every filled section, oldest entry first", () => {
  const text = journalText(
    [
      entry({ title: "Second" }),
      entry({
        title: "First",
        forDate: "2026-11-01",
        tags: ["hope"],
        scripture: [{ ref: "John 3:16", text: "For God so loved the world." }],
        observation: "Love comes first.",
        prayer: "Thank you.",
      }),
    ],
    LATE,
  );
  expect(text).toContain("Exported 2026-11-30 · 2 entries");
  expect(text).toContain(
    "2026-11-01  First\nTags: hope\n\nSCRIPTURE\nJohn 3:16\nFor God so loved the world.\n\nOBSERVATION\nLove comes first.\n\nPRAYER\nThank you.",
  );
  expect(text).not.toContain("APPLICATION");
  expect(text.indexOf("First")).toBeLessThan(text.indexOf("Second"));
});

it("names an entry without a title", () => {
  expect(journalText([entry({})], LATE)).toContain("2026-11-30  Untitled");
});
