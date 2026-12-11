// The short video of a plant made for sharing: it grows from a seed to what
// it is today (see plantVideoPlan). Web only, and only in browsers that can
// encode H.264 video themselves; elsewhere the sheet offers the picture.
import {
  BRAND_FONT,
  drawWatermark,
  IMAGE_STYLES,
  loadBrand,
  UI_FONT,
} from "@/src/features/shareImage/verseImage";
import { STAGES } from "./gardenConstants";
import { stageNameFor } from "./gardenRules";
import { grownShare, plantHeight, requirePlantArt } from "./plantArtData";
import { drawPlant } from "./plantImage";
import { soilSize } from "./plantPose";
import { plantShareLines, type SharedPlant } from "./plantShare";
import { VIDEO_FPS, videoMomentAt, videoPlan } from "./plantVideoPlan";

/** The file is 720 × 1280 (story shape); everything is laid out on 1080 × 1920. */
const W = 720;
const H = 1280;
const LAYOUT_W = 1080;
const LAYOUT_H = 1920;
const STYLE = IMAGE_STYLES.paper;
const BOX = 900;
const BOX_TOP = 500;

/** Whether this browser can make the video at all. */
export async function canMakePlantVideo(): Promise<boolean> {
  if (typeof document === "undefined" || typeof VideoEncoder === "undefined") return false;
  try {
    const { canEncodeVideo } = await import("mediabunny");
    return await canEncodeVideo("avc", { width: W, height: H });
  } catch {
    return false;
  }
}

/** The share of a stage during which its leaves, flowers and fruit open. */
const UNFURL_SHARE = 0.75;
/** How small a sprout is when it first breaks the soil, against its drawn size. */
const EMERGE = 0.12;

/**
 * How much larger or smaller than drawn a stage is shown, `within` of the way
 * through it. The plant never stops growing: each drawing starts at the
 * height the one before ended at (halfway between the two as drawn) and ends
 * where the next begins, so one hands over to the next at the same height.
 * The stage the plant has reached today stops at its drawn size.
 */
