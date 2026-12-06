# Devo Plant Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A plant on the Growth tab and Home that is watered once a day by devotional activity, grows through eight stages, wilts when neglected and dies after 15 days.

**Architecture:** All rules are pure functions in `src/features/garden/gardenRules.ts`. One Firestore document per user (`users/{uid}/garden/main`) holds the last watered date and a list of plants; health and stage are computed on display. A thin service waters inside a transaction and keeps failed waterings in AsyncStorage for later. Four existing screens call one function, `waterFromActivity`.

**Tech Stack:** Expo 57, React Native 0.86, expo-router, Firebase JS SDK 12 (Firestore), `react-native-svg` (new), Jest.

**Spec:** `docs/superpowers/specs/2026-12-06-devo-plant-design.md`

**Ground rules (from CLAUDE.md):**
- Prefix shell commands with `rtk`.
- Production is live. Do not push to `release`, deploy, or run `npm run deploy:firestore`.
- `firestore.rules` does not change in this plan. The new document is covered by the existing `users/{uid}/{document=**}` rule.
- Imports use the `@/` alias. Tests cover plain logic only, not screens.

## File map

| File | Status | Responsibility |
|---|---|---|
| `src/features/garden/gardenConstants.ts` | new | Every tunable number, stage names, species list |
| `src/features/garden/gardenRules.ts` | new | Pure rules: dates, health, stage, watering, status text |
| `tests/unit/gardenRules.test.ts` | new | Unit tests for the rules |
| `src/services/garden.ts` | new | Load, water (transaction + pending queue), clear |
| `src/features/garden/wateredEvents.ts` | new | Tiny "garden was watered" event |
| `src/features/garden/useGarden.ts` | new | Hook: load the garden, reload on focus and on watering |
| `src/features/garden/PlantArt.tsx` | new | SVG drawing of one plant |
| `src/features/garden/GardenCard.tsx` | new | Growth tab card |
| `src/features/garden/GardenMini.tsx` | new | Small Home card |
| `src/features/garden/WateredToast.tsx` | new | "Plant watered" note |
| `src/features/garden/useChapterWatering.ts` | new | 30-second reader timer |
| `src/services/firestore.ts` | modify | Add `garden` to `USER_COLLECTIONS` (account deletion) |
| `app/(tabs)/_layout.tsx` | modify | Mount the toast, flush pending waterings at sign-in |
| `app/(tabs)/growth.tsx` | modify | Show `GardenCard` |
| `app/(tabs)/home.tsx`, `src/features/home/DesktopHome.tsx` | modify | Show `GardenMini` |
| `app/(tabs)/journal-compose.tsx`, `reading-plans.tsx`, `memory-verses.tsx`, `bible-browser.tsx` | modify | Call the watering function |

---

### Task 1: Constants and pure rules

**Files:**
- Create: `src/features/garden/gardenConstants.ts`
- Create: `src/features/garden/gardenRules.ts`
- Test: `tests/unit/gardenRules.test.ts`

- [ ] **Step 1: Write the constants**

`src/features/garden/gardenConstants.ts`:

```ts
// Every tunable number for the devo plant lives here.
// Spec: docs/superpowers/specs/2026-12-06-devo-plant-design.md

/** Days since the last watering at which each state begins. */
export const THIRSTY_AFTER_DAYS = 3;
export const WILTING_AFTER_DAYS = 7;
export const DEAD_AFTER_DAYS = 15;

/** Growth days lost when a wilting plant is revived. */
export const WILT_PENALTY_DAYS = 5;

/** Seconds on one Bible chapter before reading counts as watering. */
export const READ_SECONDS_TO_WATER = 30;

/** Stage names and the growthDays at which each begins, in order. */
export const STAGES = [
  { name: "Seed", from: 0 },
  { name: "Sprout", from: 3 },
  { name: "Seedling", from: 7 },
  { name: "Young plant", from: 14 },
  { name: "Sapling", from: 30 },
  { name: "Tree", from: 60 },
  { name: "Great tree", from: 100 },
  { name: "Fruit-bearing", from: 180 },
] as const;

export type CanopyKind = "round" | "cone" | "fronds";

export interface Species {
  id: string;
  name: string;
  leaf: string;
  fruit: string;
  canopy: CanopyKind;
  /** Canopy width relative to its height (round canopies only). */
  spread: number;
}

export const SPECIES: readonly Species[] = [
  { id: "olive", name: "Olive", leaf: "#7d9a6b", fruit: "#4a5a2f", canopy: "round", spread: 1.25 },
  { id: "fig", name: "Fig", leaf: "#3f8f4f", fruit: "#7b4a8c", canopy: "round", spread: 1.5 },
  { id: "cedar", name: "Cedar", leaf: "#2f6f55", fruit: "#8a5a2b", canopy: "cone", spread: 1 },
  { id: "palm", name: "Palm", leaf: "#4c9a3a", fruit: "#c9892b", canopy: "fronds", spread: 1 },
  { id: "mustard", name: "Mustard", leaf: "#8fb04a", fruit: "#e8c532", canopy: "round", spread: 1.1 },
];
```

- [ ] **Step 2: Write the failing tests**

`tests/unit/gardenRules.test.ts`:

