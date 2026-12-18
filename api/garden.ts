// POST /api/garden  { action: "water" | "trade" | "clear" }
//                   { action: "plant", index }
//                   { action: "collect" | "remove", plantId }
//
// The devo plant garden lives on the server. The app asks for an action and
// gets the garden back; the server uses its own clock and its own dice, so a
// device can't choose a seed's species, add growth or backdate a watering.
//                   { action: "giftSend", index, toUid, fromName }
//                   { action: "giftAccept" | "giftTakeBack" | "giftDecline", giftId }
// Answers { garden } (garden null before the first watering) and
// { garden, changed: false } when the action changed nothing.
// Saved data: gardens/{uid}, written only here. A garden saved by an earlier
// version (users/{uid}/garden/main) is not copied: it was written by the
// device, so it can't be trusted, and the feature is not released.

import {
  applyAction,
  isGiftAction,
  type GiftAction,
  parseAction,
  serverToday,
} from "../src/features/garden/gardenActions";
import { dayIndexOf, type Garden } from "../src/features/garden/gardenRules";
import { addSeed, parseGift, takeSeed } from "../src/features/garden/seedGifts";
import { boardId } from "../src/features/leaderboard/boardRules";
import { parseGarden } from "../src/features/garden/gardenParse";
import { adminDb, callerUid } from "./_lib/admin";
import { FieldValue, type Firestore } from "firebase-admin/firestore";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

/**
 * Copies the garden's plants onto the person's board entry, if they joined the
 * board. Only the server writes these (the rules refuse the app), so the
 * boards show what the server knows. Never throws: the board must not get in
 * the garden's way.
 */
async function syncBoard(db: Firestore, uid: string, garden: Garden | null): Promise<void> {
  if (!garden) return;
  try {
    const ref = db.collection("leaderboard").doc(boardId(uid));
    if (!(await ref.get()).exists) return;
    await ref.update({
      plants: garden.plants.map((p) => ({
        species: p.species,
        growthDays: p.growthDays,
        dead: p.dead === true,
        plantedDay: dayIndexOf(p.plantedOn),
      })),
      wateredDay: garden.lastWateredOn ? dayIndexOf(garden.lastWateredOn) : 0,
    });
  } catch (e) {
    console.error("board not updated", e);
  }
}

/**
 * A seed gift, done in one transaction so the seed is never in both places or
 * neither. The species comes from the sender's pouch, never from the request.
 * Answers "ok", "full" (the receiving pouch has no room) or "gone".
 */
async function runGift(db: Firestore, uid: string, a: GiftAction) {
  const gardenRef = (id: string) => db.collection("gardens").doc(id);
  const connected = async (tx: FirebaseFirestore.Transaction, x: string, y: string) =>
    (await tx.get(db.collection("connections").doc(`${x}_${y}`))).exists ||
    (await tx.get(db.collection("connections").doc(`${y}_${x}`))).exists;
  const read = async (tx: FirebaseFirestore.Transaction, id: string) => {
    let data = (await tx.get(gardenRef(id))).data();
    if (!data) data = (await tx.get(db.doc(`users/${id}/garden/main`))).data();
    return parseGarden(data);
  };
  return db.runTransaction(async (tx) => {
    if (a.action === "giftSend") {
      if (a.toUid === uid || !(await connected(tx, uid, a.toUid))) return "gone";
      const garden = await read(tx, uid);
      const species = garden?.pouch?.[a.index];
      const next = species ? takeSeed(garden, a.index, species) : null;
      if (!next || !species) return "gone";
      tx.set(gardenRef(uid), { ...next, updatedAt: FieldValue.serverTimestamp() });
      tx.set(db.collection("seedGifts").doc(), {
        fromUid: uid,
        fromName: a.fromName,
        toUid: a.toUid,
        species,
        status: "pending",
        createdAt: Date.now(),
      });
      return "ok";
    }
    const giftRef = db.collection("seedGifts").doc(a.giftId);
    const gift = parseGift(a.giftId, (await tx.get(giftRef)).data());
    if (!gift) return "gone";
    if (a.action === "giftDecline") {
      if (gift.toUid !== uid || gift.status !== "pending") return "gone";
      tx.update(giftRef, { status: "declined" });
      return "ok";
    }
    // Accepting puts the seed in your pouch; taking back, in the sender's
    const mine =
      a.action === "giftAccept"
        ? gift.toUid === uid && gift.status === "pending" && (await connected(tx, uid, gift.fromUid))
        : gift.fromUid === uid;
    if (!mine) return "gone";
    const next = addSeed(await read(tx, uid), gift.species);
    if (!next) return "full";
    tx.set(gardenRef(uid), { ...next, updatedAt: FieldValue.serverTimestamp() });
    tx.delete(giftRef);
    return "ok";
  });
}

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
      if (action.action === "deleteGarden") {
        await db.collection("gardens").doc(uid).delete();
        await db.doc(`users/${uid}/garden/main`).delete();
        return json(200, { garden: null, changed: true });
      }
      if (isGiftAction(action)) {
        const result = await runGift(db, uid, action);
        const garden = parseGarden((await db.collection("gardens").doc(uid).get()).data());
        await syncBoard(db, uid, garden);
        return json(200, { result, garden });
      }
      const ref = db.collection("gardens").doc(uid);
      if (action.action === "boardSync") {
        const garden = parseGarden((await ref.get()).data());
        await syncBoard(db, uid, garden);
        return json(200, { garden, changed: false });
      }
      const today = serverToday(Date.now());
      const result = await db.runTransaction(async (tx) => {
        const current = parseGarden((await tx.get(ref)).data());
        const next = applyAction(current, action, today, Math.random);
        if (!next) return { garden: current, changed: false };
        tx.set(ref, { ...next, updatedAt: FieldValue.serverTimestamp() });
        return { garden: next, changed: true };
      });
      if (result.changed) await syncBoard(db, uid, result.garden);
      return json(200, result);
    } catch (e) {
      console.error(e);
      return json(500, { error: "could not save" });
    }
}
