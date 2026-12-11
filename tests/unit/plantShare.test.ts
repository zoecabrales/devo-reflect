import { soilSize } from "@/src/features/garden/plantPose";
import {
  plantImageFileName,
  plantShareLines,
  plantShareMessage,
  plantSharePath,
  readSharedPlant,
} from "@/src/features/garden/plantShare";

describe("plantSharePath", () => {
  it("carries the species, days and health", () => {
    expect(plantSharePath({ species: "olive", growthDays: 42, health: "healthy" })).toBe(
      "/plant?s=olive&d=42&h=healthy",
    );
  });
});

describe("readSharedPlant", () => {
  it("reads back what plantSharePath wrote", () => {
    const plant = { species: "cedar", growthDays: 180, health: "wilting" } as const;
    const query = new URLSearchParams(plantSharePath(plant).split("?")[1]);
    expect(readSharedPlant(Object.fromEntries(query))).toEqual(plant);
  });

  it("gives null for a missing or unknown species", () => {
    expect(readSharedPlant({})).toBeNull();
    expect(readSharedPlant({ s: "triffid", d: "5", h: "healthy" })).toBeNull();
  });

  it("counts a bad number of days as 0", () => {
    for (const d of ["-3", "abc", "1.5", "", "1e9", "12345678"]) {
      expect(readSharedPlant({ s: "fig", d })?.growthDays).toBe(0);
    }
    expect(readSharedPlant({ s: "fig" })?.growthDays).toBe(0);
  });

  it("caps an absurd number of days", () => {
    expect(readSharedPlant({ s: "fig", d: "999999" })?.growthDays).toBe(9999);
  });

  it("treats an unknown health as healthy", () => {
    expect(readSharedPlant({ s: "fig", d: "3", h: "glowing" })?.health).toBe("healthy");
    expect(readSharedPlant({ s: "fig", d: "3" })?.health).toBe("healthy");
  });

  it("uses the first value when a parameter is repeated", () => {
    expect(readSharedPlant({ s: ["rose", "fig"], d: ["7", "9"], h: ["dead"] })).toEqual({
      species: "rose",
      growthDays: 7,
      health: "dead",
    });
  });
});

describe("plantShareLines", () => {
  it("names the species, stage and days", () => {
    expect(plantShareLines({ species: "olive", growthDays: 62, health: "healthy" })).toEqual({
      title: "Olive",
      detail: "Tree · 62 days of growth",
    });
  });

  it("uses the flower stage names and the singular day", () => {
    expect(plantShareLines({ species: "rose", growthDays: 100, health: "healthy" }).detail).toBe(
      "Full bloom · 100 days of growth",
    );
    expect(plantShareLines({ species: "rose", growthDays: 1, health: "healthy" }).detail).toBe(
      "Seed · 1 day of growth",
    );
  });

  it("says when the plant is not healthy", () => {
    expect(plantShareLines({ species: "fig", growthDays: 30, health: "dead" }).detail).toBe(
      "Sapling · 30 days of growth · Has died",
    );
  });
});

describe("plantShareMessage", () => {
  it("ends with the link when there is one", () => {
    const plant = { species: "olive", growthDays: 42, health: "healthy" } as const;
    expect(plantShareMessage(plant, "https://x.test/plant?s=olive")).toBe(
      "My olive has grown for 42 days of reading and reflecting in Devo Reflect. https://x.test/plant?s=olive",
    );
    expect(plantShareMessage(plant, null)).toBe(
      "My olive has grown for 42 days of reading and reflecting in Devo Reflect.",
    );
  });
});

describe("plantImageFileName", () => {
  it("names the species and days", () => {
    expect(plantImageFileName({ species: "olive", growthDays: 62, health: "healthy" })).toBe(
      "devo-reflect-olive-62-days.png",
    );
  });
});

describe("soilSize", () => {
  it("is full size under a seed of any species", () => {
    for (const id of ["cedar", "fig", "wheat", "unknown"]) expect(soilSize(id, 0)).toBe(1);
  });

  it("shrinks more under a big tree than under a small plant", () => {
    expect(soilSize("cedar", 1)).toBe(0.4);
    expect(soilSize("fig", 1)).toBe(0.5);
    expect(soilSize("hyssop", 1)).toBe(0.9);
    expect(soilSize("cedar", 1)).toBeLessThan(soilSize("pomegranate", 1));
    expect(soilSize("pomegranate", 1)).toBeLessThan(soilSize("lily", 1));
  });

  it("follows how tall the plant has grown", () => {
    const sizes = [0, 0.25, 0.5, 0.75, 1].map((g) => soilSize("fig", g));
    for (let i = 1; i < sizes.length; i++) expect(sizes[i]).toBeLessThan(sizes[i - 1]);
    expect(sizes[2]).toBeCloseTo(0.75);
  });

  it("has all but settled once the plant is nearly full height", () => {
    // The last two stages are drawn about 8% apart in height
    expect(soilSize("fig", 0.92) - soilSize("fig", 1)).toBeLessThan(0.01);
    expect(1 - soilSize("fig", 0.1)).toBeLessThan(0.02); // and has barely begun under a sprout
  });

  it("stays within its limits and has a middle value for a new species", () => {
    expect(soilSize("fig", -1)).toBe(1);
    expect(soilSize("fig", 3)).toBe(0.5);
    expect(soilSize("unknown", 1)).toBe(0.7);
  });
});