```ts
import {
  daysBetween,
  healthFor,
  stageFor,
  statusLine,
  water,
  waterAll,
  type Garden,
} from "@/src/features/garden/gardenRules";

const first = () => 0; // random() that always picks the first species

function garden(lastWateredOn: string, growthDays: number): Garden {
  return {
    lastWateredOn,
    plants: [{ id: "p1", species: "olive", plantedOn: "2026-01-01", growthDays }],
  };
}

describe("daysBetween", () => {
  it("counts whole calendar days", () => {
    expect(daysBetween("2026-12-06", "2026-12-06")).toBe(0);
    expect(daysBetween("2026-12-06", "2026-12-07")).toBe(1);
  });
  it("crosses month and year ends", () => {
    expect(daysBetween("2026-11-30", "2026-12-01")).toBe(1);
    expect(daysBetween("2026-12-31", "2027-01-01")).toBe(1);
    expect(daysBetween("2028-02-28", "2028-03-01")).toBe(2); // leap year
  });
});

describe("healthFor", () => {
  it.each([
    ["2026-12-01", "healthy"], // 0 days
    ["2026-12-03", "healthy"], // 2
    ["2026-12-04", "thirsty"], // 3
    ["2026-12-07", "thirsty"], // 6
    ["2026-12-08", "wilting"], // 7
    ["2026-12-15", "wilting"], // 14
    ["2026-12-16", "dead"], // 15
    ["2027-03-01", "dead"],
  ])("watered 2026-12-01, today %s is %s", (today, expected) => {
    expect(healthFor("2026-12-01", today)).toBe(expected);
  });
});

describe("stageFor", () => {
  it.each([
    [0, 0, "Seed"],
    [2, 0, "Seed"],
    [3, 1, "Sprout"],
    [7, 2, "Seedling"],
    [14, 3, "Young plant"],
    [30, 4, "Sapling"],
    [60, 5, "Tree"],
    [100, 6, "Great tree"],
    [179, 6, "Great tree"],
    [180, 7, "Fruit-bearing"],
    [999, 7, "Fruit-bearing"],
  ])("%i growth days is stage %i (%s)", (days, index, name) => {
    expect(stageFor(days)).toEqual({ index, name });
  });
});

describe("water", () => {
  it("plants a seed on the first watering", () => {
    const g = water(null, "2026-12-06", first);
    expect(g?.lastWateredOn).toBe("2026-12-06");
    expect(g?.plants).toHaveLength(1);
    expect(g?.plants[0]).toMatchObject({
      species: "olive",
      plantedOn: "2026-12-06",
      growthDays: 1,
    });
    expect(g?.plants[0].id).toBeTruthy();
  });

  it("picks the species from random()", () => {
    expect(water(null, "2026-12-06", () => 0.99)?.plants[0].species).toBe("mustard");
  });

  it("does nothing on a second watering the same day", () => {
    expect(water(garden("2026-12-06", 4), "2026-12-06", first)).toBeNull();
  });

  it("does nothing for a date before the last watering", () => {
    expect(water(garden("2026-12-06", 4), "2026-12-05", first)).toBeNull();
  });

  it("adds a day to a healthy plant", () => {
    const g = water(garden("2026-12-05", 4), "2026-12-06", first);
    expect(g?.plants[0].growthDays).toBe(5);
    expect(g?.lastWateredOn).toBe("2026-12-06");
  });

  it("adds a day to a thirsty plant with no penalty", () => {
    expect(water(garden("2026-12-01", 20), "2026-12-06", first)?.plants[0].growthDays).toBe(21);
  });

  it("takes 5 days off a wilting plant, then adds the day", () => {
    expect(water(garden("2026-12-01", 20), "2026-12-10", first)?.plants[0].growthDays).toBe(16);
  });

  it("never takes a wilting plant below zero", () => {
    expect(water(garden("2026-12-01", 2), "2026-12-10", first)?.plants[0].growthDays).toBe(1);
  });

  it("cannot water a dead plant", () => {
    expect(water(garden("2026-12-01", 20), "2026-12-16", first)).toBeNull();
  });

  it("does not change the garden it was given", () => {
    const before = garden("2026-12-05", 4);
    water(before, "2026-12-06", first);
    expect(before.plants[0].growthDays).toBe(4);
  });
});

describe("waterAll", () => {
  it("applies dates oldest first and reports which ones counted", () => {
    const r = waterAll(garden("2026-12-01", 4), ["2026-12-03", "2026-12-02"], first);
    expect(r.garden?.plants[0].growthDays).toBe(6);
    expect(r.garden?.lastWateredOn).toBe("2026-12-03");
    expect(r.watered).toEqual(["2026-12-02", "2026-12-03"]);
  });

  it("drops stale and repeated dates", () => {
    const r = waterAll(
      garden("2026-12-05", 4),
      ["2026-12-04", "2026-12-06", "2026-12-06"],
      first,
    );
    expect(r.garden?.plants[0].growthDays).toBe(5);
    expect(r.watered).toEqual(["2026-12-06"]);
  });

  it("returns the same garden when nothing counted", () => {
    const g = garden("2026-12-05", 4);
    expect(waterAll(g, ["2026-12-05"], first)).toEqual({ garden: g, watered: [] });
  });

  it("plants a seed from nothing", () => {
    const r = waterAll(null, ["2026-12-06"], first);
    expect(r.garden?.plants[0].growthDays).toBe(1);
  });
});

describe("statusLine", () => {
  it("describes each state", () => {
    expect(statusLine("2026-12-06", "2026-12-06")).toBe("Watered today");
    expect(statusLine("2026-12-05", "2026-12-06")).toBe("Water it today");
    expect(statusLine("2026-12-02", "2026-12-06")).toBe("Thirsty: 4 days without water");
    expect(statusLine("2026-11-27", "2026-12-06")).toBe("Wilting: 6 days left to save it");
    expect(statusLine("2026-11-22", "2026-12-06")).toBe("Wilting: 1 day left to save it");
    expect(statusLine("2026-11-01", "2026-12-06")).toBe("This plant has died");
  });
});
```

- [ ] **Step 3: Run the tests and confirm they fail**

Run: `rtk jest --selectProjects unit tests/unit/gardenRules.test.ts`
Expected: FAIL, "Cannot find module '@/src/features/garden/gardenRules'".

- [ ] **Step 4: Write the rules**

`src/features/garden/gardenRules.ts`:

