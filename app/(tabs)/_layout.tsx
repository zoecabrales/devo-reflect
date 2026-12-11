import { DesktopSidebar } from "@/src/components/desktop/DesktopSidebar";
import { DesktopTopBar } from "@/src/components/desktop/DesktopTopBar";
import { MobileTopBar } from "@/src/components/mobile/MobileTopBar";
import { TAB_ACTIVE_COLOR } from "@/src/constants/theme";
import { useAppTheme } from "@/src/contexts/ThemeContext";
import { WateredToast } from "@/src/features/garden/WateredToast";
import { refreshStaleVerifiedToken } from "@/src/services/auth";
import { auth } from "@/src/services/firebase";
import { syncGarden } from "@/src/services/garden";
import { syncVerseMarks } from "@/src/services/verseMarks";
import { downloadVersion, getChosenVersion } from "@/src/services/bible";
import { refreshThisDevice } from "@/src/services/notifications";
import {
    DESKTOP_CONTENT_ZOOM,
    useIsDesktop,
    usePageScrollLayout,
} from "@/src/utils/responsive";
import { hideSplashOnce } from "@/src/utils/splashGuard";
import { Ionicons } from "@expo/vector-icons";
import { Redirect, Tabs, usePathname } from "expo-router";
import { onAuthStateChanged } from "firebase/auth";
import { useEffect, useState } from "react";
import { Text, View, ViewStyle } from "react-native";
import {
    SafeAreaInsetsContext,
    useSafeAreaInsets,
} from "react-native-safe-area-context";

// Main tabs rendered at the shared desktop scale, so headers and content
// sizes match across tabs
const ZOOMED_DESKTOP_TABS = new Set([
  "home",
  "journal",
  "growth",
  "bookmarks",
  "settings",
  "reading-plans",
  "memory-verses",
  "brethren",
  "concordance",
]);

const BIBLE_DOWNLOAD_DELAY_MS = 4000;

type AuthState = "loading" | "unauthenticated" | "unverified" | "authenticated";

