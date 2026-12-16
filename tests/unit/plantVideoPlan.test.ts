import { videoMomentAt, videoPlan } from "@/src/features/garden/plantVideoPlan";

describe("videoPlan", () => {
  it("gives a full-grown plant four seconds of growing", () => {
    const plan = videoPlan("olive", 200);
    expect(plan.stage).toBe(7);
    expect(plan.todayAt - plan.growAt).toBeCloseTo(4);
    expect(plan.total).toBeCloseTo(9.4);
  });

  it("does not rush or drag a young plant", () => {
    expect(videoPlan("olive", 4).perStage).toBe(1.2); // one stage: not stretched to 4 s
    expect(videoPlan("olive", 200).perStage).toBeGreaterThanOrEqual(0.55);
  });

  it("skips the growing for a seed", () => {
    const plan = videoPlan("olive", 2);
    expect(plan.stage).toBe(0);
    expect(plan.todayAt).toBe(plan.growAt);
  });
});

describe("videoPlan for a flower", () => {
  it("uses the flower's own stages", () => {
    expect(videoPlan("rose", 90).stage).toBe(7);
    const plan = videoPlan("rose", 90);
    expect(videoMomentAt(plan, plan.growAt + plan.perStage * 4 + 0.001).day).toBe(30);
  });
});

describe("videoMomentAt", () => {
  const plan = videoPlan("olive", 200);

  it("starts on the seed at day 1", () => {
    expect(videoMomentAt(plan, 0)).toEqual({
      stage: 0, from: null, old: 0, pop: 1, within: 1, day: 1, name: 0, invite: 0,
    });
  });

  it("grows through every stage in order, the counter never going back", () => {
    let stage = 0;
    let day = 0;
    const seen = new Set<number>();
    for (let t = 0; t < plan.total; t += 1 / 30) {
      const m = videoMomentAt(plan, t);
      expect(m.stage).toBeGreaterThanOrEqual(stage);
      expect(m.stage - stage).toBeLessThanOrEqual(1);
      expect(m.day).toBeGreaterThanOrEqual(day);
      stage = m.stage;
      day = m.day;
      seen.add(m.stage);
    }
    expect([...seen]).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(day).toBe(200);
  });

  it("shows each stage from the day it begins", () => {
    const m = videoMomentAt(plan, plan.growAt + plan.perStage * 4 + 0.001);
    expect(m.stage).toBe(5); // Tree
    expect(m.day).toBe(60);
    expect(m.from).toBe(4);
    expect(m.old).toBe(1);
    expect(m.pop).toBeLessThan(1);
    expect(m.within).toBeCloseTo(0, 1);
  });

  it("grows steadily through a stage and has stopped by today", () => {
    const half = videoMomentAt(plan, plan.growAt + plan.perStage * 2.8);
    expect(half.stage).toBe(3);
    expect(half.within).toBeCloseTo(0.8);
    expect(half.from).toBeNull();
    expect(half.old).toBe(0);
    const fading = videoMomentAt(plan, plan.growAt + plan.perStage * 2.6);
    expect(fading.from).toBe(2);
    expect(fading.old).toBeGreaterThan(0);
    expect(fading.old).toBeLessThan(1);
    expect(videoMomentAt(plan, plan.todayAt).within).toBe(1);
  });

  it("names the plant once it is fully grown, then swaps to the invitation", () => {
    const today = videoMomentAt(plan, plan.todayAt + 1);
    expect(today).toMatchObject({ stage: 7, from: null, day: 200, name: 1, invite: 0 });
    const end = videoMomentAt(plan, plan.total);
    expect(end).toMatchObject({ stage: 7, day: 200, name: 0, invite: 1 });
  });

  it("holds a seed still and counts its real days", () => {
    const seed = videoPlan("olive", 2);
    expect(videoMomentAt(seed, 0.5)).toMatchObject({ stage: 0, from: null, old: 0, pop: 1, day: 2 });
    expect(videoMomentAt(videoPlan("olive", 0), 0.5).day).toBe(0);
  });
});
