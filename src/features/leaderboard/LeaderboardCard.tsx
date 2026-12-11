import { LEADERBOARD_ENABLED } from "@/src/constants/features";
import type { Theme } from "@/src/constants/theme";
import { useAppTheme } from "@/src/contexts/ThemeContext";
import { auth } from "@/src/services/firebase";
import {
  joinBoard,
  leaveBoard,
  loadBoard,
  loadMyEntry,
  retryDevotion,
} from "@/src/services/leaderboard";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import {
  type BoardEntry,
  BOARD_NAME_MAX,
  BOARD_TOP,
  boardId,
  boardName,
  dayNumber,
  type Ranked,
  scoreOf,
} from "./boardRules";

const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

function Row({ row, mine, theme }: { row: Ranked; mine: boolean; theme: Theme }) {
  const style = [styles.cell, { color: theme.text }, mine && styles.mine];
  return (
    <View style={styles.row} accessible accessibilityLabel={`Number ${row.rank}, ${row.name}, ${days(row.score)}${mine ? ", you" : ""}`}>
      <Text style={[style, styles.rank]}>{row.rank}</Text>
      <Text style={[style, styles.name]} numberOfLines={1}>
        {row.name}
        {mine ? " (you)" : ""}
      </Text>
      <Text style={style}>{row.score}</Text>
    </View>
  );
}

/**
 * Growth tab: the opt-in board of days kept out of the last 30. The list is
 * read only when asked for, to spare reads.
 */
export function LeaderboardCard() {
  const { theme } = useAppTheme();
  const user = auth.currentUser;
  const uid = LEADERBOARD_ENABLED && user?.emailVerified ? user.uid : "";
  // Undefined until loaded, null when not on the board
  const [entry, setEntry] = useState<BoardEntry | null | undefined>(undefined);
  const [board, setBoard] = useState<Ranked[] | null>(null);
  const [name, setName] = useState(() => user?.displayName?.trim().split(/\s+/)[0] ?? "");
  const [busy, setBusy] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [today, setToday] = useState(0);

  useFocusEffect(
    useCallback(() => {
      if (!uid) return;
      setBoard(null);
      setConfirmLeave(false);
      setToday(dayNumber(Date.now()));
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
    const [mine, all] = await Promise.all([loadMyEntry(uid), loadBoard()]);
    setToday(dayNumber(Date.now()));
    setEntry(mine);
    setBoard(all);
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
      setBoard(null);
      setConfirmLeave(false);
    });
  };

  const top = board?.slice(0, BOARD_TOP) ?? [];
  const myId = boardId(uid);
  const own = board?.find((r) => r.id === myId);
  const secondary = [styles.detail, { color: theme.textSecondary }];
  const outline = [styles.button, { borderColor: theme.border }];

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Text style={[styles.title, { color: theme.text }]}>Faithfulness board</Text>
      <Text style={secondary}>
        {entry
          ? `You have kept ${days(scoreOf(entry, today))} of the last 30.`
          : "See how many of the last 30 days people kept a devotion. You appear only if you join, under the name you choose. Other users can see it."}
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
          {top.length === 0 && <Text style={secondary}>Nobody has a day on the board yet.</Text>}
          {top.map((r) => (
            <Row key={r.id} row={r} mine={r.id === myId} theme={theme} />
          ))}
          {own && !top.includes(own) && <Row row={own} mine theme={theme} />}
        </View>
      )}

      <View style={styles.actions}>
        <Pressable onPress={() => run(show)} disabled={busy} accessibilityRole="button" style={outline}>
          <Text style={[styles.buttonText, { color: theme.text }]}>
            {board ? "Refresh" : "Show the board"}
          </Text>
        </Pressable>
        {entry && (
          <Pressable onPress={leave} disabled={busy} accessibilityRole="button" style={outline}>
            <Text style={[styles.buttonText, { color: theme.text }]}>
              {confirmLeave ? "Tap again to leave and clear your days" : "Leave"}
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
  mine: { fontWeight: "700" },
});
