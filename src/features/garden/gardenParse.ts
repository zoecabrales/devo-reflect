// Reads a saved garden record. No Firebase, no React.
import { POUCH_SIZE } from "./gardenConstants";
import type { Garden, Plant } from "./gardenRules";

const isCount = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0;

/** Whether `v` is a real day, written "YYYY-MM-DD". */
export function isDayKey(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/**
 * One saved plant, repaired so the screens can always draw it, or null when
 * it cannot be told what it was. A species this version does not know is
 * kept (it draws as a plain plant), and so are fields it does not know, so
 * an older app never deletes what a newer one saved.
 */
function parsePlant(raw: unknown, index: number, lastWateredOn: string): Plant | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const p = raw as Record<string, unknown>;
  if (typeof p.species !== "string" || !p.species) return null;
  const plant: Plant = {
    ...p,
    id: typeof p.id === "string" && p.id ? p.id : `plant-${index}`,
    species: p.species,
    plantedOn: isDayKey(p.plantedOn) ? p.plantedOn : lastWateredOn,
    growthDays: isCount(p.growthDays) ? p.growthDays : 0,
  };
  if (!isCount(p.harvestedAt)) delete plant.harvestedAt;
  if (p.giftSeedGiven !== true) delete plant.giftSeedGiven;
  if (p.seedWaiting !== true) delete plant.seedWaiting;
  if (p.dead !== true) delete plant.dead;
  return plant;
}

/**
 * The garden in a saved record, or null when there is none. Anything damaged
 * is repaired or left out here, so it never reaches the drawing code.
 */
export function parseGarden(data: Record<string, unknown> | undefined): Garden | null {
  if (!data || typeof data.lastWateredOn !== "string") return null;
  const lastWateredOn = data.lastWateredOn;
  const plants = Array.isArray(data.plants)
    ? data.plants
        .map((p, i) => parsePlant(p, i, lastWateredOn))
        .filter((p): p is Plant => p !== null)
    : [];
  const pouch = Array.isArray(data.pouch)
    ? data.pouch.filter((s): s is string => typeof s === "string" && !!s).slice(0, POUCH_SIZE)
    : [];
  return { lastWateredOn, plants, pouch };
}
