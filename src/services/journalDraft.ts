import AsyncStorage from "@react-native-async-storage/async-storage";
import { parseSavedDraft, type SavedDraft } from "@/src/utils/journalDraft";

// One unsaved new entry per account, kept on this device so that a failed or
// unconfirmed save (offline) or a closed tab doesn't lose what was written.
export const journalDraftKey = (uid: string) => `journal-draft:${uid}`;
const key = journalDraftKey;

export async function loadJournalDraft(uid: string): Promise<SavedDraft | null> {
  try {
    return parseSavedDraft(await AsyncStorage.getItem(key(uid)));
  } catch {
    return null;
  }
}

export async function saveJournalDraft(uid: string, saved: SavedDraft): Promise<void> {
  try {
    await AsyncStorage.setItem(key(uid), JSON.stringify(saved));
  } catch {
    // Storage full or blocked: the entry still saves normally
  }
}

export async function clearJournalDraft(uid: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(key(uid));
  } catch {
    // Nothing to clear
  }
}
