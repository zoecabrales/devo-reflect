import type { JournalEntryDraft } from "@/src/services/journal";

/** An unsaved new entry kept on the device, and the id it will be saved under. */
export type SavedDraft = { entryId: string; draft: JournalEntryDraft };

/** True when there is anything worth keeping or saving. */
export function hasDraftContent(draft: JournalEntryDraft): boolean {
  return !!(
    draft.title?.trim() ||
    draft.observation.trim() ||
    draft.application.trim() ||
    draft.prayer.trim()
  );
}

const isString = (v: unknown): v is string => typeof v === "string";

/** Reads a stored draft; null when it is missing or damaged. */
export function parseSavedDraft(json: string | null): SavedDraft | null {
  if (!json) return null;
  try {
    const raw = JSON.parse(json);
    const d = raw?.draft;
    if (!isString(raw?.entryId) || !raw.entryId || !d) return null;
    if (!isString(d.observation) || !isString(d.application) || !isString(d.prayer)) return null;
    return {
      entryId: raw.entryId,
      draft: {
        title: isString(d.title) ? d.title : "",
        scripture: Array.isArray(d.scripture)
          ? d.scripture.filter((s: unknown) => isString((s as { ref?: unknown })?.ref) && isString((s as { text?: unknown })?.text))
          : [],
        observation: d.observation,
        application: d.application,
        prayer: d.prayer,
        tags: Array.isArray(d.tags) ? d.tags.filter(isString) : [],
        bookId: isString(d.bookId) ? d.bookId : null,
        chapter: typeof d.chapter === "number" ? d.chapter : null,
        forDate: isString(d.forDate) ? d.forDate : null,
      },
    };
  } catch {
    return null;
  }
}
