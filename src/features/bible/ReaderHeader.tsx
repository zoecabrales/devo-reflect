import { Theme } from "@/src/constants/theme";
import { styles } from "@/src/styles/bible-browser.styles";
import { fitHeaderTitle } from "@/src/utils/headerTitle";
import { useIsTablet } from "@/src/utils/responsive";
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Text, TouchableOpacity, useWindowDimensions, View } from "react-native";

/**
 * The reader's top bar: back, title, and (when they apply) "About this book",
 * chapter search, text settings, and the version picker.
 */
export function ReaderHeader({
  theme,
  inset,
  title,
  subtitle,
  onBack,
  aboutLabel,
  onAbout,
  searchOpen,
  onToggleSearch,
  versionLabel,
  onOpenVersions,
  onOpenText,
}: {
  theme: Theme;
  /** Left/right padding, lining the bar up with the content below. */
  inset: number;
  title: string;
  subtitle: string | null;
  onBack: () => void;
  /** Book name for "About {book}"; null hides the button. */
  aboutLabel: string | null;
  onAbout: () => void;
  /** Whether chapter search is open; null hides the button. */
  searchOpen: boolean | null;
  onToggleSearch: () => void;
  versionLabel: string;
  onOpenVersions: () => void;
  /** Opens text size and spacing; null hides the button. */
  onOpenText: (() => void) | null;
}) {
  const isTablet = useIsTablet();
  const roundBtn = isTablet && styles.headerBtnTablet;
  // Small phones: buttons sit closer, leaving the title more room
  const narrow = useWindowDimensions().width < 420;
  const [titleWidth, setTitleWidth] = useState(0);
  const fitted = fitHeaderTitle(title, titleWidth);
  return (
    <View
      style={[
        styles.header,
        narrow && styles.headerNarrow,
        { paddingHorizontal: inset },
      ]}
    >
      <TouchableOpacity
        onPress={onBack}
        style={[styles.backBtn, roundBtn, { borderColor: theme.border }]}
        accessibilityRole="button"
        accessibilityLabel="Back"
        activeOpacity={0.7}
      >
        <Ionicons name="chevron-back" size={20} color={theme.text} />
      </TouchableOpacity>
      <View
        style={styles.headerCenter}
        onLayout={(e) => setTitleWidth(e.nativeEvent.layout.width)}
      >
        <Text
          style={[
            styles.headerTitle,
            { fontSize: fitted.fontSize, color: theme.text },
          ]}
          accessibilityRole="header"
        >
          {fitted.text}
        </Text>
        {subtitle && (
          <Text style={[styles.headerSubtitle, { color: theme.textSecondary }]}>
            {subtitle}
          </Text>
        )}
      </View>
      {aboutLabel && (
        <TouchableOpacity
          style={[styles.searchIconBtn, roundBtn, { borderColor: theme.border }]}
          onPress={onAbout}
          accessibilityRole="button"
          accessibilityLabel={`About ${aboutLabel}`}
          activeOpacity={0.7}
        >
          <Ionicons
            name="information-circle-outline"
            size={19}
            color={theme.text}
          />
        </TouchableOpacity>
      )}
      {searchOpen !== null && (
        <TouchableOpacity
          style={[styles.searchIconBtn, roundBtn, { borderColor: theme.border }]}
          onPress={onToggleSearch}
          accessibilityRole="button"
          accessibilityLabel={searchOpen ? "Close search" : "Search this chapter"}
          activeOpacity={0.7}
        >
          <Ionicons
            name={searchOpen ? "close" : "search"}
            size={18}
            color={theme.text}
          />
        </TouchableOpacity>
      )}
      {onOpenText && (
        <TouchableOpacity
          style={[styles.searchIconBtn, roundBtn, { borderColor: theme.border }]}
          onPress={onOpenText}
          accessibilityRole="button"
          accessibilityLabel="Text size and spacing"
          activeOpacity={0.7}
        >
          <Ionicons name="text" size={18} color={theme.text} />
        </TouchableOpacity>
      )}
      <TouchableOpacity
        style={[
          styles.versionPill,
          isTablet && styles.versionPillTablet,
          { borderColor: theme.border, backgroundColor: theme.surface },
        ]}
        onPress={onOpenVersions}
        activeOpacity={0.7}
      >
        <Text style={[styles.versionPillText, { color: theme.text }]}>
          {versionLabel}
        </Text>
        <Ionicons name="chevron-down" size={11} color={theme.textSecondary} />
      </TouchableOpacity>
    </View>
  );
}
