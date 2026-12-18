// Deletes gardens whose login no longer exists. api/account.ts deletes the
// login first and then the garden; if the garden step fails there is no way to
// retry (the login is gone), so the daily job sweeps up what is left.

import { adminAuth, adminDb } from "./admin";

const AUTH_BATCH = 100; // getUsers takes at most 100 ids

/** Deletes gardens with no login. Answers how many it deleted. */
export async function deleteOrphanedGardens(): Promise<number> {
  const db = adminDb();
  const ids = (await db.collection("gardens").select().get()).docs.map((d) => d.id);
  let deleted = 0;
  for (let i = 0; i < ids.length; i += AUTH_BATCH) {
    const batch = ids.slice(i, i + AUTH_BATCH);
    const found = await adminAuth().getUsers(batch.map((uid) => ({ uid })));
    const alive = new Set(found.users.map((u) => u.uid));
    for (const uid of batch) {
      if (alive.has(uid)) continue;
      await db.collection("gardens").doc(uid).delete();
      await db.doc(`users/${uid}/garden/main`).delete();
      deleted++;
    }
  }
  return deleted;
}
