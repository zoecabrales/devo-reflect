import { memo, useEffect, useMemo } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  type SharedValue,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import type { Health } from "./gardenRules";
import type { PlantArtData, Shape } from "./plantArtData";
import { foliageColour, woodColour } from "./plantColours";
import { droopShapes, type FallingPiece, fallingPieces, thinShapes } from "./plantWilt";

// Draws a traced plant in three layers so it can move like a plant:
// the soil stays put, the whole plant rocks a little around the point where
// it meets the soil, and the foliage rocks more around the top of the trunk.
// A plant that needs water leans over, its foliage hangs and it sways less.
// A wilting plant has also lost some leaves and flowers, and a few of them keep
// drifting down to the soil. A dead plant is its
// own bare trunk, branches or stem, with nothing on them.

const SWAY_MS = 5200;
/** How much of the full sway is left at each health. */
const LIVELINESS: Record<Health, number> = { healthy: 1, thirsty: 0.6, wilting: 0.3, dead: 0 };
/** How far the whole plant leans, in degrees. */
const LEAN: Record<Health, number> = { healthy: 0, thirsty: 2, wilting: 6, dead: 10 };
/** How much further the foliage hangs over, in degrees. */
const DROOP: Record<Health, number> = { healthy: 0, thirsty: 3, wilting: 8, dead: 12 };
/** How far the foliage hangs (see droopShapes). */
const HANG: Record<Health, number> = { healthy: 0, thirsty: 0.28, wilting: 0.5, dead: 0 };
/** Pieces smaller than this (in art units squared) can fall off a wilting plant. */
const SMALL_PIECE = 3200;
/** Which small pieces a wilting plant loses: this many out of every so many. */
const LOSE = 2;
const LOSE_OUT_OF = 5;
/** How many lost pieces are shown falling, and the smallest worth showing. */
const FALLERS = 4;
const FALLER_MIN = 150;
/** One round of falling. Each piece falls for part of it and is hidden for the rest. */
const FALL_MS = 9000;
const FALL_SHARE = 0.45;
const PLANT_SWING = 0.7;
const CROWN_SWING = 1.9;

const Layer = memo(function Layer({
  shapes,
  box,
  colour,
}: {
  shapes: Shape[];
  box: number;
  colour: (fill: string) => string;
}) {
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox={`0 0 ${box} ${box}`}>
      {shapes.map(([fill, d], i) => {
        const c = colour(fill);
        // The thin stroke closes the hairline gaps between neighbouring shapes.
        return <Path key={i} d={d} fill={c} stroke={c} strokeWidth={0.8} />;
      })}
    </Svg>
  );
});

/** One leaf, flower or fruit dropping from where it grew down to the soil. */
function Faller({
  piece,
  fall,
  offset,
  floorY,
  box,
  k,
}: {
  piece: FallingPiece;
  fall: SharedValue<number>;
  offset: number;
  floorY: number;
  box: number;
  k: number;
}) {
  const [cx, cy] = piece.centre;
  const drop = Math.max(0, floorY - cy) * k;
  const side = offset % 0.5 < 0.25 ? 1 : -1;
  const style = useAnimatedStyle(() => {
    const t = ((fall.value + offset) % 1) / FALL_SHARE;
    if (t >= 1) return { opacity: 0 };
    return {
      // Appears on the branch, falls faster as it goes, fades as it lands.
      opacity: Math.min(1, t * 10, (1 - t) * 5),
      transform: [
        { translateX: side * (t * 14 + Math.sin(t * 3 * Math.PI) * 9) * k },
        { translateY: drop * t * (0.4 + 0.6 * t) },
        { rotate: `${side * t * 200}deg` },
      ],
    };
  });
  const shapes = useMemo(() => [piece.shape], [piece]);
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, { transformOrigin: `${cx * k}px ${cy * k}px` }, style]}
    >
      <Layer shapes={shapes} box={box} colour={FOLIAGE.wilting} />
    </Animated.View>
  );
}

