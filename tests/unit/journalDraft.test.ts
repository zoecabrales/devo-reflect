import { hasDraftContent, parseSavedDraft } from "@/src/utils/journalDraft";
import { raceTimeout } from "@/src/utils/withTimeout";

const draft = {
  title: "",
  scripture: [],
  observation: "",
  application: "",
  prayer: "",
  tags: [],
  bookId: null,
  chapter: null,
  forDate: null,
};

describe("hasDraftContent", () => {
  it("is false for an untouched draft and for blanks", () => {
    expect(hasDraftContent(draft)).toBe(false);
    expect(hasDraftContent({ ...draft, observation: "  \n" })).toBe(false);
  });
  it("is true when any SOAP field or the title has text", () => {
    expect(hasDraftContent({ ...draft, prayer: "Lord" })).toBe(true);
    expect(hasDraftContent({ ...draft, title: "Hi" })).toBe(true);
  });
});

describe("parseSavedDraft", () => {
  const stored = JSON.stringify({ entryId: "abc", draft: { ...draft, observation: "text", forDate: "2026-12-01", chapter: 3 } });
  it("reads a stored draft", () => {
    const d = parseSavedDraft(stored);
    expect(d?.entryId).toBe("abc");
    expect(d?.draft.observation).toBe("text");
    expect(d?.draft.forDate).toBe("2026-12-01");
    expect(d?.draft.chapter).toBe(3);
  });
  it("returns null for missing or damaged data", () => {
    expect(parseSavedDraft(null)).toBeNull();
    expect(parseSavedDraft("not json")).toBeNull();
    expect(parseSavedDraft("{}")).toBeNull();
    expect(parseSavedDraft(JSON.stringify({ entryId: "", draft }))).toBeNull();
    expect(parseSavedDraft(JSON.stringify({ entryId: "a", draft: { ...draft, prayer: 5 } }))).toBeNull();
  });
  it("drops malformed verses and tags instead of failing", () => {
    const d = parseSavedDraft(JSON.stringify({ entryId: "a", draft: { ...draft, scripture: [{ ref: "John 3:16", text: "x" }, { ref: 1 }], tags: ["a", 2] } }));
    expect(d?.draft.scripture).toEqual([{ ref: "John 3:16", text: "x" }]);
    expect(d?.draft.tags).toEqual(["a"]);
  });
});

describe("raceTimeout", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("gives the value when the promise finishes in time", async () => {
    await expect(raceTimeout(Promise.resolve(7), 1000)).resolves.toEqual({ timedOut: false, value: 7 });
  });
  it("says it timed out when the promise is too slow", async () => {
    const slow = new Promise<number>(() => {});
    const result = raceTimeout(slow, 1000);
    jest.advanceTimersByTime(1000);
    await expect(result).resolves.toEqual({ timedOut: true });
  });
  it("still rejects when the promise rejects", async () => {
    await expect(raceTimeout(Promise.reject(new Error("no")), 1000)).rejects.toThrow("no");
  });
});
