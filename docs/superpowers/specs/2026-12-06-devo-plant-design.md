# Devo plant: design

Date: 2026-12-06. Status: approved by Janmarl, not yet built.

## Goal

Encourage daily devotion with a plant that is watered by devotional activity,
grows over time, and withers and dies when neglected.

This is the first of four pieces, each with its own design and release:

1. **The plant** (this document)
2. Sharing: plant image and a public link that opens the app
3. Seed gifting between Brethren, and a garden of up to five plants
4. Leaderboard (opt-in, public)

## Rules

### Watering

Any one of these waters the garden:

- Saving a new journal entry
- Completing a reading-plan day
- Reviewing a memory verse
- Staying on one Bible chapter for 30 seconds

At most one watering counts per day. A day is the device's local calendar
date, stored as `YYYY-MM-DD`. Further acts on the same day change nothing.

### Growth

Each watering adds 1 to the plant's `growthDays`. The stage follows from it:

| Stage | growthDays from |
|---|---|
| Seed | 0 |
| Sprout | 3 |
| Seedling | 7 |
| Young plant | 14 |
| Sapling | 30 |
| Tree | 60 |
| Great tree | 100 |
| Fruit-bearing | 180 |

### Health

`daysSince` is today's date minus `lastWateredOn`, in whole days.

| daysSince | Health |
|---|---|
| 0 to 2 | Healthy |
| 3 to 6 | Thirsty |
| 7 to 14 | Wilting |
| 15 or more | Dead |

- Watering a healthy or thirsty plant: `growthDays + 1`.
- Watering a wilting plant: `max(0, growthDays - 5) + 1`. The plant returns to
  healthy.
- A dead plant cannot be watered. The user taps "Plant a new seed", which
  deletes the garden record, leaving the garden unplanted. Nothing about the
  old plant is kept. The next watering plants a new random seed.

All numbers above (30 seconds, 5 days, thresholds) live in one constants file
so they can be tuned.

### Planting

- A user with no garden record sees an unplanted seed and the line "Read or
  journal today to plant it".
- The first watering creates the record with one plant: a species picked at
  random from five, `growthDays` 1, `plantedOn` and `lastWateredOn` today.
- An unplanted seed has no health clock and cannot die.
- At launch every existing user starts unplanted. Past activity is not
  credited. The journal streak tile stays as it is.

### Species

Five species, each a set of shape and colour settings for the same drawing
routine. Species is fixed for the life of a plant. Names and looks are chosen
during the build and reviewed in the running app.

## Data

One document per user: `users/{uid}/garden/main`.

```ts
{
  lastWateredOn: string;        // "YYYY-MM-DD", device-local
  plants: {
    id: string;
    species: string;            // one of the five species ids
    plantedOn: string;          // "YYYY-MM-DD"
    growthDays: number;
  }[];                          // exactly one for now; up to five later
  updatedAt: serverTimestamp;
}
```

- Health is shared by the whole garden and computed from `lastWateredOn` when
  shown. Nothing is stored for health or stage, and there is no scheduled job.
- `plants` is a list from the start so the garden of five needs no migration.
- Covered by the existing `users/{uid}/{document=**}` owner-only rule. No
  change to `firestore.rules` or indexes. The document is new, so existing
  data is untouched.
- The record is client-written and not protected against tampering. That is
  acceptable while it is private; it is tightened in the leaderboard design.

## Code

| Unit | Purpose |
|---|---|
| `src/features/garden/gardenRules.ts` | Pure functions: `healthFor(lastWateredOn, today)`, `stageFor(growthDays)`, `water(garden, today, random)` returning the next garden or `null` when nothing changes, `pickSpecies(random)`. No Firebase, no React. |
| `src/features/garden/gardenConstants.ts` | Thresholds, penalty, reading timer, species list. |
| `src/services/garden.ts` | `loadGarden(uid)`, `waterGarden(uid)` (a Firestore transaction around `water`), `clearDeadGarden(uid)`. |
| `src/features/garden/PlantArt.tsx` | Draws a plant from species, stage and health with `react-native-svg` (new dependency). |
| `src/features/garden/GardenCard.tsx` | Growth tab card: plant, species, stage, growth days, status line, "Plant a new seed" when dead. |
| `src/features/garden/GardenMini.tsx` | Small plant on Home, links to the Growth tab. |
| `src/features/garden/useChapterWatering.ts` | 30-second timer for the Bible reader; restarts when the chapter changes, pauses when the screen loses focus. |

Hook-in points, each calling `waterGarden` after its own save succeeds:

- Journal: after `addEntry` (not `updateEntry`)
- Reading plans: when a day is completed
- Memory verses: after a review is recorded
- Bible reader: `useChapterWatering` in `app/(tabs)/bible-browser.tsx`

`waterGarden` reports whether the garden was actually watered, so the caller
shows the "Plant watered" note only on the first act of the day.

### Offline and failures

- A failed watering must never break the act that triggered it. Errors are
  logged and swallowed.
- When the save fails, today's date is stored in AsyncStorage as a pending
  watering. On the next app start or next watering attempt, pending dates are
  applied in order (oldest first, through the same `water` function with that
  date as "today") and then cleared.
- Pending dates older than the current `lastWateredOn` are dropped.

## Testing

Unit tests in `tests/unit` for `gardenRules.ts`:

- Health at each boundary (2/3, 6/7, 14/15 days)
- Stage at each threshold
- Watering: first planting, same-day no-op, healthy, thirsty, wilting penalty
  including the floor at zero, dead returns `null`
- Pending dates applied in order, stale ones dropped
- Month and year boundaries in the date difference

No rules tests, as rules do not change. Screens are checked by hand in the web
app, per project convention.

## Not in this piece

- Sharing, seed gifting, more than one plant, leaderboard
- Push reminders for thirsty or wilting plants
- Tamper protection for the garden record
