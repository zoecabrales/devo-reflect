# Devo plant: gifting seeds through Brethren

Date: 2026-12-11. Part 2 of piece 3 (seeds and the garden of five). Builds on
`2026-12-06-devo-plant-seeds-decisions.md` and
`2026-12-06-devo-plant-garden-seeds-design.md`.

The choices marked **default** were proposed to Janmarl and built as proposed
without an explicit answer. Any of them can be changed.

## What it does

- Tapping a seed in the pouch offers **Plant** or **Gift** (default). Gift
  lists your Brethren. The seed leaves your pouch when it is sent (default).
- The receiver sees "<name> sent you a <species> seed" on the Growth tab with
  **Accept** and **Decline**; the Home card says "1 seed waiting" (default).
  Accept puts it in the pouch. With a full pouch the gift stays waiting.
- A declined seed goes back into the sender's pouch the next time they open
  Home or Growth. The sender sees each pending gift with **Take back**
  (default). With a full pouch a returned seed waits until there is room.
- Removing a connection returns pending gifts between the two to their
  senders (default).
- Deleting an account deletes the gifts it sent and returns the gifts sent to
  it (default).
- In-app notice only, no push notification (default).
- Gifting shows only while Brethren is switched on
  (`EXPO_PUBLIC_FEATURE_BRETHREN`).

A seed is never lost: it is in a pouch, waiting with a friend, or on its way
back. Moving it between a pouch and a gift is one transaction, so it is never
in both places or neither.

## Saved data

A new top-level collection. No existing document changes.

```ts
seedGifts/{autoId} {
  fromUid: string;
  fromName: string;          // at most 100 characters
  toUid: string;
  species: string;           // species id, at most 40 characters
  status: "pending" | "declined";
  createdAt: number;
}
```

The document is deleted when the seed lands in a pouch. Single-field queries
only, so no new index.

## Rules

- **Create:** a verified user, as themselves, as `pending`, to someone they
  have a `connections` document with.
- **Read:** the two people. Reading a gift that no longer exists is allowed,
  so a transaction can see that it is gone.
- **Update:** the receiver, only to change `pending` to `declined`.
- **Delete:** the sender at any time; the receiver while it is `pending` and
  the two are still connected (accepting it). The receiver cannot delete a
  declined seed on its way back.

## Returning seeds

The sender's app takes back a gift when it is `declined` **or** the receiver is
no longer one of their Brethren. The second half covers removing a connection
and account deletion from either side without one user writing to another's
garden. The list of connections is read from the server for this, so a stale
copy on the device cannot take back gifts to friends.

The receiver's screen hides gifts from people who are no longer connected.

## Not prevented

A person who edits their own data can still invent seeds, and so can send
invented seeds. A receiver can also delete a pending gift without keeping it.
Nothing limits how many such gifts one connection can send; removing the
connection hides them. The leaderboard does not close these gaps: it avoids
depending on them.

## Code

- `src/features/garden/seedGifts.ts`: pure rules (take a seed out, put one in,
  which gifts are waiting or should return). Unit tested.
- `src/services/seedGifts.ts`: Firestore; each move is one transaction.
- `useGarden.ts`, `GardenCard.tsx`, `GiftViews.tsx`, `GardenMini.tsx`: screens.
- `services/connections.ts`: connection removal and account deletion.
