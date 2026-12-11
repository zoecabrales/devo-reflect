import { parseGarden } from "@/src/features/garden/gardenParse";
import type { Garden } from "@/src/features/garden/gardenRules";
import {
  addSeed,
  parseGift,
  type SeedGift,
  shouldReturn,
  takeSeed,
  waitingFor,
} from "@/src/features/garden/seedGifts";
import {
  collection,
  doc,
  getDocs,
  query,
  runTransaction,
  type Transaction,
  where,
} from "firebase/firestore";
import { loadConnections } from "./connections";
import { db } from "./firebase";
import { gardenDoc, writeGarden } from "./garden";

// Firestore path: seedGifts/{autoId}, guarded by firestore.rules.
// A seed moves between a pouch and a gift in one transaction, so it is never
// in both places or neither.
const giftsCol = () => collection(db, "seedGifts");
const giftDoc = (id: string) => doc(db, "seedGifts", id);

export type GiftResult = "ok" | "full" | "gone";

/** A gift with the other person's name as you know them. */
export type NamedGift = SeedGift & { name: string };

export interface Gifts {
  /** Waiting for you to accept or decline. */
  incoming: NamedGift[];
  /** Yours that have not been accepted yet. */
  sent: NamedGift[];
  /** How many of yours went back into your pouch just now. */
  returned: number;
}

export const NO_GIFTS: Gifts = { incoming: [], sent: [], returned: 0 };

/**
 * Sends the pouch seed at `index` to one of your Brethren. False when the
 * pouch changed in the meantime and nothing was sent.
 */
export async function sendSeed(
  uid: string,
  fromName: string,
  toUid: string,
  index: number,
  species: string,
): Promise<boolean> {
  const gift = doc(giftsCol());
  return runTransaction(db, async (tx) => {
    const next = takeSeed(parseGarden((await tx.get(gardenDoc(uid))).data()), index, species);
    if (!next) return false;
    writeGarden(tx, uid, next);
    tx.set(gift, {
      fromUid: uid,
      fromName: fromName.slice(0, 100),
      toUid,
      species,
      status: "pending",
      createdAt: Date.now(),
    });
    return true;
  });
}

async function readGift(tx: Transaction, id: string): Promise<SeedGift | null> {
  return parseGift(id, (await tx.get(giftDoc(id))).data());
}

/** Puts a gift's seed into `uid`'s pouch and removes the gift. */
async function claim(
  uid: string,
  id: string,
  mayClaim: (gift: SeedGift) => boolean,
): Promise<GiftResult> {
  return runTransaction(db, async (tx) => {
    const gift = await readGift(tx, id);
    if (!gift || !mayClaim(gift)) return "gone";
    const garden: Garden | null = parseGarden((await tx.get(gardenDoc(uid))).data());
    const next = addSeed(garden, gift.species);
    if (!next) return "full";
    writeGarden(tx, uid, next);
    tx.delete(giftDoc(id));
    return "ok";
  });
}

/** Accepts a seed sent to you. "full" leaves it waiting. */
export async function acceptGift(uid: string, id: string): Promise<GiftResult> {
  try {
    return await claim(uid, id, (g) => g.toUid === uid && g.status === "pending");
  } catch (error) {
    // The rules refuse it once you are no longer connected: it goes back to them
    if ((error as { code?: string }).code === "permission-denied") return "gone";
    throw error;
  }
}

/** Takes back a seed you sent that has not been accepted. */
export function takeBackGift(uid: string, id: string): Promise<GiftResult> {
  return claim(uid, id, (g) => g.fromUid === uid);
}

/** Declines a seed sent to you; it goes back to the sender. */
export async function declineGift(uid: string, id: string): Promise<GiftResult> {
  return runTransaction(db, async (tx) => {
    const gift = await readGift(tx, id);
    if (!gift || gift.toUid !== uid || gift.status !== "pending") return "gone";
    tx.update(giftDoc(id), { status: "declined" });
    return "ok";
  });
}

function giftsFrom(docs: { id: string; data(): Record<string, unknown> }[]): SeedGift[] {
  return docs.map((d) => parseGift(d.id, d.data())).filter((g): g is SeedGift => g !== null);
}

/**
 * The gifts to and from `uid`, after putting back into their pouch any seed
 * of theirs that was declined or sent to someone no longer connected.
 */
export async function syncGifts(uid: string): Promise<Gifts> {
  if (!uid) return NO_GIFTS;
  const [toMe, fromMe] = await Promise.all([
    getDocs(query(giftsCol(), where("toUid", "==", uid))),
    getDocs(query(giftsCol(), where("fromUid", "==", uid))),
  ]);
  const incoming = giftsFrom(toMe.docs);
  let sent = giftsFrom(fromMe.docs);
  if (incoming.length === 0 && sent.length === 0) return NO_GIFTS;

  // From the server: an out-of-date list must not take back gifts to friends
  const connections = await loadConnections({ fromServer: true });
  const names = new Map(connections.map((c) => [c.uid, c.name]));
  const connected = new Set(names.keys());

  let returned = 0;
  for (const gift of sent.filter((g) => shouldReturn(g, uid, connected))) {
    const result = await takeBackGift(uid, gift.id);
    if (result === "full") break; // the rest wait for room too
    if (result === "ok") returned++;
    sent = sent.filter((g) => g.id !== gift.id);
  }

  return {
    incoming: waitingFor(incoming, uid, connected).map((g) => ({
      ...g,
      name: names.get(g.fromUid) ?? g.fromName,
    })),
    sent: sent
      .sort((a, b) => a.createdAt - b.createdAt)
      .map((g) => ({ ...g, name: names.get(g.toUid) ?? "" })),
    returned,
  };
}
