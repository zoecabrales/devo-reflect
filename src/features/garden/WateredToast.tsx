import { useAppTheme } from "@/src/contexts/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { onWatered } from "./wateredEvents";

const SHOW_MS = 2500;

/**
 * A brief "Plant watered" note at the top of the screen, shown once when
 * the day's first devotional act waters the garden. Mounted once, above
 * the tabs.
 */
export function WateredToast() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = onWatered(() => {
      setVisible(true);
      clearTimeout(timer);
      timer = setTimeout(() => setVisible(false), SHOW_MS);
    });
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, []);

  if (!visible) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[styles.wrap, { top: insets.top + 12 }]}
    >
      <View
        style={[
          styles.toast,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Ionicons name="water" size={16} color={theme.primary} />
        <Text style={[styles.text, { color: theme.text }]}>Plant watered</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 1000,
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  text: {
    fontSize: 14,
    fontWeight: "600",
  },
});
