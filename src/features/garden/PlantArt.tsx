import { useEffect, useState, type ReactNode } from "react";
import { View } from "react-native";
import Svg, { Circle, Ellipse, G, Line, Path, Polygon } from "react-native-svg";
import { SPECIES, type Bloom, type Species } from "./gardenConstants";
import type { Health } from "./gardenRules";
import { hasPlantArt, loadPlantArt, plantArt, type PlantArtData } from "./plantArtData";
import { TracedPlant } from "./TracedPlant";

// Draws one plant from its species, stage (0-7, see STAGE_NAMES) and health, in
// a 200 × 200 box with the soil at the bottom.
//   stage 0     a seed on the soil
//   stages 1-3  a young plant, shaped by the species' `sprout`
//   stages 4-7  the grown plant, shaped by the species' `form`: a tree
//               (blossom at stage 6, fruit at 7) or a flowering stem
//               (bud at 4, one bloom at 5, more at 6 and 7)
// Health changes the colour and how far the plant leans and droops.

const SOIL = "#6b4f3a";
const SOIL_LIGHT = "#84644a";
const TRUNK = "#7a5a3c";
const DEAD = "#8a7a68";
const DEAD_DARK = "#6f6152";
const BASE_Y = 178;

/** Height of the stem or trunk at each stage. */
const TREE_HEIGHT = [0, 40, 60, 82, 84, 98, 110, 110];
const FLOWER_HEIGHT = [0, 40, 60, 82, 92, 106, 116, 120];
/** Thickness of the stem or trunk at each stage. */
const TREE_WIDTH = [0, 4, 5, 6, 8, 11, 15, 15];
const FLOWER_WIDTH = [0, 4, 4.5, 5, 5, 5.5, 6, 6];
/** Canopy radius (trees) and flower-head radius (flowers) at each stage. */
const CANOPY = [0, 0, 0, 0, 26, 37, 46, 46];
const BLOOM = [0, 0, 0, 0, 9, 16, 20, 22];
/** Radius of a young conifer at stages 1-3. */
const NEEDLE = [0, 16, 22, 28];

/** How far the top leans over (px, and degrees for rigid shapes). */
const LEAN: Record<Health, number> = { healthy: 0, thirsty: 8, wilting: 16, dead: 20 };
const LEAN_DEG: Record<Health, number> = { healthy: 0, thirsty: 5, wilting: 12, dead: 18 };
/** How far leaves and flower heads hang, in degrees. */
const HANG: Record<Health, number> = { healthy: 0, thirsty: 22, wilting: 42, dead: 58 };

/** Where blossom and fruit sit in a canopy, in units of its half-size. */
const SPOTS: [number, number][] = [
  [-0.6, 0.1],
  [0.55, -0.1],
  [0, -0.7],
  [-0.25, -0.3],
  [0.3, 0.45],
  [-0.1, 0.6],
  [0.7, 0.5],
  [-0.72, -0.45],
];

/** Blends two "#rrggbb" colours; t = 0 gives a, t = 1 gives b. */
function mix(a: string, b: string, t: number): string {
  const part = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  const blend = (i: number) =>
    Math.round(part(a, i) + (part(b, i) - part(a, i)) * t)
      .toString(16)
      .padStart(2, "0");
  return `#${blend(0)}${blend(1)}${blend(2)}`;
}

/** A living colour as it looks at this health. */
function tint(colour: string, health: Health): string {
  if (health === "thirsty") return mix(colour, "#c9b458", 0.5);
  if (health === "wilting") return mix(colour, "#a8842c", 0.75);
  if (health === "dead") return DEAD;
  return colour;
}

/** Three stacked triangles: a conifer whose lowest edge is at `baseY`. */
function cone(cx: number, baseY: number, r: number, fill: string): ReactNode {
  return [0, 1, 2].map((i) => {
    const y = baseY - i * r * 0.55;
    const half = r * (1 - i * 0.24);
    return (
      <Polygon
        key={i}
        points={`${cx - half},${y} ${cx + half},${y} ${cx},${y - r * 0.9}`}
        fill={fill}
      />
    );
  });
}

