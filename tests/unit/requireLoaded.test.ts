import { requireLoaded } from "@/src/utils/requireLoaded";

const snapshot = (empty: boolean, fromCache: boolean) => ({
  empty,
  metadata: { fromCache },
});

describe("requireLoaded", () => {
  it("rejects an empty answer that didn't come from the server", () => {
    expect(() => requireLoaded(snapshot(true, true))).toThrow("Not loaded");
  });

  it("accepts an empty list from the server", () => {
    const s = snapshot(true, false);
    expect(requireLoaded(s)).toBe(s);
  });

  it("accepts saved items from the cache", () => {
    const s = snapshot(false, true);
    expect(requireLoaded(s)).toBe(s);
  });
});
