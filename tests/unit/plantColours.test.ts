import { foliageColour, mixColour, woodColour } from "@/src/features/garden/plantColours";

describe("mixColour", () => {
  it("returns the first colour at 0 and the second at 1", () => {
    expect(mixColour("#102030", "#ffffff", 0)).toBe("#102030");
    expect(mixColour("#102030", "#ffffff", 1)).toBe("#ffffff");
  });
  it("blends halfway", () => {
    expect(mixColour("#000000", "#ffffff", 0.5)).toBe("#808080");
  });
});

describe("foliageColour", () => {
  it("leaves a healthy plant's colours alone", () => {
    expect(foliageColour("#4b7657", "healthy")).toBe("#4b7657");
  });
  it("moves further from the living colour as the plant gets worse", () => {
    const green = "#4b7657";
    const red = (c: string) => parseInt(c.slice(1, 3), 16);
    const thirsty = red(foliageColour(green, "thirsty"));
    const wilting = red(foliageColour(green, "wilting"));
    expect(thirsty).toBeGreaterThan(red(green));
    expect(wilting).toBeGreaterThan(thirsty);
  });
});

describe("woodColour", () => {
  it("only changes when the plant is dead", () => {
    expect(woodColour("#6b5a4c", "wilting")).toBe("#6b5a4c");
    expect(woodColour("#6b5a4c", "dead")).not.toBe("#6b5a4c");
  });
});
