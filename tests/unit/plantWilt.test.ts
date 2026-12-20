import type { Shape } from "@/src/features/garden/plantArtData";
import { droopShapes, fallingPieces, thinShapes } from "@/src/features/garden/plantWilt";

const leaf = (x: number, y: number, size = 10): Shape => [
  "#4B7657",
  `M${x} ${y}L${x + size} ${y}L${x + size} ${y + size}L${x} ${y + size}Z`,
];
const ys = (s: Shape) => [...s[1].matchAll(/ (-?\d+)/g)].map((m) => Number(m[1]));

describe("droopShapes", () => {
  it("changes nothing at amount 0", () => {
    const shapes = [leaf(0, 0)];
    expect(droopShapes(shapes, [100, 200], 400, 0)).toBe(shapes);
  });
  it("sinks the far side more than the middle", () => {
    const [middle, edge] = droopShapes([leaf(95, 100), leaf(290, 100)], [100, 200], 400, 0.4);
    expect(Math.min(...ys(edge))).toBeGreaterThan(Math.min(...ys(middle)));
    expect(Math.min(...ys(middle))).toBeGreaterThanOrEqual(100);
  });
  it("never pushes foliage below the floor", () => {
    const [edge] = droopShapes([leaf(95, 100), leaf(290, 180)], [100, 200], 195, 0.5);
    expect(Math.max(...ys(edge))).toBeLessThanOrEqual(195);
  });
});

describe("thinShapes", () => {
  const five = [0, 1, 2, 3, 4].map((i) => leaf(i * 20, 0));
  it("drops the asked share of small pieces", () => {
    expect(thinShapes(five, 1000, 2, 5)).toHaveLength(3);
  });
  it("keeps large pieces", () => {
    expect(thinShapes([leaf(0, 0, 200)], 1000, 5, 5)).toHaveLength(1);
  });
  it("drops the same pieces every time", () => {
    expect(thinShapes(five, 1000, 2, 5)).toEqual(thinShapes(five, 1000, 2, 5));
  });
});

describe("fallingPieces", () => {
  const sq = (x: number, y: number, w: number) =>
    `M${x} ${y}L${x + w} ${y}L${x + w} ${y + w}L${x} ${y + w}Z`;
  const shapes: Shape[] = [
    ["#0a0", sq(0, 0, 100) + sq(200, 0, 10) + sq(220, 0, 10) + sq(240, 0, 10)],
    ["#f00", sq(260, 0, 10) + sq(280, 0, 2) + sq(300, 0, 10)],
  ];

  it("returns only pieces that thinShapes drops", () => {
    const falling = fallingPieces(shapes, 500, 1, 2, 0, 10);
    const kept = thinShapes(shapes, 500, 1, 2).map(([, d]) => d).join("");
    expect(falling.length).toBe(3);
    for (const f of falling) expect(kept).not.toContain(f.shape[1]);
  });

  it("skips specks and reports each centre", () => {
    const falling = fallingPieces(shapes, 500, 1, 1, 50, 10);
    expect(falling.map((f) => f.centre)).toEqual([
      [205, 5],
      [225, 5],
      [245, 5],
      [265, 5],
      [305, 5],
    ]);
  });

  it("returns no more than asked for", () => {
    expect(fallingPieces(shapes, 500, 1, 1, 0, 2).length).toBe(2);
  });
});
