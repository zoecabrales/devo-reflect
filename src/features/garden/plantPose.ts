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
