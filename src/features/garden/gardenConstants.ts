// Every tunable number for the devo plant lives here.
// Spec: docs/superpowers/specs/2026-12-06-devo-plant-design.md
// Flowers and trees: docs/superpowers/specs/2026-12-11-devo-plant-flowers-and-trees-design.md

export type Kind = "tree" | "shrub" | "flower";

export interface KindRules {
  /** Days since the last watering at which each state begins. */
  thirstyAfter: number;
  wiltingAfter: number;
  deadAfter: number;
  /** The growthDays at which each of the eight stages begins. */
  stagesFrom: readonly number[];
  /** The growthDays at which it starts giving seeds of its own species. */
  seedsFrom: number;
  /** Seeds it gives each time. */
  seedsEach: number;
}

/** Flowers are quick and delicate; shrubs are in between; trees are slow, hardy and generous. */
export const KIND_RULES: Record<Kind, KindRules> = {
  tree: {
    thirstyAfter: 4,
    wiltingAfter: 10,
    deadAfter: 21,
    stagesFrom: [0, 3, 7, 14, 30, 60, 100, 180],
    seedsFrom: 60,
    seedsEach: 2,
  },
  shrub: {
    thirstyAfter: 3,
    wiltingAfter: 7,
    deadAfter: 16,
    stagesFrom: [0, 3, 6, 10, 22, 45, 75, 135],
    seedsFrom: 45,
    seedsEach: 2,
  },
  flower: {
    thirstyAfter: 2,
    wiltingAfter: 5,
    deadAfter: 11,
    stagesFrom: [0, 2, 4, 7, 15, 30, 50, 90],
    seedsFrom: 30,
    seedsEach: 1,
  },
};

/** Growth days lost when a wilting plant is revived. */
export const WILT_PENALTY_DAYS = 5;

/** Seconds on one Bible chapter before reading counts as watering. */
export const READ_SECONDS_TO_WATER = 30;

/** The eight stage names, in order. */
export const STAGE_NAMES = [
  "Seed",
  "Sprout",
  "Seedling",
  "Young plant",
  "Sapling",
  "Tree",
  "Great tree",
  "Fruit-bearing",
] as const;

/** Names for the last four stages of plants that are not trees. */
export const FLOWER_LATE_STAGE_NAMES = [
  "Budding",
  "Flowering",
  "Full bloom",
  "Flourishing",
] as const;
export const SHRUB_LATE_STAGE_NAMES = [
  "Young shrub",
  "Shrub",
  "Full shrub",
  "Flourishing",
] as const;

/** The most plants a garden holds, and the most seeds a pouch holds. */
export const GARDEN_SIZE = 5;
export const POUCH_SIZE = 5;

/** Growth days between seeds. Rarer plants give them more slowly. */
export const HARVEST_EVERY_DAYS: Record<Rarity, number> = { common: 7, uncommon: 14, rare: 28, ultra: 56 };
/** The chance of each tier in a random draw. */
export const RARITY_CHANCE: Record<Rarity, number> = { common: 0.7, uncommon: 0.245, rare: 0.05, ultra: 0.005 };

/** Grown shape: three kinds of tree canopy, or a flowering stem. */
export type Form = "round" | "cone" | "fronds" | "flower";
/** Young shape: leaf pairs up a stem, a tiny conifer, or blades from the base. */
export type Sprout = "pair" | "needle" | "fan";
/** Flower head, for form "flower". */
export type Bloom = "daisy" | "cup" | "trumpet" | "spike" | "ear";

/** How often a species turns up, and how slowly it gives seeds. */
export type Rarity = "common" | "uncommon" | "rare" | "ultra";

export interface Species {
  id: string;
  name: string;
  rarity: Rarity;
  kind: Kind;
  leaf: string;
  /** Fruit colour for trees, petal colour for flowers. */
  accent: string;
  seed: string;
  form: Form;
  sprout: Sprout;
  /** Half-width and half-height of a young leaf (sprout "pair"). */
  leafSize: [number, number];
  /** Canopy width relative to its height (form "round"). */
  spread?: number;
  /** Blossom colour shown on a great tree, before it bears fruit. */
  blossom?: string;
  bloom?: Bloom;
  /** Centre of the flower head. */
  centre?: string;
}