```ts
// Pure rules for the devo plant. No Firebase, no React.
// Spec: docs/superpowers/specs/2026-12-06-devo-plant-design.md
import {
  DEAD_AFTER_DAYS,
  SPECIES,
  STAGES,
  THIRSTY_AFTER_DAYS,
  WILT_PENALTY_DAYS,
  WILTING_AFTER_DAYS,
} from "./gardenConstants";

export type Health = "healthy" | "thirsty" | "wilting" | "dead";

export interface Plant {
  id: string;
  /** A species id from SPECIES. */
  species: string;
  /** "YYYY-MM-DD", device-local. */
  plantedOn: string;
  growthDays: number;
}

export interface Garden {
  /** "YYYY-MM-DD", device-local. Shared by every plant in the garden. */
  lastWateredOn: string;
  plants: Plant[];
}

const MS_PER_DAY = 86_400_000;

/** Whole calendar days from one "YYYY-MM-DD" key to another. */
export function daysBetween(from: string, to: string): number {
  const utc = (key: string) => {
    const [y, m, d] = key.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(to) - utc(from)) / MS_PER_DAY);
}

export function healthFor(lastWateredOn: string, today: string): Health {
  const days = daysBetween(lastWateredOn, today);
  if (days >= DEAD_AFTER_DAYS) return "dead";
  if (days >= WILTING_AFTER_DAYS) return "wilting";
  if (days >= THIRSTY_AFTER_DAYS) return "thirsty";
  return "healthy";
}

export function stageFor(growthDays: number): { index: number; name: string } {
  let index = 0;
  for (let i = 0; i < STAGES.length; i++) {
    if (growthDays >= STAGES[i].from) index = i;
  }
  return { index, name: STAGES[index].name };
}

/** A species id, chosen by `random` (a function like Math.random). */
export function pickSpecies(random: () => number): string {
  const i = Math.min(SPECIES.length - 1, Math.floor(random() * SPECIES.length));
  return SPECIES[i].id;
}

/**
 * The garden after watering on `today`, or null when the watering changes
 * nothing: already watered that day (or later), or the garden is dead.
 * A missing or empty garden gets a new random seed.
 */
export function water(
  garden: Garden | null,
  today: string,
  random: () => number,
): Garden | null {
  if (!garden || garden.plants.length === 0) {
    return {
      lastWateredOn: today,
      plants: [
        {
          id: `${today}-${Math.floor(random() * 1e9).toString(36)}`,
          species: pickSpecies(random),
          plantedOn: today,
          growthDays: 1,
        },
      ],
    };
  }
  if (today <= garden.lastWateredOn) return null;
  const health = healthFor(garden.lastWateredOn, today);
  if (health === "dead") return null;
  const penalty = health === "wilting" ? WILT_PENALTY_DAYS : 0;
  return {
    lastWateredOn: today,
    plants: garden.plants.map((p) => ({
      ...p,
      growthDays: Math.max(0, p.growthDays - penalty) + 1,
    })),
  };
}

/**
 * Waters on several dates, oldest first (used for waterings saved while
 * offline). `watered` lists the dates that actually counted.
 */
export function waterAll(
  garden: Garden | null,
  dates: string[],
  random: () => number,
): { garden: Garden | null; watered: string[] } {
  let current = garden;
  const watered: string[] = [];
  for (const date of [...new Set(dates)].sort()) {
    const next = water(current, date, random);
    if (next) {
      current = next;
      watered.push(date);
    }
  }
  return { garden: current, watered };
}

/** The one-line status under the plant. */
export function statusLine(lastWateredOn: string, today: string): string {
  const days = daysBetween(lastWateredOn, today);
  const health = healthFor(lastWateredOn, today);
  if (health === "dead") return "This plant has died";
  if (health === "wilting") {
    const left = DEAD_AFTER_DAYS - days;
    return `Wilting: ${left} ${left === 1 ? "day" : "days"} left to save it`;
  }
  if (health === "thirsty") return `Thirsty: ${days} days without water`;
  return days <= 0 ? "Watered today" : "Water it today";
}
```

- [ ] **Step 5: Run the tests and confirm they pass**

Run: `rtk jest --selectProjects unit tests/unit/gardenRules.test.ts`
Expected: PASS, all tests green.

- [ ] **Step 6: Commit**

```bash
rtk git add src/features/garden/gardenConstants.ts src/features/garden/gardenRules.ts tests/unit/gardenRules.test.ts
rtk git commit -m "Add the devo plant rules"
```

---

### Task 2: Garden service and the watered event

**Files:**
- Create: `src/features/garden/wateredEvents.ts`
- Create: `src/services/garden.ts`
- Modify: `src/services/firestore.ts` (the `USER_COLLECTIONS` array)

No unit tests: this layer is Firestore and AsyncStorage glue around `waterAll`, which Task 1 tests. Project convention is to test plain logic only.

- [ ] **Step 1: Write the event**

`src/features/garden/wateredEvents.ts`:

```ts
// Lets any screen hear that the garden was just watered, so the "Plant
// watered" note can show and the plant on screen can refresh.

type Listener = () => void;
const listeners = new Set<Listener>();

/** Subscribes; returns the function that unsubscribes. */
export function onWatered(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitWatered(): void {
  listeners.forEach((listener) => listener());
}
```

- [ ] **Step 2: Write the service**

`src/services/garden.ts`:

```ts
import { emitWatered } from "@/src/features/garden/wateredEvents";
import { waterAll, type Garden, type Plant } from "@/src/features/garden/gardenRules";
import { dateKeyOf } from "@/src/utils/dateKey";
import { withTimeout } from "@/src/utils/withTimeout";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  deleteDoc,
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  type DocumentData,
} from "firebase/firestore";
import { db } from "./firebase";

// Firestore path: users/{uid}/garden/main
// One document per user. `plants` is a list so more can be added later
// without changing existing data. Health and stage are never stored; they
// are worked out from lastWateredOn and growthDays when shown.
function gardenDoc(uid: string) {
  return doc(db, "users", uid, "garden", "main");
}

/** Waterings that could not be saved (offline), as "YYYY-MM-DD" keys. */
const pendingKey = (uid: string) => `garden:pending:${uid}`;

/** How long a watering may take before it is kept for later instead. */
const SAVE_TIMEOUT_MS = 8000;

/** The day each user was last synced, so repeat acts skip Firestore. */
const syncedToday = new Map<string, string>();

function parseGarden(data: DocumentData | undefined): Garden | null {
  if (!data || typeof data.lastWateredOn !== "string") return null;
  const plants = Array.isArray(data.plants) ? (data.plants as Plant[]) : [];
  return { lastWateredOn: data.lastWateredOn, plants };
}

/** The user's garden, or null when nothing has been planted. */
export async function loadGarden(uid: string): Promise<Garden | null> {
  if (!uid) return null;
  const snap = await getDoc(gardenDoc(uid));
  return parseGarden(snap.data());
}

async function readPending(uid: string): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(pendingKey(uid));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((d) => typeof d === "string") : [];
  } catch {
    return [];
  }
}

/**
 * Saves any waterings kept from offline days, plus `today` when given.
 * Returns true when `today` counted as a new watering. If the save fails,
 * the dates are kept on the device and tried again next time.
 */
export async function syncGarden(uid: string, today?: string): Promise<boolean> {
  if (!uid) return false;
  if (today && syncedToday.get(uid) === today) return false;
  const pending = await readPending(uid);
  const dates = today ? [...pending, today] : pending;
  if (dates.length === 0) return false;

  const ref = gardenDoc(uid);
  const watered = await withTimeout<string[] | null>(
    runTransaction(db, async (tx) => {
      const current = parseGarden((await tx.get(ref)).data());
      const result = waterAll(current, dates, Math.random);
      if (result.watered.length > 0 && result.garden) {
        tx.set(ref, { ...result.garden, updatedAt: serverTimestamp() });
      }
      return result.watered;
    }),
    SAVE_TIMEOUT_MS,
    null,
  );

  if (watered === null) {
    // Offline or too slow: keep the dates for the next attempt
    const alreadyKept = !today || pending.includes(today);
    if (!alreadyKept) {
      await AsyncStorage.setItem(pendingKey(uid), JSON.stringify(dates));
    }
    return !alreadyKept;
  }

  await AsyncStorage.removeItem(pendingKey(uid));
  if (today) syncedToday.set(uid, today);
  return !!today && watered.includes(today);
}

/**
 * Called after a devotional act (journal entry, reading-plan day, memory
 * verse review, 30 seconds on a chapter). Waters the garden if today has
 * not counted yet. Never throws: a watering problem must not break the act
 * that triggered it.
 */
export async function waterFromActivity(uid: string): Promise<void> {
  if (!uid) return;
  try {
    if (await syncGarden(uid, dateKeyOf(Date.now()))) emitWatered();
  } catch (error) {
    console.warn("Garden not watered", error);
  }
}

/** Removes a dead garden. The next watering plants a new random seed. */
export async function clearGarden(uid: string): Promise<void> {
  if (!uid) return;
  await deleteDoc(gardenDoc(uid));
  await AsyncStorage.removeItem(pendingKey(uid));
  syncedToday.delete(uid);
}
```

- [ ] **Step 3: Include the garden in account deletion**

In `src/services/firestore.ts`, add `"garden"` to `USER_COLLECTIONS`:

```ts
export const USER_COLLECTIONS = [
  "journal",
  "prayers",
  "bookmarks",
  "growth-calendar",
  "reading-plans",
  "memory-verses",
  "verse-marks",
  "notifications",
  "push-subscriptions",
  "garden",
] as const;
```

- [ ] **Step 4: Typecheck and run the unit tests**

Run: `rtk npm run typecheck`
Expected: no errors.

Run: `rtk npm test`
Expected: PASS. If a test asserts the exact contents of `USER_COLLECTIONS`, add `"garden"` to its expected list.

- [ ] **Step 5: Commit**

```bash
rtk git add src/features/garden/wateredEvents.ts src/services/garden.ts src/services/firestore.ts
rtk git commit -m "Add the garden service"
```

---

### Task 3: Draw the plant

**Files:**
- Modify: `package.json`, `package-lock.json` (new dependency)
- Create: `src/features/garden/PlantArt.tsx`

- [ ] **Step 1: Install react-native-svg**

Run: `rtk npx expo install react-native-svg`
Expected: `react-native-svg` appears under `dependencies` in `package.json` at the version Expo 57 expects. Use `expo install`, not `npm install`, so the version matches the SDK.

- [ ] **Step 2: Write the drawing component**

`src/features/garden/PlantArt.tsx`:

```tsx
import Svg, { Circle, Ellipse, G, Line, Path, Polygon } from "react-native-svg";
import { SPECIES, type Species } from "./gardenConstants";
import type { Health } from "./gardenRules";

// Draws one plant from its species, stage (0-7, see STAGES) and health.
// Everything is drawn in a 200 × 200 box with the soil at the bottom.
// Stages 1-3 are a stem with pairs of leaves; stages 4-7 are a trunk with
// a canopy shaped by the species; stage 7 adds fruit.

const SOIL = "#6b4f3a";
const TRUNK = "#7a5a3c";
const DEAD = "#8a7a68";
const BASE_Y = 178;

/** Height of the stem or trunk at each stage. */
const HEIGHT = [0, 22, 38, 58, 78, 96, 110, 110];
/** Thickness of the stem or trunk at each stage. */
const WIDTH = [0, 3, 4, 5, 7, 10, 14, 14];
/** Canopy radius at each stage (trees only). */
const CANOPY = [0, 0, 0, 0, 24, 36, 46, 46];
/** How far the top leans over, and how much leaves hang, by health. */
const LEAN: Record<Health, number> = { healthy: 0, thirsty: 5, wilting: 14, dead: 18 };
const HANG: Record<Health, number> = { healthy: 0, thirsty: 15, wilting: 40, dead: 55 };

/** Blends two "#rrggbb" colours; t = 0 gives a, t = 1 gives b. */
function mix(a: string, b: string, t: number): string {
  const part = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  const blend = (i: number) =>
    Math.round(part(a, i) + (part(b, i) - part(a, i)) * t)
      .toString(16)
      .padStart(2, "0");
  return `#${blend(0)}${blend(1)}${blend(2)}`;
}

