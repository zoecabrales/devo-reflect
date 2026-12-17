// Firestore security rules, tested in the emulator (npm run test:rules).
// Each test signs in as a made-up user and checks what the rules in
// firestore.rules allow. Nothing here touches the real database.

import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  setLogLevel,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { boardId, dayNumber } from "@/src/features/leaderboard/boardRules";
import { readFileSync } from "fs";
import { resolve } from "path";

let env: RulesTestEnvironment;

const ALICE = { uid: "alice", email: "alice@example.com" };
const BOB = { uid: "bob", email: "bob@example.com" };
const CAROL = { uid: "carol", email: "carol@example.com" };

/** Firestore as a signed-in user (email verified unless said otherwise). */
function as(user: { uid: string; email: string }, verified = true) {
  return env
    .authenticatedContext(user.uid, { email: user.email, email_verified: verified })
    .firestore();
}
const signedOut = () => env.unauthenticatedContext().firestore();

/** Writes documents directly, ignoring the rules (test setup). */
async function seed(path: string, data: Record<string, unknown>) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), path), data);
  });
}

beforeAll(async () => {
  // Refused writes are expected here; don't log each one as a warning
  setLogLevel("error");
  env = await initializeTestEnvironment({
    // Set RULES_PROJECT_ID to leave a running emulator's app data alone
    projectId: process.env.RULES_PROJECT_ID ?? "demo-devo-reflect",
    firestore: {
      rules: readFileSync(resolve(__dirname, "../../firestore.rules"), "utf8"),
    },
  });
});

afterEach(() => env.clearFirestore());
afterAll(() => env.cleanup());

// ── Personal data ────────────────────────────────────────────────────────────

describe("users/{uid}/…", () => {
  const entry = "users/alice/journal/entry1";

  it("lets you read and write your own data", async () => {
    const db = as(ALICE);
    await assertSucceeds(setDoc(doc(db, entry), { text: "Grateful today" }));
    await assertSucceeds(getDoc(doc(db, entry)));
    await assertSucceeds(deleteDoc(doc(db, entry)));
  });

  it("covers every collection, including ones added later", async () => {
    await assertSucceeds(
      setDoc(doc(as(ALICE), "users/alice/anything-new/x"), { a: 1 }),
    );
  });

  it("keeps your data from other users", async () => {
    await seed(entry, { text: "Private prayer" });
    const db = as(BOB);
    await assertFails(getDoc(doc(db, entry)));
    await assertFails(setDoc(doc(db, entry), { text: "edited" }));
    await assertFails(deleteDoc(doc(db, entry)));
    await assertFails(setDoc(doc(db, "users/alice/journal/new"), { text: "x" }));
  });

  it("keeps your data from signed-out visitors", async () => {
    await seed(entry, { text: "Private prayer" });
    await assertFails(getDoc(doc(signedOut(), entry)));
  });
});

// ── Garden (kept by the server) ──────────────────────────────────────────────

describe("gardens/{uid}", () => {
  const path = "gardens/alice";
  const saved = { lastWateredOn: "2026-01-01", plants: [], pouch: [] };

  it("is readable by its owner only", async () => {
    await seed(path, saved);
    await assertSucceeds(getDoc(doc(as(ALICE), path)));
    await assertFails(getDoc(doc(as(BOB), path)));
    await assertFails(getDoc(doc(signedOut(), path)));
  });

  it("can't be written from the app, by anyone", async () => {
    const db = as(ALICE);
    await assertFails(setDoc(doc(db, path), saved));
    await seed(path, saved);
    await assertFails(updateDoc(doc(db, path), { pouch: ["tamarisk"] }));
    await assertFails(deleteDoc(doc(db, path)));
    await assertFails(setDoc(doc(as(BOB), path), saved));
  });
});

// ── Brethren: requests ───────────────────────────────────────────────────────

