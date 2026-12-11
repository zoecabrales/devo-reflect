import { useAppTheme } from "@/src/contexts/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SPECIES } from "./gardenConstants";
import { stageFor, stageNameFor, statusLine } from "./gardenRules";
import { PlantArt } from "./PlantArt";
import { useGarden } from "./useGarden";

/** Home: a small plant with its status; opens the Growth tab. */
export function GardenMini() {
  const { theme } = useAppTheme();
  const router = useRouter();
  const { garden, health, today, loaded, gifts } = useGarden();

  if (!loaded) return null;

  const plant = garden?.plants[0];
  const stage = stageFor(plant?.growthDays ?? 0);
  const title = plant
    ? `${SPECIES.find((s) => s.id === plant.species)?.name ?? "Plant"} · ${stageNameFor(plant.species, plant.growthDays)}`
    : "Your seed is waiting";
  const more = garden && garden.plants.length > 1 ? ` · ${garden.plants.length} plants` : "";
  const status =
    plant && garden
      ? `${statusLine(garden.lastWateredOn, today)}${more}`
      : "Read or journal today to plant it";
  // Seeds sent to you go first, so a narrow screen does not cut them off
  const waiting = gifts.incoming.length;
  const subtitle = waiting
    ? `${waiting} ${waiting === 1 ? "seed" : "seeds"} waiting · ${status}`
    : status;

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
