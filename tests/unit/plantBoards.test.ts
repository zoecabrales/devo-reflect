import {
  type BoardEntry,
  livingPlants,
  parseEntry,
  rankPlants,
} from "@/src/features/leaderboard/boardRules";

const entry = (
  id: string,
  plants: { species: string; growthDays: number; dead?: boolean; plantedDay?: number }[],
  wateredDay = 100,
): BoardEntry => ({
  id,
  name: id.toUpperCase(),
  recent: [],
  lastDay: 100,
  wateredDay,
  plants: plants.map((p) => ({ dead: false, ...p })),
});

describe("livingPlants", () => {
  it("leaves out plants marked dead and plants dry for too long", () => {
    const e = entry("a", [
      { species: "oak", growthDays: 30 },
      { species: "fig", growthDays: 30, dead: true },
      { species: "rose", growthDays: 30 },
    ]);
    // A rose dies after 11 dry days, an oak after 21
    expect(livingPlants(e, 100).map((p) => p.species)).toEqual(["oak", "rose"]);
    expect(livingPlants(e, 111).map((p) => p.species)).toEqual(["oak"]);
    expect(livingPlants(e, 121)).toEqual([]);
  });
});

describe("a seed planted into a long-unwatered garden", () => {
  it("starts fresh instead of showing as dead", () => {
    // Garden last watered on day 40; a rose planted on day 99 is not dry yet on day 100
    const e = entry("a", [{ species: "rose", growthDays: 0, plantedDay: 99 }], 40);
    expect(livingPlants(e, 100)).toHaveLength(1);
    // Without the planting day it would count 60 dry days
    expect(livingPlants(entry("b", [{ species: "rose", growthDays: 0 }], 40), 100)).toHaveLength(0);
    // It still dies after its own 11 dry days
    expect(livingPlants(e, 110)).toHaveLength(0);
  });
});

describe("rankPlants", () => {
  const board = [
    entry("a", [{ species: "oak", growthDays: 40 }]),
    entry("b", [{ species: "tamarisk", growthDays: 5 }, { species: "fig", growthDays: 8 }]),
    entry("c", [{ species: "fig", growthDays: 90, dead: true }]),
    entry("d", [{ species: "cedar", growthDays: 20 }, { species: "oak", growthDays: 60 }]),
  ];

  it("ranks the oldest living plant first, and leaves out people with none", () => {
    const rows = rankPlants(board, "oldest", 100);
    expect(rows.map((r) => [r.id, r.plant.growthDays, r.rank])).toEqual([
      ["d", 60, 1],
      ["a", 40, 2],
      ["b", 8, 3],
    ]);
  });

  it("ranks most living plants, then total growth", () => {
    const rows = rankPlants(board, "most", 100);
    expect(rows.map((r) => [r.id, r.count, r.rank])).toEqual([
      ["d", 2, 1],
      ["b", 2, 2],
      ["a", 1, 3],
    ]);
  });

  it("ranks the rarest plant first, then the oldest of that rarity", () => {
    const rows = rankPlants(
      [...board, entry("e", [{ species: "tamarisk", growthDays: 50 }])],
      "rarest",
      100,
    );
    expect(rows.map((r) => [r.id, r.plant.species, r.rank])).toEqual([
      ["e", "tamarisk", 1],
      ["b", "tamarisk", 2],
      ["d", "cedar", 3],
      ["a", "oak", 4],
    ]);
  });

  it("shares a rank between people tied on everything", () => {
    const rows = rankPlants(
      [entry("x", [{ species: "oak", growthDays: 9 }]), entry("y", [{ species: "oak", growthDays: 9 }])],
      "oldest",
      100,
    );
    expect(rows.map((r) => r.rank)).toEqual([1, 1]);
  });
});

describe("parseEntry plants", () => {
  it("reads the plants and the watering day, and survives bad ones", () => {
    const e = parseEntry("id", {
      name: "Alice",
      recent: [],
      lastDay: 0,
      wateredDay: 55,
      plants: [{ species: "oak", growthDays: 3, plantedDay: 7 }, { species: 4 }, null, { species: "fig", growthDays: 2, dead: true }],
    });
    expect(e?.wateredDay).toBe(55);
    expect(e?.plants).toEqual([
      { species: "oak", growthDays: 3, dead: false, plantedDay: 7 },
      { species: "fig", growthDays: 2, dead: true },
    ]);
    expect(parseEntry("id", { name: "A", recent: [] })?.plants).toEqual([]);
  });
});
