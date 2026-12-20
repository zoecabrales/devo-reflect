import { AppAlertHost } from "@/src/components/AppAlert";
import { ErrorScreen } from "@/src/components/ErrorScreen";
import { OfflineBanner } from "@/src/components/OfflineBanner";
import { ThemeProvider } from "@/src/contexts/ThemeContext";
import { reportError, watchForErrors } from "@/src/services/errorReports";
import { registerAppServiceWorker } from "@/src/services/offline";
import { hideSplashOnce } from "@/src/utils/splashGuard";
import { Oswald_700Bold, useFonts } from "@expo-google-fonts/oswald";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";

SplashScreen.preventAutoHideAsync();
watchForErrors();

/** expo-router shows this if any screen crashes. */
export function ErrorBoundary(props: { error: Error; retry: () => Promise<void> }) {
  useEffect(() => {
    // The splash may still be up if the crash happened during startup
    hideSplashOnce();
  }, []);
  useEffect(() => {
    reportError(props.error, "crash");
  }, [props.error]);
  return <ErrorScreen {...props} />;
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Oswald_700Bold });

  // Web: save the app for offline use (no-op on iOS / Android)
  useEffect(() => registerAppServiceWorker(), []);

  // Do NOT hide the native splash here — hiding is delegated to the first
  // auth-aware component that mounts (SplashScreen.tsx or (tabs)/_layout.tsx)
  // so that a restored navigation state never flashes the dashboard.
  if (!fontsLoaded) return null;

  return (
    <ThemeProvider>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="guest-public" />
        <Stack.Screen name="plant" />
      </Stack>
      <AppAlertHost />
      <OfflineBanner />
    </ThemeProvider>
  );
}
