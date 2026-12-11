# The devo plant: a user guide

The devo plant is a small garden that grows with your daily devotion. Read,
journal or practise each day and your plants grow. Leave them and they wilt.

This guide explains how it works, step by step. The numbers come from
`src/features/garden/gardenConstants.ts`; the design notes are in
`docs/superpowers/specs/`.

## Where to find it

- **Growth tab:** the full garden. It shows your main plant, its name, stage and
  days of growth, whether it needs water, the five garden spots, your seed
  pouch, and the buttons to share, plant, gift and collect seeds.
- **Home:** a small view of your garden, and notices such as "1 seed waiting".
- **A shared plant page** (`/plant`): what someone sees when they open a plant
  link you shared. It needs no sign-in.

![The garden on the Growth tab, with a full seed pouch](devo-plant/garden-and-pouch.jpg)

## 1. Plant your first seed

A new account starts with an unplanted seed. The first time you water (see
step 2), a seed of a random kind is planted. An unplanted seed can't die.

## 2. Water it every day

Any one of these waters your whole garden:

- saving a new journal entry
- finishing a day of a reading plan
- reviewing a memory verse
- staying on one Bible chapter for 30 seconds

Watering counts **once a day**. Doing more on the same day doesn't add more. A
day is your device's calendar date.

If you write a journal entry while offline, it waters the garden once it is
actually saved.

## 3. Watch it grow

Each day you water adds one day of growth to every plant in the garden. The
stage follows from the days of growth:

| Days of growth | Trees | Flowers |
|---|---|---|
| 0 | Seed | Seed |
| 3 | Sprout | Sprout |
| 7 | Seedling | Seedling |
| 14 | Young plant | Young plant |
| 30 | Sapling | Budding |
| 60 | Tree | Flowering |
| 100 | Great tree | Full bloom |
| 180 | Fruit-bearing | Flourishing |

There are 30 kinds of plant:

- **18 trees and shrubs:** olive, fig, cedar, palm, pomegranate, almond,
  mustard, willow, oak, apple, cypress, myrtle, acacia, sycamore fig,
  frankincense, myrrh, henna and grapevine.
- **12 flowers and grasses:** lily, rose, sunflower, hyssop, wheat, barley, flax,
  mint, rose of Sharon, saffron crocus, spikenard and aloe.

Some are rarer than others. 14 kinds are common, 10 uncommon and 6 rare, and
a random seed is common about 70% of the time, uncommon 25% and rare 5%.

![The first twelve kinds of plant at every stage](devo-plant/healthy.jpg)

## 4. Don't let it dry out

Days since you last watered:

| Days | Your garden |
|---|---|
| 0 to 2 | Healthy |
| 3 to 6 | Thirsty: it still grows when you water it |
| 7 to 14 | Wilting: watering revives it, but it loses 5 days of growth |
| 15 or more | Dead: it can't be watered any more |

If your garden dies, tap **Plant a new seed** to clear it. The plants are
removed, but **your seed pouch is kept**. The next watering plants a new random
seed, or you can plant one from your pouch.

Pictures of each state: [thirsty](devo-plant/thirsty.jpg),
[wilting](devo-plant/wilting.jpg), [dead](devo-plant/dead.jpg).

## 5. Collect seeds

- **Seeds of its own kind:** from 60 days of growth (Tree or Flowering), a
  healthy plant gives a seed of its own kind. After you collect one, the next
  takes 7 more days of growth for a common plant, 14 for an uncommon one and 28
  for a rare one. A dot on a plant means it has a seed ready.
- **A surprise seed:** when a plant reaches 180 days of growth (Fruit-bearing or
  Flourishing), it gives one random seed, once.

You can only collect a seed while the garden is healthy and your pouch has room.

## 6. Your seed pouch and garden spots

- The **garden** holds 5 plants. The **pouch** holds 5 seeds.
- **To plant a seed,** tap it in the pouch to plant it in an empty spot. It
  starts at day 0 and grows from the next watering. While a garden is dead,
  clear it first.
- **When the pouch is full,** you can **trade 5 seeds for 1 random seed**. The
  button asks you to tap again before it trades, so a stray tap can't throw your
  seeds away.

## 7. Share your plant

Tap **Share** under your plant:

- **Picture:** in Post (square) or Story size. A phone opens its share sheet; a
  computer downloads the picture.
- **Video:** about 9 seconds of your plant swaying, where the browser supports it.
- **Copy link:** a link to the shared plant page. It shows only the plant, its
  name, its stage and its days of growth, never your name. The page is a
  snapshot: it doesn't change as your plant grows.

![The share sheet](devo-plant/share-sheet.jpg)
![The shared plant page](devo-plant/share-page.jpg)

## 8. Give a seed to your Brethren

This part only appears while Brethren is switched on.

1. Tap a seed in your pouch and choose **Gift**, then pick one of your Brethren.
   The seed leaves your pouch.
2. They see "*your name* sent you a *seed*" on their Growth tab, and Home
   shows "1 seed waiting". They can **Accept** or **Decline**.
3. A declined seed comes back to your pouch the next time you open Home or
   Growth. Until it is accepted, you can also **Take back** the seed.

A seed is never lost: if the other person's pouch is full, it waits.

Removing a connection returns their waiting seeds to whoever sent them.
Deleting your account deletes the seeds you sent and returns the seeds waiting
for you.

## 9. The Faithfulness board (switched off for now)

An opt-in board on the Growth tab. It shows how many of the last 30 days each
person on it kept a devotion. It is switched on with
`EXPO_PUBLIC_FEATURE_LEADERBOARD=true`.

- **Joining:** nobody appears until they tap **Join** and choose the name to
  show (up to 30 characters). **Leave** removes you at once.
- **Who can see it:** signed-in users with a verified email, not the open web.
- **What it shows:** the top 20, and your own position.
- **What counts:** the same acts as watering, once a day. Days change at midnight
  Philippine time (UTC+8).
- **Your garden isn't used:** the board never reads it, so editing a garden
  can't change a ranking.

## Your data

Your garden is saved in your account, so it follows you between devices. The
Privacy Policy and the Terms explain what is stored and who can see it.
Deleting your account deletes your garden, your board entry and the seeds you
sent.
