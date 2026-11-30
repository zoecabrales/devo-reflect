import { DEFAULT_READER_TEXT, parseReaderText, readerTextStyle } from "@/src/utils/readerText";

const base = { fontSize: 16, lineHeight: 26 };

describe("readerTextStyle", () => {
  it("leaves the text as it was at the default setting", () => {
    expect(readerTextStyle(DEFAULT_READER_TEXT, base)).toEqual(base);
  });

  it("scales size and line height together, and spacing on top", () => {
    expect(readerTextStyle({ size: 4, spacing: "normal" }, base)).toEqual({ fontSize: 24, lineHeight: 39 });
    expect(readerTextStyle({ size: 1, spacing: "relaxed" }, base)).toEqual({ fontSize: 16, lineHeight: 30 });
    expect(readerTextStyle({ size: 0, spacing: "compact" }, base)).toEqual({ fontSize: 14, lineHeight: 20 });
  });
});

describe("parseReaderText", () => {
  it("reads a saved setting", () => {
    expect(parseReaderText('{"size":3,"spacing":"relaxed"}')).toEqual({ size: 3, spacing: "relaxed" });
  });

  it("falls back to the defaults for anything missing or unknown", () => {
    for (const raw of [null, "", "oops", "null", '{"size":9,"spacing":"huge"}', '{"size":"2","spacing":"toString"}']) {
      expect(parseReaderText(raw)).toEqual(DEFAULT_READER_TEXT);
    }
  });
});
