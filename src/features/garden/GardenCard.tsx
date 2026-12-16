import { BRETHREN_ENABLED } from "@/src/constants/features";
import { useAppTheme } from "@/src/contexts/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { GARDEN_SIZE, POUCH_SIZE, SPECIES } from "./gardenConstants";
import {
  isGardenDead,
  mostInNeed,
  type Plant,
  plantHealth,
  stageFor,
  stageNameFor,
  statusLine,
} from "./gardenRules";
import { collectBlockedBy, seedStateOf } from "./gardenSeeds";
import { PlantArt } from "./PlantArt";
import { PlantShareSheet } from "./PlantShareSheet";
import { SeedChoice, SeedGiftList } from "./GiftViews";
import { useGarden } from "./useGarden";

const speciesOf = (id: string | undefined) => SPECIES.find((s) => s.id === id);
const RARITY_LABEL = { common: "Common", uncommon: "Uncommon", rare: "Rare", ultra: "Ultra rare" } as const;
const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

/**
 * Growth tab: the user's garden. The chosen plant is shown large with its
 * species, stage, days of growth, a status line and any seed it has to give.
 * Below it are the five spots of the garden and the seed pouch. A plant that
 * has died can be removed; when all have, "Plant a new seed" clears the
 * garden. With Brethren on, seeds can be given and received.
 */
