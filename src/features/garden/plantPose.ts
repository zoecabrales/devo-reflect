import type { Health } from "./gardenRules";

// How a plant holds itself at each health. Shared by the moving plant on
// screen (TracedPlant) and the still picture made for sharing (plantImage).

/** How far the whole plant leans, in degrees. */
export const LEAN: Record<Health, number> = { healthy: 0, thirsty: 2, wilting: 6, dead: 10 };
/** How much further the foliage hangs over, in degrees. */
export const DROOP: Record<Health, number> = { healthy: 0, thirsty: 3, wilting: 8, dead: 12 };
/** How far the foliage hangs (see droopShapes). */
export const HANG: Record<Health, number> = { healthy: 0, thirsty: 0.28, wilting: 0.5, dead: 0 };
/** Pieces smaller than this (in art units squared) can fall off a wilting plant. */
export const SMALL_PIECE = 3200;
/** Which small pieces a wilting plant loses: this many out of every so many. */
export const LOSE = 2;
export const LOSE_OUT_OF = 5;

/** How small the mound of soil is under a fully grown plant, against the seed's. */
const SOIL_SMALLEST = 0.5;
const LAST_STAGE = 7;

/**
 * How large to draw the soil in a shared picture or video, `stages` stages into
 * the plant's growth (it may be part-way through one). The same mound under
 * every stage makes a full tree look like a shrub; a smaller one gives it scale.
 */
export function soilSize(stages: number): number {
  const grown = Math.min(1, Math.max(0, stages / LAST_STAGE));
  return 1 - (1 - SOIL_SMALLEST) * grown;
}

/** One full sway, in milliseconds. */
export const SWAY_MS = 5200;
/** How much of the full sway is left at each health. */
export const LIVELINESS: Record<Health, number> = { healthy: 1, thirsty: 0.6, wilting: 0.3, dead: 0 };
/** The widest the whole plant and the foliage swing, in degrees. */
export const PLANT_SWING = 0.7;
export const CROWN_SWING = 1.9;

/** How far the plant and its foliage have swung `ms` into a sway, in degrees. */
export function swayAt(ms: number, health: Health): { plant: number; crown: number } {
  const a = (ms / SWAY_MS) * 2 * Math.PI;
  const lively = LIVELINESS[health];
  return {
    plant: Math.sin(a) * PLANT_SWING * lively,
    // A second, faster wave keeps the motion from looking mechanical.
    crown: (Math.sin(a + 0.9) + 0.3 * Math.sin(2 * a + 2)) * CROWN_SWING * lively,
  };
}
