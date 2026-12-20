// Pure rules for the opt-in leaderboard. No Firebase, no React.
// The same limits are enforced by firestore.rules; change both together.
// Spec: docs/superpowers/specs/2026-12-11-devo-plant-leaderboard-design.md

import { KIND_RULES, SPECIES, type Rarity } from "../garden/gardenConstants";
import { sha256Hex } from "../../utils/sha256";

/** The days the board counts over. */
export const BOARD_DAYS = 30;
export const BOARD_NAME_MAX = 30;
/** How many entries are listed. */
export const BOARD_TOP = 20;

/**
 * Where a person's entry is saved. Others can list the board, so it is a
 * one-way scramble of the account id and never the id itself.
 */
export const boardId = sha256Hex;

const MS_PER_DAY = 86_400_000;
/** The board's day changes at midnight in the Philippines (UTC+8). */
const BOARD_OFFSET_MS = 8 * 3_600_000;

/** The board's number for the day a moment falls on. */
export function dayNumber(ms: number): number {
  return Math.floor((ms + BOARD_OFFSET_MS) / MS_PER_DAY);
}

/** A plant on the board: copied from the garden by the server, never by the app. */
export interface BoardPlant {
  species: string;
  growthDays: number;
  dead: boolean;
  /** The day number it was planted; a plant's dry clock never starts before the day before. */
  plantedDay?: number;
}

export interface BoardEntry {
  /** boardId of the owner. */
  id: string;
  name: string;
  /** The garden's plants when it last changed. Missing before the server first copied them. */
  plants: BoardPlant[];
  /** The day number the garden was last watered; the plants' health is worked out from it. */
  wateredDay: number;
  /** Day numbers counted, oldest first, at most BOARD_DAYS. */
  recent: number[];
  lastDay: number;
}

/** A saved entry, or null when it is not one. */
export function parseEntry(id: string, data: Record<string, unknown> | undefined): BoardEntry | null {
  if (!data || typeof data.name !== "string" || !Array.isArray(data.recent)) return null;
  const recent = data.recent.filter((d): d is number => Number.isInteger(d));
  const plants = (Array.isArray(data.plants) ? data.plants : []).flatMap((p): BoardPlant[] => {
    if (!p || typeof p !== "object") return [];
    const { species, growthDays, dead, plantedDay } = p as Record<string, unknown>;
    if (typeof species !== "string" || typeof growthDays !== "number" || growthDays < 0) return [];
    const plant: BoardPlant = { species, growthDays, dead: dead === true };
    if (typeof plantedDay === "number" && Number.isInteger(plantedDay)) plant.plantedDay = plantedDay;
    return [plant];
  });
  return {
    id,
    name: data.name,
    plants: plants.slice(0, 5),
    wateredDay: typeof data.wateredDay === "number" ? data.wateredDay : 0,
    recent,
    lastDay: typeof data.lastDay === "number" ? data.lastDay : 0,
  };
}

/** The fields that change when `today` is counted, or null when it already is. */
export function countDay(
  entry: Pick<BoardEntry, "recent" | "lastDay">,
  today: number,
): { recent: number[]; lastDay: number } | null {
  if (entry.lastDay >= today) return null;
  return { recent: [...entry.recent, today].slice(-BOARD_DAYS), lastDay: today };
}

/** How many of the last BOARD_DAYS days, ending `today`, were counted. */
export function scoreOf(entry: Pick<BoardEntry, "recent">, today: number): number {
  const counted = entry.recent.filter((d) => d > today - BOARD_DAYS && d <= today);
  return new Set(counted).size;
}

export interface Ranked {
  id: string;
  name: string;
  score: number;
  /** 1 is the top. People with the same score share a rank. */
  rank: number;
}

/** Everyone with at least one day, best first. */
export function rankBoard(entries: BoardEntry[], today: number): Ranked[] {
  const scored = entries
    .map((e) => ({ id: e.id, name: e.name, score: scoreOf(e, today) }))
    .filter((e) => e.score > 0)
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  let rank = 0;
  return scored.map((e, i) => {
    if (i === 0 || e.score < scored[i - 1].score) rank = i + 1;
    return { ...e, rank };
  });
}

/** The name as it will be saved, or null when there is nothing to show. */
export function boardName(raw: string): string | null {
  const name = raw
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, BOARD_NAME_MAX)
    // The cut can fall in the middle of an emoji: drop the half left over
    .replace(/[\uD800-\uDBFF]$/, "")
    .trim();
  return name || null;
}

// ── The plant boards ─────────────────────────────────────────────────────────
// Three boards over the plants the server copied onto each entry.

export type PlantBoard = "oldest" | "most" | "rarest";

export const BOARD_TITLES: Record<PlantBoard, string> = {
  oldest: "Oldest plants",
  most: "Most plants",
  rarest: "Rarest plants",
};

const RARITY_ORDER: Rarity[] = ["common", "uncommon", "rare", "ultra"];
const rarityOf = (species: string) =>
  RARITY_ORDER.indexOf(SPECIES.find((s) => s.id === species)?.rarity ?? "common");

/** The plants still alive on `today`: not marked dead, and not dry for too long. */
export function livingPlants(entry: BoardEntry, today: number): BoardPlant[] {
  return entry.plants.filter((p) => {
    if (p.dead) return false;
    // A seed planted into a long-unwatered garden starts fresh, as in the garden
    const since = Math.max(entry.wateredDay, (p.plantedDay ?? 0) - 1);
    const dry = Math.max(0, today - since);
    const kind = SPECIES.find((s) => s.id === p.species)?.kind ?? "tree";
    return dry < KIND_RULES[kind].deadAfter;
  });
}

export interface PlantRanked {
  id: string;
  name: string;
  rank: number;
  /** The plant shown on the row. */
  plant: BoardPlant;
  /** How many plants are alive. */
  count: number;
}

/** Orders two rows of the same board: negative when `a` ranks higher. */
const byBoard = (board: PlantBoard) => (a: PlantRanked & { total: number }, b: PlantRanked & { total: number }) => {
  if (board === "most") return b.count - a.count || b.total - a.total;
  if (board === "rarest") {
    return rarityOf(b.plant.species) - rarityOf(a.plant.species) || b.plant.growthDays - a.plant.growthDays;
  }
  return b.plant.growthDays - a.plant.growthDays;
};

/**
 * One of the three boards. People with no living plant are left out.
 * - oldest: the most growth days in one living plant
 * - most: the most living plants, then the most growth days in all of them
 * - rarest: the rarest living plant, then the oldest of that rarity
 * People tied on everything share a rank.
 */
export function rankPlants(entries: BoardEntry[], board: PlantBoard, today: number): PlantRanked[] {
  const rows = entries.flatMap((e) => {
    const living = livingPlants(e, today);
    if (living.length === 0) return [];
    // The plant shown: the best one for this board
    const shown = [...living].sort((a, b) =>
      board === "rarest"
        ? rarityOf(b.species) - rarityOf(a.species) || b.growthDays - a.growthDays
        : b.growthDays - a.growthDays,
    )[0];
    return [
      {
        id: e.id,
        name: e.name,
        rank: 0,
        plant: shown,
        count: living.length,
        total: living.reduce((sum, p) => sum + p.growthDays, 0),
      },
    ];
  });
  const compare = byBoard(board);
  rows.sort((a, b) => compare(a, b) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  let rank = 0;
  return rows.map((r, i) => {
    if (i === 0 || compare(rows[i - 1], r) !== 0) rank = i + 1;
    const { total: _total, ...row } = r;
    return { ...row, rank };
  });
}
