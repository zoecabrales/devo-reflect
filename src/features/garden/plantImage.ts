// The picture of a plant made for sharing. Web only: it needs a browser canvas.
import {
  BRAND_FONT,
  drawWatermark,
  type ImageFormat,
  IMAGE_SIZES,
  IMAGE_STYLES,
  loadBrand,
  UI_FONT,
} from "@/src/features/shareImage/verseImage";
import { type Health, stageFor } from "./gardenRules";
import { PLANT_ART, type Shape, type StageArt } from "./plantArtData";
import { foliageColour, woodColour } from "./plantColours";
import { DROOP, HANG, LEAN, LOSE, LOSE_OUT_OF, SMALL_PIECE, swayAt } from "./plantPose";
import { plantShareLines, type SharedPlant } from "./plantShare";
import { droopShapes, thinShapes } from "./plantWilt";

const STYLE = IMAGE_STYLES.paper;
const RAD = Math.PI / 180;

/** Path2D objects are slow to build from text, so each list of shapes is parsed once. */
const paths = new WeakMap<Shape[], Path2D[]>();

function fillShapes(
  ctx: CanvasRenderingContext2D,
  shapes: Shape[],
  colour: (fill: string) => string,
) {
  let parsed = paths.get(shapes);
  if (!parsed) paths.set(shapes, (parsed = shapes.map(([, d]) => new Path2D(d))));
  ctx.lineWidth = 0.8; // closes the hairline gaps between neighbouring shapes
  shapes.forEach(([fill], i) => {
    ctx.fillStyle = ctx.strokeStyle = colour(fill);
    ctx.fill(parsed[i]);
    ctx.stroke(parsed[i]);
  });
}

/** Turns and resizes what is drawn next around the point (x, y). */
function around(ctx: CanvasRenderingContext2D, [x, y]: number[], degrees: number, scale = 1) {
  ctx.translate(x, y);
  ctx.rotate(degrees * RAD);
  ctx.scale(scale, scale);
  ctx.translate(-x, -y);
}

/** The foliage of a stage as it hangs at a health, worked out once. */
const foliageCache = new WeakMap<StageArt, Partial<Record<Health, Shape[]>>>();

function foliageOf(st: StageArt, health: Health): Shape[] {
  let byHealth = foliageCache.get(st);
  if (!byHealth) foliageCache.set(st, (byHealth = {}));
  let foliage = byHealth[health];
  if (!foliage) {
    const hung = droopShapes(st.sway, st.crown, st.base[1] - 6, HANG[health]);
    foliage = health === "wilting" ? thinShapes(hung, SMALL_PIECE, LOSE, LOSE_OUT_OF) : hung;
    byHealth[health] = foliage;
  }
  return foliage;
}

export interface DrawPlantOptions {
  /** Milliseconds into the sway; leave out for a plant standing still. */
  swayMs?: number;
  /** How see-through the plant is (not its soil), 0 to 1. */
  alpha?: number;
  /** Extra size for the plant (not its soil), for growing into place. */
  grow?: number;
  /** Set to false to leave the soil out. */
  soil?: boolean;
}

/**
 * Draws one stage of a plant as TracedPlant shows it into the square with its
 * top-left corner at (x, y). Returns false when the species has no art.
 */
export function drawPlant(
  ctx: CanvasRenderingContext2D,
  species: string,
  stage: number,
  health: Health,
  x: number,
  y: number,
  box: number,
  { swayMs, alpha = 1, grow = 1, soil = true }: DrawPlantOptions = {},
): boolean {
  const art = PLANT_ART[species];
  if (!art) return false;
  const st = art.stages[stage];
  const sway = swayMs === undefined ? { plant: 0, crown: 0 } : swayAt(swayMs, health);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(box / art.size, box / art.size);
  if (soil) fillShapes(ctx, st.soil, (f) => f);
  ctx.globalAlpha = alpha;
  const bare = health === "dead" ? st.bare : undefined;
  if (bare) {
    around(ctx, bare.base, LEAN.dead, bare.scale * grow);
    fillShapes(ctx, bare.shapes, (f) => woodColour(f, "dead"));
  } else {
    around(ctx, st.base, LEAN[health] + sway.plant, st.scale * grow);
    fillShapes(ctx, st.still, (f) => woodColour(f, health));
    around(ctx, st.crown, DROOP[health] + sway.crown);
    fillShapes(ctx, foliageOf(st, health), (f) => foliageColour(f, health));
  }
  ctx.restore();
  return true;
}

/** Draws the share picture and returns it as a PNG. */
export async function renderPlantImage(plant: SharedPlant, format: ImageFormat): Promise<Blob> {
  const { w, h } = IMAGE_SIZES[format];
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available.");
  const logo = await loadBrand();

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, STYLE.bg[0]);
  grad.addColorStop(1, STYLE.bg[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const story = format === "story";
  const padX = 104;
  const footerY = h - 150 - (story ? 80 : 0);
  const box = story ? 900 : 640;
  const top = story ? 300 : 40;
  drawPlant(ctx, plant.species, stageFor(plant.growthDays).index, plant.health, (w - box) / 2, top, box);

  const { title, detail } = plantShareLines(plant);
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  let y = top + box + (story ? 70 : 24);
  ctx.font = `700 ${story ? 96 : 76}px ${BRAND_FONT}`;
  ctx.fillStyle = STYLE.text;
  ctx.fillText(title, w / 2, y);
  y += story ? 130 : 100;
  ctx.font = `500 ${story ? 42 : 36}px ${UI_FONT}`;
  ctx.fillStyle = STYLE.muted;
  ctx.fillText(detail, w / 2, y);
  if (story) {
    ctx.font = `italic 400 36px ${UI_FONT}`;
    ctx.fillText("Grown by reading and reflecting each day", w / 2, y + 80);
  }

  drawWatermark(ctx, w, footerY, padX, STYLE, logo);

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Could not create image."))),
      "image/png",
    ),
  );
}

/**
 * The full address of a path on the public site: EXPO_PUBLIC_SITE_URL if set,
 * otherwise wherever the web app is open. Null in a phone build without it.
 */
export function publicUrl(path: string): string | null {
  const configured = process.env.EXPO_PUBLIC_SITE_URL?.replace(/\/$/, "");
  if (configured) return `${/^https?:\/\//.test(configured) ? "" : "https://"}${configured}${path}`;
  if (typeof window === "undefined" || !window.location?.origin) return null;
  return `${window.location.origin}${path}`;
}