describe("connectionRequests", () => {
  const request = (overrides: Record<string, unknown> = {}) => ({
    fromUid: "alice",
    fromName: "Alice",
    fromEmail: "alice@example.com",
    toEmail: "bob@example.com",
    createdAt: 1,
    ...overrides,
  });
  const id = "alice_bob@example.com";

  it("lets a verified user send a request", async () => {
    await assertSucceeds(setDoc(doc(as(ALICE), "connectionRequests", id), request()));
  });

  it("needs a verified email", async () => {
    await assertFails(
      setDoc(doc(as(ALICE, false), "connectionRequests", id), request()),
    );
  });

  it("rejects a request pretending to be from someone else", async () => {
    await assertFails(
      setDoc(doc(as(CAROL), "connectionRequests", id), request()),
    );
    await assertFails(
      setDoc(
        doc(as(ALICE), "connectionRequests", id),
        request({ fromEmail: "carol@example.com" }),
      ),
    );
  });

  it("rejects a badly formed request", async () => {
    const db = as(ALICE);
    // Id doesn't match sender + email
    await assertFails(setDoc(doc(db, "connectionRequests", "whatever"), request()));
    // Email not lower case
    await assertFails(
      setDoc(
        doc(db, "connectionRequests", "alice_Bob@example.com"),
        request({ toEmail: "Bob@example.com" }),
      ),
    );
    // To yourself
    await assertFails(
      setDoc(
        doc(db, "connectionRequests", "alice_alice@example.com"),
        request({ toEmail: "alice@example.com" }),
      ),
    );
    // Extra fields
    await assertFails(
      setDoc(doc(db, "connectionRequests", id), request({ admin: true })),
    );
    // Name too long
    await assertFails(
      setDoc(doc(db, "connectionRequests", id), request({ fromName: "x".repeat(101) })),
    );
  });

  it("can't be overwritten once sent", async () => {
    await seed(`connectionRequests/${id}`, request());
    await assertFails(
      setDoc(doc(as(ALICE), "connectionRequests", id), request({ createdAt: 2 })),
    );
  });

  it("is visible only to the sender and the person it was sent to", async () => {
    await seed(`connectionRequests/${id}`, request());
    await assertSucceeds(getDoc(doc(as(ALICE), "connectionRequests", id)));
    await assertSucceeds(getDoc(doc(as(BOB), "connectionRequests", id)));
    await assertFails(getDoc(doc(as(CAROL), "connectionRequests", id)));
  });

  it("can be declined by the recipient, but not removed by others", async () => {
    await seed(`connectionRequests/${id}`, request());
    await assertFails(deleteDoc(doc(as(CAROL), "connectionRequests", id)));
    await assertSucceeds(deleteDoc(doc(as(BOB), "connectionRequests", id)));
  });
});

// ── Brethren: connections ────────────────────────────────────────────────────

describe("connections", () => {
  const connection = (overrides: Record<string, unknown> = {}) => ({
    members: ["alice", "bob"],
    names: { alice: "Alice", bob: "Bob" },
    requesterId: "alice",
    accepterId: "bob",
    createdAt: 1,
    ...overrides,
  });
  const seedRequest = () =>
    seed("connectionRequests/alice_bob@example.com", {
      fromUid: "alice",
      fromName: "Alice",
      fromEmail: "alice@example.com",
      toEmail: "bob@example.com",
      createdAt: 1,
    });

  it("lets the recipient accept a pending request", async () => {
    await seedRequest();
    await assertSucceeds(
      setDoc(doc(as(BOB), "connections", "alice_bob"), connection()),
    );
  });

  it("can't be created without a request", async () => {
    await assertFails(setDoc(doc(as(BOB), "connections", "alice_bob"), connection()));
  });

  it("can't be created by the sender or a stranger", async () => {
    await seedRequest();
    // The sender accepting their own request
    await assertFails(
      setDoc(
        doc(as(ALICE), "connections", "alice_bob"),
        connection({ requesterId: "bob", accepterId: "alice" }),
      ),
    );
    // Someone else joining it
    await assertFails(
      setDoc(
        doc(as(CAROL), "connections", "alice_carol"),
        connection({ members: ["alice", "carol"], accepterId: "carol" }),
      ),
    );
  });

  it("needs members in order and a matching id", async () => {
    await seedRequest();
    await assertFails(
      setDoc(
        doc(as(BOB), "connections", "bob_alice"),
        connection({ members: ["bob", "alice"] }),
      ),
    );
    await assertFails(setDoc(doc(as(BOB), "connections", "other"), connection()));
  });

  it("is visible to and removable by its two members only", async () => {
    await seed("connections/alice_bob", connection());
    await assertSucceeds(getDoc(doc(as(ALICE), "connections", "alice_bob")));
    await assertFails(getDoc(doc(as(CAROL), "connections", "alice_bob")));
    await assertFails(deleteDoc(doc(as(CAROL), "connections", "alice_bob")));
    await assertSucceeds(deleteDoc(doc(as(BOB), "connections", "alice_bob")));
  });

  it("can't be edited", async () => {
    await seed("connections/alice_bob", connection());
    await assertFails(
      updateDoc(doc(as(ALICE), "connections", "alice_bob"), {
        members: ["alice", "carol"],
      }),
    );
  });
});

