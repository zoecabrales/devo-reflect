// Seed gifting, run against the Firestore emulator (npm run test:rules) with
// the app's real security rules. These call the real services, so they check
// that a seed is never lost or doubled on its way between two people.

import { initializeTestEnvironment, RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, setDoc, setLogLevel } from "firebase/firestore";
import { readFileSync } from "fs";
import { resolve } from "path";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("@/src/services/notifications", () => ({ notifyBrethren: () => {} }));
jest.mock("@/src/services/errorReports", () => ({ reportError: () => {} }));

// The services talk to whichever Firestore and user the test sets
let mockDb: unknown;
const mockAuth: { currentUser: { uid: string; email: string } | null } = { currentUser: null };
jest.mock("@/src/services/firebase", () => ({
  __esModule: true,
  default: {},
  get auth() {
    return mockAuth;
  },
  get db() {
    return mockDb;
  },
}));

import { deleteConnectionData, loadConnections, removeConnection } from "@/src/services/connections";
import { acceptGift, declineGift, sendSeed, syncGifts, takeBackGift } from "@/src/services/seedGifts";

let env: RulesTestEnvironment;
const databases = new Map<string, unknown>();

beforeAll(async () => {
  setLogLevel("error");
  env = await initializeTestEnvironment({
    projectId: "demo-devo-reflect-gifts",
    firestore: {
      rules: readFileSync(resolve(__dirname, "../../firestore.rules"), "utf8"),
    },
  });
});

afterEach(() => env.clearFirestore());
afterAll(() => env.cleanup());

/** Switches the app to `uid`, a verified user. */
function signIn(uid: string) {
  const email = `${uid}@example.com`;
  if (!databases.has(uid)) {
    databases.set(uid, env.authenticatedContext(uid, { email, email_verified: true }).firestore());
  }
  mockDb = databases.get(uid);
  mockAuth.currentUser = { uid, email };
}

async function admin<T>(work: (db: never) => Promise<T>): Promise<T> {
  let result!: T;
  await env.withSecurityRulesDisabled(async (ctx) => {
    result = await work(ctx.firestore() as never);
  });
  return result;
}

const garden = (uid: string, pouch: string[]) =>
  admin((db) =>
    setDoc(doc(db, "users", uid, "garden", "main"), {
      lastWateredOn: "2026-12-10",
      plants: [],
      pouch,
    }),
  );
const pouchOf = (uid: string) =>
  admin(async (db) => (await getDoc(doc(db, "users", uid, "garden", "main"))).data()?.pouch);
const giftIds = () => admin(async (db) => (await getDocs(collection(db, "seedGifts"))).docs.map((d) => d.id));

/** Alice and Bob are Brethren; Alice has a fig seed and a wheat seed. */
beforeEach(async () => {
  await admin((db) =>
    setDoc(doc(db, "connections", "alice_bob"), {
      members: ["alice", "bob"],
      names: { alice: "Alice", bob: "Bob" },
      createdAt: 1,
    }),
  );
  await garden("alice", ["fig", "wheat"]);
});

/** Alice sends Bob her fig seed; gives the gift's id. */
async function sendFig(): Promise<string> {
  signIn("alice");
  expect(await sendSeed("alice", "Alice", "bob", 0, "fig")).toBe(true);
  expect(await pouchOf("alice")).toEqual(["wheat"]);
  const [id] = await giftIds();
  return id;
}

it("moves a seed from one pouch to the other, once", async () => {
  const id = await sendFig();
  signIn("bob");
  expect((await syncGifts("bob")).incoming).toMatchObject([{ id, name: "Alice", species: "fig" }]);
  expect(await acceptGift("bob", id)).toBe("ok");
  expect(await pouchOf("bob")).toEqual(["fig"]);
  expect(await giftIds()).toEqual([]);
  expect(await acceptGift("bob", id)).toBe("gone");
  signIn("alice");
  expect(await takeBackGift("alice", id)).toBe("gone");
  expect(await pouchOf("alice")).toEqual(["wheat"]);
  expect(await pouchOf("bob")).toEqual(["fig"]);
});

it("does not send a seed that is no longer there", async () => {
  signIn("alice");
  expect(await sendSeed("alice", "Alice", "bob", 0, "cedar")).toBe(false);
  expect(await giftIds()).toEqual([]);
});

