// Pure rules for the devo plant. No Firebase, no React.
// Spec: docs/superpowers/specs/2026-12-06-devo-plant-design.md
import {
  FLOWER_LATE_STAGE_NAMES,
  SHRUB_LATE_STAGE_NAMES,
  KIND_RULES,
  type Kind,
  RARITY_CHANCE,
  type Rarity,
  SPECIES,
  STAGE_NAMES,
  WILT_PENALTY_DAYS,
} from "./gardenConstants";

export type Health = "healthy" | "thirsty" | "wilting" | "dead";

export interface Plant {
  id: string;
  /** A species id from SPECIES. */
  species: string;
  /** "YYYY-MM-DD", device-local. */
  plantedOn: string;
  growthDays: number;
  /** Its growthDays when a seed was last collected from it. Not set until the first. */
  harvestedAt?: number;
  /** True once its one random seed, given at Fruit-bearing, has been collected. */
  giftSeedGiven?: boolean;
  /** True while a seed that did not fit in the pouch waits on the plant. */
  seedWaiting?: boolean;
  /** True once it has died, so a later watering does not bring it back. */
  dead?: boolean;
}

export interface Garden {
  /** "YYYY-MM-DD", device-local. Each plant works out its health from this. */
  lastWateredOn: string;
  plants: Plant[];
  /** Seeds waiting to be planted, as species ids. Not set in older gardens. */
  pouch?: string[];
}

const MS_PER_DAY = 86_400_000;

/** Whole calendar days from one "YYYY-MM-DD" key to another. */
export function daysBetween(from: string, to: string): number {
  const utc = (key: string) => {
    const [y, m, d] = key.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(to) - utc(from)) / MS_PER_DAY);
}

/** A "YYYY-MM-DD" key as a day number: whole days since 1970-01-01. */
export function dayIndexOf(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / MS_PER_DAY);
}

/** The "YYYY-MM-DD" key of the day before `day`. */
export function dayBefore(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) - MS_PER_DAY).toISOString().slice(0, 10);
}

/** Whether a species grows like a tree or a flower. Unknown ones grow like trees. */
export function kindOf(speciesId: string): Kind {
  return SPECIES.find((s) => s.id === speciesId)?.kind ?? "tree";
}

/**
 * Days a plant has gone without water. Its clock never starts before the day
 * before it was planted, so a seed put into a neglected garden starts fresh.
 */
function dryDays(plant: Plant, lastWateredOn: string, today: string): number {
  const planted = dayBefore(plant.plantedOn);
  return daysBetween(planted > lastWateredOn ? planted : lastWateredOn, today);
}

export function plantHealth(plant: Plant, lastWateredOn: string, today: string): Health {
  const rules = KIND_RULES[kindOf(plant.species)];
  const days = dryDays(plant, lastWateredOn, today);
  if (plant.dead || days >= rules.deadAfter) return "dead";
  if (days >= rules.wiltingAfter) return "wilting";
  if (days >= rules.thirstyAfter) return "thirsty";
  return "healthy";
}

/** True when there are plants and none of them is alive. */
export function isGardenDead(garden: Garden, today: string): boolean {
  return (
    garden.plants.length > 0 &&
    garden.plants.every((p) => plantHealth(p, garden.lastWateredOn, today) === "dead")
  );
}

/** The living plant closest to dying, or null when none is alive. */
export function mostInNeed(garden: Garden, today: string): Plant | null {
  const left = (p: Plant) =>
    KIND_RULES[kindOf(p.species)].deadAfter - dryDays(p, garden.lastWateredOn, today);
  const living = garden.plants.filter(
    (p) => plantHealth(p, garden.lastWateredOn, today) !== "dead",
  );
  return living.reduce<Plant | null>((worst, p) => (!worst || left(p) < left(worst) ? p : worst), null);
}

/** The stage (0 to 7) a plant of this species has reached. */
export function stageFor(speciesId: string, growthDays: number): number {
  const from = KIND_RULES[kindOf(speciesId)].stagesFrom;
  let index = 0;
  for (let i = 0; i < from.length; i++) {
    if (growthDays >= from[i]) index = i;
  }
  return index;
}

