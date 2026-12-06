// Every tunable number for the devo plant lives here.
// Spec: docs/superpowers/specs/2026-12-06-devo-plant-design.md

/** Days since the last watering at which each state begins. */
export const THIRSTY_AFTER_DAYS = 3;
export const WILTING_AFTER_DAYS = 7;
export const DEAD_AFTER_DAYS = 15;

/** Growth days lost when a wilting plant is revived. */
export const WILT_PENALTY_DAYS = 5;

/** Seconds on one Bible chapter before reading counts as watering. */
export const READ_SECONDS_TO_WATER = 30;

/** Stage names and the growthDays at which each begins, in order. */
export const STAGES = [
  { name: "Seed", from: 0 },
  { name: "Sprout", from: 3 },
  { name: "Seedling", from: 7 },
  { name: "Young plant", from: 14 },
  { name: "Sapling", from: 30 },
  { name: "Tree", from: 60 },
  { name: "Great tree", from: 100 },
  { name: "Fruit-bearing", from: 180 },
] as const;

export type CanopyKind = "round" | "cone" | "fronds";

export interface Species {
  id: string;
  name: string;
  leaf: string;
  fruit: string;
  canopy: CanopyKind;
  /** Canopy width relative to its height (round canopies only). */
  spread: number;
}

export const SPECIES: readonly Species[] = [
  { id: "olive", name: "Olive", leaf: "#7d9a6b", fruit: "#4a5a2f", canopy: "round", spread: 1.25 },
  { id: "fig", name: "Fig", leaf: "#3f8f4f", fruit: "#7b4a8c", canopy: "round", spread: 1.5 },
  { id: "cedar", name: "Cedar", leaf: "#2f6f55", fruit: "#8a5a2b", canopy: "cone", spread: 1 },
  { id: "palm", name: "Palm", leaf: "#4c9a3a", fruit: "#c9892b", canopy: "fronds", spread: 1 },
  { id: "mustard", name: "Mustard", leaf: "#8fb04a", fruit: "#e8c532", canopy: "round", spread: 1.1 },
];
