import type { Shape } from "./plantArtData";

// Reshapes a plant's foliage when it needs water. The shapes are polygons
// written as "Mx yLx y...Z", one or more per path.

type Point = [x: number, y: number];

function polygons(d: string): Point[][] {
  return d
    .split("M")
    .filter(Boolean)
    .map((part) =>
      part
        .replace("Z", "")
        .split("L")
        .map((pair) => pair.trim().split(" ").map(Number) as Point),
    );
}

function pathOf(polys: Point[][]): string {
  return polys.map((p) => "M" + p.map(([x, y]) => `${x} ${y}`).join("L") + "Z").join("");
}

/**
 * Makes foliage hang: the further a point is out to the side of `crown`, the
 * further it sinks, and the whole crown settles a little lower. `amount` is 0
 * for no change and about 0.5 for a badly wilted plant. Nothing sinks below `floorY`.
 */
export function droopShapes(
  shapes: Shape[],
  crown: number[],
  floorY: number,
  amount: number,
): Shape[] {
  if (amount <= 0 || shapes.length === 0) return shapes;
  const [cx, cy] = crown;
  const all = shapes.map(([fill, d]) => [fill, polygons(d)] as const);
  let reach = 1;
  for (const [, polys] of all)
    for (const poly of polys) for (const [x] of poly) reach = Math.max(reach, Math.abs(x - cx));
  const bend = ([x, y]: Point): Point => {
    const side = (x - cx) / reach;
    const sunk = y + amount * reach * side * side + amount * 0.18 * Math.max(0, cy - y);
    const limit = Math.max(y, floorY);
    return [
      Math.round(cx + (x - cx) * (1 - 0.15 * amount * Math.abs(side))),
      Math.round(Math.min(sunk, limit)),
    ];
  };
  return all.map(([fill, polys]) => [fill, pathOf(polys.map((p) => p.map(bend)))]);
}

function boxOf(poly: Point[]) {
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const width = Math.max(...xs) - left;
  const height = Math.max(...ys) - top;
  return { area: width * height, centre: [left + width / 2, top + height / 2] as Point };
}

/** Sorts every polygon into the ones a wilting plant keeps and the ones it loses. */
function sortPieces(shapes: Shape[], smallArea: number, dropOf: number, outOf: number) {
  let seen = 0;
  return shapes.map(([fill, d]) => {
    const kept: Point[][] = [];
    const lost: Point[][] = [];
    for (const poly of polygons(d)) {
      const small = boxOf(poly).area < smallArea;
      (small && seen++ % outOf < dropOf ? lost : kept).push(poly);
    }
    return { fill, kept, lost };
  });
}

/**
 * Drops some of the small pieces (single leaves, flowers, fruit) so the plant
 * looks sparser. `dropOf` out of every `outOf` small pieces go; which ones is
 * fixed, so the plant does not flicker between draws. Large pieces stay.
 */
export function thinShapes(
  shapes: Shape[],
  smallArea: number,
  dropOf: number,
  outOf: number,
): Shape[] {
  return sortPieces(shapes, smallArea, dropOf, outOf)
    .filter((s) => s.kept.length > 0)
    .map((s) => [s.fill, pathOf(s.kept)]);
}

export type FallingPiece = { shape: Shape; centre: [x: number, y: number] };

/**
 * Picks up to `count` of the pieces thinShapes drops (same arguments), spread
 * across the plant, to be shown falling. Specks smaller than `minArea` are
 * skipped because they would not be seen.
 */
export function fallingPieces(
  shapes: Shape[],
  smallArea: number,
  dropOf: number,
  outOf: number,
  minArea: number,
  count: number,
): FallingPiece[] {
  const lost: FallingPiece[] = [];
  for (const s of sortPieces(shapes, smallArea, dropOf, outOf))
    for (const poly of s.lost) {
      const { area, centre } = boxOf(poly);
      if (area >= minArea) lost.push({ shape: [s.fill, pathOf([poly])], centre });
    }
  if (lost.length <= count) return lost;
  const step = lost.length / count;
  return Array.from({ length: count }, (_, i) => lost[Math.floor(i * step + step / 2)]);
}
