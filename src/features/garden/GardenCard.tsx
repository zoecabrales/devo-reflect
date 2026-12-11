import { useAppTheme } from "@/src/contexts/ThemeContext";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SPECIES } from "./gardenConstants";
import { stageFor, stageNameFor, statusLine } from "./gardenRules";
import { PlantArt } from "./PlantArt";
import { PlantShareSheet } from "./PlantShareSheet";
import { useGarden } from "./useGarden";

/**
 * Growth tab: the user's plant with its species, stage, days of growth and
 * a status line. A dead plant offers "Plant a new seed".
 */
export function GardenCard() {
  const { theme } = useAppTheme();
  const { garden, health, today, loaded, replant } = useGarden();
  const [busy, setBusy] = useState(false);
  const [sharing, setSharing] = useState(false);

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
              {stageNameFor(plant.species, plant.growthDays)} · {plant.growthDays}{" "}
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
            <Pressable
              onPress={() => setSharing(true)}
              accessibilityRole="button"
              style={[styles.button, styles.outline, { borderColor: theme.border }]}
            >
              <Text style={[styles.buttonText, { color: theme.text }]}>Share</Text>
            </Pressable>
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
      <PlantShareSheet
        plant={
          sharing && plant && health
            ? { species: plant.species, growthDays: plant.growthDays, health }
            : null
        }
        theme={theme}
        onClose={() => setSharing(false)}
      />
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
  outline: {
    borderWidth: 1,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: "600",
  },
});
