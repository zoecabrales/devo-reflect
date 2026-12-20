import {
  daysBetween,
  pickSpecies,
  stageFor,
  stageName,
  stageNameFor,
  mostInNeed,
  plantHealth,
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

const at = (species: string, over: object = {}) => ({
  id: species, species, plantedOn: "2026-01-01", growthDays: 20, ...over,
});

describe("plantHealth", () => {
  it.each([
    // days after 2026-12-01, tree (olive), flower (rose)
    ["2026-12-02", "healthy", "healthy"], // 1
    ["2026-12-03", "healthy", "thirsty"], // 2
    ["2026-12-05", "thirsty", "thirsty"], // 4
    ["2026-12-06", "thirsty", "wilting"], // 5
    ["2026-12-11", "wilting", "wilting"], // 10
    ["2026-12-12", "wilting", "dead"], // 11
    ["2026-12-21", "wilting", "dead"], // 20
    ["2026-12-22", "dead", "dead"], // 21
  ])("on %s a tree is %s and a flower %s", (today, tree, flower) => {
    expect(plantHealth(at("olive"), "2026-12-01", today)).toBe(tree);
    expect(plantHealth(at("rose"), "2026-12-01", today)).toBe(flower);
  });

  it.each([
    // a shrub (henna): thirsty from 3 days, wilting from 7, dead from 16
    ["2026-12-03", "healthy"], // 2
    ["2026-12-04", "thirsty"], // 3
    ["2026-12-07", "thirsty"], // 6
    ["2026-12-08", "wilting"], // 7
    ["2026-12-16", "wilting"], // 15
    ["2026-12-17", "dead"], // 16
  ])("on %s a shrub is %s", (today, shrub) => {
    expect(plantHealth(at("henna"), "2026-12-01", today)).toBe(shrub);
  });

  it("keeps a plant marked dead that way", () => {
    expect(plantHealth(at("olive", { dead: true }), "2026-12-01", "2026-12-01")).toBe("dead");
  });

  it("starts a seed planted into a neglected garden fresh", () => {
    const seed = at("rose", { plantedOn: "2026-12-15", growthDays: 0 });
    expect(plantHealth(seed, "2026-12-01", "2026-12-15")).toBe("healthy");
    expect(plantHealth(seed, "2026-12-01", "2026-12-26")).toBe("dead");
  });

  it("treats an unknown species as a tree", () => {
    expect(plantHealth(at("triffid"), "2026-12-01", "2026-12-12")).toBe("wilting");
  });
});

describe("stageFor", () => {
  it.each([
    [0, 0], [2, 0], [3, 1], [7, 2], [14, 3], [30, 4], [60, 5], [100, 6], [179, 6], [180, 7], [999, 7],
  ])("a tree at %i growth days is stage %i", (days, index) => {
    expect(stageFor("olive", days)).toBe(index);
  });
  it.each([
    [0, 0], [1, 0], [2, 1], [4, 2], [7, 3], [15, 4], [30, 5], [50, 6], [89, 6], [90, 7],
  ])("a flower at %i growth days is stage %i", (days, index) => {
    expect(stageFor("rose", days)).toBe(index);
  });
});

describe("shrubs", () => {
  // A saved plant stores only its species, so plants saved before shrubs
  // existed follow the shrub rules too. This has not been released yet, so
  // nothing is migrated.
  it("applies the shrub rules to a plant saved before shrubs existed", () => {
    const savedMyrtle = { id: "a", species: "myrtle", plantedOn: "2026-01-01", growthDays: 45 };
    expect(plantHealth(savedMyrtle, "2026-12-01", "2026-12-17")).toBe("dead"); // 16 days, not 21
    expect(stageFor("myrtle", savedMyrtle.growthDays)).toBe(5);
    const savedSharon = { id: "b", species: "rose-of-sharon", plantedOn: "2026-01-01", growthDays: 30 };
    expect(plantHealth(savedSharon, "2026-12-01", "2026-12-16")).toBe("wilting"); // 15 days, not dead at 11
    expect(stageFor("rose-of-sharon", savedSharon.growthDays)).toBe(4); // was stage 5 as a flower
  });

  it.each([
    [0, 0], [3, 1], [6, 2], [10, 3], [22, 4], [45, 5], [75, 6], [134, 6], [135, 7],
  ])("a shrub at %i growth days is stage %i", (days, index) => {
    expect(stageFor("grapevine", days)).toBe(index);
  });

  it("names the late stages of a shrub", () => {
    expect(stageNameFor("grapevine", 10)).toBe("Young plant");
    expect(stageNameFor("grapevine", 22)).toBe("Young shrub");
    expect(stageNameFor("grapevine", 45)).toBe("Shrub");
    expect(stageNameFor("grapevine", 75)).toBe("Full shrub");
    expect(stageNameFor("grapevine", 135)).toBe("Flourishing");
  });

  it("holds the five plants that are shrubs", () => {
    expect(SPECIES.filter((s) => s.kind === "shrub").map((s) => s.id).sort()).toEqual([
      "grapevine", "henna", "myrtle", "pomegranate", "rose-of-sharon",
    ]);
  });
});

describe("stageName", () => {
  // The share video names each stage by its number, not by days of growth.
  it("names every stage of a tree", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((i) => stageName("olive", i))).toEqual([
      "Seed", "Sprout", "Seedling", "Young plant", "Sapling", "Tree", "Great tree", "Fruit-bearing",
    ]);
  });
  it("uses the flower names for a flower's late stages", () => {
    expect([3, 4, 5, 6, 7].map((i) => stageName("rose", i))).toEqual([
      "Young plant", "Budding", "Flowering", "Full bloom", "Flourishing",
    ]);
    expect(stageName("rose", 0)).toBe("Seed");
  });
});

