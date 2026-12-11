import type { Health } from "./gardenRules";

const THIRSTY = "#b9a65c";
const WILTING = "#a8894e";
const DEAD = "#7d6e5d";

/** Blends two "#rrggbb" colours; t = 0 gives a, t = 1 gives b. */
export function mixColour(a: string, b: string, t: number): string {
  const part = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  const blend = (i: number) =>
    Math.round(part(a, i) + (part(b, i) - part(a, i)) * t)
      .toString(16)
      .padStart(2, "0");
  return `#${blend(0)}${blend(1)}${blend(2)}`;
}

/** A leaf, flower or fruit colour as it looks at this health. */
export function foliageColour(colour: string, health: Health): string {
  if (health === "thirsty") return mixColour(colour, THIRSTY, 0.3);
  if (health === "wilting") return mixColour(colour, WILTING, 0.6);
  if (health === "dead") return mixColour(colour, DEAD, 0.85);
  return colour;
}

/** A trunk or branch colour as it looks at this health. Wood only changes when the plant dies. */
export function woodColour(colour: string, health: Health): string {
  return health === "dead" ? mixColour(colour, DEAD, 0.6) : colour;
}
