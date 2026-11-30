import { fitHeaderTitle } from "@/src/utils/headerTitle";

describe("fitHeaderTitle", () => {
  it("keeps the usual size when there is room, or before measuring", () => {
    expect(fitHeaderTitle("John 3", 110).fontSize).toBe(17);
    expect(fitHeaderTitle("1 Thessalonians 5", 600).fontSize).toBe(17);
    expect(fitHeaderTitle("1 Thessalonians 5", 0)).toEqual({ text: "1 Thessalonians 5", fontSize: 17 });
  });

  it("shrinks a long name, keeping the book number with it", () => {
    const fit = fitHeaderTitle("1 Thessalonians 5", 117);
    expect(fit.text).toBe("1 Thessalonians 5");
    expect(fit.fontSize).toBeGreaterThanOrEqual(13);
    expect(fit.fontSize).toBeLessThan(17);
  });

  it("lets the number wrap on very narrow screens, never going too small", () => {
    const fit = fitHeaderTitle("1 Thessalonians 5", 85);
    expect(fit.text).toBe("1 Thessalonians 5");
    expect(fit.fontSize).toBe(12);
  });
});
