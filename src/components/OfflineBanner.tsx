import { useAppTheme } from "@/src/contexts/ThemeContext";
import { useOnline } from "@/src/services/offline";
import { Platform, StyleSheet, Text, View } from "react-native";

/**
 * Small notice at the bottom of the screen while the device has no
 * connection. Web only. Mount once near the app root (inside ThemeProvider).
 */
export function OfflineBanner() {
  const { theme } = useAppTheme();
  const online = useOnline();
  if (Platform.OS !== "web" || online) return null;

  return (
    <View pointerEvents="none" style={styles.wrap}>
      <View
        accessibilityRole="alert"
        style={[
          styles.pill,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Text style={[styles.text, { color: theme.text }]}>
          You&apos;re offline. Bible reading still works.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 16,
    alignItems: "center",
    zIndex: 1000,
  },
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 16,
    maxWidth: "90%",
  },
  text: {
    fontSize: 13,
  },
});