// New species go at the end of their group; ids are stored in Firestore,
// so never rename or remove one.
export const SPECIES: readonly Species[] = [
  // ── Trees ──
  { id: "olive", name: "Olive", rarity: "common", kind: "tree", leaf: "#8aa37a", accent: "#3a3348", seed: "#b9a27a", form: "round", spread: 1.25, sprout: "pair", leafSize: [15, 4], blossom: "#f3f0d8" },
  { id: "fig", name: "Fig", rarity: "common", kind: "tree", leaf: "#3f9a52", accent: "#9a55b0", seed: "#d9b98a", form: "round", spread: 1.5, sprout: "pair", leafSize: [12, 8] },
  { id: "cedar", name: "Cedar", rarity: "rare", kind: "tree", leaf: "#2f7a5c", accent: "#b97a3e", seed: "#c08a52", form: "cone", sprout: "needle", leafSize: [0, 0] },
  { id: "palm", name: "Palm", rarity: "common", kind: "tree", leaf: "#56a83f", accent: "#e0962b", seed: "#b5793a", form: "fronds", sprout: "fan", leafSize: [0, 0], blossom: "#f1e3a0" },
  { id: "pomegranate", name: "Pomegranate", rarity: "uncommon", kind: "shrub", leaf: "#4f9a45", accent: "#d93a30", seed: "#e8a0a0", form: "round", spread: 1.2, sprout: "pair", leafSize: [13, 5], blossom: "#ff8a55" },
  { id: "almond", name: "Almond", rarity: "uncommon", kind: "tree", leaf: "#6aa85a", accent: "#c9a56b", seed: "#d6b98c", form: "round", spread: 1.35, sprout: "pair", leafSize: [14, 4.5], blossom: "#f9c6da" },
  { id: "mustard", name: "Mustard", rarity: "common", kind: "tree", leaf: "#94b84e", accent: "#f2cf2e", seed: "#e3c23a", form: "round", spread: 1.1, sprout: "pair", leafSize: [10, 7], blossom: "#f7e27a" },
  { id: "willow", name: "Willow", rarity: "rare", kind: "tree", leaf: "#8cb56a", accent: "#c9d98a", seed: "#b7a878", form: "round", spread: 1.3, sprout: "pair", leafSize: [15, 3] },
  { id: "oak", name: "Oak", rarity: "common", kind: "tree", leaf: "#4d8a3f", accent: "#a9743a", seed: "#a9743a", form: "round", spread: 1.4, sprout: "pair", leafSize: [11, 7] },
  { id: "apple", name: "Apple", rarity: "uncommon", kind: "tree", leaf: "#4f9a45", accent: "#d63b2f", seed: "#6b4326", form: "round", spread: 1.25, sprout: "pair", leafSize: [11, 7], blossom: "#fbe4ee" },
  { id: "cypress", name: "Cypress", rarity: "uncommon", kind: "tree", leaf: "#2f6b4a", accent: "#9a8157", seed: "#8d6f45", form: "cone", sprout: "needle", leafSize: [0, 0] },
  { id: "myrtle", name: "Myrtle", rarity: "uncommon", kind: "shrub", leaf: "#3f8a4a", accent: "#2f2f55", seed: "#7a6a8c", form: "round", spread: 1.1, sprout: "pair", leafSize: [9, 5], blossom: "#ffffff" },
  { id: "acacia", name: "Acacia", rarity: "rare", kind: "tree", leaf: "#7da556", accent: "#e0b53a", seed: "#8a5a30", form: "round", spread: 1.8, sprout: "pair", leafSize: [9, 3], blossom: "#f6d94c" },
  { id: "sycamore-fig", name: "Sycamore Fig", rarity: "uncommon", kind: "tree", leaf: "#4a9148", accent: "#d97a45", seed: "#c98a55", form: "round", spread: 1.6, sprout: "pair", leafSize: [11, 8] },
  { id: "frankincense", name: "Frankincense", rarity: "uncommon", kind: "tree", leaf: "#8ba66a", accent: "#e8d8a8", seed: "#d8b66a", form: "round", spread: 1.4, sprout: "pair", leafSize: [10, 4], blossom: "#fbf3d5" },
  { id: "myrrh", name: "Myrrh", rarity: "common", kind: "tree", leaf: "#7f9a5c", accent: "#a8442e", seed: "#8a4a2c", form: "round", spread: 1.3, sprout: "pair", leafSize: [8, 4], blossom: "#f4e9c8" },
  { id: "henna", name: "Henna", rarity: "common", kind: "shrub", leaf: "#5f9a4f", accent: "#7a3b52", seed: "#a8582f", form: "round", spread: 1.2, sprout: "pair", leafSize: [10, 5], blossom: "#f7efd2" },
  { id: "grapevine", name: "Grapevine", rarity: "rare", kind: "shrub", leaf: "#5a9a45", accent: "#6a3d8f", seed: "#b9a07a", form: "round", spread: 1.3, sprout: "pair", leafSize: [12, 9] },
  { id: "tamarisk", name: "Tamarisk", rarity: "ultra", kind: "tree", leaf: "#7fa58f", accent: "#e89ab5", seed: "#8a6a55", form: "round", spread: 1.5, sprout: "pair", leafSize: [9, 3], blossom: "#f2b8cc" },
  // ── Flowers ──
  { id: "lily", name: "Lily", rarity: "common", kind: "flower", leaf: "#5fa35a", accent: "#fff3dc", seed: "#d8c9a0", form: "flower", sprout: "fan", leafSize: [0, 0], bloom: "trumpet", centre: "#e8a92e" },
  { id: "rose", name: "Rose", rarity: "uncommon", kind: "flower", leaf: "#3f8a4a", accent: "#e04a68", seed: "#c9a383", form: "flower", sprout: "pair", leafSize: [10, 6], bloom: "cup", centre: "#a8203f" },
  { id: "sunflower", name: "Sunflower", rarity: "common", kind: "flower", leaf: "#5aa043", accent: "#f5b921", seed: "#d9d2c0", form: "flower", sprout: "pair", leafSize: [14, 9], bloom: "daisy", centre: "#5a3a1c" },
  { id: "hyssop", name: "Hyssop", rarity: "common", kind: "flower", leaf: "#7fa37a", accent: "#8f74d6", seed: "#bfae8c", form: "flower", sprout: "pair", leafSize: [12, 3.5], bloom: "spike" },
  { id: "wheat", name: "Wheat", rarity: "common", kind: "flower", leaf: "#9bb54a", accent: "#e0b84a", seed: "#e6c877", form: "flower", sprout: "fan", leafSize: [0, 0], bloom: "ear" },
  { id: "barley", name: "Barley", rarity: "common", kind: "flower", leaf: "#a8bd55", accent: "#e8cd7a", seed: "#dcc27c", form: "flower", sprout: "fan", leafSize: [0, 0], bloom: "ear" },
  { id: "flax", name: "Flax", rarity: "common", kind: "flower", leaf: "#7da57a", accent: "#6f93e0", seed: "#9a6a3c", form: "flower", sprout: "pair", leafSize: [11, 3], bloom: "cup", centre: "#f2e9a0" },
  { id: "mint", name: "Mint", rarity: "common", kind: "flower", leaf: "#4fa866", accent: "#c3a6e0", seed: "#7a5a3c", form: "flower", sprout: "pair", leafSize: [11, 7], bloom: "spike" },
  { id: "rose-of-sharon", name: "Rose of Sharon", rarity: "uncommon", kind: "shrub", leaf: "#4a8f4a", accent: "#e59ac4", seed: "#8a6a4a", form: "flower", sprout: "pair", leafSize: [11, 7], bloom: "trumpet", centre: "#a8305a" },
  { id: "saffron", name: "Saffron Crocus", rarity: "ultra", kind: "flower", leaf: "#5f9a55", accent: "#9a6fd0", seed: "#b0742e", form: "flower", sprout: "fan", leafSize: [0, 0], bloom: "cup", centre: "#e0561f" },
  { id: "spikenard", name: "Spikenard", rarity: "uncommon", kind: "flower", leaf: "#6a9a60", accent: "#d77aa8", seed: "#9a7a55", form: "flower", sprout: "pair", leafSize: [12, 5], bloom: "spike" },
  { id: "aloe", name: "Aloe", rarity: "rare", kind: "flower", leaf: "#6fa58a", accent: "#e8743a", seed: "#8a7a55", form: "flower", sprout: "fan", leafSize: [0, 0], bloom: "spike" },
];