export default function TabsLayout() {
  const [authState, setAuthState] = useState<AuthState>("loading");
  const pathname = usePathname();
  const { theme } = useAppTheme();
  // Desktop web: top bar + left sidebar instead of the bottom tab bar
  const isDesktop = useIsDesktop();
  // Phone / tablet web: a top bar with a ☰ menu replaces the bottom tab
  // bar, and the main tabs scroll the whole page (see responsive.ts)
  const mobileWeb = usePageScrollLayout();
  const insets = useSafeAreaInsets();

  // Treat Home as the active tab when on a hidden screen launched from it
  const homeIsEffectivelyFocused =
    pathname.includes("bible-browser") || pathname.includes("concordance");

  // Keep the Journal tab highlighted when composing
  const journalIsEffectivelyFocused = pathname.includes("journal-compose");

  // Once the app has settled, fetch the Bible version in use, so it can be
  // read even if the connection drops (web; see downloadVersion)
  useEffect(() => {
    if (authState !== "authenticated") return;
    const timer = setTimeout(
      () => getChosenVersion().then((v) => downloadVersion(v.id)),
      BIBLE_DOWNLOAD_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [authState]);

  // Auth state guard
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      // Hide the native splash in case navigation state was restored directly
      // to (tabs) — prevents the dashboard flashing before the auth redirect.
      // hideSplashOnce() is a no-op if SplashScreen.tsx already called it.
      hideSplashOnce();

      if (!user) {
        setAuthState("unauthenticated");
      } else if (!user.emailVerified) {
        setAuthState("unverified");
      } else {
        // Before any screen reads Brethren data, make sure the token knows
        // the email is verified (the Firestore rules check it)
        await refreshStaleVerifiedToken(user);
        if (active) setAuthState("authenticated");
        // Highlights and underlines from other devices; not waited for
        syncVerseMarks();
        // Keeps this device registered for notifications. Best effort: where
        // it can't (Safari may want a tap), Settings still offers the button
        refreshThisDevice(user.uid).catch((error) =>
          console.warn("Notifications not refreshed", error),
        );
        // Waterings kept from offline days; not waited for
        syncGarden(user.uid).catch((error) =>
          console.warn("Garden not synced", error),
        );
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  if (authState === "loading") return null;
  if (authState === "unauthenticated")
    return <Redirect href="/(auth)/sign-in" />;
  if (authState === "unverified")
    return <Redirect href="/(auth)/verify-email" />;

  const tabs = (
    <Tabs
      tabBar={
        isDesktop
          ? (props) => <DesktopSidebar {...props} />
          : mobileWeb
            ? (props) => <MobileTopBar {...props} topInset={insets.top} />
            : undefined
      }
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarPosition: isDesktop ? "left" : mobileWeb ? "top" : "bottom",
        // `zoom` is a web-only CSS property, so it isn't in ViewStyle's type
        sceneStyle:
          isDesktop && ZOOMED_DESKTOP_TABS.has(route.name)
            ? ({ zoom: DESKTOP_CONTENT_ZOOM } as ViewStyle)
            : undefined,
        tabBarActiveTintColor: TAB_ACTIVE_COLOR,
        tabBarInactiveTintColor: theme.textSecondary,
        tabBarStyle: {
          backgroundColor: theme.surface,
          borderTopColor: theme.border,
        },
        tabBarIcon: ({ focused, color, size }) => {
          const icons: Record<
            string,
            {
              active: keyof typeof Ionicons.glyphMap;
              inactive: keyof typeof Ionicons.glyphMap;
            }
          > = {
            home: { active: "home", inactive: "home-outline" },
            journal: { active: "book", inactive: "book-outline" },
            growth: { active: "leaf", inactive: "leaf-outline" },
            bookmarks: { active: "bookmark", inactive: "bookmark-outline" },
            settings: { active: "settings", inactive: "settings-outline" },
            // Hidden / auxiliary screens reuse main tab icons
            "bible-browser": { active: "home", inactive: "home-outline" },
            concordance: { active: "home", inactive: "home-outline" },
            "journal-compose": { active: "book", inactive: "book-outline" },
          };
          const icon = icons[route.name] ?? icons.home;
          // Keep Home/Journal highlighted when the user is inside a hidden screen
          const isFocused =
            focused ||
            (route.name === "home" && homeIsEffectivelyFocused) ||
            (route.name === "journal" && journalIsEffectivelyFocused);
          const iconColor = isFocused ? TAB_ACTIVE_COLOR : color;
          return (
            <Ionicons
              name={isFocused ? icon.active : icon.inactive}
              size={size}
              color={iconColor}
            />
          );
        },
        tabBarLabel: ({ focused, color, children }) => {
          const isLabelFocused =
            focused ||
            (route.name === "home" && homeIsEffectivelyFocused) ||
            (route.name === "journal" && journalIsEffectivelyFocused);
          return (
            <Text
              style={{
                color: isLabelFocused ? TAB_ACTIVE_COLOR : color,
                fontSize: 10,
                marginBottom: 2,
              }}
            >
              {children}
            </Text>
          );
        },
      })}
    >
      <Tabs.Screen name="home" options={{ title: "Home" }} />
      <Tabs.Screen name="journal" options={{ title: "Journal" }} />
      <Tabs.Screen name="growth" options={{ title: "Growth" }} />
      <Tabs.Screen name="bookmarks" options={{ title: "Bookmarks" }} />
      <Tabs.Screen name="settings" options={{ title: "Settings" }} />
      {/* Hidden screens — navigable but not shown in the tab bar */}
      <Tabs.Screen name="bible-browser" options={{ href: null }} />
      <Tabs.Screen name="concordance" options={{ href: null }} />
      <Tabs.Screen name="journal-compose" options={{ href: null }} />
      {/* Reached from the menu (web) and Home's quick access (all) */}
      <Tabs.Screen
        name="reading-plans"
        options={{ href: null, title: "Reading Plans" }}
      />
      <Tabs.Screen
        name="memory-verses"
        options={{ href: null, title: "Memory Verses" }}
      />
      {/* Disabled tabs — files kept for git history, hidden from tab bar */}
      <Tabs.Screen name="prayers" options={{ href: null }} />
      <Tabs.Screen
        name="brethren"
        options={{ href: null, title: "Brethren" }}
      />
    </Tabs>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      {isDesktop && <DesktopTopBar />}
      {mobileWeb ? (
        // The top bar takes the status-bar inset, so screens below it
        // must not pad for it again
        <SafeAreaInsetsContext.Provider value={{ ...insets, top: 0 }}>
          {tabs}
        </SafeAreaInsetsContext.Provider>
      ) : (
        tabs
      )}
      <WateredToast />
    </View>
  );
}
