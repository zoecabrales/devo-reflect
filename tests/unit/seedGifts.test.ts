import {
  addSeed,
  parseGift,
  type SeedGift,
  shouldReturn,
  takeSeed,
  waitingFor,
} from "@/src/features/garden/seedGifts";
import type { Garden } from "@/src/features/garden/gardenRules";
import { water } from "@/src/features/garden/gardenRules";

const garden = (pouch: string[]): Garden => ({
  lastWateredOn: "2026-12-10",
  plants: [{ id: "a", species: "olive", plantedOn: "2026-12-01", growthDays: 70 }],
  pouch,
});

const gift = (over: Partial<SeedGift> = {}): SeedGift => ({
  id: "g",
  fromUid: "alice",
  fromName: "Alice",
  toUid: "bob",
  species: "fig",
  status: "pending",
  createdAt: 1,
  ...over,
});

describe("taking a seed out to give", () => {
  it("removes that seed only and leaves the plants alone", () => {
    const before = garden(["fig", "wheat", "fig"]);
    expect(takeSeed(before, 2, "fig")).toEqual({ ...before, pouch: ["fig", "wheat"] });
    expect(before.pouch).toHaveLength(3);
  });

  it("refuses when the pouch has changed", () => {
    expect(takeSeed(garden(["fig"]), 0, "wheat")).toBeNull();
    expect(takeSeed(garden(["fig"]), 1, "fig")).toBeNull();
    expect(takeSeed(null, 0, "fig")).toBeNull();
  });
});

describe("a seed arriving", () => {
  it("goes into the pouch", () => {
    expect(addSeed(garden(["wheat"]), "fig")?.pouch).toEqual(["wheat", "fig"]);
  });

  it("waits while the pouch is full", () => {
    expect(addSeed(garden(Array(5).fill("wheat")), "fig")).toBeNull();
  });

  it("starts a garden for someone who has none, still plantable by watering", () => {
    const started = addSeed(null, "fig")!;
    expect(started).toEqual({ lastWateredOn: "", plants: [], pouch: ["fig"] });
    const watered = water(started, "2026-12-11", () => 0)!;
    expect(watered.plants).toHaveLength(1);
    expect(watered.pouch).toEqual(["fig"]);
  });
});

describe("which gifts wait and which return", () => {
  const connected = new Set(["bob", "alice"]);

  it("shows the receiver pending gifts from Brethren, oldest first", () => {
    const gifts = [
      gift({ id: "new", createdAt: 3 }),
      gift({ id: "old", createdAt: 2 }),
      gift({ id: "declined", status: "declined" }),
      gift({ id: "stranger", fromUid: "carol" }),
      gift({ id: "mine", fromUid: "bob", toUid: "alice" }),
    ];
    expect(waitingFor(gifts, "bob", connected).map((g) => g.id)).toEqual(["old", "new"]);
  });

  it("returns declined seeds and seeds to people no longer connected", () => {
    expect(shouldReturn(gift(), "alice", connected)).toBe(false);
    expect(shouldReturn(gift({ status: "declined" }), "alice", connected)).toBe(true);
    expect(shouldReturn(gift(), "alice", new Set())).toBe(true);
    // never someone else's
    expect(shouldReturn(gift({ status: "declined" }), "bob", connected)).toBe(false);
  });
});

describe("reading a saved gift", () => {
  const raw = { fromUid: "a", fromName: "A", toUid: "b", species: "fig", status: "pending", createdAt: 5 };

  it("reads a good record", () => {
    expect(parseGift("x", raw)).toEqual({ id: "x", ...raw });
  });

  it("ignores records that are not gifts", () => {
    expect(parseGift("x", undefined)).toBeNull();
    expect(parseGift("x", { ...raw, species: "" })).toBeNull();
    expect(parseGift("x", { ...raw, species: 4 })).toBeNull();
    expect(parseGift("x", { ...raw, toUid: undefined })).toBeNull();
    expect(parseGift("x", { ...raw, status: "other" })).toBeNull();
  });
});
