// Offline support for the web app. The service worker (public/sw.js) keeps a
// copy of the app so it opens with no connection; the built-in Bible versions
// are inside the app, so they read offline too.
import { useSyncExternalStore } from "react";
import { Platform } from "react-native";

const isBrowser = () => Platform.OS === "web" && typeof window !== "undefined";

/**
 * Registers the service worker so the app can be saved for offline use.
 * Web only, and safe to call more than once: the push-notification code
 * registers the same worker, and the browser treats that as a no-op.
 * Waits for the page to finish loading so it never competes with it for
 * bandwidth (the worker downloads the whole app into its cache).
 */
export function registerAppServiceWorker(): void {
  if (!isBrowser() || !("serviceWorker" in navigator)) return;
  const register = () => {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // No offline copy this time (private mode, blocked, dev server); the
      // app still works online
    });
  };
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}

function subscribeToOnline(onChange: () => void): () => void {
  if (!isBrowser()) return () => {};
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** True while the browser has a connection. Always true off the web. */
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeToOnline,
    () => (isBrowser() ? navigator.onLine : true),
    () => true,
  );
}
