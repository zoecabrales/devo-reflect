import {
  parseGift,
  type SeedGift,
  shouldReturn,
  waitingFor,
} from "@/src/features/garden/seedGifts";
import { collection, getDocs, query, where } from "firebase/firestore";
import { loadConnections } from "./connections";
import { db } from "./firebase";
import { askGarden } from "./garden";

// Firestore path: seedGifts/{autoId}. Read here, written only by the server
// (api/garden.ts): a seed moves between a pouch and a gift in one server
// transaction, so it is never in both places or neither, and a gift's species
// is always the one that was in the sender's pouch.
const giftsCol = () => collection(db, "seedGifts");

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
 * pouch changed in the meantime and nothing was sent. The seed sent is the one
 * the server finds at `index`; `species` only guards against a changed pouch.
 */
export async function sendSeed(
  uid: string,
  fromName: string,
  toUid: string,
  index: number,
  species: string,
): Promise<boolean> {
  void species;
  if (!uid) return false;
  const reply = await askGarden({ action: "giftSend", index, toUid, fromName });
  return reply.result === "ok";
}

async function giftAction(
  action: "giftAccept" | "giftTakeBack" | "giftDecline",
  giftId: string,
): Promise<GiftResult> {
  const reply = await askGarden({ action, giftId });
  return reply.result === "ok" || reply.result === "full" ? reply.result : "gone";
}

/** Accepts a seed sent to you. "full" leaves it waiting. */
export const acceptGift = (_uid: string, id: string) => giftAction("giftAccept", id);

/** Takes back a seed you sent that has not been accepted. */
export const takeBackGift = (_uid: string, id: string) => giftAction("giftTakeBack", id);

/** Declines a seed sent to you; it goes back to the sender. */
export const declineGift = (_uid: string, id: string) => giftAction("giftDecline", id);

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
