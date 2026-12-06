import { withTimeout } from "@/src/utils/withTimeout";

describe("withTimeout", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("returns the value when the promise resolves in time", async () => {
    await expect(withTimeout(Promise.resolve("data"), 1000, "fallback")).resolves.toBe(
      "data",
    );
  });

  it("returns the fallback when the promise takes too long", async () => {
    const never = new Promise<string>(() => {});
    const result = withTimeout(never, 1000, "fallback");
    jest.advanceTimersByTime(1000);
    await expect(result).resolves.toBe("fallback");
  });

  it("returns the fallback when the promise rejects", async () => {
    await expect(
      withTimeout(Promise.reject(new Error("offline")), 1000, []),
    ).resolves.toEqual([]);
  });

  it("ignores a late result after the timeout", async () => {
    let resolveLate!: (v: string) => void;
    const late = new Promise<string>((r) => (resolveLate = r));
    const result = withTimeout(late, 1000, "fallback");
    jest.advanceTimersByTime(1000);
    resolveLate("too late");
    await expect(result).resolves.toBe("fallback");
  });
});