// ── Brethren: shared verses ──────────────────────────────────────────────────

describe("sharedVerses", () => {
  const share = (overrides: Record<string, unknown> = {}) => ({
    authorId: "alice",
    authorName: "Alice",
    bookId: "john",
    bookLabel: "John",
    chapter: 3,
    verse: 16,
    verses: [16],
    text: "For God so loved the world…",
    version: "ESV",
    note: "This encouraged me",
    visibleTo: ["bob", "carol"],
    createdAt: 1,
    ...overrides,
  });
  const ref = (db: ReturnType<typeof as>) => doc(db, "sharedVerses", "s1");

  it("lets a verified user share with their connections", async () => {
    await assertSucceeds(setDoc(ref(as(ALICE)), share()));
  });

  it("rejects a share that is badly formed or not yours", async () => {
    await assertFails(setDoc(ref(as(BOB)), share()));
    await assertFails(setDoc(ref(as(ALICE)), share({ visibleTo: ["alice", "bob"] })));
    await assertFails(setDoc(ref(as(ALICE)), share({ note: "x".repeat(501) })));
    await assertFails(setDoc(ref(as(ALICE)), share({ pinned: true })));
    await assertFails(setDoc(ref(as(ALICE, false)), share()));
  });

  it("is visible to the author and the people it was shared with", async () => {
    await seed("sharedVerses/s1", share({ visibleTo: ["bob"] }));
    await assertSucceeds(getDoc(ref(as(ALICE))));
    await assertSucceeds(getDoc(ref(as(BOB))));
    await assertFails(getDoc(ref(as(CAROL))));
  });

  it("lets a reader remove only themselves", async () => {
    await seed("sharedVerses/s1", share());
    await assertSucceeds(updateDoc(ref(as(BOB)), { visibleTo: ["carol"] }));
    await seed("sharedVerses/s1", share());
    // Removing someone else, or adding someone
    await assertFails(updateDoc(ref(as(BOB)), { visibleTo: ["bob"] }));
    await assertFails(updateDoc(ref(as(BOB)), { visibleTo: ["bob", "carol", "dave"] }));
    // Changing the text
    await assertFails(updateDoc(ref(as(BOB)), { text: "changed" }));
  });

  it("lets the author narrow who sees it, but not widen it", async () => {
    await seed("sharedVerses/s1", share({ visibleTo: ["bob"] }));
    await assertFails(updateDoc(ref(as(ALICE)), { visibleTo: ["bob", "carol"] }));
    await assertSucceeds(updateDoc(ref(as(ALICE)), { visibleTo: [] }));
  });

  it("can be deleted by the author only", async () => {
    await seed("sharedVerses/s1", share());
    await assertFails(deleteDoc(ref(as(BOB))));
    await assertSucceeds(deleteDoc(ref(as(ALICE))));
  });
});

// ── Brethren: seed gifts ─────────────────────────────────────────────────────

