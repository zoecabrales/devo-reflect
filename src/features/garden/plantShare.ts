// What a shared plant link carries, and the words that go with it.
// Pure: no React, no browser. The link is a snapshot of the plant at the
// moment of sharing; nothing is saved anywhere.
import { SPECIES } from "./gardenConstants";
import { type Health, stageNameFor } from "./gardenRules";

export interface SharedPlant {
  /** A species id from SPECIES. */
  species: string;
  growthDays: number;
  health: Health;
}

const HEALTHS: readonly Health[] = ["healthy", "thirsty", "wilting", "dead"];
/** More days than anyone can have grown; guards against absurd links. */
const MAX_DAYS = 9999;

/** "/plant?s=olive&d=42&h=healthy" */
export function plantSharePath(plant: SharedPlant): string {
  return `/plant?s=${encodeURIComponent(plant.species)}&d=${plant.growthDays}&h=${plant.health}`;
}

type Param = string | string[] | undefined;
const one = (value: Param) => (Array.isArray(value) ? value[0] : value);

/**
 * Reads a shared plant back from a link's parameters. Returns null when the
 * species is unknown, so the page can show a seed instead. A bad number of
 * days counts as 0 and an unknown health as healthy.
 */
export function readSharedPlant(params: { s?: Param; d?: Param; h?: Param }): SharedPlant | null {
  const species = one(params.s);
  if (!species || !SPECIES.some((sp) => sp.id === species)) return null;
  const raw = one(params.d) ?? "";
  const days = /^\d{1,6}$/.test(raw) ? Math.min(MAX_DAYS, Number(raw)) : 0;
  const h = one(params.h) as Health;
  return { species, growthDays: days, health: HEALTHS.includes(h) ? h : "healthy" };
}

const HEALTH_NOTE: Record<Health, string | null> = {
  healthy: null,
  thirsty: "Thirsty",
  wilting: "Wilting",
  dead: "Has died",
};

/** The words shown with a shared plant: "Olive" and "Tree · 62 days of growth". */
export function plantShareLines(plant: SharedPlant): { title: string; detail: string } {
  const title = SPECIES.find((s) => s.id === plant.species)?.name ?? "Seed";
  const days = `${plant.growthDays} ${plant.growthDays === 1 ? "day" : "days"} of growth`;
  const note = HEALTH_NOTE[plant.health];
  const detail = `${stageNameFor(plant.species, plant.growthDays)} · ${days}`;
  return { title, detail: note ? `${detail} · ${note}` : detail };
}

/** The text sent along with the link or the picture. */
export function plantShareMessage(plant: SharedPlant, url: string | null): string {
  const { title } = plantShareLines(plant);
  const days = `${plant.growthDays} ${plant.growthDays === 1 ? "day" : "days"}`;
  const text = `My ${title.toLowerCase()} has grown for ${days} of reading and reflecting in Devo Reflect.`;
  return url ? `${text} ${url}` : text;
}

/** "olive", 62 → "devo-reflect-olive-62-days.png" */
export function plantImageFileName(plant: SharedPlant): string {
  return `devo-reflect-${plant.species}-${plant.growthDays}-days.png`;
}