function leafColour(species: Species, health: Health): string {
  if (health === "thirsty") return mix(species.leaf, "#c9b458", 0.35);
  if (health === "wilting") return mix(species.leaf, "#a8842c", 0.7);
  if (health === "dead") return DEAD;
  return species.leaf;
}

export function PlantArt({
  species,
  stage,
  health,
  size = 160,
}: {
  /** A species id from SPECIES; unknown ids draw as the first species. */
  species: string;
  stage: number;
  health: Health;
  size?: number;
}) {
  const sp = SPECIES.find((s) => s.id === species) ?? SPECIES[0];
  const st = Math.max(0, Math.min(7, stage));
  const leaf = leafColour(sp, health);
  const h = HEIGHT[st];
  const lean = LEAN[health] * Math.min(1, st / 3);
  const topX = 100 + lean;
  const topY = BASE_Y - h;
  const isTree = st >= 4;
  const dead = health === "dead";
  const r = CANOPY[st];

  return (
    <Svg width={size} height={size} viewBox="0 0 200 200">
      {/* Soil */}
      <Ellipse cx={100} cy={BASE_Y + 4} rx={62} ry={11} fill={SOIL} />

      {/* Seed */}
      {st === 0 && (
        <Ellipse cx={100} cy={BASE_Y - 3} rx={7} ry={5} fill={dead ? DEAD : sp.fruit} />
      )}

      {/* Stem or trunk */}
      {st > 0 && (
        <Path
          d={`M100 ${BASE_Y} Q100 ${BASE_Y - h / 2} ${topX} ${topY}`}
          stroke={dead ? DEAD : isTree ? TRUNK : leaf}
          strokeWidth={WIDTH[st]}
          strokeLinecap="round"
          fill="none"
        />
      )}

      {/* Young plant: one pair of leaves per stage, up the stem */}
      {st > 0 &&
        !isTree &&
        Array.from({ length: st }, (_, i) => {
          const t = (i + 1) / st;
          const x = 100 + lean * t * t;
          const y = BASE_Y - h * t;
          const tilt = 25 + HANG[health];
          return (
            <G key={i}>
              <Ellipse
                cx={x - 10}
                cy={y}
                rx={10}
                ry={4.5}
                fill={leaf}
                transform={`rotate(${-tilt} ${x} ${y})`}
              />
              <Ellipse
                cx={x + 10}
                cy={y}
                rx={10}
                ry={4.5}
                fill={leaf}
                transform={`rotate(${tilt} ${x} ${y})`}
              />
            </G>
          );
        })}

      {/* Dead tree: bare branches */}
      {isTree && dead && (
        <G stroke={DEAD} strokeWidth={WIDTH[st] / 2.5} strokeLinecap="round">
          <Line x1={topX} y1={topY} x2={topX - r * 0.7} y2={topY - r * 0.6} />
          <Line x1={topX} y1={topY} x2={topX + r * 0.8} y2={topY - r * 0.4} />
          <Line x1={topX} y1={topY} x2={topX + r * 0.1} y2={topY - r * 0.9} />
        </G>
      )}

      {/* Living tree: canopy by species */}
      {isTree && !dead && sp.canopy === "round" && (
        <G>
          <Ellipse cx={topX} cy={topY - r * 0.45} rx={r * sp.spread} ry={r} fill={leaf} />
          <Ellipse
            cx={topX - r * 0.6 * sp.spread}
            cy={topY - r * 0.1}
            rx={r * 0.6 * sp.spread}
            ry={r * 0.6}
            fill={leaf}
          />
          <Ellipse
            cx={topX + r * 0.6 * sp.spread}
            cy={topY - r * 0.1}
            rx={r * 0.6 * sp.spread}
            ry={r * 0.6}
            fill={leaf}
          />
        </G>
      )}
      {isTree && !dead && sp.canopy === "cone" && (
        <G>
          {[0, 1, 2].map((i) => {
            const y = topY + r * 0.5 - i * r * 0.65;
            const half = r * (1 - i * 0.22);
            return (
              <Polygon
                key={i}
                points={`${topX - half},${y} ${topX + half},${y} ${topX},${y - r}`}
                fill={leaf}
              />
            );
          })}
        </G>
      )}
      {isTree && !dead && sp.canopy === "fronds" && (
        <G>
          {[-70, -40, -12, 12, 40, 70].map((angle) => {
            const hang = angle + Math.sign(angle) * HANG[health] * 0.6;
            return (
              <Ellipse
                key={angle}
                cx={topX}
                cy={topY - r * 0.75}
                rx={r * 0.2}
                ry={r * 0.8}
                fill={leaf}
                transform={`rotate(${hang} ${topX} ${topY})`}
              />
            );
          })}
        </G>
      )}

      {/* Fruit */}
      {st === 7 &&
        !dead &&
        [
          [-0.5, -0.3],
          [0.45, -0.45],
          [0, -0.75],
          [-0.2, -0.05],
          [0.6, -0.05],
        ].map(([dx, dy], i) => (
          <Circle
            key={i}
            cx={topX + dx * r}
            cy={topY + dy * r}
            r={4.5}
            fill={sp.fruit}
          />
        ))}
    </Svg>
  );
}
```

- [ ] **Step 3: Typecheck and lint**

Run: `rtk npm run typecheck`
Expected: no errors.

Run: `rtk npm run lint`
Expected: no new warnings or errors.

- [ ] **Step 4: Commit**

```bash
rtk git add package.json package-lock.json src/features/garden/PlantArt.tsx
rtk git commit -m "Draw the devo plant"
```

---

### Task 4: Garden hook, Growth tab card and watered note

**Files:**
- Create: `src/features/garden/useGarden.ts`
- Create: `src/features/garden/GardenCard.tsx`
- Create: `src/features/garden/WateredToast.tsx`
- Modify: `app/(tabs)/growth.tsx`
- Modify: `app/(tabs)/_layout.tsx`

- [ ] **Step 1: Write the hook**

`src/features/garden/useGarden.ts`:

```ts
import { auth } from "@/src/services/firebase";
import { clearGarden, loadGarden } from "@/src/services/garden";
import { dateKeyOf } from "@/src/utils/dateKey";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { healthFor, type Garden, type Health } from "./gardenRules";
import { onWatered } from "./wateredEvents";

