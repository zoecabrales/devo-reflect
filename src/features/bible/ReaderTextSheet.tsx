import { AppModal, SheetHandle } from "@/src/components";
import { Theme } from "@/src/constants/theme";
import { styles as reader } from "@/src/styles/bible-browser.styles";
import {
  LINE_SPACINGS,
  LineSpacing,
  ReaderText,
  readerTextStyle,
  TEXT_SIZES,
} from "@/src/utils/readerText";
import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

/** Bottom sheet for the reader's text size and line spacing. */
export function ReaderTextSheet({
  visible,
  value,
  theme,
  onChange,
  onClose,
}: {
  visible: boolean;
  value: ReaderText;
  theme: Theme;
  onChange: (next: ReaderText) => void;
  onClose: () => void;
}) {
  const stepButton = (step: -1 | 1) => {
    const size = value.size + step;
    const off = !TEXT_SIZES[size];
    return (
      <TouchableOpacity
        style={[local.step, { borderColor: theme.border }, off && local.off]}
        onPress={() => onChange({ ...value, size })}
        disabled={off}
        accessibilityRole="button"
        accessibilityLabel={step < 0 ? "Smaller text" : "Larger text"}
        activeOpacity={0.7}
      >
        <Ionicons
          name={step < 0 ? "remove" : "add"}
          size={20}
          color={theme.text}
        />
      </TouchableOpacity>
    );
  };

  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      animationType="slide"
      overlayStyle={reader.drawerOverlay}
      cardStyle={[
        reader.drawerSheet,
        { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    >
      <SheetHandle style={reader.drawerHandle} />
      <Text style={[reader.drawerTitle, { color: theme.text }]}>
        Reading Text
      </Text>

      <Text
        style={[
          local.sample,
          readerTextStyle(value, { fontSize: 16, lineHeight: 26 }),
          { color: theme.text },
        ]}
      >
        Thy word is a lamp unto my feet, and light unto my path.
      </Text>

      <Text style={[reader.drawerLabel, { color: theme.textSecondary }]}>
        Size
      </Text>
      <View style={local.row}>
        {stepButton(-1)}
        <Text
          style={[local.sizeName, { color: theme.text }]}
          accessibilityLiveRegion="polite"
        >
          {TEXT_SIZES[value.size].label}
        </Text>
        {stepButton(1)}
      </View>

      <Text style={[reader.drawerLabel, { color: theme.textSecondary }]}>
        Line spacing
      </Text>
      <View style={local.row}>
        {(Object.keys(LINE_SPACINGS) as LineSpacing[]).map((spacing) => {
          const active = value.spacing === spacing;
          return (
            <TouchableOpacity
              key={spacing}
              style={[
                local.choice,
                {
                  borderColor: active ? theme.primary : theme.border,
                  backgroundColor: active ? theme.primary : "transparent",
                },
              ]}
              onPress={() => onChange({ ...value, spacing })}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  local.choiceText,
                  { color: active ? theme.primaryText : theme.text },
                ]}
              >
                {LINE_SPACINGS[spacing].label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </AppModal>
  );
}

const local = StyleSheet.create({
  sample: { minHeight: 90, marginBottom: 16, textAlign: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 20 },
  step: {
    width: 56,
    height: 44,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  off: { opacity: 0.35 },
  sizeName: { flex: 1, textAlign: "center", fontSize: 15, fontWeight: "600" },
  choice: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  choiceText: { fontSize: 14, fontWeight: "600" },
});
