import {
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
  View,
} from "react-native";

/**
 * Shown instead of a blank page when a screen crashes. It sits outside the
 * app's theme and fonts, since those may be what failed. The crash is
 * reported without the account (app/_layout.tsx).
 */
export function ErrorScreen({
  error,
  retry,
}: {
  error: Error;
  retry: () => void;
}) {
  const dark = useColorScheme() === "dark";
  const text = dark ? "#f5f5f5" : "#111111";
  const page = dark ? "#121212" : "#ffffff";

  const button = (label: string, onPress: () => void, filled = false) => (
    <TouchableOpacity
      style={[
        styles.button,
        { borderColor: text },
        filled && { backgroundColor: text },
      ]}
      onPress={onPress}
      accessibilityRole="button"
    >
      <Text style={[styles.buttonText, { color: filled ? page : text }]}>
        {label}
      </Text>
    </TouchableOpacity>
  );

  return (
    <View
      style={[styles.page, { backgroundColor: page }]}
      accessibilityRole="alert"
    >
      <Text style={[styles.title, { color: text }]}>Something went wrong</Text>
      <Text style={[styles.message, { color: text }]}>
        This page couldn&apos;t be shown. If it keeps happening, tell us through
        Settings → Report a Bug, with the details below.
      </Text>
      {button("Try again", retry, true)}
      {Platform.OS === "web" &&
        button("Reload the app", () => window.location.assign("/"))}
      <Text style={[styles.details, { color: text }]} selectable>
        {String(error?.message).slice(0, 300)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    minHeight: "100%",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 12,
  },
  title: { fontSize: 22, fontWeight: "700", textAlign: "center" },
  message: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
    maxWidth: 360,
    marginBottom: 8,
  },
  button: {
    width: "100%",
    maxWidth: 280,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { fontSize: 15, fontWeight: "600" },
  details: { fontSize: 12, opacity: 0.6, textAlign: "center", maxWidth: 360 },
});
