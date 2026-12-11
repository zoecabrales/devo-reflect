import {
  daysBetween,
  pickSpecies,
  healthFor,
  stageFor,
  stageNameFor,
  statusLine,
  water,
  waterAll,
  type Garden,
} from "@/src/features/garden/gardenRules";

import { SPECIES } from "@/src/features/garden/gardenConstants";

const first = () => 0; // random() that always picks the first species

function garden(lastWateredOn: string, growthDays: number): Garden {
  return {
    lastWateredOn,
    plants: [{ id: "p1", species: "olive", plantedOn: "2026-01-01", growthDays }],
  };
}

describe("daysBetween", () => {
  it("counts whole calendar days", () => {
    expect(daysBetween("2026-12-06", "2026-12-06")).toBe(0);
    expect(daysBetween("2026-12-06", "2026-12-07")).toBe(1);
  });
  it("crosses month and year ends", () => {
    expect(daysBetween("2026-11-30", "2026-12-01")).toBe(1);
    expect(daysBetween("2026-12-31", "2027-01-01")).toBe(1);
    expect(daysBetween("2028-02-28", "2028-03-01")).toBe(2); // leap year
  });
});

describe("healthFor", () => {
  it.each([
    ["2026-12-01", "healthy"], // 0 days
    ["2026-12-03", "healthy"], // 2
    ["2026-12-04", "thirsty"], // 3
    ["2026-12-07", "thirsty"], // 6
    ["2026-12-08", "wilting"], // 7
    ["2026-12-15", "wilting"], // 14
    ["2026-12-16", "dead"], // 15
    ["2027-03-01", "dead"],
  ])("watered 2026-12-01, today %s is %s", (today, expected) => {
    expect(healthFor("2026-12-01", today)).toBe(expected);
  });
});

describe("stageFor", () => {
  it.each([
    [0, 0, "Seed"],
    [2, 0, "Seed"],
    [3, 1, "Sprout"],
    [7, 2, "Seedling"],
    [14, 3, "Young plant"],
    [30, 4, "Sapling"],
    [60, 5, "Tree"],
    [100, 6, "Great tree"],
    [179, 6, "Great tree"],
    [180, 7, "Fruit-bearing"],
    [999, 7, "Fruit-bearing"],
  ])("%i growth days is stage %i (%s)", (days, index, name) => {
    expect(stageFor(days)).toEqual({ index, name });
  });
});

describe("stageNameFor", () => {
  it("uses the tree names for trees", () => {
    expect(stageNameFor("olive", 0)).toBe("Seed");
    expect(stageNameFor("olive", 60)).toBe("Tree");
    expect(stageNameFor("olive", 180)).toBe("Fruit-bearing");
  });
  it("uses flower names for the last four stages of flowers", () => {
    expect(stageNameFor("rose", 14)).toBe("Young plant");
    expect(stageNameFor("rose", 30)).toBe("Budding");
    expect(stageNameFor("rose", 60)).toBe("Flowering");
    expect(stageNameFor("rose", 100)).toBe("Full bloom");
    expect(stageNameFor("rose", 180)).toBe("Flourishing");
  });
  it("falls back to the tree names for an unknown species", () => {
    expect(stageNameFor("nope", 60)).toBe("Tree");
  });
});

