import type { Garden, Plant } from "@/src/features/garden/gardenRules";
import {
  clearPlants,
  collectBlockedBy,
  collectSeed,
  plantSeed,
  removeDeadPlant,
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

const own = (count: number) => ({ ready: "own" as const, count });

describe("seedStateOf", () => {
  it("has nothing from a tree before 60 growth days", () => {
    expect(seedStateOf(plant({ growthDays: 59 }))).toEqual({ ready: null, daysLeft: 1 });
    expect(seedStateOf(plant({ growthDays: 0 }))).toEqual({ ready: null, daysLeft: 60 });
  });

  it("gives two seeds from a tree and one from a flower, a flower from 30 days", () => {
    expect(seedStateOf(plant({ growthDays: 60 }))).toEqual(own(2));
    expect(seedStateOf(plant({ species: "rose", growthDays: 29 }))).toEqual({ ready: null, daysLeft: 1 });
    expect(seedStateOf(plant({ species: "rose", growthDays: 30 }))).toEqual(own(1));
  });

  it("gives two seeds from a shrub, from 45 growth days", () => {
    expect(seedStateOf(plant({ species: "henna", growthDays: 44 }))).toEqual({ ready: null, daysLeft: 1 });
    expect(seedStateOf(plant({ species: "henna", growthDays: 45 }))).toEqual(own(2));
  });

  it("waits by rarity after seeds are collected", () => {
    const after = (species: string, growthDays: number) =>
      seedStateOf(plant({ species, growthDays, harvestedAt: 60 }));
    expect(after("fig", 66)).toEqual({ ready: null, daysLeft: 1 });
    expect(after("fig", 67)).toEqual(own(2));
    expect(after("rose", 73)).toEqual({ ready: null, daysLeft: 1 }); // uncommon: 14
    expect(after("rose", 74)).toEqual(own(1));
    expect(after("cedar", 87)).toEqual({ ready: null, daysLeft: 1 }); // rare: 28
    expect(after("cedar", 88)).toEqual(own(2));
  });

  it("gives only one ultra rare seed, even from a tree, and 56 days apart", () => {
    const tree = (over: object) => seedStateOf(plant({ species: "tamarisk", ...over }));
    expect(tree({ growthDays: 60 })).toEqual(own(1));
    expect(tree({ growthDays: 115, harvestedAt: 60 })).toEqual({ ready: null, daysLeft: 1 });
    expect(tree({ growthDays: 116, harvestedAt: 60 })).toEqual(own(1));
  });

  it("keeps a seed that did not fit waiting, without piling up", () => {
    expect(seedStateOf(plant({ growthDays: 61, harvestedAt: 60, seedWaiting: true }))).toEqual(own(1));
    expect(seedStateOf(plant({ growthDays: 100, harvestedAt: 60, seedWaiting: true }))).toEqual(own(2));
  });

  it("waits longer after wilting has set the plant back", () => {
    expect(seedStateOf(plant({ growthDays: 62, harvestedAt: 66 }))).toEqual({
      ready: null,
      daysLeft: 11,
    });
  });

  it("offers one random seed at full growth, once", () => {
    expect(seedStateOf(plant({ growthDays: 180, harvestedAt: 179 }))).toEqual({ ready: "gift" });
    expect(seedStateOf(plant({ species: "rose", growthDays: 90, harvestedAt: 89 }))).toEqual({ ready: "gift" });
    expect(seedStateOf(plant({ growthDays: 180, harvestedAt: 179, giftSeedGiven: true }))).toEqual(
      { ready: null, daysLeft: 6 },
    );
  });

  it("treats an unknown species as a common tree", () => {
    expect(seedStateOf(plant({ species: "triffid", growthDays: 67, harvestedAt: 60 }))).toEqual(own(2));
  });
});

describe("collectSeed", () => {
  it("puts two seeds of a tree's own species in the pouch", () => {
    const after = collectSeed(garden({ pouch: ["rose"] }), "p1", TODAY, first)!;
    expect(after.pouch).toEqual(["rose", "fig", "fig"]);
    expect(after.plants[0].harvestedAt).toBe(60);
    expect(after.plants[0].seedWaiting).toBeUndefined();
  });

  it("leaves one waiting on the tree when only one fits", () => {
    const nearly = garden({ pouch: ["rose", "rose", "rose", "rose"] });
    const after = collectSeed(nearly, "p1", TODAY, first)!;
    expect(after.pouch).toHaveLength(5);
    expect(after.plants[0].seedWaiting).toBe(true);
    const later = collectSeed({ ...after, pouch: [] }, "p1", TODAY, first)!;
    expect(later.pouch).toEqual(["fig"]);
    expect(later.plants[0].seedWaiting).toBeUndefined();
    expect(seedStateOf(later.plants[0])).toEqual({ ready: null, daysLeft: 7 });
  });

  it("gives a random species for the full-growth seed and marks it given", () => {
    const g = garden({ plants: [plant({ growthDays: 180, harvestedAt: 179 })] });
    const after = collectSeed(g, "p1", TODAY, () => 0.99)!;
    expect(after.pouch).toEqual(["aloe"]); // 0.99 lands in the rare tier
    expect(after.plants[0]).toMatchObject({ giftSeedGiven: true, harvestedAt: 179 });
  });

  it("gives nothing when no seed is ready or the plant is unknown", () => {
    expect(collectSeed(garden({ plants: [plant({ growthDays: 59 })] }), "p1", TODAY, first)).toBeNull();
    expect(collectSeed(garden(), "nope", TODAY, first)).toBeNull();
  });

  it("gives nothing from a plant that is not healthy, whatever the others are", () => {
    // 3 days without water: the flower is thirsty, the tree still healthy
    const rose = plant({ id: "p2", species: "rose" });
    const g = garden({ lastWateredOn: "2026-12-03", plants: [plant(), rose] });
    expect(collectBlockedBy(g, rose, TODAY)).toBe("unhealthy");
    expect(collectSeed(g, "p2", TODAY, first)).toBeNull();
    expect(collectSeed(g, "p1", TODAY, first)).not.toBeNull();
  });

  it("gives nothing while the pouch is full", () => {
    const full = garden({ pouch: ["fig", "fig", "fig", "fig", "fig"] });
    expect(collectBlockedBy(full, full.plants[0], TODAY)).toBe("full");
    expect(collectSeed(full, "p1", TODAY, first)).toBeNull();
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

describe("removeDeadPlant", () => {
  const dead = plant({ id: "p2", species: "rose", dead: true });

  it("removes only a plant that has died", () => {
    const g = garden({ plants: [plant(), dead], pouch: ["fig"] });
    const after = removeDeadPlant(g, "p2", TODAY)!;
    expect(after.plants.map((p) => p.id)).toEqual(["p1"]);
    expect(after.pouch).toEqual(["fig"]);
    expect(removeDeadPlant(g, "p1", TODAY)).toBeNull();
    expect(removeDeadPlant(g, "nope", TODAY)).toBeNull();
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
    // (21 days or more: even the tree has died)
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
    expect(tradePouch(full, () => 0.99)!.pouch).toEqual(["aloe"]);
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
