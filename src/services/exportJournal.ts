import { exportFileName, journalText } from "@/src/utils/journalExport";
import { Platform, Share } from "react-native";
import { auth } from "./firebase";
import { loadEntries } from "./journal";

/**
 * Gives the person their journal as a text file: the share sheet on iPhone and
 * iPad (and in the phone apps), a download elsewhere. Returns the number of
 * entries; with none, nothing is saved.
 */
export async function exportJournal(): Promise<number> {
  const entries = await loadEntries(auth.currentUser?.uid ?? "");
  if (entries.length === 0) return 0;
  const text = journalText(entries);
  if (Platform.OS !== "web") {
    await Share.share({ message: text });
  } else {
    await saveInBrowser(exportFileName(), text);
  }
  return entries.length;
}

async function saveInBrowser(name: string, text: string): Promise<void> {
  const file = new File([text], name, { type: "text/plain" });
  // Downloads are awkward in an iPhone Home Screen app, so share the file
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  if (ios && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if ((e as Error).name === "AbortError") return; // They closed the sheet
      // Refused (say, too long after the tap): download instead
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
