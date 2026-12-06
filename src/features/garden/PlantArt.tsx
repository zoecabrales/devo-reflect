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
