// POST /api/account  { action: "delete" }
//
// Deletes the signed-in user's login and their garden together. The garden is
// kept by the server (api/garden.ts) and the app can't delete it, or someone
// could delete it and plant again for a new random seed. So it only goes
// away with the account: the login first, so the same uid can't be used to
// plant again, then the garden.
// The app deletes the rest of the user's data first, while the rules still let
// it. The caller must have signed in within the last 5 minutes (the app asks
// for the password right before this).

import { adminAuth, adminDb } from "./_lib/admin";

const RECENT_SIGN_IN_SECONDS = 5 * 60;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

export async function POST(request: Request): Promise<Response> {
  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) return json(401, { error: "sign in first" });

  let uid: string;
  let signedInAt: number;
  try {
    const token = await adminAuth().verifyIdToken(header.slice(7));
    uid = token.uid;
    signedInAt = token.auth_time;
  } catch {
    return json(401, { error: "sign in first" });
  }
  if (Date.now() / 1000 - signedInAt > RECENT_SIGN_IN_SECONDS) {
    return json(403, { error: "sign in again" });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(400, { error: "bad request" });
  }
  if ((body as { action?: unknown } | null)?.action !== "delete") {
    return json(400, { error: "bad request" });
  }

  try {
    try {
      await adminAuth().deleteUser(uid);
    } catch (e) {
      // Already gone (a retry after the garden step failed)
      if ((e as { code?: string }).code !== "auth/user-not-found") throw e;
    }
    const db = adminDb();
    await db.collection("gardens").doc(uid).delete();
    await db.doc(`users/${uid}/garden/main`).delete();
    return json(200, { deleted: true });
  } catch (e) {
    console.error(e);
    return json(500, { error: "could not delete" });
  }
}
