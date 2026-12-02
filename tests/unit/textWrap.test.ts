import { breakWord, wrapText } from "@/src/utils/textWrap";

// Every character is 10 wide
const measure = (t: string) => t.length * 10;

describe("breakWord", () => {
  it("keeps a word that fits", () => {
    expect(breakWord("hello", 100, measure)).toEqual(["hello"]);
  });

  it("cuts a long word into pieces that each fit", () => {
    const pieces = breakWord("abcdefghijkl", 50, measure);
    expect(pieces).toEqual(["abcde", "fghij", "kl"]);
    expect(pieces.join("")).toBe("abcdefghijkl");
  });

  it("always ends, even when one character is wider than the line", () => {
    expect(breakWord("abc", 5, measure)).toEqual(["a", "b", "c"]);
  });

  it("does not split an emoji in half", () => {
    const pieces = breakWord("a😀b😀c", 20, measure);
    expect(pieces.join("")).toBe("a😀b😀c");
    for (const p of pieces) expect(p).not.toMatch(/[\uD800-\uDBFF]$/);
  });
});

describe("wrapText", () => {
  it("wraps at spaces", () => {
    expect(wrapText("one two three four", 80, measure)).toEqual(["one two", "three", "four"]);
  });

  it("collapses extra spaces and trims", () => {
    expect(wrapText("  one   two ", 200, measure)).toEqual(["one two"]);
  });

  it("returns nothing for empty text", () => {
    expect(wrapText("   ", 100, measure)).toEqual([]);
  });

  it("keeps every line inside the width, even for a link with no spaces", () => {
    const lines = wrapText("see https://example.com/a/very/long/link/with/no/spaces ok", 120, measure);
    for (const l of lines) expect(measure(l)).toBeLessThanOrEqual(120);
    expect(lines.join(" ").replace(/ /g, "")).toBe(
      "seehttps://example.com/a/very/long/link/with/no/spacesok",
    );
  });
});