describe("water", () => {
  it("plants a seed on the first watering", () => {
    const g = water(null, "2026-12-06", first);
    expect(g?.lastWateredOn).toBe("2026-12-06");
    expect(g?.plants).toHaveLength(1);
    expect(g?.plants[0]).toMatchObject({
      species: "olive",
      plantedOn: "2026-12-06",
      growthDays: 1,
    });
    expect(g?.plants[0].id).toBeTruthy();
  });

  it("picks the species from random(), by rarity", () => {
    // 0.99 lands in the rare 5%, near the end of that tier: aloe is the last rare species
    expect(water(null, "2026-12-06", () => 0.99)?.plants[0].species).toBe("aloe");
    expect(water(null, "2026-12-06", () => 0)?.plants[0].species).toBe(SPECIES[0].id);
  });

  it("keeps the pouch", () => {
    const g = { lastWateredOn: "2026-12-05", plants: [], pouch: ["fig"] };
    expect(water(g, "2026-12-06", first)?.pouch).toEqual(["fig"]);
    const grown = water(g, "2026-12-06", first)!;
    expect(water(grown, "2026-12-07", first)?.pouch).toEqual(["fig"]);
  });

  it("does nothing on a second watering the same day", () => {
    expect(water(garden("2026-12-06", 4), "2026-12-06", first)).toBeNull();
  });

  it("does nothing for a date before the last watering", () => {
    expect(water(garden("2026-12-06", 4), "2026-12-05", first)).toBeNull();
  });

  it("adds a day to a healthy plant", () => {
    const g = water(garden("2026-12-05", 4), "2026-12-06", first);
    expect(g?.plants[0].growthDays).toBe(5);
    expect(g?.lastWateredOn).toBe("2026-12-06");
  });

  it("adds a day to a thirsty plant with no penalty", () => {
    expect(water(garden("2026-12-01", 20), "2026-12-06", first)?.plants[0].growthDays).toBe(21);
  });

  it("takes 5 days off a wilting plant, then adds the day", () => {
    expect(water(garden("2026-12-01", 20), "2026-12-10", first)?.plants[0].growthDays).toBe(16);
  });

  it("never takes a wilting plant below zero", () => {
    expect(water(garden("2026-12-01", 2), "2026-12-10", first)?.plants[0].growthDays).toBe(1);
  });

  it("cannot water a dead plant", () => {
    expect(water(garden("2026-12-01", 20), "2026-12-16", first)).toBeNull();
  });

  it("does not change the garden it was given", () => {
    const before = garden("2026-12-05", 4);
    water(before, "2026-12-06", first);
    expect(before.plants[0].growthDays).toBe(4);
  });
});

describe("waterAll", () => {
  it("applies dates oldest first and reports which ones counted", () => {
    const r = waterAll(garden("2026-12-01", 4), ["2026-12-03", "2026-12-02"], first);
    expect(r.garden?.plants[0].growthDays).toBe(6);
    expect(r.garden?.lastWateredOn).toBe("2026-12-03");
    expect(r.watered).toEqual(["2026-12-02", "2026-12-03"]);
  });

  it("drops stale and repeated dates", () => {
    const r = waterAll(
      garden("2026-12-05", 4),
      ["2026-12-04", "2026-12-06", "2026-12-06"],
      first,
    );
    expect(r.garden?.plants[0].growthDays).toBe(5);
    expect(r.watered).toEqual(["2026-12-06"]);
  });

  it("returns the same garden when nothing counted", () => {
    const g = garden("2026-12-05", 4);
    expect(waterAll(g, ["2026-12-05"], first)).toEqual({ garden: g, watered: [] });
  });

  it("plants a seed from nothing", () => {
    const r = waterAll(null, ["2026-12-06"], first);
    expect(r.garden?.plants[0].growthDays).toBe(1);
  });
});

describe("statusLine", () => {
  it("describes each state", () => {
    expect(statusLine("2026-12-06", "2026-12-06")).toBe("Watered today");
    expect(statusLine("2026-12-05", "2026-12-06")).toBe("Water it today");
    expect(statusLine("2026-12-02", "2026-12-06")).toBe("Thirsty: 4 days without water");
    expect(statusLine("2026-11-27", "2026-12-06")).toBe("Wilting: 6 days left to save it");
    expect(statusLine("2026-11-22", "2026-12-06")).toBe("Wilting: 1 day left to save it");
    expect(statusLine("2026-11-01", "2026-12-06")).toBe("This plant has died");
  });
});

describe("pickSpecies", () => {
  it("draws about 70% common, 25% uncommon and 5% rare", () => {
    // A fixed sequence of numbers spread evenly over 0..1, used in pairs
    let i = 0;
    const random = () => ((i++ * 0.6180339887) % 1);
    const counts = { common: 0, uncommon: 0, rare: 0 };
    for (let n = 0; n < 4000; n++) {
      const id = pickSpecies(random);
      counts[SPECIES.find((s) => s.id === id)!.rarity]++;
    }
    expect(counts.common / 4000).toBeCloseTo(0.7, 1);
    expect(counts.uncommon / 4000).toBeCloseTo(0.25, 1);
    expect(counts.rare / 4000).toBeCloseTo(0.05, 1);
  });

  it("can reach every species", () => {
    const seen = new Set<string>();
    for (let a = 0; a < 1; a += 0.01)
      for (let b = 0; b < 1; b += 0.05) {
        const rolls = [a, b];
        seen.add(pickSpecies(() => rolls.shift() ?? 0));
      }
    expect(seen.size).toBe(SPECIES.length);
  });
});
