// Saving error reports, run against the Firestore emulator (npm run
// test:rules) with the Admin SDK, as the server does. Calls the real
// /api/error handler.

import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

// Its own emulator project, apart from the other tests
const app = initializeApp({ projectId: "demo-devo-reflect-errors" }, "errors");
const mockDb = getFirestore(app);
jest.mock("@/api/_lib/admin", () => ({ adminDb: () => mockDb }));

import { POST } from "@/api/error";
import { DAILY_LIMIT, deleteOldReports } from "@/api/_lib/errorStore";
import { getPHTDateString } from "@/src/utils/dailyVerse";

const report = (message: string) => ({
  kind: "crash",
  message,
  stack: "at x",
  screen: "/journal",
  build: "entry-a.js",
  userAgent: "Chrome",
});
const post = (body: unknown) =>
  POST(
    new Request("https://example.com/api/error", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
const all = async (name: string) => (await mockDb.collection(name).get()).docs;

beforeAll(() => jest.spyOn(console, "error").mockImplementation(() => {}));
afterEach(async () => {
  for (const name of ["errorReports", "errorReportDays"]) {
    for (const d of await all(name)) await d.ref.delete();
  }
});
afterAll(() => deleteApp(app));

it("saves a report once and counts repeats", async () => {
  expect((await post(report("boom"))).status).toBe(204);
  await post({ ...report("boom"), userAgent: "Safari" });
  await post(report("another"));

  const saved = (await all("errorReports")).map((d) => d.data());
  expect(saved).toHaveLength(2);
  expect(saved.find((r) => r.message === "boom")).toMatchObject({ count: 2, screen: "/journal" });
});

it("refuses bad or oversized input", async () => {
  expect((await post("not json")).status).toBe(400);
  expect((await post({ kind: "crash" })).status).toBe(400);
  expect((await post("x".repeat(20_000))).status).toBe(413);
  expect(await all("errorReports")).toHaveLength(0);
});

it("stops saving at the daily limit", async () => {
  await mockDb.collection("errorReportDays").doc(getPHTDateString()).set({ total: DAILY_LIMIT });
  expect((await post(report("boom"))).status).toBe(429);
  expect(await all("errorReports")).toHaveLength(0);
});

it("deletes reports older than 30 days, keeping the rest", async () => {
  for (const day of ["2026-10-01", "2026-10-30", "2026-10-31", "2026-11-30"]) {
    await mockDb.collection("errorReports").doc(`${day}_abc`).set({ day });
    await mockDb.collection("errorReportDays").doc(day).set({ total: 1 });
  }
  expect(await deleteOldReports("2026-11-30")).toBe(4);
  expect((await all("errorReports")).map((d) => d.id)).toEqual(["2026-10-31_abc", "2026-11-30_abc"]);
  expect((await all("errorReportDays")).map((d) => d.id)).toEqual(["2026-10-31", "2026-11-30"]);
});
