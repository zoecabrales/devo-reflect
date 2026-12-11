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

type ArtLoader = () => Promise<{ default: unknown }>;

/**
 * Traced artwork by species id. Made by the plant art workflow (ComfyUI:
 * photo, flat redraw, trace to vector, split into layers).
 * import() puts each species in its own file on the web, downloaded when a
 * plant of that species is first shown. The phone apps ship them all.
 */
const ART_LOADERS: Record<string, ArtLoader> = {
  acacia: () => import("../../../assets/plants/acacia.json"),
  almond: () => import("../../../assets/plants/almond.json"),
  aloe: () => import("../../../assets/plants/aloe.json"),
  apple: () => import("../../../assets/plants/apple.json"),
  barley: () => import("../../../assets/plants/barley.json"),
  cedar: () => import("../../../assets/plants/cedar.json"),
  cypress: () => import("../../../assets/plants/cypress.json"),
  fig: () => import("../../../assets/plants/fig.json"),
  flax: () => import("../../../assets/plants/flax.json"),
  frankincense: () => import("../../../assets/plants/frankincense.json"),
  grapevine: () => import("../../../assets/plants/grapevine.json"),
  henna: () => import("../../../assets/plants/henna.json"),
  hyssop: () => import("../../../assets/plants/hyssop.json"),
  lily: () => import("../../../assets/plants/lily.json"),
  mint: () => import("../../../assets/plants/mint.json"),
  mustard: () => import("../../../assets/plants/mustard.json"),
  myrrh: () => import("../../../assets/plants/myrrh.json"),
  myrtle: () => import("../../../assets/plants/myrtle.json"),
  oak: () => import("../../../assets/plants/oak.json"),
  olive: () => import("../../../assets/plants/olive.json"),
  palm: () => import("../../../assets/plants/palm.json"),
  "passion-flower": () => import("../../../assets/plants/passion-flower.json"),
  pomegranate: () => import("../../../assets/plants/pomegranate.json"),
  "rainbow-eucalyptus": () => import("../../../assets/plants/rainbow-eucalyptus.json"),
  rose: () => import("../../../assets/plants/rose.json"),
  "rose-of-sharon": () => import("../../../assets/plants/rose-of-sharon.json"),
  saffron: () => import("../../../assets/plants/saffron.json"),
  spikenard: () => import("../../../assets/plants/spikenard.json"),
  sunflower: () => import("../../../assets/plants/sunflower.json"),
  "sycamore-fig": () => import("../../../assets/plants/sycamore-fig.json"),
  wheat: () => import("../../../assets/plants/wheat.json"),
  willow: () => import("../../../assets/plants/willow.json"),
};

const loaded = new Map<string, PlantArtData>();
const loading = new Map<string, Promise<PlantArtData | undefined>>();

/** True when the species has traced artwork, loaded or not. */
export function hasPlantArt(species: string): boolean {
  return Object.prototype.hasOwnProperty.call(ART_LOADERS, species);
}

/** A species' artwork if it has been loaded (see loadPlantArt). */
export function plantArt(species: string): PlantArtData | undefined {
  return loaded.get(species);
}

/**
 * Loads a species' artwork. Gives undefined when the species has none or the
 * download failed (offline); a failed download is tried again on the next call.
 */
export function loadPlantArt(species: string): Promise<PlantArtData | undefined> {
  const have = loaded.get(species);
  if (have || !hasPlantArt(species)) return Promise.resolve(have);
  let pending = loading.get(species);
  if (!pending) {
    pending = ART_LOADERS[species]()
      .then((mod) => {
        const art = mod.default as PlantArtData;
        loaded.set(species, art);
        return art;
      })
      .catch(() => undefined)
      .finally(() => loading.delete(species));
    loading.set(species, pending);
  }
  return pending;
}

/** A species' artwork could not be downloaded. */
export class PlantArtUnavailable extends Error {}

/**
 * loadPlantArt for drawing a picture or video to share: throws when a species
 * has artwork that could not be fetched, so nothing is made with no plant in it.
 */
export async function requirePlantArt(species: string): Promise<void> {
  if (!(await loadPlantArt(species)) && hasPlantArt(species)) throw new PlantArtUnavailable();
}

/** Every y in a list of shapes. Paths are "Mx yLx y...Z": every second number is a y. */
function ysOf(shapes: Shape[]): number[] {
  return shapes.flatMap(([, d]) =>
    (d.match(/-?\d+(?:\.\d+)?/g) ?? []).filter((_, i) => i % 2 === 1).map(Number),
  );
}

const heights = new WeakMap<StageArt, number>();

/**
 * How tall a stage of a plant stands above its soil as drawn, in art units.
 * 0 for the seed, a species with no art, or art that is not loaded yet.
 */
export function plantHeight(species: string, stage: number): number {
  const st = loaded.get(species)?.stages[stage];
  if (!st || stage === 0) return 0;
  let height = heights.get(st);
  if (height === undefined) {
    const top = Math.min(st.base[1], ...ysOf(st.still), ...ysOf(st.sway));
    height = st.scale * Math.max(1, st.base[1] - top);
    heights.set(st, height);
  }
  return height;
}

/**
 * How tall a stage stands as a share of the species fully grown: 0 for a
 * seed, 1 at the last stage. `size` is for a plant drawn larger or smaller
 * than its stage's drawing, as it is part-way through growing in the video.
 */
export function grownShare(species: string, stage: number, size = 1): number {
  const full = plantHeight(species, (loaded.get(species)?.stages.length ?? 1) - 1);
  return full ? (plantHeight(species, stage) * size) / full : 0;
}

const soilDepths = new WeakMap<StageArt, number>();

/** How far below the foot of the plant its soil reaches, in art units. */
export function soilDepth(st: StageArt): number {
  let depth = soilDepths.get(st);
  if (depth === undefined) {
    depth = Math.max(0, Math.max(st.base[1], ...ysOf(st.soil)) - st.base[1]);
    soilDepths.set(st, depth);
  }
  return depth;
}
