// Pure rules for seeds: collecting them from plants, the pouch, planting and
// trading. No Firebase, no React.
// Decisions: docs/superpowers/specs/2026-12-06-devo-plant-seeds-decisions.md
import {
  GARDEN_SIZE,
  HARVEST_EVERY_DAYS,
  KIND_RULES,
  POUCH_SIZE,
  SPECIES,
} from "./gardenConstants";
import {
  dayBefore,
  type Garden,
  isGardenDead,
  kindOf,
  pickSpecies,
  type Plant,
  plantHealth,
} from "./gardenRules";

/** Seeds a species gives each time. Ultra rare ones give one, even trees. */
function seedsEachOf(speciesId: string): number {
  const ultra = SPECIES.find((s) => s.id === speciesId)?.rarity === "ultra";
  return ultra ? 1 : KIND_RULES[kindOf(speciesId)].seedsEach;
}

/** What a plant has to give, going by its growth alone. */
export type SeedState =
  /** Its one random seed, for reaching full growth. */
  | { ready: "gift" }
  /** Seeds of its own species. */
  | { ready: "own"; count: number }
  /** Nothing yet: `daysLeft` more growth days until its next seed. */
  | { ready: null; daysLeft: number };

/**
 * Whether a plant has seeds to collect. Seeds do not pile up: after they are
 * collected the wait for the next starts again from that day's growth.
 */
export function seedStateOf(plant: Plant): SeedState {
  const rules = KIND_RULES[kindOf(plant.species)];
  const fullGrowth = rules.stagesFrom[rules.stagesFrom.length - 1];
  if (plant.growthDays >= fullGrowth && !plant.giftSeedGiven) return { ready: "gift" };
  const rarity = SPECIES.find((s) => s.id === plant.species)?.rarity ?? "common";
  // The first seed is ready as soon as the plant is big enough
  const next =
    plant.harvestedAt === undefined ? rules.seedsFrom : plant.harvestedAt + HARVEST_EVERY_DAYS[rarity];
  const daysLeft = Math.max(rules.seedsFrom, next) - plant.growthDays;
  if (daysLeft <= 0) return { ready: "own", count: seedsEachOf(plant.species) };
  return plant.seedWaiting ? { ready: "own", count: 1 } : { ready: null, daysLeft };
}

/** Why a plant's ready seed cannot be collected right now, or null when it can. */
export function collectBlockedBy(
  garden: Garden,
  plant: Plant,
  today: string,
): "unhealthy" | "full" | null {
  if (plantHealth(plant, garden.lastWateredOn, today) !== "healthy") return "unhealthy";
  if ((garden.pouch?.length ?? 0) >= POUCH_SIZE) return "full";
  return null;
}

/**
 * The garden after collecting what plant `plantId` has ready, or null when
 * there is nothing to collect, the plant is not healthy or the pouch is
 * full. A seed that does not fit stays waiting on the plant. `random` picks
 * the species of a full-growth seed.
 */
export function collectSeed(
  garden: Garden,
  plantId: string,
  today: string,
  random: () => number,
): Garden | null {
  const plant = garden.plants.find((p) => p.id === plantId);
  if (!plant || collectBlockedBy(garden, plant, today)) return null;
  const state = seedStateOf(plant);
  if (!state.ready) return null;
  const pouch = garden.pouch ?? [];
  let after: Plant;
  let seeds: string[];
  if (state.ready === "gift") {
    after = { ...plant, giftSeedGiven: true };
    seeds = [pickSpecies(random)];
  } else {
    seeds = Array<string>(Math.min(state.count, POUCH_SIZE - pouch.length)).fill(plant.species);
    // A full harvest starts the next wait; taking only the waiting seed does not
    const harvest = state.count === seedsEachOf(plant.species);
    after = harvest ? { ...plant, harvestedAt: plant.growthDays } : { ...plant };
    if (seeds.length < state.count) after.seedWaiting = true;
    else delete after.seedWaiting;
  }
  return {
    ...garden,
    plants: garden.plants.map((p) => (p === plant ? after : p)),
    pouch: [...pouch, ...seeds],
  };
}

/** The garden without the dead plant `plantId`, or null when it is not one. */
export function removeDeadPlant(garden: Garden, plantId: string, today: string): Garden | null {
  const plant = garden.plants.find((p) => p.id === plantId);
  if (!plant || plantHealth(plant, garden.lastWateredOn, today) !== "dead") return null;
  return { ...garden, plants: garden.plants.filter((p) => p !== plant) };
}

/**
 * The garden after planting the pouch seed at `index` in an empty spot, or
 * null when there is no such seed, no empty spot, or every plant has died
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
  if (isGardenDead(garden, today)) return null;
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

/** The garden with every plant removed (after they have all died). The pouch is kept. */
export function clearPlants(garden: Garden): Garden {
  return { ...garden, plants: [] };
}