const asIs = (fill: string) => fill;
const FOLIAGE: Record<Health, (fill: string) => string> = {
  healthy: asIs,
  thirsty: (f) => foliageColour(f, "thirsty"),
  wilting: (f) => foliageColour(f, "wilting"),
  dead: (f) => foliageColour(f, "dead"),
};
const WOOD: Record<Health, (fill: string) => string> = {
  healthy: asIs,
  thirsty: asIs,
  wilting: asIs,
  dead: (f) => woodColour(f, "dead"),
};

export function TracedPlant({
  art,
  stage,
  health,
  size = 160,
}: {
  art: PlantArtData;
  stage: number;
  health: Health;
  size?: number;
}) {
  const index = Math.max(0, Math.min(art.stages.length - 1, Math.round(stage)));
  const st = art.stages[index];
  // A dead seed is still a seed; anything that had sprouted is left bare.
  const bare = health === "dead" ? st.bare : undefined;
  const [foliage, fallers] = useMemo((): [Shape[], FallingPiece[]] => {
    const hung = droopShapes(st.sway, st.crown, st.base[1] - 6, HANG[health]);
    if (health !== "wilting") return [hung, []];
    return [
      thinShapes(hung, SMALL_PIECE, LOSE, LOSE_OUT_OF),
      fallingPieces(hung, SMALL_PIECE, LOSE, LOSE_OUT_OF, FALLER_MIN, FALLERS),
    ];
  }, [st, health]);
  const k = size / art.size;
  const reduced = useReducedMotion();
  const lively = reduced ? 0 : LIVELINESS[health];
  const lean = LEAN[health];
  const droop = DROOP[health];
  const turn = useSharedValue(0);
  const fall = useSharedValue(0);
  const falling = !reduced && fallers.length > 0;

  useEffect(() => {
    if (!falling) return;
    fall.value = 0;
    fall.value = withRepeat(withTiming(1, { duration: FALL_MS, easing: Easing.linear }), -1);
    return () => cancelAnimation(fall);
  }, [falling, fall]);

  useEffect(() => {
    if (lively === 0) {
      turn.value = 0;
      return;
    }
    turn.value = withRepeat(withTiming(1, { duration: SWAY_MS, easing: Easing.linear }), -1);
    return () => cancelAnimation(turn);
  }, [lively, turn]);

  const plantStyle = useAnimatedStyle(() => {
    const a = turn.value * 2 * Math.PI;
    const swing = Math.sin(a) * PLANT_SWING * lively;
    return { transform: [{ rotate: `${lean + swing}deg` }, { scale: st.scale }] };
  });
  const crownStyle = useAnimatedStyle(() => {
    const a = turn.value * 2 * Math.PI;
    // A second, faster wave keeps the motion from looking mechanical.
    const swing = (Math.sin(a + 0.9) + 0.3 * Math.sin(2 * a + 2)) * CROWN_SWING * lively;
    return { transform: [{ rotate: `${droop + swing}deg` }] };
  });

  if (bare) {
    return (
      <View style={{ width: size, height: size }}>
        <Layer shapes={st.soil} box={art.size} colour={asIs} />
        <View
          style={[
            StyleSheet.absoluteFill,
            {
              transformOrigin: `${bare.base[0] * k}px ${bare.base[1] * k}px`,
              transform: [{ rotate: `${lean}deg` }, { scale: bare.scale }],
            },
          ]}
        >
          <Layer shapes={bare.shapes} box={art.size} colour={WOOD.dead} />
        </View>
      </View>
    );
  }

  return (
    <View style={{ width: size, height: size }}>
      <Layer shapes={st.soil} box={art.size} colour={asIs} />
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { transformOrigin: `${st.base[0] * k}px ${st.base[1] * k}px` },
          plantStyle,
        ]}
      >
        <Layer shapes={st.still} box={art.size} colour={WOOD[health]} />
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { transformOrigin: `${st.crown[0] * k}px ${st.crown[1] * k}px` },
            crownStyle,
          ]}
        >
          <Layer shapes={foliage} box={art.size} colour={FOLIAGE[health]} />
        </Animated.View>
        {falling &&
          fallers.map((piece, i) => (
            <Faller
              key={i}
              piece={piece}
              fall={fall}
              offset={i / fallers.length}
              floorY={st.base[1] - 4}
              box={art.size}
              k={k}
            />
          ))}
      </Animated.View>
    </View>
  );
}