describe("seedGifts", () => {
  const gift = (overrides: Record<string, unknown> = {}) => ({
    fromUid: "alice",
    fromName: "Alice",
    toUid: "bob",
    species: "fig",
    status: "pending",
    createdAt: 1,
    ...overrides,
  });
  const ref = (db: ReturnType<typeof as>) => doc(db, "seedGifts", "g1");
  const connect = (a: string, b: string) =>
    seed(`connections/${a}_${b}`, { members: [a, b] });

  it("can be sent to one of your Brethren, whichever of you sorts first", async () => {
    await connect("alice", "bob");
    await assertSucceeds(setDoc(ref(as(ALICE)), gift()));
    await assertSucceeds(
      setDoc(doc(as(BOB), "seedGifts", "g2"), gift({ fromUid: "bob", toUid: "alice" })),
    );
  });

  it("leaves your pouch and becomes a gift in one write", async () => {
    await connect("alice", "bob");
    const db = as(ALICE);
    const batch = writeBatch(db);
    batch.set(doc(db, "users/alice/garden/main"), { pouch: [] });
    batch.set(ref(db), gift());
    await assertSucceeds(batch.commit());
  });

  it("can't be sent to someone you aren't connected to", async () => {
    await assertFails(setDoc(ref(as(ALICE)), gift()));
    await connect("alice", "carol");
    await assertFails(setDoc(ref(as(ALICE)), gift()));
  });

  it("rejects a gift that is badly formed or not from you", async () => {
    await connect("alice", "bob");
    const db = as(ALICE);
    await assertFails(setDoc(ref(as(CAROL)), gift()));
    await assertFails(setDoc(ref(as(BOB)), gift()));
    await assertFails(setDoc(ref(as(ALICE, false)), gift()));
    await assertFails(setDoc(ref(db), gift({ toUid: "alice" })));
    await assertFails(setDoc(ref(db), gift({ toUid: 7 })));
    await assertFails(setDoc(ref(db), gift({ status: "declined" })));
    await assertFails(setDoc(ref(db), gift({ species: "" })));
    await assertFails(setDoc(ref(db), gift({ species: "x".repeat(41) })));
    await assertFails(setDoc(ref(db), gift({ species: 3 })));
    await assertFails(setDoc(ref(db), gift({ fromName: "x".repeat(101) })));
    await assertFails(setDoc(ref(db), gift({ createdAt: "today" })));
    await assertFails(setDoc(ref(db), gift({ extra: true })));
  });

  it("is visible to the two people only", async () => {
    await seed("seedGifts/g1", gift());
    await assertSucceeds(getDoc(ref(as(ALICE))));
    await assertSucceeds(getDoc(ref(as(BOB))));
    await assertFails(getDoc(ref(as(CAROL))));
    await assertFails(getDoc(ref(signedOut())));
    const mine = (user: typeof ALICE, field: string) =>
      getDocs(query(collection(as(user), "seedGifts"), where(field, "==", user.uid)));
    await assertSucceeds(mine(ALICE, "fromUid"));
    await assertSucceeds(mine(BOB, "toUid"));
    await assertFails(getDocs(collection(as(CAROL), "seedGifts")));
    await assertFails(
      getDocs(query(collection(as(CAROL), "seedGifts"), where("toUid", "==", "bob"))),
    );
  });

  it("reads as empty once it is gone", async () => {
    await assertSucceeds(getDoc(ref(as(ALICE))));
    await assertFails(getDoc(ref(signedOut())));
  });

  it("can only be marked declined, and only by the receiver", async () => {
    await seed("seedGifts/g1", gift());
    await assertFails(updateDoc(ref(as(ALICE)), { status: "declined" }));
    await assertFails(updateDoc(ref(as(CAROL)), { status: "declined" }));
    await assertFails(updateDoc(ref(as(BOB)), { species: "cedar" }));
    await assertFails(updateDoc(ref(as(BOB)), { status: "declined", species: "cedar" }));
    await assertFails(updateDoc(ref(as(BOB)), { toUid: "carol" }));
    await assertSucceeds(updateDoc(ref(as(BOB)), { status: "declined" }));
    // and not back again
    await assertFails(updateDoc(ref(as(BOB)), { status: "pending" }));
  });

  it("can be deleted by the sender at any time, even after disconnecting", async () => {
    await seed("seedGifts/g1", gift({ status: "declined" }));
    await assertFails(deleteDoc(ref(as(CAROL))));
    await assertSucceeds(deleteDoc(ref(as(ALICE))));
    await seed("seedGifts/g1", gift());
    await assertSucceeds(deleteDoc(ref(as(ALICE))));
  });

  it("is closed to an unverified or signed-out participant", async () => {
    await connect("alice", "bob");
    await seed("seedGifts/g1", gift());
    for (const db of [as(BOB, false), signedOut()]) {
      await assertFails(getDoc(ref(db)));
      await assertFails(getDoc(doc(db, "seedGifts", "gone")));
      await assertFails(getDocs(query(collection(db, "seedGifts"), where("toUid", "==", "bob"))));
      await assertFails(updateDoc(ref(db), { status: "declined" }));
      await assertFails(deleteDoc(ref(db)));
    }
  });

  it("can't be accepted once the two are no longer connected", async () => {
    await seed("seedGifts/g1", gift());
    await assertFails(deleteDoc(ref(as(BOB))));
    // but can still be handed back
    await assertSucceeds(updateDoc(ref(as(BOB)), { status: "declined" }));
  });

  it("can be deleted by the receiver only while it waits for them", async () => {
    await connect("alice", "bob");
    await seed("seedGifts/g1", gift({ status: "declined" }));
    await assertFails(deleteDoc(ref(as(BOB))));
    await seed("seedGifts/g1", gift());
    await assertSucceeds(deleteDoc(ref(as(BOB))));
  });
});