/**
 * The signed-in user's garden for a screen: reloads when the screen gains
 * focus and whenever the garden is watered.
 *   garden  — null when nothing is planted
 *   health  — null when nothing is planted
 *   loaded  — false until the first load finishes
 *   replant — removes a dead garden
 */
export function useGarden() {
  const uid = auth.currentUser?.uid ?? "";
  const [garden, setGarden] = useState<Garden | null>(null);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(() => {
    if (!uid) return;
    loadGarden(uid)
      .then(setGarden)
      .catch((error) => console.warn("Failed to load the garden:", error))
      .finally(() => setLoaded(true));
  }, [uid]);

  useFocusEffect(reload);
  useEffect(() => onWatered(reload), [reload]);

  const today = dateKeyOf(Date.now());
  const planted = !!garden && garden.plants.length > 0;
  const health: Health | null = planted
    ? healthFor(garden.lastWateredOn, today)
    : null;

  const replant = useCallback(async () => {
    await clearGarden(uid);
    setGarden(null);
  }, [uid]);

  return { garden: planted ? garden : null, health, today, loaded, replant };
}
```

- [ ] **Step 2: Write the Growth tab card**

`src/features/garden/GardenCard.tsx`:

```tsx
import { useAppTheme } from "@/src/contexts/ThemeContext";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SPECIES } from "./gardenConstants";
import { stageFor, statusLine } from "./gardenRules";
import { PlantArt } from "./PlantArt";
import { useGarden } from "./useGarden";

/**
 * Growth tab: the user's plant with its species, stage, days of growth and
 * a status line. A dead plant offers "Plant a new seed".
 */
export function GardenCard() {
  const { theme } = useAppTheme();
  const { garden, health, today, loaded, replant } = useGarden();
  const [busy, setBusy] = useState(false);

  if (!loaded) return null;

  const plant = garden?.plants[0];
  const stage = stageFor(plant?.growthDays ?? 0);
  const speciesName =
    SPECIES.find((s) => s.id === plant?.species)?.name ?? "Seed";

  async function handleReplant() {
    setBusy(true);
    try {
      await replant();
    } catch (error) {
      console.warn("Failed to clear the garden:", error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    >
      <PlantArt
        species={plant?.species ?? SPECIES[0].id}
        stage={stage.index}
        health={health ?? "healthy"}
      />
      <View style={styles.body}>
        {plant && garden && health ? (
          <>
            <Text style={[styles.title, { color: theme.text }]}>
              {speciesName}
            </Text>
            <Text style={[styles.detail, { color: theme.textSecondary }]}>
              {stage.name} · {plant.growthDays}{" "}
              {plant.growthDays === 1 ? "day" : "days"} of growth
            </Text>
            <Text style={[styles.status, { color: theme.text }]}>
              {statusLine(garden.lastWateredOn, today)}
            </Text>
            {health === "dead" && (
              <Pressable
                onPress={handleReplant}
                disabled={busy}
                accessibilityRole="button"
                style={[styles.button, { backgroundColor: theme.primary }]}
              >
                <Text style={[styles.buttonText, { color: theme.primaryText }]}>
                  Plant a new seed
                </Text>
              </Pressable>
            )}
          </>
        ) : (
          <>
            <Text style={[styles.title, { color: theme.text }]}>
              Your seed is waiting
            </Text>
            <Text style={[styles.detail, { color: theme.textSecondary }]}>
              Read or journal today to plant it. Water it each day and it
              grows. Leave it for 15 days and it dies.
            </Text>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 16,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
  },
  body: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 180,
    gap: 6,
  },
  title: {
    fontSize: 22,
    fontFamily: "Oswald_700Bold",
    letterSpacing: 0.3,
  },
  detail: {
    fontSize: 14,
    lineHeight: 20,
  },
  status: {
    fontSize: 15,
    fontWeight: "600",
  },
  button: {
    alignSelf: "flex-start",
    marginTop: 8,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: "600",
  },
});
```

- [ ] **Step 3: Show the card on the Growth tab**

In `app/(tabs)/growth.tsx`, add the import beside the other feature imports:

```tsx
import { GardenCard } from "@/src/features/garden/GardenCard";
```

Then put `<GardenCard />` directly above `<GrowthStats />` in both layouts. The desktop branch becomes:

```tsx
          <View style={styles.widgets}>
            <GardenCard />
            <GrowthStats />
            <View style={styles.columns}>
```

and the phone branch becomes:

```tsx
          <View style={styles.widgets}>
            <GardenCard />
            <GrowthStats />
            <PrayersWidget />
            <CalendarWidget />
            <TopicsWidget />
          </View>
```

- [ ] **Step 4: Write the watered note**

`src/features/garden/WateredToast.tsx`:

```tsx
import { useAppTheme } from "@/src/contexts/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { onWatered } from "./wateredEvents";

const SHOW_MS = 2500;

/**
 * A brief "Plant watered" note at the top of the screen, shown once when
 * the day's first devotional act waters the garden. Mounted once, above
 * the tabs.
 */
export function WateredToast() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = onWatered(() => {
      setVisible(true);
      clearTimeout(timer);
      timer = setTimeout(() => setVisible(false), SHOW_MS);
    });
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, []);

  if (!visible) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[styles.wrap, { top: insets.top + 12 }]}
    >
      <View
        style={[
          styles.toast,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Ionicons name="water" size={16} color={theme.primary} />
        <Text style={[styles.text, { color: theme.text }]}>Plant watered</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 1000,
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  text: {
    fontSize: 14,
    fontWeight: "600",
  },
});
```

- [ ] **Step 5: Mount the note and flush offline waterings at sign-in**

In `app/(tabs)/_layout.tsx`:

Add two imports beside the other `@/src` imports:

```tsx
import { WateredToast } from "@/src/features/garden/WateredToast";
import { syncGarden } from "@/src/services/garden";
```

In the `onAuthStateChanged` handler, in the verified branch, add the flush right after the `refreshThisDevice(...)` call:

```tsx
        refreshThisDevice(user.uid).catch((error) =>
          console.warn("Notifications not refreshed", error),
        );
        // Waterings kept from offline days; not waited for
        syncGarden(user.uid).catch((error) =>
          console.warn("Garden not synced", error),
        );
