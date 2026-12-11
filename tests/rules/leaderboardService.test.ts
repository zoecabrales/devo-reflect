// The leaderboard service against the Firestore emulator with the app's real
// rules: what the app writes has to be what the rules allow.

import { initializeTestEnvironment, RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { boardId, dayNumber } from "@/src/features/leaderboard/boardRules";
import { doc, setDoc, setLogLevel } from "firebase/firestore";
import { readFileSync } from "fs";
import { resolve } from "path";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

// The service talks to whichever Firestore the test sets
let mockDb: unknown;
jest.mock("@/src/services/firebase", () => ({
  __esModule: true,
  default: {},
  get db() {
    return mockDb;
  },
}));

import {
  deleteBoardData,
  joinBoard,
  loadBoard,
  loadMyEntry,
  recordDevotion,
  retryDevotion,
} from "@/src/services/leaderboard";

const rules = () => readFileSync(resolve(__dirname, "../../firestore.rules"), "utf8");
let env: RulesTestEnvironment;

beforeAll(async () => {
  setLogLevel("error");
  env = await initializeTestEnvironment({
    projectId: "demo-devo-reflect-board",
    firestore: { rules: rules() },
  });
});
afterEach(() => env.clearFirestore());
afterAll(() => env.cleanup());

function signIn(uid: string) {
  mockDb = env
    .authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true })
    .firestore();
}

const seed = (uid: string, name: string, recent: number[]) =>
  env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "leaderboard", boardId(uid)), {
      name,
      recent,
      lastDay: recent[recent.length - 1] ?? 0,
    });
  });

it("joins, counts today once and ranks", async () => {
  const today = dayNumber(Date.now());
  await seed("bob", "Bob", [today - 2, today - 1]);
  await seed("old", "Long ago", [today - 40]);
  signIn("alice");
  await joinBoard("alice", "  Alice  ");
  expect(await loadBoard()).toMatchObject([{ name: "Bob", score: 2 }]);
  await recordDevotion("alice");
  await recordDevotion("alice");
  expect((await loadMyEntry("alice"))?.recent).toEqual([today]);
  expect((await loadBoard()).map((r) => r.name)).toEqual(["Bob", "Alice"]);
});

it("counts today on joining when the devotion is already done", async () => {
  signIn("carol");
  await recordDevotion("carol");
  await joinBoard("carol", "Carol");
  expect((await loadMyEntry("carol"))?.recent).toEqual([dayNumber(Date.now())]);
  // Joining again, as from a second device, changes nothing
  await joinBoard("carol", "Another name");
  expect((await loadMyEntry("carol"))?.name).toBe("Carol");
});

it("catches up a devotion that did not reach the server", async () => {
  signIn("gil");
  await recordDevotion("gil"); // Not on the board yet
  const today = dayNumber(Date.now());
  await seed("hal", "Hal", [today - 1]);
  signIn("hal");
  await retryDevotion("hal"); // No devotion on this device
  expect((await loadMyEntry("hal"))?.recent).toEqual([today - 1]);
});

it("adds today to a full month", async () => {
  const today = dayNumber(Date.now());
  await seed("dan", "Dan", Array.from({ length: 30 }, (_, i) => today - 30 + i));
  signIn("dan");
  await recordDevotion("dan");
  const recent = (await loadMyEntry("dan"))!.recent;
  expect(recent).toHaveLength(30);
  expect(recent[29]).toBe(today);
});

it("does nothing for someone who has not joined", async () => {
  signIn("erin");
  await recordDevotion("erin");
  expect(await loadMyEntry("erin")).toBeNull();
});

it("removes the entry with the account, also before the rules are deployed", async () => {
  signIn("fay");
  await joinBoard("fay", "Fay");
  await deleteBoardData("fay");
  expect(await loadMyEntry("fay")).toBeNull();

  const without = rules().replace("match /leaderboard/{entryId}", "match /notDeployed/{entryId}");
  expect(without).not.toBe(rules());
  const old = await initializeTestEnvironment({
    projectId: "demo-devo-reflect-board-before",
    firestore: { rules: without },
  });
  try {
    mockDb = old.authenticatedContext("fay").firestore();
    await deleteBoardData("fay");
  } finally {
    await old.cleanup();
  }
});
