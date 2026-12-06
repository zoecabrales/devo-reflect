import { auth } from "@/src/services/firebase";
import {
  clearGarden,
  collectSeedFrom,
  loadGarden,
  plantSeedFromPouch,
  tradeSeedPouch,
} from "@/src/services/garden";
import { dateKeyOf } from "@/src/utils/dateKey";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { healthFor, type Garden, type Health } from "./gardenRules";
import { onWatered } from "./wateredEvents";

/**
 * The signed-in user's garden for a screen: reloads when the screen gains
 * focus and whenever the garden is watered.
 *   garden  — null when nothing is planted
 *   health  — null when nothing is planted
 *   pouch   — the seeds waiting to be planted, as species ids
 *   loaded  — false until a load has succeeded
 *   replant — removes the plants of a dead garden (the pouch is kept)
 *   collect, plant, trade — the seed actions; each resolves to whether it
 *     changed anything and rejects when it could not be saved
 */
export function useGarden() {
  const uid = auth.currentUser?.uid ?? "";
  const [garden, setGarden] = useState<Garden | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [today, setToday] = useState("");

  const reload = useCallback(() => {
    if (!uid) return;
    setToday(dateKeyOf(Date.now()));
    loadGarden(uid)
      .then((loadedGarden) => {
        setGarden(loadedGarden);
        setLoaded(true);
      })
      // A failed load (offline) keeps what was shown before. If nothing has
      // loaded yet the cards stay hidden, so a grown plant is never shown
      // as an unplanted seed.
      .catch((error) => console.warn("Failed to load the garden:", error));
  }, [uid]);

  useFocusEffect(reload);
  useEffect(() => onWatered(reload), [reload]);

  const planted = !!garden && garden.plants.length > 0;
  const health: Health | null = planted
    ? healthFor(garden.lastWateredOn, today)
    : null;

  /** Runs a change and shows its result; a change that was refused reloads instead. */
  const apply = useCallback(
    async (change: Promise<Garden | null>) => {
      const saved = await change;
      if (saved) setGarden(saved);
      else reload();
      return !!saved;
    },
    [reload],
  );

  const replant = useCallback(() => apply(clearGarden(uid)), [apply, uid]);
  const collect = useCallback(
    (plantId: string) => apply(collectSeedFrom(uid, plantId)),
    [apply, uid],
  );
  const plant = useCallback(
    (index: number) => apply(plantSeedFromPouch(uid, index)),
    [apply, uid],
  );
  const trade = useCallback(() => apply(tradeSeedPouch(uid)), [apply, uid]);

  return {
    garden: planted ? garden : null,
    health,
    pouch: garden?.pouch ?? [],
    today,
    loaded,
    replant,
    collect,
    plant,
    trade,
  };
}
