// /plant?s=<species>&d=<days of growth>&h=<health> — the public page a shared
// plant link opens (see src/features/garden/plantShare.ts). No sign-in needed.
// It shows the plant as it was when it was shared; everything comes from the
// link, so nothing is read from the database and no name is shown. A link
// that makes no sense shows a seed.

import { useAppTheme } from "@/src/contexts/ThemeContext";
import { stageFor } from "@/src/features/garden/gardenRules";
import { PlantArt } from "@/src/features/garden/PlantArt";
import { plantShareLines, readSharedPlant } from "@/src/features/garden/plantShare";
import { auth } from "@/src/services/firebase";
import { pageScrollMarker, usePageScrollLayout } from "@/src/utils/responsive";
import { hideSplashOnce } from "@/src/utils/splashGuard";
import { useLocalSearchParams, useRouter } from "expo-router";
import { onAuthStateChanged } from "firebase/auth";
import { useEffect, useState } from "react";
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function SharedPlantPage() {
  const router = useRouter();
  const { theme } = useAppTheme();
  const pageScroll = usePageScrollLayout();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ s?: string; d?: string; h?: string }>();
  const plant = readSharedPlant(params);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    hideSplashOnce();
    return onAuthStateChanged(auth, (user) => setSignedIn(!!user));
  }, []);

  const lines = plant
    ? plantShareLines(plant)
    : { title: "A seed", detail: "Every plant here starts as one" };
  const artSize = Math.min(320, width - 96);

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.background }]}
      {...pageScrollMarker(pageScroll)}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        {...pageScrollMarker(pageScroll, "pageScrollList")}
      >
        <View style={styles.inner}>
          <View style={styles.brand}>
            <Image
              source={require("@/assets/images/bibleicon.png")}
              style={styles.brandIcon}
              resizeMode="contain"
            />
            <Text style={[styles.brandName, { color: theme.text }]}>Devo Reflect</Text>
          </View>

          <View
            style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <PlantArt
              species={plant?.species ?? "olive"}
              stage={plant ? stageFor(plant.species, plant.growthDays) : 0}
              health={plant?.health ?? "healthy"}
              size={artSize}
            />
            <Text style={[styles.title, { color: theme.text }]}>{lines.title}</Text>
            <Text style={[styles.detail, { color: theme.textSecondary }]}>{lines.detail}</Text>
            <Text style={[styles.lead, { color: theme.text }]}>
              Grown by reading and reflecting each day
            </Text>
          </View>

          <View style={[styles.strip, { borderColor: theme.border }]}>
            <Text style={[styles.stripHeading, { color: theme.text }]}>Grow your own</Text>
            <Text style={[styles.stripLead, { color: theme.textSecondary }]}>
              Read the Bible or journal each day and your plant grows. Leave it and it wilts.
            </Text>
            {signedIn ? (
              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
                onPress={() => router.replace("/")}
                accessibilityRole="button"
                activeOpacity={0.8}
              >
                <Text style={[styles.primaryBtnText, { color: theme.primaryText }]}>
                  Open Devo Reflect
                </Text>
              </TouchableOpacity>
            ) : (
              <>
                <TouchableOpacity
                  style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
                  onPress={() => router.push("/(auth)/sign-in?mode=signup")}
                  accessibilityRole="button"
                  activeOpacity={0.8}
                >
                  <Text style={[styles.primaryBtnText, { color: theme.primaryText }]}>
                    Create a free account
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.secondaryBtn, { borderColor: theme.border }]}
                  onPress={() => router.push("/(auth)/sign-in")}
                  accessibilityRole="button"
                  activeOpacity={0.8}
                >
                  <Text style={[styles.secondaryBtnText, { color: theme.text }]}>
                    I already have an account
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: "center", padding: 24 },
  inner: { width: "100%", maxWidth: 480, gap: 16 },
  brand: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 },
  brandIcon: { width: 32, height: 32 },
  brandName: { fontFamily: "Oswald_700Bold", fontSize: 22, letterSpacing: 0.5 },
  card: {
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 16,
    padding: 24,
  },
  title: { fontFamily: "Oswald_700Bold", fontSize: 30, letterSpacing: 0.3, marginTop: 8 },
  detail: { fontSize: 15, lineHeight: 21, textAlign: "center" },
  lead: { fontSize: 15, fontStyle: "italic", textAlign: "center", marginTop: 6 },
  strip: { gap: 10, borderWidth: 1, borderRadius: 16, padding: 20 },
  stripHeading: { fontSize: 18, fontWeight: "700" },
  stripLead: { fontSize: 14, lineHeight: 20, marginBottom: 4 },
  primaryBtn: { borderRadius: 12, paddingVertical: 13, paddingHorizontal: 20, alignItems: "center" },
  primaryBtnText: { fontSize: 15, fontWeight: "700" },
  secondaryBtn: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignItems: "center",
  },
  secondaryBtnText: { fontSize: 15, fontWeight: "600" },
});
