import almond from "@/assets/plants/almond.json";
import cedar from "@/assets/plants/cedar.json";
import fig from "@/assets/plants/fig.json";
import hyssop from "@/assets/plants/hyssop.json";
import lily from "@/assets/plants/lily.json";
import mustard from "@/assets/plants/mustard.json";
import olive from "@/assets/plants/olive.json";
import palm from "@/assets/plants/palm.json";
import pomegranate from "@/assets/plants/pomegranate.json";
import rose from "@/assets/plants/rose.json";
import sunflower from "@/assets/plants/sunflower.json";
import wheat from "@/assets/plants/wheat.json";

/** One filled shape: its colour and its SVG path. */
export type Shape = [fill: string, d: string];

/** One growth stage of a plant, split into the parts that move differently. */
export type StageArt = {
  /** Where the plant meets the soil. The whole plant leans and sways around it. */
  base: number[];
  /** Where the foliage meets the trunk. The foliage sways around it. */
  crown: number[];
  /** How large the plant is drawn at this stage (the soil keeps its size). */
  scale: number;
  soil: Shape[];
  /** Trunk and branches. */
  still: Shape[];
  /** Leaves, flowers and fruit. */
  sway: Shape[];
  /** The leafless plant shown when it has died, with its own foot point and size. */
  bare?: { base: number[]; scale: number; shapes: Shape[] };
};

export type PlantArtData = { size: number; stages: StageArt[] };

const soilDepths = new WeakMap<StageArt, number>();

/** How far below the foot of the plant its soil reaches, in art units. */
export function soilDepth(st: StageArt): number {
  let depth = soilDepths.get(st);
  if (depth === undefined) {
    // Paths are "Mx yLx y...Z": every second number is a y
    const ys = st.soil.flatMap(([, d]) =>
      (d.match(/-?\d+(?:\.\d+)?/g) ?? []).filter((_, i) => i % 2 === 1).map(Number),
    );
    depth = Math.max(0, Math.max(st.base[1], ...ys) - st.base[1]);
    soilDepths.set(st, depth);
  }
  return depth;
}

/**
 * Traced artwork by species id. Made by the plant art workflow (ComfyUI:
 * photo, flat redraw, trace to vector, split into layers).
 */
export const PLANT_ART: Record<string, PlantArtData | undefined> = {
  almond: almond as unknown as PlantArtData,
  cedar: cedar as unknown as PlantArtData,
  fig: fig as unknown as PlantArtData,
  hyssop: hyssop as unknown as PlantArtData,
  lily: lily as unknown as PlantArtData,
  mustard: mustard as unknown as PlantArtData,
  olive: olive as unknown as PlantArtData,
  palm: palm as unknown as PlantArtData,
  pomegranate: pomegranate as unknown as PlantArtData,
  rose: rose as unknown as PlantArtData,
  sunflower: sunflower as unknown as PlantArtData,
  wheat: wheat as unknown as PlantArtData,
};
