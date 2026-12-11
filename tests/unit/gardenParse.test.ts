import { parseGarden } from "@/src/features/garden/gardenParse";

const fig = { id: "a", species: "fig", plantedOn: "2026-01-01", growthDays: 12 };

describe("parseGarden", () => {
  it("gives null when there is no garden", () => {
    expect(parseGarden(undefined)).toBeNull();
    expect(parseGarden({})).toBeNull();
    expect(parseGarden({ lastWateredOn: 20260101, plants: [fig] })).toBeNull();
  });

  it("reads a sound record as it is", () => {
    const plant = { ...fig, harvestedAt: 7, giftSeedGiven: true };
    expect(parseGarden({ lastWateredOn: "2026-01-02", plants: [plant], pouch: ["olive"] })).toEqual({
      lastWateredOn: "2026-01-02",
      plants: [plant],
      pouch: ["olive"],
    });
  });

  it("reads a record from before the pouch", () => {
    expect(parseGarden({ lastWateredOn: "2026-01-02", plants: [fig] })).toEqual({
      lastWateredOn: "2026-01-02",
      plants: [fig],
      pouch: [],
    });
  });

  it("leaves out entries that are not plants", () => {
    const garden = parseGarden({
      lastWateredOn: "2026-01-02",
      plants: [null, "fig", 3, [], {}, { id: "x", species: 5 }, { id: "y", species: "" }, fig],
    });
    expect(garden?.plants).toEqual([fig]);
  });

  it("repairs a plant with damaged fields", () => {
    const garden = parseGarden({
      lastWateredOn: "2026-01-02",
      plants: [
        { species: "olive", growthDays: "12", plantedOn: null, harvestedAt: "x", giftSeedGiven: 1 },
        { id: "b", species: "fig", plantedOn: "2026-01-01", growthDays: NaN },
        { id: "c", species: "fig", plantedOn: "2026-01-01", growthDays: -4 },
      ],
    });
    expect(garden?.plants).toEqual([
      { id: "plant-0", species: "olive", plantedOn: "2026-01-02", growthDays: 0 },
      { id: "b", species: "fig", plantedOn: "2026-01-01", growthDays: 0 },
      { id: "c", species: "fig", plantedOn: "2026-01-01", growthDays: 0 },
    ]);
  });

  it("keeps a species and fields a newer version saved", () => {
    const newer = { ...fig, species: "tamarisk", graftedOn: "2027-01-01" };
    expect(parseGarden({ lastWateredOn: "2026-01-02", plants: [newer] })?.plants).toEqual([newer]);
  });

  it("drops what is not a seed from the pouch and caps it", () => {
    const pouch = ["fig", 3, null, "", "olive", "rose", "lily", "palm", "cedar"];
    expect(parseGarden({ lastWateredOn: "2026-01-02", plants: [], pouch })?.pouch).toEqual([
      "fig",
      "olive",
      "rose",
      "lily",
      "palm",
    ]);
  });
});

describe("parseGarden: died and waiting seeds", () => {
  it("keeps real flags and drops anything else", () => {
    const g = parseGarden({
      lastWateredOn: "2026-12-01",
      plants: [
        { id: "a", species: "rose", dead: true, seedWaiting: true },
        { id: "b", species: "fig", dead: "yes", seedWaiting: 0 },
      ],
    })!;
    expect(g.plants[0]).toMatchObject({ dead: true, seedWaiting: true });
    expect(g.plants[1]).not.toHaveProperty("dead");
    expect(g.plants[1]).not.toHaveProperty("seedWaiting");
  });
});
