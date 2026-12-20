# Devo plant: opt-in leaderboard

Date: 2026-12-11. Piece 4 of the devo plant. Written and built without a
design conversation: every choice below is a **recommendation** that can be
changed before release.

## What it does

- A "Faithfulness board" card on the Growth tab. It shows how many of the last
  30 days each person on it kept a devotion.
- **Opt-in.** Nobody appears until they tap Join and choose the name to show
  (up to 30 characters). Leaving removes the entry at once.
- **Visible to** signed-in users with a verified email. Not to the open web.
- The top 20 are listed, and your own position.
- Switched off unless `EXPO_PUBLIC_FEATURE_LEADERBOARD=true`.

## Why "days out of the last 30"

A lifetime total rewards whoever joined first, for ever. A streak throws
everything away for one missed day. Days out of 30 is fair to newcomers and
recovers after a bad week.

## What counts

The same acts that water the garden: a new journal entry, a reading-plan day,
a memory-verse review, 30 seconds on a chapter. One count per day at most. A
day is a Philippine-time calendar day (UTC+8), the app's existing notion of
"today" on the server.

## Protection against faking

The board **never reads the garden**. The garden is written by the user's own
device, so growth days and seeds can be edited; ranking them would reward
that. Instead each entry is its own record, and the Firestore security rules,
which run on Google's servers, only let it change like this:

- add **today**, by the server's clock, once;
- no earlier day, no later day, no other number;
- at most the last 30 days are kept.

So the most anyone can do by tampering is claim a day without having read.
They can never be ahead of a person who simply reads every day.

**Not done:** growth days and seeds in the garden are still not verified. Doing
that means every watering, harvest and gift going through a server, which
would end offline watering and need a data migration. Recommendation: leave
the garden as a private, trusted record and keep rankings out of it.

## Consequences

- A devotion done offline counts only if the app reaches the server the same
  day.
- Someone far from UTC+8 sees the day change at a different hour than their
  own midnight.
- The app reads at most 500 entries active in the last 30 days. Past that,
  ranking has to move to a server job.

## Names and moderation

A name on the board is written by its owner and seen by strangers. To remove
someone: in the Firebase console, first create an empty document in
`leaderboardBans` with the same id as their entry, which stops them joining
again, then delete the entry. There is no in-app report button yet.

Others can list the board, so an entry is saved under a one-way scramble
(SHA-256) of the account id. The board never reveals account ids.

## Saved data

New collections only. No existing document changes. No new index.

```ts
leaderboard/{sha256(uid)} {
  name: string;        // 1 to 30 characters
  recent: number[];    // day numbers counted, oldest first, at most 30
  lastDay: number;     // the last of them, 0 before the first
  joinedAt: timestamp;
}
leaderboardBans/{sha256(uid)} {}   // written only from the console
```

A day number is `floor((time in ms + 8 hours) / one day)`.

## Account deletion

Deleting an account deletes its entry.

## Code

- `src/features/leaderboard/boardRules.ts`: pure (day number, next entry,
  score, ranking). Unit tested.
- `src/services/leaderboard.ts`: join, leave, count a day, load.
- `src/features/leaderboard/LeaderboardCard.tsx`: the Growth tab card.
- `services/garden.ts` calls the day count after any devotion.
