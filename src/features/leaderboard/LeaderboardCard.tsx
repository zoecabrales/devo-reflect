import { LEADERBOARD_ENABLED } from "@/src/constants/features";
import type { Theme } from "@/src/constants/theme";
import { useAppTheme } from "@/src/contexts/ThemeContext";
import { auth } from "@/src/services/firebase";
import {
  joinBoard,
  leaveBoard,
  loadBoards,
  loadMyEntry,
  retryDevotion,
} from "@/src/services/leaderboard";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { PlantArt } from "@/src/features/garden/PlantArt";
import { SPECIES } from "@/src/features/garden/gardenConstants";
import { stageFor } from "@/src/features/garden/gardenRules";
import {
  type BoardEntry,
  BOARD_NAME_MAX,
  BOARD_TITLES,
  BOARD_TOP,
  boardId,
  boardName,
  type PlantBoard,
  type PlantRanked,
} from "./boardRules";

const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

const speciesName = (id: string) => SPECIES.find((s) => s.id === id)?.name ?? "Plant";

function Row({ row, board, mine, theme }: { row: PlantRanked; board: PlantBoard; mine: boolean; theme: Theme }) {
  const style = [styles.cell, { color: theme.text }, mine && styles.mine];
  const { plant } = row;
  const detail =
    board === "most"
      ? `${row.count} ${row.count === 1 ? "plant" : "plants"}`
      : `${speciesName(plant.species)}, ${days(plant.growthDays)}`;
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`Number ${row.rank}, ${row.name}, ${detail}${mine ? ", you" : ""}`}
    >
      <Text style={[style, styles.rank]}>{row.rank}</Text>
      <PlantArt
        species={plant.species}
        stage={stageFor(plant.species, plant.growthDays)}
        health="healthy"
        size={36}
      />
      <View style={styles.name}>
        <Text style={style} numberOfLines={1}>
          {row.name}
          {mine ? " (you)" : ""}
        </Text>
        <Text style={[styles.sub, { color: theme.textSecondary }]} numberOfLines={1}>
          {detail}
        </Text>
      </View>
    </View>
  );
}

/**
 * Growth tab: the opt-in boards of the oldest, most and rarest plants. The list is
 * read only when asked for, to spare reads.
 */
export function LeaderboardCard() {
  const { theme } = useAppTheme();
  const user = auth.currentUser;
  const uid = LEADERBOARD_ENABLED && user?.emailVerified ? user.uid : "";
  // Undefined until loaded, null when not on the board
  const [entry, setEntry] = useState<BoardEntry | null | undefined>(undefined);
  const [boards, setBoards] = useState<Record<PlantBoard, PlantRanked[]> | null>(null);
  const [which, setWhich] = useState<PlantBoard>("oldest");
  const [name, setName] = useState(() => user?.displayName?.trim().split(/\s+/)[0] ?? "");
  const [busy, setBusy] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!uid) return;
      setBoards(null);
      setConfirmLeave(false);
      retryDevotion(uid)
        .catch((error) => console.warn("Leaderboard day not counted:", error))
        .then(() => loadMyEntry(uid))
        .then(setEntry)
        // Offline: keep what was shown before
        .catch((error) => console.warn("Failed to load the board entry:", error));
    }, [uid]),
  );

  if (!uid || entry === undefined) return null;

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setNote(null);
    try {
      await work();
    } catch (error) {
      console.warn("Leaderboard change failed:", error);
      setNote(
        (error as { code?: string }).code === "permission-denied"
          ? "The board did not accept that. Check that your device's date and time are right."
          : "That did not work. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  const show = async () => {
    const [mine, all] = await Promise.all([loadMyEntry(uid), loadBoards()]);
    setEntry(mine);
    setBoards(all);
  };

  const join = () =>
    run(async () => {
      await joinBoard(uid, name);
      await show();
    });

  const leave = () => {
    if (!confirmLeave) return setConfirmLeave(true);
    run(async () => {
      await leaveBoard(uid);
      setEntry(null);
      setBoards(null);
      setConfirmLeave(false);
    });
  };

  const board = boards?.[which] ?? null;
  const top = board?.slice(0, BOARD_TOP) ?? [];
  const myId = boardId(uid);
  const own = board?.find((r) => r.id === myId);
  const secondary = [styles.detail, { color: theme.textSecondary }];
  const outline = [styles.button, { borderColor: theme.border }];

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Text style={[styles.title, { color: theme.text }]}>{BOARD_TITLES[which]}</Text>
      <View style={styles.actions}>
        {(Object.keys(BOARD_TITLES) as PlantBoard[]).map((b) => (
          <Pressable
            key={b}
            onPress={() => setWhich(b)}
            accessibilityRole="button"
            accessibilityState={{ selected: b === which }}
            style={[styles.tab, { borderColor: b === which ? theme.primary : theme.border }]}
          >
            <Text style={[styles.buttonText, { color: theme.text }]}>{BOARD_TITLES[b]}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={secondary}>
        {entry
          ? "Your garden is shown on these boards, under the name you chose."
          : "See the oldest, most and rarest plants. You appear only if you join, under the name you choose, with your plants. Other users can see it."}
      </Text>

      {!entry && (
        <View style={styles.actions}>
          <TextInput
            value={name}
            onChangeText={setName}
            maxLength={BOARD_NAME_MAX}
            placeholder="Name to show"
            placeholderTextColor={theme.textSecondary}
            accessibilityLabel="Name to show on the board"
            style={[styles.input, { color: theme.text, borderColor: theme.border }]}
          />
          <Pressable
            onPress={join}
            disabled={busy || !boardName(name)}
            accessibilityRole="button"
            style={[
              styles.button,
              { backgroundColor: theme.primary, borderColor: theme.primary },
              (busy || !boardName(name)) && styles.dim,
            ]}
          >
            <Text style={[styles.buttonText, { color: theme.primaryText }]}>Join</Text>
          </Pressable>
        </View>
      )}

      {board && (
        <View style={styles.list}>
          {top.length === 0 && <Text style={secondary}>Nobody has a living plant on this board yet.</Text>}
          {top.map((r) => (
            <Row key={r.id} row={r} board={which} mine={r.id === myId} theme={theme} />
          ))}
          {own && !top.includes(own) && <Row row={own} board={which} mine theme={theme} />}
        </View>
      )}

      <View style={styles.actions}>
        <Pressable onPress={() => run(show)} disabled={busy} accessibilityRole="button" style={outline}>
          <Text style={[styles.buttonText, { color: theme.text }]}>
            {boards ? "Refresh" : "Show the boards"}
          </Text>
        </Pressable>
        {entry && (
          <Pressable onPress={leave} disabled={busy} accessibilityRole="button" style={outline}>
            <Text style={[styles.buttonText, { color: theme.text }]}>
              {confirmLeave ? "Tap again to leave the boards" : "Leave"}
            </Text>
          </Pressable>
        )}
      </View>

      {note && (
        <Text style={secondary} accessibilityLiveRegion="polite">
          {note}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10, borderWidth: 1, borderRadius: 14, padding: 16 },
  title: { fontSize: 18, fontFamily: "Oswald_700Bold", letterSpacing: 0.3 },
  detail: { fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  input: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 160,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
  },
  button: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 10 },
  buttonText: { fontSize: 15, fontWeight: "600" },
  dim: { opacity: 0.55 },
  list: { gap: 6 },
  row: { flexDirection: "row", gap: 12, alignItems: "center" },
  cell: { fontSize: 15 },
  rank: { width: 28 },
  name: { flex: 1 },
  sub: { fontSize: 13 },
  tab: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  mine: { fontWeight: "700" },
});
