import { applyAction, parseAction, serverToday } from "@/src/features/garden/gardenActions";
import type { Garden } from "@/src/features/garden/gardenRules";

const fixed = () => 0.5;
const day = (n: number) => `2026-03-${String(n).padStart(2, "0")}`;

describe("serverToday", () => {
  it("changes at midnight in the Philippines (UTC+8)", () => {
    expect(serverToday(Date.UTC(2026, 2, 10, 15, 59))).toBe("2026-03-10");
    expect(serverToday(Date.UTC(2026, 2, 10, 16, 0))).toBe("2026-03-11");
  });
});

describe("parseAction", () => {
  it("takes the actions and their arguments", () => {
    expect(parseAction({ action: "water" })).toEqual({ action: "water" });
    expect(parseAction({ action: "plant", index: 2 })).toEqual({ action: "plant", index: 2 });
    expect(parseAction({ action: "collect", plantId: "p1" })).toEqual({ action: "collect", plantId: "p1" });
    expect(parseAction({ action: "remove", plantId: "p1" })).toEqual({ action: "remove", plantId: "p1" });
    expect(parseAction({ action: "deleteGarden" })).toEqual({ action: "deleteGarden" });
  });

  it("refuses anything else, and ignores extra fields", () => {
    for (const bad of [null, "water", {}, { action: "grow" }, { action: "plant" }, { action: "plant", index: -1 }, { action: "plant", index: 1.5 }, { action: "collect" }, { action: "collect", plantId: "" }]) {
      expect(parseAction(bad)).toBeNull();
    }
    expect(parseAction({ action: "water", species: "tamarisk", growthDays: 99 })).toEqual({ action: "water" });
  });
});

describe("applyAction", () => {
  const garden = (over: Partial<Garden> = {}): Garden => ({
    lastWateredOn: day(10),
    plants: [{ id: "p1", species: "oak", plantedOn: day(1), growthDays: 9 }],
    pouch: [],
    ...over,
  });

  it("waters once a day, and starts a garden with a server-chosen seed", () => {
    const first = applyAction(null, { action: "water" }, day(10), fixed);
    expect(first?.plants).toHaveLength(1);
    expect(first?.plants[0].growthDays).toBe(1);
    expect(applyAction(garden(), { action: "water" }, day(10), fixed)).toBeNull();
    expect(applyAction(garden(), { action: "water" }, day(11), fixed)?.plants[0].growthDays).toBe(10);
  });

  it("counts days kept offline within the grace window, once each", () => {
    const g = garden({ lastWateredOn: day(5), plants: [{ id: "p1", species: "oak", plantedOn: day(1), growthDays: 4 }] });
    // Today is the 7th: the 6th is kept, the 1st is too old, the 9th is ahead
    const next = applyAction(g, { action: "water", dates: [day(6), day(6), day(1), day(9)] }, day(7), fixed);
    expect(next?.lastWateredOn).toBe(day(7));
    expect(next?.plants[0].growthDays).toBe(6);
  });

  it("sends days kept offline without counting today when asked", () => {
    const g = garden({ lastWateredOn: day(5), plants: [{ id: "p1", species: "oak", plantedOn: day(1), growthDays: 4 }] });
    const next = applyAction(g, { action: "water", dates: [day(6)], today: false }, day(7), fixed);
    expect(next?.lastWateredOn).toBe(day(6));
    expect(applyAction(g, { action: "water", dates: [], today: false }, day(7), fixed)).toBeNull();
    expect(parseAction({ action: "water", today: false })).toEqual({ action: "water", today: false });
  });

  it("refuses days that are not real calendar days", () => {
    for (const d of ["2026-11-47", "2027-00-17", "2026-02-30", "2026-13-01", "2026-00-10"]) {
      expect(parseAction({ action: "water", dates: [d] })).toBeNull();
    }
    // Even if one got past parsing, it adds nothing
    const g = garden({ lastWateredOn: day(5) });
    const plain = applyAction(g, { action: "water" }, day(7), fixed);
    const odd = applyAction(g, { action: "water", dates: ["2026-03-47", "2027-00-17"] }, day(7), fixed);
    expect(odd).toEqual(plain);
  });

  it("refuses too many or malformed offline dates", () => {
    expect(parseAction({ action: "water", dates: ["tomorrow"] })).toBeNull();
    expect(parseAction({ action: "water", dates: Array(8).fill("2026-03-01") })).toBeNull();
    expect(parseAction({ action: "water", dates: ["2026-03-01"] })).toEqual({ action: "water", dates: ["2026-03-01"] });
  });

  it("plants from the pouch", () => {
    const next = applyAction(garden({ pouch: ["fig"] }), { action: "plant", index: 0 }, day(10), fixed);
    expect(next?.plants.map((p) => p.species)).toEqual(["oak", "fig"]);
    expect(next?.pouch).toEqual([]);
    expect(applyAction(garden(), { action: "plant", index: 0 }, day(10), fixed)).toBeNull();
  });

  it("only clears a garden where every plant has died", () => {
    expect(applyAction(garden(), { action: "clear" }, day(10), fixed)).toBeNull();
    expect(applyAction(garden(), { action: "clear" }, day(40), fixed)?.plants).toEqual([]);
  });

  it("does nothing for a garden that does not exist, other than watering", () => {
    for (const a of [{ action: "plant", index: 0 }, { action: "trade" }, { action: "clear" }, { action: "deleteGarden" }, { action: "collect", plantId: "x" }, { action: "remove", plantId: "x" }] as const) {
      expect(applyAction(null, a, day(10), fixed)).toBeNull();
    }
  });

  it("removes only a dead plant", () => {
    expect(applyAction(garden(), { action: "remove", plantId: "p1" }, day(10), fixed)).toBeNull();
    expect(applyAction(garden(), { action: "remove", plantId: "p1" }, day(40), fixed)?.plants).toEqual([]);
  });
});