```

In the final `return`, add `<WateredToast />` as the last child of the outer `View`:

```tsx
  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      {isDesktop && <DesktopTopBar />}
      {mobileWeb ? (
        // The top bar takes the status-bar inset, so screens below it
        // must not pad for it again
        <SafeAreaInsetsContext.Provider value={{ ...insets, top: 0 }}>
          {tabs}
        </SafeAreaInsetsContext.Provider>
      ) : (
        tabs
      )}
      <WateredToast />
    </View>
  );
```

- [ ] **Step 6: Typecheck and lint**

Run: `rtk npm run typecheck`
Expected: no errors.

Run: `rtk npm run lint`
Expected: no new warnings or errors.

- [ ] **Step 7: Commit**

```bash
rtk git add src/features/garden/useGarden.ts src/features/garden/GardenCard.tsx src/features/garden/WateredToast.tsx "app/(tabs)/growth.tsx" "app/(tabs)/_layout.tsx"
rtk git commit -m "Show the devo plant on the Growth tab"
```

---

### Task 5: Water the garden from devotional activity

**Files:**
- Create: `src/features/garden/useChapterWatering.ts`
- Modify: `app/(tabs)/journal-compose.tsx` (the save handler, around line 165)
- Modify: `app/(tabs)/reading-plans.tsx` (`handleToggleDay`, around line 96)
- Modify: `app/(tabs)/memory-verses.tsx` (`answer`, around line 121)
- Modify: `app/(tabs)/bible-browser.tsx` (near the `book` / `chapter` state, line 215)

`waterFromActivity` never throws and is not awaited, so none of these acts can be slowed or broken by it.

- [ ] **Step 1: Journal, new entries only**

In `app/(tabs)/journal-compose.tsx`, add the import:

```tsx
import { waterFromActivity } from "@/src/services/garden";
```

and change the `else` branch of the save so a new entry waters the garden (editing an entry does not):

```tsx
      } else {
        await addEntry(uid, draft);
        waterFromActivity(uid);
      }
```

- [ ] **Step 2: Reading plans, when a day is marked read**

In `app/(tabs)/reading-plans.tsx`, add the import:

```tsx
import { waterFromActivity } from "@/src/services/garden";
```

and in `handleToggleDay`, right after `setDayComplete` returns (`readOn` is a date when the day was marked read, `null` when unmarked):

```tsx
      const readOn = await setDayComplete(uid, plan.id, day, done);
      if (readOn) waterFromActivity(uid);
```

Do not add a call to `recordChapterRead` in `src/services/readingPlans.ts`. It completes a day as soon as its last chapter is opened, and merely opening a chapter must not water the garden; the reader's 30-second timer (Step 4) covers that path.

- [ ] **Step 3: Memory verses, after a practice attempt**

In `app/(tabs)/memory-verses.tsx`, add the import:

```tsx
import { waterFromActivity } from "@/src/services/garden";
```

and in `answer`, right after `recordPractice`:

```tsx
    const updated = await recordPractice(uid, v, correct);
    waterFromActivity(uid);
```

- [ ] **Step 4: Bible reader, 30 seconds on one chapter**

`src/features/garden/useChapterWatering.ts`:

```ts
import { waterFromActivity } from "@/src/services/garden";
import { useIsFocused } from "@react-navigation/native";
import { useEffect } from "react";
import { READ_SECONDS_TO_WATER } from "./gardenConstants";

/**
 * Waters the garden once the reader has stayed on one chapter for
 * READ_SECONDS_TO_WATER seconds. The timer restarts when the chapter
 * changes and stops while the reader screen is not in front, so opening a
 * chapter and leaving does not count.
 */
export function useChapterWatering(
  uid: string,
  bookId: string | null,
  chapter: number | null,
): void {
  const focused = useIsFocused();
  useEffect(() => {
    if (!uid || !bookId || chapter === null || !focused) return;
    const timer = setTimeout(
      () => waterFromActivity(uid),
      READ_SECONDS_TO_WATER * 1000,
    );
    return () => clearTimeout(timer);
  }, [uid, bookId, chapter, focused]);
}
```

In `app/(tabs)/bible-browser.tsx`, add the import:

```tsx
import { useChapterWatering } from "@/src/features/garden/useChapterWatering";
```

and call the hook directly below the `chapter` state declaration (line 216):

```tsx
  const [book, setBook] = useState<BibleBook | null>(null);
  const [chapter, setChapter] = useState<number | null>(null);
  // Staying on a chapter for 30 seconds waters the devo plant
  useChapterWatering(uid, book?.id ?? null, chapter);