function growthSize(species: string, stage: number, last: number, within: number): number {
  const drawn = plantHeight(species, stage);
  if (!drawn) return 1;
  const before = plantHeight(species, stage - 1);
  const start = before ? (before + drawn) / 2 : drawn * EMERGE;
  const end = stage < last ? (drawn + plantHeight(species, stage + 1)) / 2 : drawn;
  // The last stage eases to a stop instead of halting
  const p = stage < last ? within : 1 - (1 - within) ** 2;
  return (start + (end - start) * p) / drawn;
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  plant: SharedPlant,
  t: number,
  logo: HTMLImageElement | null,
) {
  const plan = videoPlan(plant.growthDays);
  const m = videoMomentAt(plan, t);
  const mid = LAYOUT_W / 2;
  ctx.save();
  ctx.scale(W / LAYOUT_W, H / LAYOUT_H);

  const grad = ctx.createLinearGradient(0, 0, LAYOUT_W, LAYOUT_H);
  grad.addColorStop(0, STYLE.bg[0]);
  grad.addColorStop(1, STYLE.bg[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, LAYOUT_W, LAYOUT_H);
  // A soft light behind the plant
  const glow = ctx.createRadialGradient(mid, BOX_TOP + 470, 60, mid, BOX_TOP + 470, 620);
  glow.addColorStop(0, "rgba(255,255,255,0.55)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, LAYOUT_W, LAYOUT_H);

  // Day counter and the stage it has reached
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = STYLE.muted;
  ctx.font = `600 40px ${UI_FONT}`;
  ctx.fillText("D A Y", mid, 170);
  ctx.fillStyle = STYLE.text;
  ctx.font = `700 190px ${BRAND_FONT}`;
  ctx.fillText(String(m.day), mid, 215);
  ctx.fillStyle = STYLE.muted;
  ctx.font = `500 44px ${UI_FONT}`;
  const stageName =
    m.stage === plan.stage ? stageNameFor(plant.species, plant.growthDays) : STAGES[m.stage].name;
  ctx.fillText(stageName, mid, 430);

  // The plant: stages already passed are healthy; today's is as it really is
  const x = (LAYOUT_W - BOX) / 2;
  const final = m.stage === plan.stage;
  const health = final ? plant.health : "healthy";
  const swayMs = t * 1000;
  const size = growthSize(plant.species, m.stage, plan.stage, m.within);
  // The mound shrinks as the plant gets taller, as if stepping back to take it in
  const mound = soilSize(plant.species, grownShare(plant.species, m.stage, size));
  if (m.from !== null) {
    // The stage before stays under the opening leaves, growing along, then fades away
    // (the seed does not grow: the sprout comes up out of it)
    const grown = m.from === 0 ? 1 : size / growthSize(plant.species, m.stage, plan.stage, 0);
    drawPlant(ctx, plant.species, m.from, "healthy", x, BOX_TOP, BOX, {
      swayMs,
      alpha: m.old,
      soilSize: mound,
      grow: growthSize(plant.species, m.from, plan.stage, 1) * grown,
    });
  }
  drawPlant(ctx, plant.species, m.stage, health, x, BOX_TOP, BOX, {
    swayMs,
    alpha: m.pop,
    grow: size,
    soil: m.from === null,
    soilSize: mound,
    unfurl: m.within / UNFURL_SHARE,
  });

  // Under the plant: its name, then the invitation
  const textTop = BOX_TOP + BOX + 40;
  if (m.name > 0) {
    const { title, detail } = plantShareLines(plant);
    ctx.globalAlpha = m.name;
    ctx.fillStyle = STYLE.text;
    ctx.font = `700 100px ${BRAND_FONT}`;
    ctx.fillText(title, mid, textTop);
    ctx.fillStyle = STYLE.muted;
    ctx.font = `500 42px ${UI_FONT}`;
    ctx.fillText(detail, mid, textTop + 140);
  }
  if (m.invite > 0) {
    ctx.globalAlpha = m.invite;
    ctx.fillStyle = STYLE.muted;
    ctx.font = `italic 400 40px ${UI_FONT}`;
    ctx.fillText("Grown by reading and reflecting each day", mid, textTop);
    ctx.fillStyle = STYLE.text;
    ctx.font = `700 104px ${BRAND_FONT}`;
    ctx.fillText("Grow your own", mid, textTop + 70 - 12 * (1 - m.invite));
  }
  ctx.globalAlpha = 1;

  drawWatermark(ctx, LAYOUT_W, LAYOUT_H - 230, 104, STYLE, logo);
  ctx.restore();
}

/**
 * Makes the video and returns it as an MP4. `onProgress` gets 0 to 1 as the
 * frames are made; `stop()` returning true abandons the work.
 */
export async function renderPlantVideo(
  plant: SharedPlant,
  onProgress?: (done: number) => void,
  stop?: () => boolean,
): Promise<Blob | null> {
  const { BufferTarget, CanvasSource, Mp4OutputFormat, Output, QUALITY_HIGH } = await import(
    "mediabunny"
  );
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available.");
  const logo = await loadBrand();
  await requirePlantArt(plant.species);

  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: "in-memory" }),
    target: new BufferTarget(),
  });
  const source = new CanvasSource(canvas, { codec: "avc", quality: QUALITY_HIGH });
  output.addVideoTrack(source, { frameRate: VIDEO_FPS });
  await output.start();

  const frames = Math.round(videoPlan(plant.growthDays).total * VIDEO_FPS);
  for (let i = 0; i < frames; i++) {
    if (stop?.()) {
      await output.cancel();
      return null;
    }
    drawFrame(ctx, plant, i / VIDEO_FPS, logo);
    await source.add(i / VIDEO_FPS, 1 / VIDEO_FPS);
    if (i % 10 === 0) {
      onProgress?.(i / frames);
      // Let the page breathe so the sheet stays responsive
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  await output.finalize();
  const { buffer } = output.target;
  if (!buffer) throw new Error("Could not create the video.");
  return new Blob([buffer], { type: "video/mp4" });
}
