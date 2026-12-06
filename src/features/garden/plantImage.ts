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
import {
  DROOP,
  HANG,
  LEAN,
  LOSE,
  LOSE_OUT_OF,
  SMALL_PIECE,
  soilSize,
  swayAt,
} from "./plantPose";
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

type Piece = { fill: string; path: Path2D; centre: [number, number]; rank: number };

/** Each leaf, flower or fruit of a list of shapes on its own, for unfurling one by one. */
const pieceCache = new WeakMap<Shape[], Piece[]>();

/** The corner points of every polygon in a path written as "Mx yLx y...Z". */
function polygonsOf(d: string): number[][][] {
  return d
    .split("M")
    .filter(Boolean)
    .map((part) => part.replace("Z", "").split("L").map((pair) => pair.trim().split(" ").map(Number)));
}

function piecesOf(shapes: Shape[]): Piece[] {
  let pieces = pieceCache.get(shapes);
  if (pieces) return pieces;
  pieces = [];
  for (const [fill, d] of shapes)
    for (const poly of polygonsOf(d)) {
      const xs = poly.map((p) => p[0]);
      const ys = poly.map((p) => p[1]);
      const centre: [number, number] = [
        (Math.min(...xs) + Math.max(...xs)) / 2,
        (Math.min(...ys) + Math.max(...ys)) / 2,
      ];
      const path = new Path2D("M" + poly.map(([x, y]) => `${x} ${y}`).join("L") + "Z");
      pieces.push({ fill, path, centre, rank: 0 });
    }
  // Rank 0 is the lowest piece and 1 the highest: a plant fills out from the bottom up
  const lowest = Math.max(...pieces.map((p) => p.centre[1]));
  const highest = Math.min(...pieces.map((p) => p.centre[1]));
  for (const p of pieces) p.rank = (lowest - p.centre[1]) / Math.max(1, lowest - highest);
  pieceCache.set(shapes, pieces);
  return pieces;
}

/** How long the last pieces wait, and how long each takes to open, as shares of the unfurling. */
const UNFURL_WAIT = 0.6;
const UNFURL_OPEN = 0.4;

/** Draws foliage part-way through unfurling: each piece opens from its own middle, lowest first. */
function fillUnfurling(
  ctx: CanvasRenderingContext2D,
  shapes: Shape[],
  colour: (fill: string) => string,
  unfurl: number,
) {
  ctx.lineWidth = 0.8;
  for (const { fill, path, centre, rank } of piecesOf(shapes)) {
    const open = Math.min(1, (unfurl - rank * UNFURL_WAIT) / UNFURL_OPEN);
    if (open <= 0) continue;
    // Opens a touch too far, then settles
    const size = 1 + 2.4 * (open - 1) ** 3 + 1.4 * (open - 1) ** 2;
    ctx.save();
    around(ctx, centre, (1 - open) * -25, size);
    ctx.fillStyle = ctx.strokeStyle = colour(fill);
    ctx.fill(path);
    ctx.stroke(path);
    ctx.restore();
  }
}

/**
 * How tall a stage of a plant stands above its soil as drawn, in art units.
 * 0 for the seed or a species with no art.
 */
const heights = new WeakMap<StageArt, number>();
export function plantHeight(species: string, stage: number): number {
  const st = PLANT_ART[species]?.stages[stage];
  if (!st || stage === 0) return 0;
  let height = heights.get(st);
  if (height === undefined) {
    const tops = [...st.still, ...st.sway].flatMap(([, d]) =>
      polygonsOf(d).map((poly) => Math.min(...poly.map((p) => p[1]))),
    );
    height = st.scale * Math.max(1, st.base[1] - Math.min(st.base[1], ...tops));
    heights.set(st, height);
  }
  return height;
}

/** How far below the foot of the plant its soil reaches, in art units. */
const soilDepths = new WeakMap<StageArt, number>();
function soilDepth(st: StageArt): number {
  let depth = soilDepths.get(st);
  if (depth === undefined) {
    const bottoms = st.soil.flatMap(([, d]) =>
      polygonsOf(d).map((poly) => Math.max(...poly.map((p) => p[1]))),
    );
    depth = Math.max(0, Math.max(st.base[1], ...bottoms) - st.base[1]);
    soilDepths.set(st, depth);
  }
  return depth;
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
  /** 0 to 1: how far the leaves, flowers and fruit have opened. Leave out for all open. */
  unfurl?: number;
  /** How large the mound of soil is drawn (see soilSize). The plant stays standing on it. */
  soilSize?: number;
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
  { swayMs, alpha = 1, grow = 1, soil = true, unfurl = 1, soilSize = 1 }: DrawPlantOptions = {},
): boolean {
  const art = PLANT_ART[species];
  if (!art) return false;
  const st = art.stages[stage];
  const sway = swayMs === undefined ? { plant: 0, crown: 0 } : swayAt(swayMs, health);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(box / art.size, box / art.size);
  // A smaller mound keeps its bottom where it was, so the plant comes down with its top
  ctx.translate(0, soilDepth(st) * (1 - soilSize));
  if (soil) {
    ctx.save();
    around(ctx, st.base, 0, soilSize);
    fillShapes(ctx, st.soil, (f) => f);
    ctx.restore();
  }
  ctx.globalAlpha = alpha;
  const bare = health === "dead" ? st.bare : undefined;
  if (bare) {
    around(ctx, bare.base, LEAN.dead, bare.scale * grow);
    fillShapes(ctx, bare.shapes, (f) => woodColour(f, "dead"));
  } else {
    around(ctx, st.base, LEAN[health] + sway.plant, st.scale * grow);
    fillShapes(ctx, st.still, (f) => woodColour(f, health));
    around(ctx, st.crown, DROOP[health] + sway.crown);
    const colour = (f: string) => foliageColour(f, health);
    if (unfurl < 1) fillUnfurling(ctx, foliageOf(st, health), colour, unfurl);
    else fillShapes(ctx, foliageOf(st, health), colour);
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
  const stage = stageFor(plant.growthDays).index;
  drawPlant(ctx, plant.species, stage, plant.health, (w - box) / 2, top, box, {
    soilSize: soilSize(stage),
  });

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
