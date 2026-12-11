// Pure rules for the devo plant. No Firebase, no React.
// Spec: docs/superpowers/specs/2026-12-06-devo-plant-design.md
import {
  DEAD_AFTER_DAYS,
  FLOWER_LATE_STAGE_NAMES,
  RARITY_CHANCE,
  type Rarity,
  SPECIES,
  STAGES,
  THIRSTY_AFTER_DAYS,
  WILT_PENALTY_DAYS,
  WILTING_AFTER_DAYS,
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
}

export interface Garden {
  /** "YYYY-MM-DD", device-local. Shared by every plant in the garden. */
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

export function healthFor(lastWateredOn: string, today: string): Health {
  const days = daysBetween(lastWateredOn, today);
  if (days >= DEAD_AFTER_DAYS) return "dead";
  if (days >= WILTING_AFTER_DAYS) return "wilting";
  if (days >= THIRSTY_AFTER_DAYS) return "thirsty";
  return "healthy";
}

export function stageFor(growthDays: number): { index: number; name: string } {
  let index = 0;
  for (let i = 0; i < STAGES.length; i++) {
    if (growthDays >= STAGES[i].from) index = i;
  }
  return { index, name: STAGES[index].name };
}

/**
 * The stage name to show for a species. Trees use the names in STAGES;
 * flowers have their own names for the last four stages.
 */
export function stageNameFor(speciesId: string, growthDays: number): string {
  const { index, name } = stageFor(growthDays);
  const flower = SPECIES.find((s) => s.id === speciesId)?.kind === "flower";
  const late = index - (STAGES.length - FLOWER_LATE_STAGE_NAMES.length);
  return flower && late >= 0 ? FLOWER_LATE_STAGE_NAMES[late] : name;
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
 * nothing: already watered that day (or later), or the garden is dead.
 * A missing or empty garden gets a new random seed.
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
  if (today <= garden.lastWateredOn) return null;
  const health = healthFor(garden.lastWateredOn, today);
  if (health === "dead") return null;
  const penalty = health === "wilting" ? WILT_PENALTY_DAYS : 0;
  return {
    ...garden,
    lastWateredOn: today,
    plants: garden.plants.map((p) => ({
      ...p,
      growthDays: Math.max(0, p.growthDays - penalty) + 1,
    })),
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

/** The one-line status under the plant. */
export function statusLine(lastWateredOn: string, today: string): string {
  const days = daysBetween(lastWateredOn, today);
  const health = healthFor(lastWateredOn, today);
  if (health === "dead") return "This plant has died";
  if (health === "wilting") {
    const left = DEAD_AFTER_DAYS - days;
    return `Wilting: ${left} ${left === 1 ? "day" : "days"} left to save it`;
  }
  if (health === "thirsty") return `Thirsty: ${days} days without water`;
  return days <= 0 ? "Watered today" : "Water it today";
}
