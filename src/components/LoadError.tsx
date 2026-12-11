import { useAppTheme } from "@/src/contexts/ThemeContext";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

/** Shown when a list couldn't be loaded, so it doesn't look empty. */
export function LoadError({
  what,
  onRetry,
}: {
  what: string;
  onRetry: () => void;
}) {
  const { theme } = useAppTheme();
  return (
    <View style={styles.wrap} accessibilityRole="alert">
      <Text style={[styles.message, { color: theme.textSecondary }]}>
        Couldn&apos;t load your {what}. They aren&apos;t lost. Check your
        connection and try again.
      </Text>
      <TouchableOpacity
        accessibilityRole="button"
        onPress={onRetry}
        style={[styles.button, { borderColor: theme.border }]}
      >
        <Text style={[styles.buttonText, { color: theme.text }]}>Try again</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", gap: 16, padding: 32 },
  message: { fontSize: 15, lineHeight: 22, textAlign: "center", maxWidth: 360 },
  button: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 20, paddingVertical: 10 },
  buttonText: { fontSize: 14, fontWeight: "600" },
});