describe("stageNameFor", () => {
  it("uses the tree names for trees", () => {
    expect(stageNameFor("olive", 0)).toBe("Seed");
    expect(stageNameFor("olive", 60)).toBe("Tree");
    expect(stageNameFor("olive", 180)).toBe("Fruit-bearing");
  });
  it("uses flower names and days for flowers", () => {
    expect(stageNameFor("rose", 7)).toBe("Young plant");
    expect(stageNameFor("rose", 15)).toBe("Budding");
    expect(stageNameFor("rose", 30)).toBe("Flowering");
    expect(stageNameFor("rose", 50)).toBe("Full bloom");
    expect(stageNameFor("rose", 90)).toBe("Flourishing");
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
    expect(water(garden("2026-12-01", 20), "2026-12-11", first)?.plants[0].growthDays).toBe(16);
  });

  it("never takes a wilting plant below zero", () => {
    expect(water(garden("2026-12-01", 2), "2026-12-11", first)?.plants[0].growthDays).toBe(1);
  });

  it("cannot water a garden where everything has died", () => {
    expect(water(garden("2026-12-01", 20), "2026-12-22", first)).toBeNull();
  });

  it("marks the flowers that died and carries on with the living", () => {
    const mixed = { lastWateredOn: "2026-12-01", plants: [at("rose"), at("olive")] };
    const g = water(mixed, "2026-12-13", first)!;
    expect(g.plants[0]).toMatchObject({ dead: true, growthDays: 20 });
    expect(g.plants[1].growthDays).toBe(16); // the tree was wilting
    // The next day the flower is still dead and the tree grows on
    const next = water(g, "2026-12-14", first)!;
    expect(plantHealth(next.plants[0], next.lastWateredOn, "2026-12-14")).toBe("dead");
    expect(next.plants[0].growthDays).toBe(20);
    expect(next.plants[1].growthDays).toBe(17);
  });

  it("sets back each wilting plant by its own clock", () => {
    const mixed = { lastWateredOn: "2026-12-01", plants: [at("rose"), at("olive")] };
    const g = water(mixed, "2026-12-07", first)!; // 6 days: flower wilting, tree thirsty
    expect(g.plants.map((p) => p.growthDays)).toEqual([16, 21]);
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
  const line = (species: string, watered: string) => statusLine(at(species), watered, "2026-12-22");
  it("describes each state", () => {
    expect(line("olive", "2026-12-22")).toBe("Watered today");
    expect(line("olive", "2026-12-21")).toBe("Water it today");
    expect(line("olive", "2026-12-18")).toBe("Thirsty: 4 days without water");
    expect(line("olive", "2026-12-08")).toBe("Wilting: 7 days left to save it");
    expect(line("rose", "2026-12-12")).toBe("Wilting: 1 day left to save it");
    expect(line("rose", "2026-12-11")).toBe("This plant has died");
  });
});

describe("mostInNeed", () => {
  const g = (plants: ReturnType<typeof at>[]) => ({ lastWateredOn: "2026-12-01", plants });

  it("is the living plant with the least time left", () => {
    expect(mostInNeed(g([at("olive"), at("rose")]), "2026-12-04")?.species).toBe("rose");
  });
  it("passes over dead plants, and is null when none live", () => {
    expect(mostInNeed(g([at("rose"), at("olive")]), "2026-12-13")?.species).toBe("olive");
    expect(mostInNeed(g([at("rose")]), "2026-12-13")).toBeNull();
  });
});

describe("pickSpecies", () => {
  it("draws about 70% common, 24.5% uncommon, 5% rare and 0.5% ultra rare", () => {
    // A fixed sequence of numbers spread evenly over 0..1, used in pairs
    let i = 0;
    const random = () => ((i++ * 0.6180339887) % 1);
    const counts = { common: 0, uncommon: 0, rare: 0, ultra: 0 };
    for (let n = 0; n < 4000; n++) {
      const id = pickSpecies(random);
      counts[SPECIES.find((s) => s.id === id)!.rarity]++;
    }
    expect(counts.common / 4000).toBeCloseTo(0.7, 1);
    expect(counts.uncommon / 4000).toBeCloseTo(0.245, 1);
    expect(counts.rare / 4000).toBeCloseTo(0.05, 1);
    expect(counts.ultra / 4000).toBeCloseTo(0.005, 2);
  });

  it("keeps ultra rare to one tree and one flower, behind the last 0.5%", () => {
    const ultra = SPECIES.filter((s) => s.rarity === "ultra");
    expect(ultra.map((s) => s.kind).sort()).toEqual(["flower", "tree"]);
    const rolls = [0.996, 0];
    expect(pickSpecies(() => rolls.shift()!)).toBe(ultra[0].id);
  });

  it("can reach every species", () => {
    const seen = new Set<string>();
    for (let a = 0; a < 1; a += 0.002)
      for (let b = 0; b < 1; b += 0.05) {
        const rolls = [a, b];
        seen.add(pickSpecies(() => rolls.shift() ?? 0));
      }
    expect(seen.size).toBe(SPECIES.length);
  });
});
