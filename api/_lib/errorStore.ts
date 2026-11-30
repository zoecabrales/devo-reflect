// Saves error reports where only the server can reach them (no Firestore rule
// allows the app to). Read them in the Firebase console:
//   errorReports/{day}_{fingerprint}   one per different error per day
//   errorReportDays/{day}              how many arrived that day
// The endpoint takes reports from anyone, so each day stops at a limit.

import { createHash } from "node:crypto";
import type { ErrorReport } from "../../src/utils/errorReport";
import { adminDb } from "./admin";

/** Reports accepted per day (PHT); later ones are dropped. */
export const DAILY_LIMIT = 200;
export const KEEP_DAYS = 30;

/** The same fault, whoever hit it, in whichever browser. */
export function fingerprint(r: ErrorReport): string {
  const where = r.stack.split("\n").slice(0, 3).join("\n");
  return createHash("sha256")
    .update([r.kind, r.message, r.screen, r.build, where].join("\n"))
    .digest("hex")
    .slice(0, 16);
}

/** Saves a report, or counts it against one already saved. False if full. */
export async function saveReport(report: ErrorReport, day: string): Promise<boolean> {
  const db = adminDb();
  const dayRef = db.collection("errorReportDays").doc(day);
  const ref = db.collection("errorReports").doc(`${day}_${fingerprint(report)}`);
  return db.runTransaction(async (t) => {
    const total = (await t.get(dayRef)).data()?.total ?? 0;
    if (total >= DAILY_LIMIT) return false;
    const seen = (await t.get(ref)).data();
    const now = new Date().toISOString();
    t.set(ref, {
      ...report,
      day,
      count: (seen?.count ?? 0) + 1,
      firstSeen: seen?.firstSeen ?? now,
      lastSeen: now,
    });
    t.set(dayRef, { total: total + 1 });
    return true;
  });
}

/** Deletes reports older than KEEP_DAYS (the daily reminder job calls this). */
export async function deleteOldReports(today: string): Promise<number> {
  const cutoff = new Date(Date.parse(`${today}T00:00:00Z`) - KEEP_DAYS * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const db = adminDb();
  let deleted = 0;
  for (const name of ["errorReports", "errorReportDays"]) {
    // Both collections' ids start with the day
    const old = await db
      .collection(name)
      .where("__name__", "<", db.collection(name).doc(cutoff))
      .limit(400)
      .get();
    if (old.empty) continue;
    const batch = db.batch();
    for (const doc of old.docs) batch.delete(doc.ref);
    await batch.commit();
    deleted += old.size;
  }
  return deleted;
}
