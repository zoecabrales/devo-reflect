// Pure rules for gifting seeds between Brethren. No Firebase, no React.
// Spec: docs/superpowers/specs/2026-12-11-devo-plant-seed-gifting-design.md
import { POUCH_SIZE } from "./gardenConstants";
import type { Garden } from "./gardenRules";

export interface SeedGift {
  id: string;
  fromUid: string;
  fromName: string;
  toUid: string;
  /** A species id from SPECIES. */
  species: string;
  status: "pending" | "declined";
  createdAt: number;
}

/** A saved gift record, or null when it is not one. */
export function parseGift(id: string, data: Record<string, unknown> | undefined): SeedGift | null {
  if (!data) return null;
  const { fromUid, fromName, toUid, species, status, createdAt } = data;
  if (typeof fromUid !== "string" || typeof toUid !== "string") return null;
  if (typeof species !== "string" || !species) return null;
  if (status !== "pending" && status !== "declined") return null;
  return {
    id,
    fromUid,
    fromName: typeof fromName === "string" ? fromName : "",
    toUid,
    species,
    status,
    createdAt: typeof createdAt === "number" ? createdAt : 0,
  };
}

/**
 * The garden after taking the pouch seed at `index` out to give away, or null
 * when that spot no longer holds a seed of `species` (the pouch has changed).
 */
export function takeSeed(garden: Garden | null, index: number, species: string): Garden | null {
  const pouch = garden?.pouch ?? [];
  if (!garden || pouch[index] !== species) return null;
  return { ...garden, pouch: pouch.filter((_, i) => i !== index) };
}

/**
 * The garden after a seed arrives in the pouch, or null when the pouch is
 * full. Someone who has never planted gets a garden holding just the seed.
 */
export function addSeed(garden: Garden | null, species: string): Garden | null {
  const pouch = garden?.pouch ?? [];
  if (pouch.length >= POUCH_SIZE) return null;
  return {
    // A garden with no plants has no health clock, so no watering date yet
    ...(garden ?? { lastWateredOn: "", plants: [] }),
    pouch: [...pouch, species],
  };
}

/** Gifts waiting for `uid` to accept or decline, from people still connected, oldest first. */
export function waitingFor(
  gifts: SeedGift[],
  uid: string,
  connected: ReadonlySet<string>,
): SeedGift[] {
  return gifts
    .filter((g) => g.toUid === uid && g.status === "pending" && connected.has(g.fromUid))
    .sort((a, b) => a.createdAt - b.createdAt);
}

/**
 * Whether a gift `uid` sent should go back into their pouch: it was declined,
 * or the receiver is no longer one of their Brethren.
 */
export function shouldReturn(
  gift: SeedGift,
  uid: string,
  connected: ReadonlySet<string>,
): boolean {
  return gift.fromUid === uid && (gift.status === "declined" || !connected.has(gift.toUid));
}