/** A flower head of radius `r` attached at (x, y). */
function bloomHead(
  type: Bloom,
  x: number,
  y: number,
  r: number,
  petal: string,
  centre: string,
): ReactNode {
  if (type === "daisy") {
    return (
      <G>
        {Array.from({ length: 12 }, (_, k) => (
          <Ellipse
            key={k}
            cx={x}
            cy={y - r * 0.62}
            rx={r * 0.2}
            ry={r * 0.42}
            fill={petal}
            transform={`rotate(${k * 30} ${x} ${y})`}
          />
        ))}
        <Circle cx={x} cy={y} r={r * 0.4} fill={centre} />
      </G>
    );
  }
  if (type === "cup") {
    return (
      <G>
        {Array.from({ length: 5 }, (_, k) => (
          <Circle
            key={k}
            cx={x}
            cy={y - r * 0.5}
            r={r * 0.5}
            fill={petal}
            transform={`rotate(${k * 72} ${x} ${y})`}
          />
        ))}
        <Circle cx={x} cy={y} r={r * 0.48} fill={centre} />
        <Circle cx={x} cy={y} r={r * 0.22} fill={petal} />
      </G>
    );
  }
  if (type === "trumpet") {
    return (
      <G>
        {Array.from({ length: 6 }, (_, k) => (
          <Ellipse
            key={k}
            cx={x}
            cy={y - r * 0.52}
            rx={r * 0.24}
            ry={r * 0.56}
            fill={petal}
            stroke={mix(petal, "#000000", 0.2)}
            strokeWidth={0.8}
            transform={`rotate(${k * 60} ${x} ${y})`}
          />
        ))}
        <Circle cx={x} cy={y} r={r * 0.2} fill={centre} />
      </G>
    );
  }
  // "spike" (a column of small flowers) and "ear" (a head of grain) both
  // rise from the attachment point
  const rows = 7;
  const length = r * 2.2;
  return (
    <G>
      {Array.from({ length: rows }, (_, i) => {
        const cy = y - (i + 0.5) * (length / rows);
        const size = r * (0.27 - i * 0.015);
        if (type === "spike") {
          return (
            <G key={i}>
              <Circle cx={x - size * 0.8} cy={cy} r={size} fill={petal} />
              <Circle cx={x + size * 0.8} cy={cy} r={size} fill={petal} />
            </G>
          );
        }
        return (
          <G key={i}>
            <Ellipse
              cx={x - size * 0.7}
              cy={cy}
              rx={size * 0.65}
              ry={size * 1.25}
              fill={petal}
              transform={`rotate(-22 ${x} ${cy})`}
            />
            <Ellipse
              cx={x + size * 0.7}
              cy={cy}
              rx={size * 0.65}
              ry={size * 1.25}
              fill={petal}
              transform={`rotate(22 ${x} ${cy})`}
            />
          </G>
        );
      })}
    </G>
  );
}

type PlantArtProps = {
  /** A species id from SPECIES; unknown ids draw as the first species. */
  species: string;
  stage: number;
  health: Health;
  size?: number;
};

/**
 * A species' traced artwork, downloading it the first time it is needed.
 * undefined while it loads; null when the species has none or it could not
 * be downloaded (offline before it was ever shown).
 */
function usePlantArt(species: string): PlantArtData | null | undefined {
  const [, redraw] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  const art = plantArt(species);
  useEffect(() => {
    if (art || !hasPlantArt(species)) return;
    let live = true;
    void loadPlantArt(species).then((got) => {
      if (!live) return;
      if (got) redraw((n) => n + 1);
      else setFailed(species);
    });
    return () => {
      live = false;
    };
  }, [species, art]);
  if (art) return art;
  return hasPlantArt(species) && failed !== species ? undefined : null;
}

/** One plant. Species with traced artwork sway; the rest use the drawn fallback. */
export function PlantArt(props: PlantArtProps) {
  const art = usePlantArt(props.species);
  if (art) return <TracedPlant art={art} {...props} />;
  // Keep the space while the artwork downloads, so nothing jumps when it arrives
  if (art === undefined) {
    const size = props.size ?? 160;
    return <View style={{ width: size, height: size }} />;
  }
  return <DrawnPlant {...props} />;
}