export function GardenCard() {
  const { theme } = useAppTheme();
  const {
    garden,
    pouch,
    today,
    loaded,
    replant,
    remove,
    collect,
    plant,
    trade,
    gifts,
    send,
    accept,
    decline,
    takeBack,
  } = useGarden();
  const [busy, setBusy] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [confirmTrade, setConfirmTrade] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // The pouch seed tapped, waiting for "Plant" or "Gift"
  const [picked, setPicked] = useState<{ index: number; species: string } | null>(null);

  if (!loaded) return null;

  const plants = garden?.plants ?? [];
  const shown = plants.find((p) => p.id === chosenId) ?? plants[0];
  const healthOf = (p: Plant) => plantHealth(p, garden?.lastWateredOn ?? today, today);
  const stage = shown ? stageFor(shown.species, shown.growthDays) : 0;
  const health = shown ? healthOf(shown) : null;
  const dead = health === "dead";
  const allDead = !!garden && isGardenDead(garden, today);
  const hasRoom = plants.length < GARDEN_SIZE && !allDead;
  // Another plant that is worse off than the one shown
  const needy = garden ? mostInNeed(garden, today) : null;
  const warn =
    needy && shown && needy !== shown && ["thirsty", "wilting"].includes(healthOf(needy))
      ? `${speciesOf(needy.species)?.name ?? "Another plant"}: ${statusLine(needy, garden!.lastWateredOn, today)}`
      : null;

  /** Runs a garden change; `done` is the note to show when it worked. */
  async function run(change: () => Promise<boolean>, done: string) {
    setBusy(true);
    setNote(null);
    try {
      setNote((await change()) ? done : "That is no longer possible. Your garden was refreshed.");
    } catch (error) {
      console.warn("Garden change failed:", error);
      setNote("Could not save. Check your connection and try again.");
    } finally {
      setBusy(false);
      setConfirmTrade(false);
      setPicked(null);
    }
  }

  // The seed the shown plant has to give, and what stands in the way
  const seed = shown && garden && !dead ? seedStateOf(shown) : null;
  const blocked = shown && garden ? collectBlockedBy(garden, shown, today) : null;
  let seedLine: string | null = null;
  if (seed?.ready && blocked === "unhealthy") seedLine = "Water it back to health to collect its seed";
  else if (seed?.ready && blocked === "full") seedLine = "Your pouch is full. Plant or trade seeds to collect more";
  else if (seed && !seed.ready) seedLine = `Next seed in ${days(seed.daysLeft)} of growth`;

  // How many seeds the Collect button will actually put in the pouch
  const taking = seed?.ready === "own" ? Math.min(seed.count, POUCH_SIZE - pouch.length) : 1;

  const outline = [styles.button, styles.outline, { borderColor: theme.border }];

  const pickedSeed = picked && pouch[picked.index] === picked.species ? picked : null;
  const plantFromPouch = (index: number, species: string) =>
    run(
      () => plant(index),
      `${speciesOf(species)?.name ?? "Seed"} planted. It grows with your next watering.`,
    );

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View style={styles.top}>
        <PlantArt
          species={shown?.species ?? SPECIES[0].id}
          stage={stage}
          health={health ?? "healthy"}
        />
        <View style={styles.body}>
          {shown && garden && health ? (
            <>
              <Text style={[styles.title, { color: theme.text }]}>
                {speciesOf(shown.species)?.name ?? "Plant"}
              </Text>
              <Text style={[styles.detail, { color: theme.textSecondary }]}>
                {stageNameFor(shown.species, shown.growthDays)} · {days(shown.growthDays)} of growth
              </Text>
              <Text style={[styles.status, { color: theme.text }]}>
                {statusLine(shown, garden.lastWateredOn, today)}
              </Text>
              {warn && <Text style={[styles.detail, { color: theme.text }]}>{warn}</Text>}
              {seedLine && (
                <Text style={[styles.detail, { color: theme.textSecondary }]}>{seedLine}</Text>
              )}
              <View style={styles.buttons}>
                {dead && !allDead && (
                  <Pressable
                    onPress={() => run(() => remove(shown.id), "Removed. That spot is free again.")}
                    disabled={busy}
                    accessibilityRole="button"
                    style={[styles.button, { backgroundColor: theme.primary }]}
                  >
                    <Text style={[styles.buttonText, { color: theme.primaryText }]}>Remove</Text>
                  </Pressable>
                )}
                {allDead && (
                  <Pressable
                    onPress={() => run(replant, "The garden is cleared. Water today to plant a new seed.")}
                    disabled={busy}
                    accessibilityRole="button"
                    style={[styles.button, { backgroundColor: theme.primary }]}
                  >
                    <Text style={[styles.buttonText, { color: theme.primaryText }]}>
                      Plant a new seed
                    </Text>
                  </Pressable>
                )}
                {seed?.ready && !blocked && (
                  <Pressable
                    onPress={() =>
                      run(
                        () => collect(shown.id),
                        seed.ready === "gift"
                          ? "A surprise seed is in your pouch."
                          : `${taking} ${speciesOf(shown.species)?.name ?? ""} ${taking === 1 ? "seed" : "seeds"} added to your pouch.`,
                      )
                    }
                    disabled={busy}
                    accessibilityRole="button"
                    style={[styles.button, { backgroundColor: theme.primary }]}
                  >
                    <Text style={[styles.buttonText, { color: theme.primaryText }]}>
                      {seed.ready === "gift" ? "Collect surprise seed" : taking === 1 ? "Collect seed" : `Collect ${taking} seeds`}
                    </Text>
                  </Pressable>
                )}
                <Pressable
                  onPress={() => setSharing(true)}
                  accessibilityRole="button"
                  style={outline}
                >
                  <Text style={[styles.buttonText, { color: theme.text }]}>Share</Text>
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <Text style={[styles.title, { color: theme.text }]}>Your seed is waiting</Text>
              <Text style={[styles.detail, { color: theme.textSecondary }]}>
                {pouch.length > 0
                  ? "Read or journal today to plant a new seed, or plant one from your pouch. Water your garden each day and it grows. Left without water, flowers die after 11 days and trees after 21."
                  : "Read or journal today to plant it. Water it each day and it grows. Left without water, a flower dies after 11 days and a tree after 21."}
              </Text>
            </>
          )}
        </View>
      </View>

      <SeedGiftList
        gifts={gifts}
        pouchFull={pouch.length >= POUCH_SIZE}
        busy={busy}
        theme={theme}
        onAccept={(id, species) =>
          run(() => accept(id), `${speciesOf(species)?.name ?? "A"} seed added to your pouch.`)
        }
        onDecline={(id) => run(() => decline(id), "Declined. The seed goes back to them.")}
        onTakeBack={(id, species) =>
          run(() => takeBack(id), `${speciesOf(species)?.name ?? "The"} seed is back in your pouch.`)
        }
      />

      {(plants.length > 0 || pouch.length > 0) && (
        <>
          {/* The five spots */}
          <View style={styles.spots}>
            {Array.from({ length: GARDEN_SIZE }, (_, i) => {
              const p = plants[i];
              if (!p) {
                const open = hasRoom && pouch.length > 0;
                return (
                  <View
                    key={i}
                    style={[styles.spot, styles.spotEmpty, { borderColor: theme.border }]}
                    accessibilityLabel={open ? "Empty spot. Choose a seed from your pouch to plant here." : "Empty spot"}
                  >
                    {open && <Ionicons name="add" size={20} color={theme.textSecondary} />}
                  </View>
                );
              }
              const on = p === shown;
              const ready = healthOf(p) !== "dead" && seedStateOf(p).ready !== null;
              return (
                <Pressable
                  key={p.id}
                  onPress={() => setChosenId(p.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${speciesOf(p.species)?.name ?? "Plant"}, ${stageNameFor(p.species, p.growthDays)}${healthOf(p) === "dead" ? ", has died" : ready ? ", has a seed" : ""}`}
                  style={[
                    styles.spot,
                    { borderColor: on ? theme.primary : theme.border, borderWidth: on ? 2 : 1 },
                  ]}
                >
                  <PlantArt
                    species={p.species}
                    stage={stageFor(p.species, p.growthDays)}
                    health={healthOf(p)}
                    size={52}
                  />
                  {ready && <View style={[styles.dot, { backgroundColor: theme.primary }]} />}
                </Pressable>
              );
            })}
          </View>

          {/* The seed pouch */}
          <View style={styles.pouch}>
            <Text style={[styles.pouchTitle, { color: theme.text }]}>
              Seed pouch · {pouch.length}/{POUCH_SIZE}
            </Text>
            {pouch.length === 0 ? (
              <Text style={[styles.detail, { color: theme.textSecondary }]}>
                Healthy plants give seeds: flowers from 30 days of growth, shrubs from 45, trees from 60, usually two at a time.
              </Text>
            ) : (
              <>
                <View style={styles.seeds}>
                  {pouch.map((id, i) => {
                    const sp = speciesOf(id);
                    return (
                      <Pressable
                        key={`${id}-${i}`}
                        onPress={() =>
                          BRETHREN_ENABLED
                            ? setPicked({ index: i, species: id })
                            : plantFromPouch(i, id)
                        }
                        disabled={busy || (!BRETHREN_ENABLED && !hasRoom)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: pickedSeed?.index === i }}
                        accessibilityLabel={`${sp?.name ?? "Unknown"} seed, ${sp ? RARITY_LABEL[sp.rarity] : ""}${BRETHREN_ENABLED ? ". Plant or gift it." : hasRoom ? ". Plant it." : ""}`}
                        style={[
                          styles.seed,
                          { borderColor: pickedSeed?.index === i ? theme.primary : theme.border },
                          !BRETHREN_ENABLED && !hasRoom && styles.dim,
                        ]}
                      >
                        <View style={[styles.seedDot, { backgroundColor: sp?.seed ?? "#b9a27a" }]} />
                        <View>
                          <Text style={[styles.seedName, { color: theme.text }]}>
                            {sp?.name ?? "Seed"}
                          </Text>
                          <Text style={[styles.seedRarity, { color: theme.textSecondary }]}>
                            {sp ? RARITY_LABEL[sp.rarity] : ""}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
                {pickedSeed && (
                  <SeedChoice
                    key={`${pickedSeed.index}-${pickedSeed.species}`}
                    species={pickedSeed.species}
                    canPlant={hasRoom}
                    busy={busy}
                    theme={theme}
                    onPlant={() => plantFromPouch(pickedSeed.index, pickedSeed.species)}
                    onGift={(to) =>
                      run(
                        () => send(to.uid, pickedSeed.index, pickedSeed.species),
                        `${speciesOf(pickedSeed.species)?.name ?? "The"} seed sent to ${to.name}.`,
                      )
                    }
                    onCancel={() => setPicked(null)}
                  />
                )}
                <Text style={[styles.detail, { color: theme.textSecondary }]}>
                  {allDead
                    ? "Clear the garden with “Plant a new seed” before planting from your pouch."
                    : BRETHREN_ENABLED
                      ? hasRoom
                        ? "Tap a seed to plant it or give it away."
                        : "Your garden is full. Tap a seed to give it away."
                      : hasRoom
                        ? "Tap a seed to plant it in an empty spot."
                        : "Your garden is full."}
                </Text>
                {pouch.length >= POUCH_SIZE && (
                  <Pressable
                    onPress={() =>
                      confirmTrade
                        ? run(trade, "Traded. A new seed is in your pouch.")
                        : setConfirmTrade(true)
                    }
                    disabled={busy}
                    accessibilityRole="button"
                    style={outline}
                  >
                    <Text style={[styles.buttonText, { color: theme.text }]}>
                      {confirmTrade
                        ? "Tap again to trade all 5 seeds"
                        : "Trade 5 seeds for 1 random seed"}
                    </Text>
                  </Pressable>
                )}
              </>
            )}
          </View>
        </>
      )}

      {note && (
        <Text style={[styles.detail, { color: theme.textSecondary }]} accessibilityLiveRegion="polite">
          {note}
        </Text>
      )}

      <PlantShareSheet
        plant={
          sharing && shown && health
            ? { species: shown.species, growthDays: shown.growthDays, health }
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
    gap: 14,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
  },
  top: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 16,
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
  buttons: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 8,
  },
  button: {
    alignSelf: "flex-start",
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
  spots: {
    flexDirection: "row",
    gap: 8,
  },
  spot: {
    // All five stay in one row, shrinking together on a narrow phone
    flexGrow: 1,
    flexBasis: 0,
    maxWidth: 64,
    aspectRatio: 1,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  spotEmpty: {
    borderStyle: "dashed",
  },
  dot: {
    position: "absolute",
    top: 5,
    right: 5,
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  pouch: {
    gap: 8,
  },
  pouchTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  seeds: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  seed: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  dim: {
    opacity: 0.55,
  },
  seedDot: {
    width: 12,
    height: 16,
    borderRadius: 7,
  },
  seedName: {
    fontSize: 14,
    fontWeight: "600",
  },
  seedRarity: {
    fontSize: 11,
  },
});