/**
 * The name of a stage for a species. Trees use STAGE_NAMES; flowers and
 * shrubs have their own names for the last four stages.
 */
export function stageName(speciesId: string, index: number): string {
  const late = index - (STAGE_NAMES.length - FLOWER_LATE_STAGE_NAMES.length);
  const kind = kindOf(speciesId);
  if (late >= 0 && kind === "flower") return FLOWER_LATE_STAGE_NAMES[late];
  if (late >= 0 && kind === "shrub") return SHRUB_LATE_STAGE_NAMES[late];
  return STAGE_NAMES[index];
}

/** The stage name to show for a plant. */
export function stageNameFor(speciesId: string, growthDays: number): string {
  return stageName(speciesId, stageFor(speciesId, growthDays));
}

/**
 * A species id, chosen by `random` (a function like Math.random): first the
 * tier, by the chances in RARITY_CHANCE, then evenly among that tier's species.
 */
export function pickSpecies(random: () => number): string {
  const tiers = (Object.keys(RARITY_CHANCE) as Rarity[]).filter((t) =>
    SPECIES.some((s) => s.rarity === t),
  );
  const total = tiers.reduce((sum, t) => sum + RARITY_CHANCE[t], 0);
  let roll = random() * total;
  let tier = tiers[tiers.length - 1];
  for (const t of tiers) {
    if (roll < RARITY_CHANCE[t]) {
      tier = t;
      break;
    }
    roll -= RARITY_CHANCE[t];
  }
  const inTier = SPECIES.filter((s) => s.rarity === tier);
  return inTier[Math.min(inTier.length - 1, Math.floor(random() * inTier.length))].id;
}

/**
 * The garden after watering on `today`, or null when the watering changes
 * nothing: already watered that day (or later), or every plant has died.
 * A missing or empty garden gets a new random seed. Plants that died before
 * this watering are marked dead and stay as they were.
 */
export function water(
  garden: Garden | null,
  today: string,
  random: () => number,
): Garden | null {
  if (!garden || garden.plants.length === 0) {
    return {
      ...garden,
      lastWateredOn: today,
      plants: [
        {
          id: `${today}-${Math.floor(random() * 1e9).toString(36)}`,
          species: pickSpecies(random),
          plantedOn: today,
          growthDays: 1,
        },
      ],
    };
  }
  if (today <= garden.lastWateredOn || isGardenDead(garden, today)) return null;
  return {
    ...garden,
    lastWateredOn: today,
    plants: garden.plants.map((p) => {
      const health = plantHealth(p, garden.lastWateredOn, today);
      if (health === "dead") return { ...p, dead: true };
      const penalty = health === "wilting" ? WILT_PENALTY_DAYS : 0;
      return { ...p, growthDays: Math.max(0, p.growthDays - penalty) + 1 };
    }),
  };
}

/**
 * Waters on several dates, oldest first (used for waterings saved while
 * offline). `watered` lists the dates that actually counted.
 */
export function waterAll(
  garden: Garden | null,
  dates: string[],
  random: () => number,
): { garden: Garden | null; watered: string[] } {
  let current = garden;
  const watered: string[] = [];
  for (const date of [...new Set(dates)].sort()) {
    const next = water(current, date, random);
    if (next) {
      current = next;
      watered.push(date);
    }
  }
  return { garden: current, watered };
}

/** The one-line status of a plant. */
export function statusLine(plant: Plant, lastWateredOn: string, today: string): string {
  const days = dryDays(plant, lastWateredOn, today);
  const health = plantHealth(plant, lastWateredOn, today);
  if (health === "dead") return "This plant has died";
  if (health === "wilting") {
    const left = KIND_RULES[kindOf(plant.species)].deadAfter - days;
    return `Wilting: ${left} ${left === 1 ? "day" : "days"} left to save it`;
  }
  if (health === "thirsty") return `Thirsty: ${days} days without water`;
  return days <= 0 ? "Watered today" : "Water it today";
}
