import type { Garden, Plant } from "@/src/features/garden/gardenRules";
import {
  clearPlants,
  collectBlockedBy,
  collectSeed,
  plantSeed,
  seedStateOf,
  tradePouch,
} from "@/src/features/garden/gardenSeeds";

const TODAY = "2026-12-06";
const first = () => 0;

const plant = (over: Partial<Plant> = {}): Plant => ({
  id: "p1",
  species: "fig", // common: a seed every 7 growth days
  plantedOn: "2026-01-01",
  growthDays: 60,
  ...over,
});
const garden = (over: Partial<Garden> = {}): Garden => ({
  lastWateredOn: TODAY,
  plants: [plant()],
  ...over,
});

describe("seedStateOf", () => {
  it("has nothing before Tree stage and counts down to it", () => {
    expect(seedStateOf(plant({ growthDays: 59 }))).toEqual({ ready: null, daysLeft: 1 });
    expect(seedStateOf(plant({ growthDays: 0 }))).toEqual({ ready: null, daysLeft: 60 });
  });

  it("has its first seed ready on reaching Tree stage", () => {
    expect(seedStateOf(plant({ growthDays: 60 }))).toEqual({ ready: "own" });
  });

  it("waits by rarity after a seed is collected", () => {
    const at = (species: string, growthDays: number) =>
      seedStateOf(plant({ species, growthDays, harvestedAt: 60 }));
    expect(at("fig", 66)).toEqual({ ready: null, daysLeft: 1 });
    expect(at("fig", 67)).toEqual({ ready: "own" });
    expect(at("rose", 73)).toEqual({ ready: null, daysLeft: 1 }); // uncommon: 14
    expect(at("rose", 74)).toEqual({ ready: "own" });
    expect(at("cedar", 87)).toEqual({ ready: null, daysLeft: 1 }); // rare: 28
    expect(at("cedar", 88)).toEqual({ ready: "own" });
  });

  it("does not pile seeds up while one is left uncollected", () => {
    // Left alone from day 60 to day 100: still one seed, and the next wait starts at 100
    const waiting = plant({ growthDays: 100 });
    expect(seedStateOf(waiting)).toEqual({ ready: "own" });
    const after = collectSeed(garden({ plants: [waiting] }), "p1", TODAY, first)!;
    expect(after.pouch).toEqual(["fig"]);
    expect(seedStateOf(after.plants[0])).toEqual({ ready: null, daysLeft: 7 });
  });

  it("waits longer after wilting has set the plant back", () => {
    expect(seedStateOf(plant({ growthDays: 62, harvestedAt: 66 }))).toEqual({
      ready: null,
      daysLeft: 11,
    });
  });

  it("offers one random seed at Fruit-bearing, once", () => {
    expect(seedStateOf(plant({ growthDays: 180, harvestedAt: 179 }))).toEqual({ ready: "gift" });
    expect(seedStateOf(plant({ growthDays: 180, harvestedAt: 179, giftSeedGiven: true }))).toEqual(
      { ready: null, daysLeft: 6 },
    );
  });

  it("treats an unknown species as common", () => {
    expect(seedStateOf(plant({ species: "triffid", growthDays: 67, harvestedAt: 60 }))).toEqual({
      ready: "own",
    });
  });
});