function DrawnPlant({ species, stage, health, size = 160 }: PlantArtProps) {
  const sp: Species = SPECIES.find((s) => s.id === species) ?? SPECIES[0];
  const st = Math.max(0, Math.min(7, Math.round(stage)));
  const dead = health === "dead";
  const leaf = tint(sp.leaf, health);
  const accent = tint(sp.accent, health);
  const isFlower = sp.form === "flower";
  const grown = st >= 4;
  const h = (isFlower ? FLOWER_HEIGHT : TREE_HEIGHT)[st];
  const width = (isFlower ? FLOWER_WIDTH : TREE_WIDTH)[st];
  const lean = LEAN[health] * Math.min(1, st / 3);
  const leanDeg = LEAN_DEG[health];
  // Leaves are raised 25° when healthy and sink as the plant dries out
  const lift = 25 - HANG[health];
  /** A point a fraction `t` of the way up the stem. */
  const at = (t: number) => ({ x: 100 + lean * t * t, y: BASE_Y - h * t });
  const top = at(1);
  const stemPath = `M100 ${BASE_Y} Q100 ${BASE_Y - h / 2} ${top.x} ${top.y}`;

  /** A pair of leaves on the stem at `t`, scaled by `k`. */
  const leafPair = (t: number, k: number, key: string) => {
    const { x, y } = at(t);
    const [rx, ry] = sp.leafSize;
    return (
      <G key={key}>
        <Ellipse
          cx={x - rx * k}
          cy={y}
          rx={rx * k}
          ry={ry * k}
          fill={leaf}
          transform={`rotate(${lift} ${x} ${y})`}
        />
        <Ellipse
          cx={x + rx * k}
          cy={y}
          rx={rx * k}
          ry={ry * k}
          fill={leaf}
          transform={`rotate(${-lift} ${x} ${y})`}
        />
      </G>
    );
  };

  /** Blades fanning out from the base, each `length` long. */
  const blades = (angles: number[], length: number, bladeWidth: number) =>
    angles.map((angle) => {
      const a = angle + Math.sign(angle) * HANG[health] * 0.6 + leanDeg;
      return (
        <Ellipse
          key={angle}
          cx={100}
          cy={BASE_Y - length / 2}
          rx={bladeWidth}
          ry={length / 2}
          fill={leaf}
          transform={`rotate(${a} 100 ${BASE_Y})`}
        />
      );
    });

  // ── Young plant (stages 1-3) ──
  let young: ReactNode = null;
  if (st >= 1 && !grown) {
    if (sp.sprout === "needle") {
      const r = NEEDLE[st];
      const baseY = BASE_Y - h * 0.3;
      young = (
        <G transform={`rotate(${leanDeg} 100 ${BASE_Y})`}>
          <Line
            x1={100}
            y1={BASE_Y}
            x2={100}
            y2={baseY - r}
            stroke={dead ? DEAD : TRUNK}
            strokeWidth={width}
            strokeLinecap="round"
          />
          {cone(100, baseY, r, leaf)}
        </G>
      );
    } else if (sp.sprout === "fan") {
      const spread = [[-28, 0, 28], [-36, -12, 12, 36], [-42, -21, 0, 21, 42]][st - 1];
      young = <G>{blades(spread, h, 3 + st)}</G>;
    } else {
      const { x, y } = top;
      young = (
        <G>
          <Path
            d={stemPath}
            stroke={leaf}
            strokeWidth={width}
            strokeLinecap="round"
            fill="none"
          />
          {Array.from({ length: st }, (_, i) =>
            leafPair((i + 1) / (st + 0.5), 1, `leaf${i}`),
          )}
          {/* The newest leaf, at the tip */}
          <Ellipse
            cx={x}
            cy={y - sp.leafSize[0] * 0.5}
            rx={sp.leafSize[1] * 0.8}
            ry={sp.leafSize[0] * 0.6}
            fill={leaf}
            transform={`rotate(${HANG[health] * 0.8} ${x} ${y})`}
          />
        </G>
      );
    }
  }

  // ── Grown tree (stages 4-7) ──
  let tree: ReactNode = null;
  if (grown && !isFlower) {
    const r = CANOPY[st];
    const { x, y } = top;
    const trunk = (
      <Path
        d={stemPath}
        stroke={dead ? DEAD : TRUNK}
        strokeWidth={width}
        strokeLinecap="round"
        fill="none"
      />
    );
    if (dead) {
      const branch = { stroke: DEAD, strokeWidth: width / 2.5, strokeLinecap: "round" as const };
      tree = (
        <G>
          {trunk}
          {sp.form === "cone" ? (
            <G {...branch}>
              <Line x1={x} y1={y} x2={x + 3} y2={y - r * 1.1} />
              <Line x1={x} y1={y - r * 0.1} x2={x - r * 0.5} y2={y - r * 0.25} />
              <Line x1={x + 1} y1={y - r * 0.4} x2={x + r * 0.45} y2={y - r * 0.55} />
              <Line x1={x + 2} y1={y - r * 0.7} x2={x - r * 0.3} y2={y - r * 0.85} />
            </G>
          ) : sp.form === "fronds" ? (
            <G {...branch} fill="none">
              <Path d={`M${x} ${y} Q${x - r * 0.7} ${y - r * 0.3} ${x - r * 0.8} ${y + r * 0.5}`} />
              <Path d={`M${x} ${y} Q${x + r * 0.7} ${y - r * 0.3} ${x + r * 0.8} ${y + r * 0.5}`} />
              <Path d={`M${x} ${y} Q${x + r * 0.2} ${y - r * 0.5} ${x + r * 0.5} ${y + r * 0.1}`} />
            </G>
          ) : (
            <G {...branch}>
              <Line x1={x} y1={y} x2={x - r * 0.7} y2={y - r * 0.6} />
              <Line x1={x} y1={y} x2={x + r * 0.8} y2={y - r * 0.4} />
              <Line x1={x} y1={y} x2={x + r * 0.1} y2={y - r * 0.9} />
              <Line x1={x - r * 0.35} y1={y - r * 0.3} x2={x - r * 0.3} y2={y - r * 0.8} />
            </G>
          )}
        </G>
      );
    } else {
      // Centre and half-size of the area blossom and fruit are spread over
      let cx = x;
      let cy = y - r * 0.45;
      let rw = r * (sp.spread ?? 1) * 0.8;
      let rh = r * 0.75;
      let canopy: ReactNode;
      if (sp.form === "cone") {
        cy = y - r * 0.3;
        rw = r * 0.5;
        rh = r * 0.6;
        canopy = cone(x, y + r * 0.6, r, leaf);
      } else if (sp.form === "fronds") {
        cy = y + r * 0.12;
        rw = r * 0.26;
        rh = r * 0.14;
        canopy = [-75, -45, -15, 15, 45, 75].map((angle) => (
          <Ellipse
            key={angle}
            cx={x}
            cy={y - r * 0.7}
            rx={r * 0.2}
            ry={r * 0.75}
            fill={leaf}
            transform={`rotate(${angle + Math.sign(angle) * HANG[health] * 0.6} ${x} ${y})`}
          />
        ));
      } else {
        const s = sp.spread ?? 1;
        canopy = (
          <G>
            <Ellipse cx={x - r * 0.6 * s} cy={y - r * 0.1} rx={r * 0.6 * s} ry={r * 0.6} fill={leaf} />
            <Ellipse cx={x + r * 0.6 * s} cy={y - r * 0.1} rx={r * 0.6 * s} ry={r * 0.6} fill={leaf} />
            <Ellipse cx={x} cy={cy} rx={r * s} ry={r} fill={leaf} />
            {/* A lighter patch, so the canopy is not one flat shape */}
            <Ellipse
              cx={x - r * 0.3 * s}
              cy={cy - r * 0.3}
              rx={r * 0.45 * s}
              ry={r * 0.38}
              fill={mix(leaf, "#ffffff", 0.16)}
            />
          </G>
        );
      }
      const dots =
        st === 7
          ? { colour: accent, r: 5.5, count: 6 }
          : st === 6 && sp.blossom
            ? { colour: tint(sp.blossom, health), r: 3.4, count: 8 }
            : null;
      tree = (
        <G>
          {trunk}
          {canopy}
          {dots &&
            SPOTS.slice(0, dots.count).map(([dx, dy], i) => (
              <Circle
                key={i}
                cx={cx + dx * rw}
                cy={cy + dy * rh}
                r={dots.r}
                fill={dots.colour}
              />
            ))}
        </G>
      );
    }
  }

  // ── Grown flower (stages 4-7) ──
  let flower: ReactNode = null;
  if (grown && isFlower) {
    const r = BLOOM[st];
    const { x, y } = top;
    const type = sp.bloom ?? "daisy";
    const centre = dead ? DEAD_DARK : tint(sp.centre ?? sp.accent, health);
    const stem = (
      <Path
        d={stemPath}
        stroke={leaf}
        strokeWidth={width}
        strokeLinecap="round"
        fill="none"
      />
    );
    /** A flower head, or a bud at stage 4, nodding as the plant dries. */
    const head = (hx: number, hy: number, hr: number, key: string) => (
      <G key={key} transform={`rotate(${HANG[health] * 0.8} ${hx} ${hy})`}>
        {st === 4 && type !== "spike" && type !== "ear" ? (
          <G>
            <Ellipse cx={hx} cy={hy - 8} rx={6} ry={10} fill={leaf} />
            <Ellipse cx={hx} cy={hy - 13} rx={4} ry={6} fill={accent} />
          </G>
        ) : (
          bloomHead(type, hx, hy, hr, accent, centre)
        )}
      </G>
    );
    // Side stalks: one at stage 6, two at stage 7
    const sides = st === 7 ? [-1, 1] : st === 6 ? [1] : [];
    flower = (
      <G>
        {sp.sprout === "fan" ? (
          blades([-40, -15, 15, 40], h * 0.45, 5)
        ) : (
          <G>
            {leafPair(0.28, 1.1, "low")}
            {leafPair(0.52, 0.9, "high")}
          </G>
        )}
        {stem}
        {dead ? (
          <Circle cx={x + 5} cy={y + 8} r={7} fill={DEAD_DARK} />
        ) : (
          <G>
            {sides.map((side) => {
              const from = at(0.6);
              const tx = from.x + side * 28;
              const ty = from.y - 24;
              return (
                <G key={side}>
                  <Line
                    x1={from.x}
                    y1={from.y}
                    x2={tx}
                    y2={ty}
                    stroke={leaf}
                    strokeWidth={3}
                    strokeLinecap="round"
                  />
                  {head(tx, ty, r * 0.6, "side")}
                </G>
              );
            })}
            {head(x, y, r, "main")}
          </G>
        )}
      </G>
    );
  }

  return (
    <Svg width={size} height={size} viewBox="0 0 200 200">
      {/* Soil */}
      <Ellipse cx={100} cy={BASE_Y + 4} rx={62} ry={11} fill={SOIL} />

      {/* Seed: half-buried in a small mound, with a highlight */}
      {st === 0 && (
        <G>
          <Ellipse cx={100} cy={BASE_Y - 2} rx={22} ry={7} fill={SOIL_LIGHT} />
          <Ellipse
            cx={100}
            cy={BASE_Y - 9}
            rx={11}
            ry={8}
            fill={dead ? DEAD : sp.seed}
            transform={`rotate(-20 100 ${BASE_Y - 9})`}
          />
          {!dead && (
            <Ellipse
              cx={96}
              cy={BASE_Y - 12}
              rx={4}
              ry={2.2}
              fill={mix(sp.seed, "#ffffff", 0.45)}
              transform={`rotate(-20 96 ${BASE_Y - 12})`}
            />
          )}
        </G>
      )}

      {young}
      {tree}
      {flower}
    </Svg>
  );
}