it("keeps the seed in the pouch when it cannot be sent", async () => {
  signIn("alice");
  await expect(sendSeed("alice", "Alice", "carol", 0, "fig")).rejects.toThrow();
  expect(await pouchOf("alice")).toEqual(["fig", "wheat"]);
});

it("returns a declined seed to the sender", async () => {
  const id = await sendFig();
  signIn("bob");
  expect(await declineGift("bob", id)).toBe("ok");
  expect(await acceptGift("bob", id)).toBe("gone");
  signIn("alice");
  expect(await syncGifts("alice")).toMatchObject({ returned: 1, sent: [] });
  expect(await pouchOf("alice")).toEqual(["wheat", "fig"]);
  expect(await giftIds()).toEqual([]);
});

it("keeps a gift waiting while a pouch is full, on either side", async () => {
  const full = Array(5).fill("olive");
  const id = await sendFig();
  await garden("bob", full);
  signIn("bob");
  expect(await acceptGift("bob", id)).toBe("full");
  expect(await declineGift("bob", id)).toBe("ok");
  await garden("alice", full);
  signIn("alice");
  expect(await syncGifts("alice")).toMatchObject({ returned: 0, sent: [{ id, status: "declined" }] });
  expect(await giftIds()).toEqual([id]);
});

it("leaves a waiting gift alone while the two are connected", async () => {
  const id = await sendFig();
  expect(await syncGifts("alice")).toMatchObject({ returned: 0, sent: [{ id, name: "Bob" }] });
});

it.each(["alice", "bob"])("returns the seed when %s removes the connection", async (who) => {
  await sendFig();
  signIn(who);
  await removeConnection((await loadConnections())[0]);
  signIn("bob");
  expect((await syncGifts("bob")).incoming).toEqual([]);
  signIn("alice");
  expect((await syncGifts("alice")).returned).toBe(1);
  expect(await pouchOf("alice")).toEqual(["wheat", "fig"]);
});

it("will not accept a seed after the connection is gone", async () => {
  const id = await sendFig();
  signIn("alice");
  await removeConnection((await loadConnections())[0]);
  signIn("bob");
  expect(await acceptGift("bob", id)).toBe("gone");
  expect(await pouchOf("bob")).toBeUndefined();
  expect(await giftIds()).toEqual([id]);
});

it("leaves other people's gifts waiting when you remove someone", async () => {
  await sendFig();
  await admin((db) =>
    setDoc(doc(db, "seedGifts", "from-carol"), {
      fromUid: "carol",
      fromName: "Carol",
      toUid: "bob",
      species: "wheat",
      status: "pending",
      createdAt: 1,
    }),
  );
  signIn("bob");
  await removeConnection((await loadConnections())[0]);
  const status = await admin(async (db) => (await getDoc(doc(db, "seedGifts", "from-carol"))).data()?.status);
  expect(status).toBe("pending");
});

it("still removes connections and accounts before the gift rules are deployed", async () => {
  const rules = readFileSync(resolve(__dirname, "../../firestore.rules"), "utf8");
  const without = rules.replace("match /seedGifts/{giftId}", "match /notDeployed/{giftId}");
  expect(without).not.toBe(rules);
  const old = await initializeTestEnvironment({
    projectId: "demo-devo-reflect-gifts-before",
    firestore: { rules: without },
  });
  try {
    await old.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "connections", "alice_bob"), {
        members: ["alice", "bob"],
        names: {},
        createdAt: 1,
      });
    });
    mockDb = old.authenticatedContext("alice", { email: "alice@example.com", email_verified: true }).firestore();
    mockAuth.currentUser = { uid: "alice", email: "alice@example.com" };
    await removeConnection((await loadConnections())[0]);
    await deleteConnectionData("alice", "alice@example.com");
  } finally {
    await old.cleanup();
  }
});

it("returns the seed when the receiver deletes their account", async () => {
  await sendFig();
  signIn("bob");
  await deleteConnectionData("bob", "bob@example.com");
  signIn("alice");
  expect((await syncGifts("alice")).returned).toBe(1);
  expect(await pouchOf("alice")).toEqual(["wheat", "fig"]);
});

it("deletes the seeds you sent with your account", async () => {
  await sendFig();
  signIn("alice");
  await deleteConnectionData("alice", "alice@example.com");
  expect(await giftIds()).toEqual([]);
});
