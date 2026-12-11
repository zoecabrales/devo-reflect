// Pure rules for seeds: collecting them from plants, the pouch, planting and
// trading. No Firebase, no React.
// Decisions: docs/superpowers/specs/2026-12-06-devo-plant-seeds-decisions.md
import {
  GARDEN_SIZE,
  GIFT_SEED_DAYS,
  HARVEST_EVERY_DAYS,
  POUCH_SIZE,
  SEEDS_FROM_DAYS,
  SPECIES,
} from "./gardenConstants";
import { type Garden, healthFor, pickSpecies, type Plant } from "./gardenRules";

const MS_PER_DAY = 86_400_000;

/** The "YYYY-MM-DD" key of the day before `day`. */
function dayBefore(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) - MS_PER_DAY).toISOString().slice(0, 10);
}

/** What a plant has to give, going by its growth alone. */
export type SeedState =
  /** Its one random seed, for reaching Fruit-bearing. */
  | { ready: "gift" }
  /** A seed of its own species. */
  | { ready: "own" }
  /** Nothing yet: `daysLeft` more growth days until its next seed. */
  | { ready: null; daysLeft: number };

/**
 * Whether a plant has a seed to collect. Seeds do not pile up: after one is
 * collected the wait for the next starts again from that day's growth.
 */
export function seedStateOf(plant: Plant): SeedState {
  if (plant.growthDays >= GIFT_SEED_DAYS && !plant.giftSeedGiven) return { ready: "gift" };
  const rarity = SPECIES.find((s) => s.id === plant.species)?.rarity ?? "common";
  const every = HARVEST_EVERY_DAYS[rarity];
  // The first seed is ready as soon as the plant is big enough
  const next = plant.harvestedAt === undefined ? SEEDS_FROM_DAYS : plant.harvestedAt + every;
  const daysLeft = Math.max(SEEDS_FROM_DAYS, next) - plant.growthDays;
  return daysLeft <= 0 ? { ready: "own" } : { ready: null, daysLeft };
}

/** Why a ready seed cannot be collected right now, or null when it can. */
export function collectBlockedBy(garden: Garden, today: string): "unhealthy" | "full" | null {
  if (healthFor(garden.lastWateredOn, today) !== "healthy") return "unhealthy";
  if ((garden.pouch?.length ?? 0) >= POUCH_SIZE) return "full";
  return null;
}

/**
 * The garden after collecting the seed plant `plantId` has ready, or null
 * when there is nothing to collect, the garden is not healthy or the pouch
 * is full. `random` picks the species of a Fruit-bearing gift seed.
 */
export function collectSeed(
  garden: Garden,
  plantId: string,
  today: string,
  random: () => number,
): Garden | null {
  const plant = garden.plants.find((p) => p.id === plantId);
  if (!plant || collectBlockedBy(garden, today)) return null;
  const state = seedStateOf(plant);
  if (!state.ready) return null;
  const gift = state.ready === "gift";
  const after: Plant = gift
    ? { ...plant, giftSeedGiven: true }
    : { ...plant, harvestedAt: plant.growthDays };
  return {
    ...garden,
    plants: garden.plants.map((p) => (p === plant ? after : p)),
    pouch: [...(garden.pouch ?? []), gift ? pickSpecies(random) : plant.species],
  };
}

/**
 * The garden after planting the pouch seed at `index` in an empty spot, or
 * null when there is no such seed, no empty spot, or the garden has died
 * (it has to be cleared first). A missing garden is started. The seed
 * starts at day 0 and grows with the next watering.
 */
export function plantSeed(
  garden: Garden | null,
  index: number,
  today: string,
  random: () => number,
): Garden | null {
  const pouch = garden?.pouch ?? [];
  const species = pouch[index];
  if (!garden || species === undefined || garden.plants.length >= GARDEN_SIZE) return null;
  const empty = garden.plants.length === 0;
  if (!empty && healthFor(garden.lastWateredOn, today) === "dead") return null;
  const plant: Plant = {
    id: `${today}-${Math.floor(random() * 1e9).toString(36)}`,
    species,
    plantedOn: today,
    growthDays: 0,
  };
  return {
    ...garden,
    // An empty garden has no health clock, so a seed planted in one starts it
    // as if watered yesterday: fresh, and today's devotion still counts.
    lastWateredOn: empty ? dayBefore(today) : garden.lastWateredOn,
    plants: [...garden.plants, plant],
    pouch: pouch.filter((_, i) => i !== index),
  };
}

/** The garden after trading a full pouch for one random seed, or null when it is not full. */
export function tradePouch(garden: Garden, random: () => number): Garden | null {
  if ((garden.pouch?.length ?? 0) < POUCH_SIZE) return null;
  return { ...garden, pouch: [pickSpecies(random)] };
}

/** The garden with every plant removed (after it has died). The pouch is kept. */
export function clearPlants(garden: Garden): Garden {
  return { ...garden, plants: [] };
}
