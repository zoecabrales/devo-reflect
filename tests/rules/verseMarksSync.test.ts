// Highlight and underline syncing, run against the Firestore emulator
// (npm run test:rules) with the app's real security rules. These call the real
// service, so they catch how Firestore itself treats the writes (merging,
// removing single marks).

import { initializeTestEnvironment, RulesTestEnvironment } from "@firebase/rules-unit-testing";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { doc, getDoc, setDoc, setLogLevel } from "firebase/firestore";
import { readFileSync } from "fs";
import { resolve } from "path";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

// The service talks to whichever Firestore and user the test sets
let mockDb: unknown;
const mockAuth: { currentUser: { uid: string } | null } = { currentUser: null };
jest.mock("@/src/services/firebase", () => ({
  __esModule: true,
  default: {},
  auth: mockAuth,
  get db() {
    return mockDb;
  },
}));

// Each "app" below is a fresh copy of the service, but they must all share one
// copy of Firestore, the one the test environment's databases come from
let mockFirestore: unknown;
jest.mock("firebase/firestore", () => {
  mockFirestore ??= jest.requireActual("firebase/firestore");
  return mockFirestore;
});

import type * as Service from "@/src/services/verseMarks";

let env: RulesTestEnvironment;

beforeAll(async () => {
  setLogLevel("error");
  env = await initializeTestEnvironment({
    // Its own emulator project, so clearFirestore() can't interfere with the
    // other rules tests running at the same time
    projectId: "demo-devo-reflect-verse-marks",
    firestore: {
      rules: readFileSync(resolve(__dirname, "../../firestore.rules"), "utf8"),
    },
  });
});

afterEach(() => env.clearFirestore());
afterAll(() => env.cleanup());

beforeEach(() => AsyncStorage.clear());

/** A freshly opened app signed in as `uid`, with this device's storage. */
function openApp(uid = "alice"): typeof Service {
  mockAuth.currentUser = { uid };
  mockDb = env.authenticatedContext(uid).firestore();
  let service!: typeof Service;
  jest.isolateModules(() => {
    service = require("@/src/services/verseMarks");
  });
  return service;
}

async function stored(bookId: string, uid = "alice") {
  const db = mockDb as never;
  return (await getDoc(doc(db, "users", uid, "verse-marks", bookId))).data();
}

const highlightsOf = async (app: typeof Service) =>
  Object.fromEntries(await app.loadHighlights());
const underlinesOf = async (app: typeof Service) => [...(await app.loadUnderlines())].sort();

/** Another phone: nothing saved on it yet. */
async function newDevice(uid = "alice") {
  await AsyncStorage.clear();
  const app = openApp(uid);
  await app.syncVerseMarks();
  return app;
}

it("shows marks made on one device on another", async () => {
  const phone = openApp();
  await phone.setHighlights(["john-3-16", "john-3-17"], "#FFD966");
  await phone.setUnderlines(["psalms-23-1"], true);
  await phone.flush("alice");

  const tablet = await newDevice();
  expect(await highlightsOf(tablet)).toEqual({
    "john-3-16": "#FFD966",
    "john-3-17": "#FFD966",
  });
  expect(await underlinesOf(tablet)).toEqual(["psalms-23-1"]);
});

it("removes only the mark that was cleared", async () => {
  const app = openApp();
  await app.setHighlights(["john-3-16", "john-3-17"], "#FFD966");
  await app.setUnderlines(["john-3-16"], true);
  await app.flush("alice");

  await app.setHighlights(["john-3-16"], null);
  await app.flush("alice");

  expect(await stored("john")).toEqual({
    highlights: { "3-17": "#FFD966" },
    underlines: { "3-16": true },
  });
});

it("picks up another device's changes when a chapter is opened", async () => {
  const app = openApp();
  await app.syncVerseMarks();
  // Another device highlights one verse and the account already has another
  await setDoc(doc(mockDb as never, "users/alice/verse-marks/john"), {
    highlights: { "3-16": "#E06666" },
  });
  const heard = jest.fn();
  app.onMarksSynced(heard);

  await app.syncVerseMarks("john");

  expect(await highlightsOf(app)).toEqual({ "john-3-16": "#E06666" });
  expect(heard).toHaveBeenCalled();
});

describe("marks saved before syncing existed", () => {
  const seedOld = async () => {
    await AsyncStorage.setItem(
      "@highlighted_verses",
      JSON.stringify([
        ["john-3-16", "#FFD966"],
        ["john-3-17", "#FFD966"],
      ]),
    );
    await AsyncStorage.setItem("@underlined_verses", JSON.stringify(["psalms-23-1"]));
  };

  it("show straight away, then upload without replacing the account's marks", async () => {
    await seedOld();
    const app = openApp();
    await setDoc(doc(mockDb as never, "users/alice/verse-marks/john"), {
      highlights: { "3-16": "#E06666", "1-1": "#93C47D" },
    });
    expect(Object.keys(await highlightsOf(app))).toHaveLength(2);

    await app.syncVerseMarks();

    expect(await stored("john")).toEqual({
      highlights: { "1-1": "#93C47D", "3-16": "#E06666", "3-17": "#FFD966" },
    });
    expect(await stored("psalms")).toEqual({ underlines: { "23-1": true } });
    // Left in place for an older version of the app
    expect(await AsyncStorage.getItem("@highlighted_verses")).toContain("john-3-17");
  });

  it("stay removed once cleared", async () => {
    await seedOld();
    const app = openApp();
    await app.setHighlights(["john-3-16"], null);
    await app.syncVerseMarks();

    expect(Object.keys(await highlightsOf(openApp()))).toEqual(["john-3-17"]);
    expect((await stored("john"))!.highlights).toEqual({ "3-17": "#FFD966" });
  });

  it("go to the first account only, not the next one on the device", async () => {
    await seedOld();
    await openApp("alice").syncVerseMarks();

    const bob = openApp("bob");
    await bob.syncVerseMarks();

    expect(await highlightsOf(bob)).toEqual({});
    expect(await stored("john", "bob")).toBeUndefined();
  });
});

it("keeps each account's marks to itself on a shared device", async () => {
  const alice = openApp("alice");
  await alice.syncVerseMarks();
  await alice.setHighlights(["john-3-16"], "#FFD966");
  await alice.flush("alice");

  expect(await highlightsOf(openApp("bob"))).toEqual({});
  expect(await highlightsOf(openApp("alice"))).toEqual({ "john-3-16": "#FFD966" });
});

it("clears this device's copy when an account is deleted", async () => {
  const app = openApp();
  await app.syncVerseMarks();
  await app.setHighlights(["john-3-16"], "#FFD966");
  await app.flush("alice");

  await app.clearDeviceMarks("alice");

  expect(await highlightsOf(app)).toEqual({});
});
