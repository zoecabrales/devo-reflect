import type { Theme } from "@/src/constants/theme";
import { type Connection, loadConnections } from "@/src/services/connections";
import type { Gifts } from "@/src/services/seedGifts";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { SPECIES } from "./gardenConstants";

const nameOf = (species: string) => SPECIES.find((s) => s.id === species)?.name ?? "Mystery";
/** "a Fig seed", "an Olive seed". */
const aSeed = (species: string) =>
  `${/^[aeiou]/i.test(nameOf(species)) ? "an" : "a"} ${nameOf(species)} seed`;

function Button({
  label,
  theme,
  onPress,
  disabled,
  filled,
}: {
  label: string;
  theme: Theme;
  onPress: () => void;
  disabled?: boolean;
  filled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={[
        styles.button,
        filled
          ? { backgroundColor: theme.primary, borderColor: theme.primary }
          : { borderColor: theme.border },
        disabled && styles.dim,
      ]}
    >
      <Text style={[styles.buttonText, { color: filled ? theme.primaryText : theme.text }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Seeds on their way: those sent to you, and yours not yet accepted. */
export function SeedGiftList({
  gifts,
  pouchFull,
  busy,
  theme,
  onAccept,
  onDecline,
  onTakeBack,
}: {
  gifts: Gifts;
  pouchFull: boolean;
  busy: boolean;
  theme: Theme;
  onAccept: (id: string, species: string) => void;
  onDecline: (id: string) => void;
  onTakeBack: (id: string, species: string) => void;
}) {
  if (gifts.incoming.length === 0 && gifts.sent.length === 0) return null;
  return (
    <View style={styles.list}>
      {gifts.incoming.map((g) => (
        <View key={g.id} style={[styles.gift, { borderColor: theme.primary }]}>
          <Text style={[styles.text, { color: theme.text }]}>
            {g.name || "One of your Brethren"} sent you {aSeed(g.species)}
          </Text>
          <View style={styles.row}>
            <Button
              label="Accept"
              theme={theme}
              filled
              disabled={busy || pouchFull}
              onPress={() => onAccept(g.id, g.species)}
            />
            <Button label="Decline" theme={theme} disabled={busy} onPress={() => onDecline(g.id)} />
          </View>
          {pouchFull && (
            <Text style={[styles.hint, { color: theme.textSecondary }]}>
              Your pouch is full. Make room to accept it.
            </Text>
          )}
        </View>
      ))}
      {gifts.sent.map((g) => (
        <View key={g.id} style={[styles.gift, { borderColor: theme.border }]}>
          <Text style={[styles.text, { color: theme.textSecondary }]}>
            {g.status === "declined"
              ? `Your ${nameOf(g.species)} seed is coming back. It needs room in your pouch.`
              : `${nameOf(g.species)} seed sent to ${g.name || "a former connection"}, not accepted yet`}
          </Text>
          <View style={styles.row}>
            <Button
              label="Take back"
              theme={theme}
              disabled={busy || pouchFull}
              onPress={() => onTakeBack(g.id, g.species)}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

/** What to do with the pouch seed you tapped: plant it, or give it to one of your Brethren. */
export function SeedChoice({
  species,
  canPlant,
  busy,
  theme,
  onPlant,
  onGift,
  onCancel,
}: {
  species: string;
  canPlant: boolean;
  busy: boolean;
  theme: Theme;
  onPlant: () => void;
  onGift: (to: Connection) => void;
  onCancel: () => void;
}) {
  const [picking, setPicking] = useState(false);
  // Null while loading, "failed" when the list could not be read
  const [people, setPeople] = useState<Connection[] | "failed" | null>(null);

  useEffect(() => {
    if (!picking) return;
    let wanted = true;
    loadConnections()
      .then((list) => wanted && setPeople(list))
      .catch(() => wanted && setPeople("failed"));
    return () => {
      wanted = false;
    };
  }, [picking]);

  return (
    <View style={[styles.gift, { borderColor: theme.primary }]}>
      <Text style={[styles.text, { color: theme.text }]}>
        {picking ? `Who gets the ${nameOf(species)} seed?` : `${nameOf(species)} seed`}
      </Text>
      {picking && people === null && <ActivityIndicator color={theme.textSecondary} />}
      {picking && people === "failed" && (
        <Text style={[styles.hint, { color: theme.textSecondary }]}>
          Could not load your Brethren. Check your connection and try again.
        </Text>
      )}
      {picking && Array.isArray(people) && people.length === 0 && (
        <Text style={[styles.hint, { color: theme.textSecondary }]}>
          Add someone in Brethren first, then you can send them seeds.
        </Text>
      )}
      <View style={styles.row}>
        {!picking ? (
          <>
            <Button
              label="Plant"
              theme={theme}
              filled
              disabled={busy || !canPlant}
              onPress={onPlant}
            />
            <Button label="Gift" theme={theme} disabled={busy} onPress={() => setPicking(true)} />
          </>
        ) : (
          Array.isArray(people) &&
          people.map((c) => (
            <Button
              key={c.id}
              label={c.name}
              theme={theme}
              disabled={busy}
              onPress={() => onGift(c)}
            />
          ))
        )}
        <Button label="Cancel" theme={theme} disabled={busy} onPress={onCancel} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  gift: { gap: 8, borderWidth: 1, borderRadius: 10, padding: 12 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  text: { fontSize: 14, lineHeight: 20, fontWeight: "600" },
  hint: { fontSize: 13, lineHeight: 18 },
  button: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  buttonText: { fontSize: 14, fontWeight: "600" },
  dim: { opacity: 0.55 },
});