```

- [ ] **Step 5: Typecheck, lint and test**

Run: `rtk npm run typecheck`
Expected: no errors.

Run: `rtk npm run lint`
Expected: no new warnings or errors.

Run: `rtk npm test`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
rtk git add src/features/garden/useChapterWatering.ts "app/(tabs)/journal-compose.tsx" "app/(tabs)/reading-plans.tsx" "app/(tabs)/memory-verses.tsx" "app/(tabs)/bible-browser.tsx"
rtk git commit -m "Water the devo plant from daily devotion"
```

---

### Task 6: The plant on Home

**Files:**
- Create: `src/features/garden/GardenMini.tsx`
- Modify: `app/(tabs)/home.tsx` (phone layout, after the greeting header)
- Modify: `src/features/home/DesktopHome.tsx` (above the "Verses shared by Brethren" section, line 141)

- [ ] **Step 1: Write the small card**

`src/features/garden/GardenMini.tsx`:

```tsx
import { useAppTheme } from "@/src/contexts/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SPECIES } from "./gardenConstants";
import { stageFor, statusLine } from "./gardenRules";
import { PlantArt } from "./PlantArt";
import { useGarden } from "./useGarden";

/** Home: a small plant with its status; opens the Growth tab. */
export function GardenMini() {
  const { theme } = useAppTheme();
  const router = useRouter();
  const { garden, health, today, loaded } = useGarden();

  if (!loaded) return null;

  const plant = garden?.plants[0];
  const stage = stageFor(plant?.growthDays ?? 0);
  const title = plant
    ? `${SPECIES.find((s) => s.id === plant.species)?.name ?? "Plant"} · ${stage.name}`
    : "Your seed is waiting";
  const subtitle =
    plant && garden
      ? statusLine(garden.lastWateredOn, today)
      : "Read or journal today to plant it";

  return (
    <Pressable
      onPress={() => router.push("/(tabs)/growth")}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${subtitle}. Open Growth.`}
      style={[
        styles.card,
        { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    >
      <PlantArt
        species={plant?.species ?? SPECIES[0].id}
        stage={stage.index}
        health={health ?? "healthy"}
        size={56}
      />
      <View style={styles.body}>
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
          {title}
        </Text>
        <Text
          style={[styles.subtitle, { color: theme.textSecondary }]}
          numberOfLines={1}
        >
          {subtitle}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  body: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 16,
    fontWeight: "600",
  },
  subtitle: {
    fontSize: 13,
  },
});
```

- [ ] **Step 2: Add it to the phone Home**

In `app/(tabs)/home.tsx`, add the import:

```tsx
import { GardenMini } from "@/src/features/garden/GardenMini";
```

and render it between the greeting header and the Verse of the Day, wrapped so it has space below:

```tsx
        </View>

        {/* Devo plant */}
        <View style={{ marginBottom: 16 }}>
          <GardenMini />
        </View>

        {/* Verse of the Day */}
```

- [ ] **Step 3: Add it to the desktop Home**

In `src/features/home/DesktopHome.tsx`, add the import:

```tsx
import { GardenMini } from "@/src/features/garden/GardenMini";
```

and render it directly above the "Verses shared by Brethren" comment (line 141), after the top row closes:

```tsx
        {/* ── Devo plant ── */}
        <View style={{ marginTop: 16 }}>
          <GardenMini />
        </View>

        {/* ── Verses shared by Brethren ── */}
```

When checking in the browser (Task 7), adjust these two margins to match the spacing of the neighbouring cards.

- [ ] **Step 4: Typecheck and lint**

Run: `rtk npm run typecheck`
Expected: no errors.

Run: `rtk npm run lint`
Expected: no new warnings or errors.

- [ ] **Step 5: Commit**

```bash
rtk git add src/features/garden/GardenMini.tsx "app/(tabs)/home.tsx" src/features/home/DesktopHome.tsx
rtk git commit -m "Show the devo plant on Home"
```

---

### Task 7: Verify in the running app

**Files:** none created. Fix anything found in the files above.

- [ ] **Step 1: Full checks**

Run: `rtk npm run lint`, `rtk npm run typecheck`, `rtk npm test`
Expected: all pass.

Run: `rtk npx expo export --platform web`
Expected: the export completes. This is the production build.

- [ ] **Step 2: Start the app against the emulator**

Run `npm run emulators` and `npm run web` (see `README.md` for pointing the app at the emulator). Use a test account, never a real user's.

- [ ] **Step 3: Check each behaviour by hand**

- A fresh account shows "Your seed is waiting" on Growth and on Home (phone width and desktop width).
- Writing a new journal entry shows "Plant watered" once; the Growth card shows a species, "Seed · 1 day of growth" and "Watered today".
- A second act the same day (a memory verse review) shows no note and leaves growth at 1.
- Opening a chapter and leaving within 30 seconds does not water; staying 30 seconds does (test with a second fresh account).
- Editing an existing journal entry does not water.
- In the emulator UI, edit `users/{uid}/garden/main`:
  - `lastWateredOn` 4 days ago: "Thirsty: 4 days without water", slight droop.
  - `lastWateredOn` 9 days ago, `growthDays` 20: "Wilting: 6 days left to save it". Do an act: growth becomes 16 and the plant is healthy.
  - `lastWateredOn` 15 days ago: "This plant has died" and the "Plant a new seed" button. An act does not water it. Tapping the button returns to "Your seed is waiting"; the next act plants a new seed.
  - `growthDays` 3, 7, 14, 30, 60, 100, 180, for each of the five `species` ids (`olive`, `fig`, `cedar`, `palm`, `mustard`): every stage draws sensibly at both card sizes, in light and dark theme.
- Offline: in browser dev tools set the network to offline, read a chapter for 30 seconds (the note appears after the save times out, about 8 seconds later), go back online and reload. The garden shows today as watered.
- Delete the test account from Settings: `users/{uid}/garden/main` is removed.

- [ ] **Step 4: Commit any fixes**

```bash
rtk git add -A
rtk git commit -m "Polish the devo plant after testing"
```

Do not push to `release` or deploy. Releasing is a separate decision for Janmarl.