describe("collectSeed", () => {
  it("puts a seed of the plant's own species in the pouch", () => {
    const after = collectSeed(garden({ pouch: ["rose"] }), "p1", TODAY, first)!;
    expect(after.pouch).toEqual(["rose", "fig"]);
    expect(after.plants[0].harvestedAt).toBe(60);
  });

  it("gives a random species for the Fruit-bearing seed and marks it given", () => {
    const g = garden({ plants: [plant({ growthDays: 180, harvestedAt: 179 })] });
    const after = collectSeed(g, "p1", TODAY, () => 0.99)!;
    expect(after.pouch).toEqual(["cedar"]); // 0.99 lands in the rare tier
    expect(after.plants[0]).toMatchObject({ giftSeedGiven: true, harvestedAt: 179 });
  });

  it("gives nothing when no seed is ready or the plant is unknown", () => {
    expect(collectSeed(garden({ plants: [plant({ growthDays: 59 })] }), "p1", TODAY, first)).toBeNull();
    expect(collectSeed(garden(), "nope", TODAY, first)).toBeNull();
  });

  it("gives nothing unless the garden is healthy", () => {
    const thirsty = garden({ lastWateredOn: "2026-12-03" });
    expect(collectBlockedBy(thirsty, TODAY)).toBe("unhealthy");
    expect(collectSeed(thirsty, "p1", TODAY, first)).toBeNull();
  });

  it("gives nothing while the pouch is full", () => {
    const full = garden({ pouch: ["fig", "fig", "fig", "fig", "fig"] });
    expect(collectBlockedBy(full, TODAY)).toBe("full");
    expect(collectSeed(full, "p1", TODAY, first)).toBeNull();
    expect(collectBlockedBy(garden({ pouch: ["fig"] }), TODAY)).toBeNull();
  });

  it("leaves the other plants and the given garden alone", () => {
    const other = plant({ id: "p2", species: "rose" });
    const g = garden({ plants: [plant(), other] });
    const before = JSON.stringify(g);
    const after = collectSeed(g, "p1", TODAY, first)!;
    expect(after.plants[1]).toBe(other);
    expect(JSON.stringify(g)).toBe(before);
  });
});

describe("plantSeed", () => {
  it("plants the chosen seed at day 0 and takes it out of the pouch", () => {
    const after = plantSeed(garden({ pouch: ["rose", "cedar"] }), 1, TODAY, first)!;
    expect(after.plants).toHaveLength(2);
    expect(after.plants[1]).toMatchObject({ species: "cedar", plantedOn: TODAY, growthDays: 0 });
    expect(after.plants[1].id).not.toBe(after.plants[0].id);
    expect(after.pouch).toEqual(["rose"]);
    expect(after.lastWateredOn).toBe(TODAY);
  });

  it("refuses when there is no such seed, no garden or no empty spot", () => {
    expect(plantSeed(garden({ pouch: ["rose"] }), 3, TODAY, first)).toBeNull();
    expect(plantSeed(garden(), 0, TODAY, first)).toBeNull();
    expect(plantSeed(null, 0, TODAY, first)).toBeNull();
    const five = [1, 2, 3, 4, 5].map((n) => plant({ id: `p${n}` }));
    expect(plantSeed(garden({ plants: five, pouch: ["rose"] }), 0, TODAY, first)).toBeNull();
  });

  it("refuses in a garden that has died until it is cleared", () => {
    const dead = garden({ lastWateredOn: "2026-11-01", pouch: ["rose"] });
    expect(plantSeed(dead, 0, TODAY, first)).toBeNull();
    const after = plantSeed(clearPlants(dead), 0, TODAY, first)!;
    expect(after.plants).toHaveLength(1);
  });

  it("starts an empty garden fresh, with today's watering still to count", () => {
    const empty = { lastWateredOn: "2026-11-01", plants: [], pouch: ["rose"] };
    expect(plantSeed(empty, 0, TODAY, first)!.lastWateredOn).toBe("2026-12-05");
    expect(plantSeed(empty, 0, "2027-01-01", first)!.lastWateredOn).toBe("2026-12-31");
  });
});

describe("tradePouch", () => {
  it("swaps a full pouch for one random seed", () => {
    const full = garden({ pouch: ["fig", "fig", "rose", "fig", "fig"] });
    expect(tradePouch(full, () => 0.99)!.pouch).toEqual(["cedar"]);
    expect(tradePouch(full, first)!.plants).toBe(full.plants);
  });

  it("refuses a pouch that is not full", () => {
    expect(tradePouch(garden({ pouch: ["fig", "fig", "fig", "fig"] }), first)).toBeNull();
    expect(tradePouch(garden(), first)).toBeNull();
  });
});

describe("clearPlants", () => {
  it("removes the plants and keeps the pouch", () => {
    expect(clearPlants(garden({ pouch: ["rose"] }))).toEqual({
      lastWateredOn: TODAY,
      plants: [],
      pouch: ["rose"],
    });
  });
});
