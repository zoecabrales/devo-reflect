// The garden's actions as the server runs them. No Firebase, no React.
// The server (api/garden.ts) owns each garden: the device asks for an action
// and the server works out the result with its own clock and its own dice, so
// a device can't pick a seed's species, add growth or backdate a watering.
import { isDayKey } from "./gardenParse";
import { daysBetween, isGardenDead, type Garden, waterAll } from "./gardenRules";
import {
  clearPlants,
  collectSeed,
  plantSeed,
  removeDeadPlant,
  tradePouch,
} from "./gardenSeeds";

/** Seed gifts also go through the server, so a gift's species can't be chosen. */
export type GiftAction =
  | { action: "giftSend"; index: number; toUid: string; fromName: string }
  | { action: "giftAccept" | "giftTakeBack" | "giftDecline"; giftId: string };

export type GardenAction =
  | { action: "water"; dates?: string[]; today?: boolean }
  | { action: "plant"; index: number }
  | { action: "collect"; plantId: string }
  | { action: "trade" }
  | { action: "remove"; plantId: string }
  | { action: "clear" }
  /** Copies the plants onto the person's board entry, if they have one. */
  | { action: "boardSync" }
  /** Deletes the garden, for account deletion. */
  | { action: "deleteGarden" };

/**
 * How many days back a watering done offline may be sent. The device can't
 * prove it did the devotion, so the most this allows is a short grace.
 */
export const OFFLINE_GRACE_DAYS = 3;
const MAX_DATES = 7;

const MS_PER_DAY = 86_400_000;
/** The garden's day changes at midnight in the Philippines (UTC+8), like the board's. */
const OFFSET_MS = 8 * 3_600_000;

/** The server's "YYYY-MM-DD" for a moment. */
export function serverToday(ms: number): string {
  return new Date(Math.floor((ms + OFFSET_MS) / MS_PER_DAY) * MS_PER_DAY).toISOString().slice(0, 10);
}

/** A request body as an action, or null when it is not one. */
export function parseAction(body: unknown): GardenAction | GiftAction | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  switch (b.action) {
    case "water": {
      // today: false sends days kept offline without counting today
      const today = b.today === false ? false : undefined;
      if (b.dates === undefined) return today === false ? { action: "water", today } : { action: "water" };
      const ok =
        Array.isArray(b.dates) &&
        b.dates.length <= MAX_DATES &&
        b.dates.every((d) => isDayKey(d));
      if (!ok) return null;
      return today === false
        ? { action: "water", dates: b.dates as string[], today }
        : { action: "water", dates: b.dates as string[] };
    }
    case "trade":
    case "clear":
    case "boardSync":
    case "deleteGarden":
      return { action: b.action };
    case "plant":
      return typeof b.index === "number" && Number.isInteger(b.index) && b.index >= 0
        ? { action: "plant", index: b.index }
        : null;
    case "collect":
    case "remove":
      return typeof b.plantId === "string" && b.plantId && b.plantId.length <= 100
        ? { action: b.action, plantId: b.plantId }
        : null;
    case "giftSend":
      return typeof b.index === "number" &&
        Number.isInteger(b.index) &&
        b.index >= 0 &&
        typeof b.toUid === "string" &&
        b.toUid &&
        b.toUid.length <= 128 &&
        typeof b.fromName === "string"
        ? { action: "giftSend", index: b.index, toUid: b.toUid, fromName: b.fromName.slice(0, 100) }
        : null;
    case "giftAccept":
    case "giftTakeBack":
    case "giftDecline":
      return typeof b.giftId === "string" && b.giftId && b.giftId.length <= 100
        ? { action: b.action, giftId: b.giftId }
        : null;
    default:
      return null;
  }
}

export const isGiftAction = (a: GardenAction | GiftAction): a is GiftAction =>
  a.action.startsWith("gift");

/**
 * The garden after an action, or null when it changes nothing (already
 * watered today, no such seed, and so on). Only watering can start a garden.
 */
export function applyAction(
  garden: Garden | null,
  request: GardenAction,
  today: string,
  random: () => number,
): Garden | null {
  switch (request.action) {
    case "water": {
      // Days kept offline count only within the grace window, never in the
      // future; today always counts
      const kept = (request.dates ?? []).filter((d) => {
        if (!isDayKey(d)) return false;
        const ago = daysBetween(d, today);
        return ago >= 0 && ago <= OFFLINE_GRACE_DAYS && !Number.isNaN(ago);
      });
      const result = waterAll(garden, request.today === false ? kept : [...kept, today], random);
      return result.watered.length > 0 ? result.garden : null;
    }
    case "plant":
      return plantSeed(garden, request.index, today, random);
    case "collect":
      return garden ? collectSeed(garden, request.plantId, today, random) : null;
    case "boardSync":
    case "deleteGarden":
      return null;
    case "trade":
      return garden ? tradePouch(garden, random) : null;
    case "remove":
      return garden ? removeDeadPlant(garden, request.plantId, today) : null;
    case "clear":
      // Only a garden where every plant has died can be cleared
      return garden && isGardenDead(garden, today) ? clearPlants(garden) : null;
  }
}
