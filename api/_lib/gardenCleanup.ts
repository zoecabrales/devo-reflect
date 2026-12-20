// Deletes gardens whose login no longer exists. api/account.ts deletes the
// login first and then the garden; if the garden step fails there is no way to
// retry (the login is gone), so the daily job sweeps up what is left.
// Only uids the auth server says it has no login for ("notFound") are
// deleted, never ones merely missing from an answer, and a run that would
// delete a large share of all gardens stops and logs instead.

import { adminAuth, adminDb } from "./admin";
import { chooseOrphans } from "./orphans";

const AUTH_BATCH = 100; // getUsers takes at most 100 ids

/** Deletes gardens with no login. Answers how many it deleted. */
export async function deleteOrphanedGardens(): Promise<number> {
  const db = adminDb();
  const ids = (await db.collection("gardens").select().get()).docs.map((d) => d.id);
  const notFound: string[] = [];
  for (let i = 0; i < ids.length; i += AUTH_BATCH) {
    const result = await adminAuth().getUsers(ids.slice(i, i + AUTH_BATCH).map((uid) => ({ uid })));
    for (const id of result.notFound) {
      if ("uid" in id) notFound.push(id.uid);
    }
  }
  const orphans = chooseOrphans(ids.length, notFound);
  if (!orphans) {
    console.error(`garden sweep stopped: ${notFound.length} of ${ids.length} gardens have no login`);
    return 0;
  }
  for (const uid of orphans) {
    await db.collection("gardens").doc(uid).delete();
    await db.doc(`users/${uid}/garden/main`).delete();
  }
  return orphans.length;
}
