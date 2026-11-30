// Keeping a browser registered for notifications, and how the service worker
// shows them. The browser's push APIs and Firestore are faked.

import AsyncStorage from "@react-native-async-storage/async-storage";
import { readFileSync } from "fs";
import { resolve } from "path";

const mockDocs = new Map<string, unknown>();
jest.mock("firebase/firestore", () => ({
  doc: (_db: unknown, ...path: string[]) => path.join("/"),
  getDoc: async (path: string) => ({
    exists: () => mockDocs.has(path),
    data: () => mockDocs.get(path),
  }),
  setDoc: async (path: string, data: unknown) => {
    mockDocs.set(path, data);
  },
  deleteDoc: async (path: string) => {
    mockDocs.delete(path);
  },
}));

// ── A browser with push ──────────────────────────────────────────────────────

let subscription: ReturnType<typeof newSubscription> | null = null;
let subscribed = 0;
function newSubscription() {
  const endpoint = `https://push.example/${++subscribed}`;
  return {
    endpoint,
    toJSON: () => ({ endpoint }),
    unsubscribe: async () => {
      subscription = null;
      return true;
    },
  };
}
const registration = {
  pushManager: {
    getSubscription: async () => subscription,
    subscribe: async () => (subscription = newSubscription()),
  },
};
const notification = { permission: "granted", requestPermission: async () => "granted" };

Object.assign(globalThis, { document: {}, Notification: notification });
Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: { PushManager: class {}, Notification: notification },
});
Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: {
    userAgent: "Chrome",
    serviceWorker: {
      register: async () => registration,
      getRegistration: async () => registration,
      ready: Promise.resolve(registration),
    },
  },
});
process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY = "AAAA";

const { refreshThisDevice, turnOnThisDevice, turnOffThisDevice, isThisDeviceOn } =
  require("@/src/services/notifications") as typeof import("@/src/services/notifications");

const devicesOf = (uid: string) =>
  [...mockDocs.keys()].filter((p) => p.startsWith(`users/${uid}/push-subscriptions/`));

beforeEach(async () => {
  await AsyncStorage.clear();
  mockDocs.clear();
  subscription = null;
  notification.permission = "granted";
});

describe("refreshThisDevice", () => {
  it("leaves a device alone that was never turned on", async () => {
    await refreshThisDevice("alice");
    expect(subscription).toBeNull();
    expect(devicesOf("alice")).toEqual([]);
  });

  it("puts the device back when the same account signs in again", async () => {
    await turnOnThisDevice("alice");
    await turnOffThisDevice("alice");
    expect(devicesOf("alice")).toEqual([]);

    await refreshThisDevice("alice");

    expect(await isThisDeviceOn("alice")).toBe(true);
  });

  it("doesn't give the device to another account", async () => {
    await turnOnThisDevice("alice");
    await turnOffThisDevice("alice");
    await refreshThisDevice("bob");
    expect(devicesOf("bob")).toEqual([]);
  });

  it("replaces a subscription the server removed as expired", async () => {
    await turnOnThisDevice("alice");
    const old = subscription!.endpoint;
    mockDocs.clear();

    await refreshThisDevice("alice");

    expect(subscription!.endpoint).not.toBe(old);
    expect(devicesOf("alice")).toHaveLength(1);
  });

  it("keeps a working subscription, and remembers devices turned on earlier", async () => {
    await turnOnThisDevice("alice");
    const endpoint = subscription!.endpoint;
    await AsyncStorage.clear(); // turned on before this was remembered

    await refreshThisDevice("alice");
    expect(subscription!.endpoint).toBe(endpoint);

    mockDocs.clear();
    await refreshThisDevice("alice");
    expect(devicesOf("alice")).toHaveLength(1);
  });

  it("never asks for permission", async () => {
    await turnOnThisDevice("alice");
    await turnOffThisDevice("alice");
    notification.permission = "default";
    await refreshThisDevice("alice");
    expect(subscription).toBeNull();
  });
});

describe("the service worker", () => {
  function show(payload: Record<string, string>) {
    const shown = jest.fn();
    const handlers: Record<string, (event: unknown) => void> = {};
    const self = {
      addEventListener: (name: string, handler: (event: unknown) => void) => {
        handlers[name] = handler;
      },
      registration: { showNotification: shown },
    };
    new Function("self", readFileSync(resolve(__dirname, "../../public/sw.js"), "utf8"))(self);
    handlers.push({ data: { json: () => payload }, waitUntil: () => {} });
    return shown.mock.calls[0][1] as { tag?: string; renotify: boolean };
  }

  it("alerts again when a notification replaces an older one", () => {
    expect(show({ title: "Today's verse", tag: "daily-reminder" })).toMatchObject({
      tag: "daily-reminder",
      renotify: true,
    });
  });

  it("only asks to alert again when there is a tag (browsers require one)", () => {
    expect(show({ title: "Hello" }).renotify).toBe(false);
  });
});