// ── Leaderboard ──────────────────────────────────────────────────────────────

describe("leaderboard", () => {
  // The server's day, as the rules work it out
  const today = () => dayNumber(Date.now());
  const entry = (overrides: Record<string, unknown> = {}) => ({
    name: "Alice",
    recent: [],
    lastDay: 0,
    joinedAt: serverTimestamp(),
    ...overrides,
  });
  const ref = (db: ReturnType<typeof as>, uid = "alice") =>
    doc(db, "leaderboard", boardId(uid));
  const seeded = (recent: number[]) =>
    seed(`leaderboard/${boardId("alice")}`, {
      name: "Alice",
      recent,
      lastDay: recent[recent.length - 1] ?? 0,
      joinedAt: new Date(),
    });

  it("can be joined with nothing counted, or with today", async () => {
    await assertSucceeds(setDoc(ref(as(ALICE)), entry()));
    await assertSucceeds(
      setDoc(ref(as(BOB), "bob"), entry({ recent: [today()], lastDay: today() })),
    );
  });

  it("can't be joined with a head start, a bad name or for someone else", async () => {
    const db = as(ALICE);
    const day = today();
    await assertFails(setDoc(ref(db), entry({ recent: [day - 1, day], lastDay: day })));
    await assertFails(setDoc(ref(db), entry({ recent: [day - 1], lastDay: day - 1 })));
    await assertFails(setDoc(ref(db), entry({ recent: [day + 1], lastDay: day + 1 })));
    await assertFails(setDoc(ref(db), entry({ lastDay: day })));
    await assertFails(setDoc(ref(db), entry({ name: "" })));
    await assertFails(setDoc(ref(db), entry({ name: "   " })));
    await assertFails(setDoc(ref(db), entry({ name: "x".repeat(31) })));
    await assertFails(setDoc(ref(db), entry({ name: 5 })));
    await assertFails(setDoc(ref(db), entry({ joinedAt: 1 })));
    await assertFails(setDoc(ref(db), entry({ score: 99 })));
    await assertFails(setDoc(ref(db, "bob"), entry()));
    await assertFails(setDoc(ref(as(ALICE, false)), entry()));
  });

  it("gains today once", async () => {
    const day = today();
    await seeded([day - 3]);
    await assertSucceeds(updateDoc(ref(as(ALICE)), { recent: [day - 3, day], lastDay: day }));
    await assertFails(updateDoc(ref(as(ALICE)), { recent: [day - 3, day, day], lastDay: day }));
  });

  it("gains its first day", async () => {
    await seeded([]);
    await assertSucceeds(updateDoc(ref(as(ALICE)), { recent: [today()], lastDay: today() }));
  });

  it("keeps the last 30 days only", async () => {
    const day = today();
    const full = Array.from({ length: 30 }, (_, i) => day - 30 + i);
    await seeded(full);
    await assertFails(updateDoc(ref(as(ALICE)), { recent: [...full, day], lastDay: day }));
    await assertSucceeds(
      updateDoc(ref(as(ALICE)), { recent: [...full.slice(1), day], lastDay: day }),
    );
  });

  it("can't be filled in, jumped ahead or edited", async () => {
    const day = today();
    await seeded([day - 5]);
    const db = as(ALICE);
    const bad = [
      { recent: [day - 5, day - 1], lastDay: day - 1 },
      { recent: [day - 5, day + 1], lastDay: day + 1 },
      { recent: [day - 5, day - 1, day], lastDay: day },
      { recent: [day], lastDay: day },
      { recent: [day - 6, day], lastDay: day },
      { name: "Champion" },
      { recent: [day - 5, day], lastDay: day, name: "Champion" },
      { joinedAt: serverTimestamp() },
    ];
    for (const change of bad) await assertFails(updateDoc(ref(db), change));
    await assertFails(updateDoc(ref(as(BOB)), { recent: [day - 5, day], lastDay: day }));
  });

  it("is open to verified users, and only its owner can leave", async () => {
    await seeded([today()]);
    await assertSucceeds(getDoc(ref(as(BOB))));
    await assertSucceeds(
      getDocs(query(collection(as(BOB), "leaderboard"), where("lastDay", ">", today() - 30))),
    );
    await assertFails(getDoc(ref(as(BOB, false))));
    await assertFails(getDoc(ref(signedOut())));
    await assertFails(deleteDoc(ref(as(BOB))));
    // Leaving needs no verified email, so an account can always be deleted
    await assertSucceeds(deleteDoc(ref(as(ALICE, false))));
  });

  it("stays closed to someone banned, who cannot lift the ban", async () => {
    await seed(`leaderboardBans/${boardId("alice")}`, {});
    await assertFails(setDoc(ref(as(ALICE)), entry()));
    await seeded([]);
    await assertFails(updateDoc(ref(as(ALICE)), { recent: [today()], lastDay: today() }));
    await assertFails(deleteDoc(doc(as(ALICE), `leaderboardBans/${boardId("alice")}`)));
    await assertFails(setDoc(doc(as(BOB), "leaderboardBans/carol"), {}));
    // They can still take their entry down
    await assertFails(getDoc(doc(as(ALICE), `leaderboardBans/${boardId("alice")}`)));
    await assertSucceeds(deleteDoc(ref(as(ALICE))));
  });

  it("is saved under a scramble of the account id, not the id", async () => {
    await assertFails(setDoc(doc(as(ALICE), "leaderboard/alice"), entry()));
  });

  it("can't be written over, or cleared and re-joined for a second day", async () => {
    const day = today();
    await seeded([day - 2, day]);
    await assertFails(setDoc(ref(as(ALICE)), entry()));
    await assertFails(setDoc(ref(as(ALICE)), entry({ name: "Champion" })));
    await assertSucceeds(deleteDoc(ref(as(ALICE))));
    // A new entry can hold today at most, so nothing is gained
    await assertFails(
      setDoc(ref(as(ALICE)), entry({ recent: [day - 2, day], lastDay: day })),
    );
  });

  it("is closed to unverified and signed-out users", async () => {
    await seeded([]);
    await assertFails(updateDoc(ref(as(ALICE, false)), { recent: [today()], lastDay: today() }));
    await assertFails(setDoc(ref(signedOut(), "bob"), entry()));
    await assertFails(deleteDoc(ref(signedOut())));
    await assertFails(getDocs(collection(as(BOB, false), "leaderboard")));
  });
});

