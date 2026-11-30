import {
  applyPending,
  bookWrites,
  importChanges,
  legacyMarks,
  marksFromBookDoc,
  parseField,
} from "@/src/utils/verseMarks";

describe("parseField", () => {
  it("splits a mark into kind, book and verse", () => {
    expect(parseField("h:john-3-16")).toEqual({ kind: "h", bookId: "john", verse: "3-16" });
    expect(parseField("u:1-john-4-8")).toEqual({ kind: "u", bookId: "1-john", verse: "4-8" });
  });

  it("rejects anything else", () => {
    expect(parseField("h:john")).toBeNull();
    expect(parseField("x:john-3-16")).toBeNull();
  });
});

describe("applyPending", () => {
  it("adds, replaces and removes marks without changing the original", () => {
    const marks = { "h:john-3-16": "red", "u:john-3-17": "1" };
    expect(
      applyPending(marks, {
        "h:john-3-16": { v: "blue", n: 1 },
        "u:john-3-17": { v: null, n: 2 },
        "h:john-3-18": { v: "red", n: 3 },
      }),
    ).toEqual({ "h:john-3-16": "blue", "h:john-3-18": "red" });
    expect(marks["h:john-3-16"]).toBe("red");
  });
});

describe("marksFromBookDoc", () => {
  it("reads highlights and underlines, skipping odd values", () => {
    expect(
      marksFromBookDoc("john", {
        highlights: { "3-16": "#FFD966", "3-17": 5 },
        underlines: { "3-18": true, "3-19": "yes" },
      }),
    ).toEqual({ "h:john-3-16": "#FFD966", "u:john-3-18": "1" });
    expect(marksFromBookDoc("john", {})).toEqual({});
  });
});

describe("bookWrites", () => {
  it("groups changes into one write per book", () => {
    const writes = bookWrites({
      "h:john-3-16": { v: "red", n: 1 },
      "u:john-3-16": { v: null, n: 2 },
      "u:psalms-23-1": { v: "1", n: 3 },
    });
    expect([...writes.keys()]).toEqual(["john", "psalms"]);
    expect(writes.get("john")).toMatchObject({
      highlights: { "3-16": "red" },
      underlines: { "3-16": null },
    });
    expect(writes.get("psalms")).toMatchObject({ highlights: {}, underlines: { "23-1": true } });
  });
});

describe("old device-only marks", () => {
  it("reads both old entries", () => {
    expect(
      legacyMarks(JSON.stringify([["john-3-16", "red"]]), JSON.stringify(["john-3-17"])),
    ).toEqual({ "h:john-3-16": "red", "u:john-3-17": "1" });
  });

  it("copes with missing or damaged entries", () => {
    expect(legacyMarks(null, null)).toEqual({});
    expect(legacyMarks("{oops", '{"a":1}')).toEqual({});
    expect(legacyMarks('[null, ["john-3-16"]]', "[3]")).toEqual({});
  });

  it("uploads only what the account doesn't have and hasn't changed", () => {
    const changes = importChanges(
      { "h:john-3-16": "red", "h:john-3-17": "red", "h:john-3-18": "red", "h:bad": "red" },
      { "h:john-3-16": "blue" },
      { "h:john-3-17": { v: null, n: 1 } },
      2,
    );
    expect(changes).toEqual({ "h:john-3-18": { v: "red", n: 2 } });
  });
});
