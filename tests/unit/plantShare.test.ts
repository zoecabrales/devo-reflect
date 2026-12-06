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
  it("is full size under a seed and half under a fully grown plant", () => {
    expect(soilSize(0)).toBe(1);
    expect(soilSize(7)).toBe(0.5);
  });

  it("shrinks steadily and stays within its limits", () => {
    expect(soilSize(3.5)).toBeCloseTo(0.75);
    expect(soilSize(-2)).toBe(1);
    expect(soilSize(40)).toBe(0.5);
  });
});