// ── Notifications ────────────────────────────────────────────────────────────

describe("notification settings and devices", () => {
  const settings = "users/alice/notifications/settings";
  const device = "users/alice/push-subscriptions/device1";

  it("are yours to read and change", async () => {
    const db = as(ALICE);
    await assertSucceeds(setDoc(doc(db, settings), { reminderEnabled: true }));
    await assertSucceeds(setDoc(doc(db, device), { type: "web" }));
    await assertSucceeds(getDoc(doc(db, device)));
    await assertSucceeds(deleteDoc(doc(db, device)));
  });

  it("are hidden from everyone else", async () => {
    await seed(device, { type: "web", subscription: { endpoint: "https://push" } });
    await assertFails(getDoc(doc(as(BOB), device)));
    await assertFails(setDoc(doc(as(BOB), settings), { reminderEnabled: true }));
    await assertFails(getDoc(doc(signedOut(), device)));
  });
});

describe("sentNotifications (server only)", () => {
  it("can't be read or written from the app", async () => {
    await seed("sentNotifications/share_s1", { at: 1 });
    await assertFails(getDoc(doc(as(ALICE), "sentNotifications/share_s1")));
    await assertFails(setDoc(doc(as(ALICE), "sentNotifications/share_s2"), { at: 1 }));
  });
});

describe("error reports (server only)", () => {
  it("can't be read or written from the app", async () => {
    await seed("errorReports/2026-11-30_abc", { message: "boom" });
    for (const db of [as(ALICE), signedOut()]) {
      await assertFails(getDoc(doc(db, "errorReports/2026-11-30_abc")));
      await assertFails(setDoc(doc(db, "errorReports/x"), { message: "spam" }));
      await assertFails(setDoc(doc(db, "errorReportDays/2026-11-30"), { total: 0 }));
    }
  });
});
