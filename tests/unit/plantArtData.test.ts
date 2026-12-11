import {
  grownShare,
  hasPlantArt,
  loadPlantArt,
  plantArt,
  PlantArtUnavailable,
  plantHeight,
  requirePlantArt,
} from "@/src/features/garden/plantArtData";

// Stands in for a download that fails (offline)
jest.mock("../../assets/plants/wheat.json", () => {
  throw new Error("offline");
});

describe("plant art loading", () => {
  it("knows which species have art before any is loaded", () => {
    expect(hasPlantArt("fig")).toBe(true);
    expect(hasPlantArt("myrtle")).toBe(false);
    expect(hasPlantArt("toString")).toBe(false);
    expect(plantArt("fig")).toBeUndefined();
    expect(plantHeight("fig", 7)).toBe(0);
    expect(grownShare("fig", 7)).toBe(0);
  });

  it("loads a species once and then has it at hand", async () => {
    const [a, b] = await Promise.all([loadPlantArt("fig"), loadPlantArt("fig")]);
    expect(a?.stages).toHaveLength(8);
    expect(b).toBe(a);
    expect(plantArt("fig")).toBe(a);
    expect(plantHeight("fig", 7)).toBeGreaterThan(plantHeight("fig", 1));
    expect(grownShare("fig", 7)).toBe(1);
    expect(plantArt("olive")).toBeUndefined();
  });

  it("gives nothing for a species with no art", async () => {
    expect(await loadPlantArt("myrtle")).toBeUndefined();
  });

  it("refuses to draw a share when the artwork cannot be fetched", async () => {
    expect(await loadPlantArt("wheat")).toBeUndefined();
    await expect(requirePlantArt("wheat")).rejects.toThrow(PlantArtUnavailable);
    await expect(requirePlantArt("fig")).resolves.toBeUndefined();
    // A species with no artwork at all is not a failed download
    await expect(requirePlantArt("myrtle")).resolves.toBeUndefined();
  });
});
