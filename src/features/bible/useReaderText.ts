import {
  DEFAULT_READER_TEXT,
  parseReaderText,
  ReaderText,
} from "@/src/utils/readerText";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";

const KEY = "@reader_text";

/** The reader's text size and spacing, remembered on this device. */
export function useReaderText(): [ReaderText, (next: ReaderText) => void] {
  const [setting, setSetting] = useState(DEFAULT_READER_TEXT);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => setSetting(parseReaderText(raw)))
      .catch(() => {});
  }, []);

  function save(next: ReaderText) {
    setSetting(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  }

  return [setting, save];
}
