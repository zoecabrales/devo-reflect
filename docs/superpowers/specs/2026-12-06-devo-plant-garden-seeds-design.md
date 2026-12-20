# Devo plant: garden and seeds for yourself

Date: 2026-12-06. Status: approved by Janmarl and built. Part 1 of piece 3
(seeds and the garden of five). The rules come from
`2026-12-06-devo-plant-seeds-decisions.md`; this records what was added to
them and how it is built. Gifting through Brethren and the 18 new species
are separate parts.

## What it does

- The Growth tab's plant card is a garden: the chosen plant shown large, the
  five spots below it, and the seed pouch. Tapping a spot chooses that plant;
  Share shares the chosen one. Home's small card adds "3 plants" when there
  is more than one.
- One devotion a day waters every plant. They share one "last watered" date,
  so they go thirsty, wilt and die together.
- A healthy plant at Tree stage (60 growth days) has a seed of its own
  species to collect, then another every 7 growth days (common), 14
  (uncommon) or 28 (rare). Seeds do not pile up: the wait starts again when
  one is collected.
- A plant that reaches Fruit-bearing (180) also offers one random seed, once.
- The pouch holds 5. Tapping a pouch seed plants it in an empty spot at day
  0. A full pouch can be traded for one random seed (two taps to confirm).
- When the garden dies every plant is lost and the pouch is kept. "Plant a
  new seed" clears the plants; then a seed can be planted from the pouch, or
  the next watering gives a random one as before.

## Rarity

The twelve species have tiers: cedar rare; pomegranate, almond and rose
uncommon; the other eight common. Every random draw (the first seed, the
Fruit-bearing seed, the pouch trade) is 70% common, 25% uncommon, 5% rare,
then even within the tier. The first seed used to be an even pick from twelve.

## Saved data

`users/{uid}/garden/main` gains optional fields only:

```ts
{
  pouch?: string[];             // species ids, at most 5
  plants: {
    ...
    harvestedAt?: number;       // its growthDays when a seed was last collected
    giftSeedGiven?: boolean;    // its Fruit-bearing seed has been collected
  }[];                          // up to five
}
```

Older documents have none of them and read as an empty pouch and plants that
have never been harvested. No rules or indexes change. Clearing a dead garden
now empties `plants` instead of deleting the document, so the pouch survives.

A seed planted in an empty garden sets `lastWateredOn` to the day before, so
the garden starts healthy and that day's devotion still counts.

## Not in this part

- Gifting, and the 18 new species.
- Removing a living plant to free a spot.
- Protection against someone editing their own record. It is private; this
  is tightened with the leaderboard.

## Code

- `gardenConstants.ts`: rarity per species and the seed numbers.
- `gardenRules.ts`: the weighted `pickSpecies`; watering keeps the pouch.
- `gardenSeeds.ts`: `seedStateOf`, `collectSeed`, `plantSeed`, `tradePouch`,
  `clearPlants`. Pure, unit tested.
- `services/garden.ts`: each change runs in a transaction through the pure rule.
- `useGarden.ts`, `GardenCard.tsx`, `GardenMini.tsx`: the screen.
