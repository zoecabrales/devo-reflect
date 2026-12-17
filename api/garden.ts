// POST /api/garden  { action: "water" | "trade" | "clear" }
//                   { action: "plant", index }
//                   { action: "collect" | "remove", plantId }
//
// The devo plant garden lives on the server. The app asks for an action and
// gets the garden back; the server uses its own clock and its own dice, so a
// device can't choose a seed's species, add growth or backdate a watering.
// Answers { garden } (garden null before the first watering) and
// { garden, changed: false } when the action changed nothing.
// Saved data: gardens/{uid}, written only here. The first call copies a
// garden saved by an earlier version from users/{uid}/garden/main.

import { applyAction, parseAction, serverToday } from "../src/features/garden/gardenActions";
import { parseGarden } from "../src/features/garden/gardenParse";
import { adminDb, callerUid } from "./_lib/admin";
import { FieldValue } from "firebase-admin/firestore";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

export async function POST(request: Request): Promise<Response> {
    const uid = await callerUid(request);
    if (!uid) return json(401, { error: "sign in first" });

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return json(400, { error: "bad request" });
    }
    const action = parseAction(body);
    if (!action) return json(400, { error: "bad request" });

    try {
      const db = adminDb();
      const ref = db.collection("gardens").doc(uid);
      const today = serverToday(Date.now());
      const result = await db.runTransaction(async (tx) => {
        let data = (await tx.get(ref)).data();
        // A garden from before the server kept them: copy it over once
        if (!data) {
          data = (await tx.get(db.doc(`users/${uid}/garden/main`))).data();
        }
        const current = parseGarden(data);
        const next = applyAction(current, action, today, Math.random);
        if (!next) return { garden: current, changed: false };
        tx.set(ref, { ...next, updatedAt: FieldValue.serverTimestamp() });
        return { garden: next, changed: true };
      });
      return json(200, result);
    } catch (e) {
      console.error(e);
      return json(500, { error: "could not save" });
    }
}
