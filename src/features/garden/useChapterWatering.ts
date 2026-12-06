import { waterFromActivity } from "@/src/services/garden";
import { useIsFocused } from "@react-navigation/native";
import { useEffect } from "react";
import { READ_SECONDS_TO_WATER } from "./gardenConstants";

/**
 * Waters the garden once the reader has stayed on one chapter for
 * READ_SECONDS_TO_WATER seconds. The timer restarts when the chapter
 * changes and stops while the reader screen is not in front, so opening a
 * chapter and leaving does not count.
 */
export function useChapterWatering(
  uid: string,
  bookId: string | null,
  chapter: number | null,
): void {
  const focused = useIsFocused();
  useEffect(() => {
    if (!uid || !bookId || chapter === null || !focused) return;
    const timer = setTimeout(
      () => waterFromActivity(uid),
      READ_SECONDS_TO_WATER * 1000,
    );
    return () => clearTimeout(timer);
  }, [uid, bookId, chapter, focused]);
}
