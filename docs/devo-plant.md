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
stage follows from the days of growth. Flowers grow about twice as fast as
trees, and shrubs sit in between:

| Tree stage | at day | Shrub stage | at day | Flower stage | at day |
|---|---|---|---|---|---|
| Seed | 0 | Seed | 0 | Seed | 0 |
| Sprout | 3 | Sprout | 3 | Sprout | 2 |
| Seedling | 7 | Seedling | 6 | Seedling | 4 |
| Young plant | 14 | Young plant | 10 | Young plant | 7 |
| Sapling | 30 | Young shrub | 22 | Budding | 15 |
| Tree | 60 | Shrub | 45 | Flowering | 30 |
| Great tree | 100 | Full shrub | 75 | Full bloom | 50 |
| Fruit-bearing | 180 | Flourishing | 135 | Flourishing | 90 |

There are 31 kinds of plant:

- **15 trees:** olive, fig, cedar, palm, almond, mustard, willow, oak, apple,
  cypress, acacia, sycamore fig, frankincense, myrrh and tamarisk.
- **5 shrubs:** pomegranate, myrtle, henna, grapevine and rose of Sharon.
- **11 flowers and grasses:** lily, rose, sunflower, hyssop, wheat, barley, flax,
  mint, saffron crocus, spikenard and aloe.

Some are rarer than others. 16 kinds are common, 8 uncommon, 5 rare and 2
**ultra rare** (tamarisk and saffron crocus). A random seed is common
about 70% of the time, uncommon 24.5%, rare 5% and ultra rare 0.5%, so each ultra
rare plant is about 1 in 400.

![The first twelve kinds of plant at every stage](devo-plant/healthy.jpg)

## 4. Don't let it dry out

Flowers are quick but delicate; trees are slow but hardy; shrubs are in
between. Days since you last watered:

| Flowers | Shrubs | Trees | The plant |
|---|---|---|---|
| 0 to 1 | 0 to 2 | 0 to 3 | Healthy |
| 2 to 4 | 3 to 6 | 4 to 9 | Thirsty: it still grows when you water it |
| 5 to 10 | 7 to 15 | 10 to 20 | Wilting: watering revives it, but it loses 5 days of growth |
| 11 or more | 16 or more | 21 or more | Dead: water can't bring it back |

A plant that has died stays in its spot until you tap **Remove**; your other
plants carry on. If every plant has died, tap **Plant a new seed** to clear the
garden. **Your seed pouch is kept** either way. A cleared garden gets a new
random seed at the next watering, or you can plant one from your pouch.

Pictures of each state: [thirsty](devo-plant/thirsty.jpg),
[wilting](devo-plant/wilting.jpg), [dead](devo-plant/dead.jpg).

## 5. Collect seeds

- **Seeds of its own kind:** a healthy flower gives **one seed** from 30 days of
  growth (Flowering). A healthy shrub gives **two** from 45 days (Shrub). A
  healthy tree gives **two** from 60 days (Tree). After you
  collect, the next takes 7 more days of growth for a common plant, 14 for an
  uncommon one, 28 for a rare one and 56 for an ultra rare one. Ultra rare
  plants give only one seed at a time, even the tree. A dot on a plant means it has a seed ready.
- **A surprise seed:** when a plant is fully grown (90 days for a flower, 135 for a shrub, 180 for
  a tree), it gives one random seed, once.

You can only collect from a healthy plant, and only while your pouch has room.
If a tree or shrub has two seeds and there is room for one, the other waits on the tree.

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

## 9. The plant boards (switched off for now)

Three opt-in boards on the Growth tab: **Oldest plants**, **Most plants** and
**Rarest plants**. It is switched on with `EXPO_PUBLIC_FEATURE_LEADERBOARD=true`.

- **Joining:** nobody appears until they tap **Join** and choose the name to
  show (up to 30 characters). **Leave** removes you at once. One name covers all
  three boards.
- **Who can see it:** signed-in users with a verified email, not the open web.
- **Oldest:** ranked by the growth days of a person's oldest living plant.
- **Most:** ranked by living plants (up to 5), then their total growth days.
- **Rarest:** ranked by the rarest living plant, then the oldest of that rarity.
- **Each row:** a small picture of the plant, its species and days, and the top
  20 are listed with your own position.
- **Who can appear:** people who kept a devotion in the last 30 days and have a
  living plant.
- **Where plants come from:** the server copies them from the server-kept garden
  onto your entry after every garden change (`api/garden.ts`), and the rules
  refuse any write of plants from the app. So a species or age can't be faked.
  Days kept still work as before and are added by the app, once a day.

## Your data

Your garden is saved in your account, so it follows you between devices. The
Privacy Policy and the Terms explain what is stored and who can see it.
Deleting your account deletes your garden, your board entry and the seeds you
sent.

## Trying it without waiting

To see what days passing does, run the app against the local Firebase
emulators and move the saved garden forward with a helper script. It works
only on the emulator, so it can't touch real accounts.

**Needs the garden server.** The garden is now kept by `/api/garden` (see
"Server-kept garden" below), which the web app calls. Locally that function has
to be running too, with `FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST`
and a `FIREBASE_SERVICE_ACCOUNT` for the demo project, and
`EXPO_PUBLIC_API_BASE_URL` pointing at it. Until there is a local runner for it
(not built yet), watering in the emulator app will not save.

1. In one terminal: `npm run emulators`.
2. In another, start the web app against it:
   `EXPO_PUBLIC_USE_FIREBASE_EMULATOR=true EXPO_PUBLIC_FIREBASE_API_KEY=demo-key EXPO_PUBLIC_FIREBASE_APP_ID=demo-app npx expo start --web`.
3. Sign up in the app. The emulator asks for email verification: open the link
   listed at `http://127.0.0.1:9099/emulator/v1/projects/demo-devo-reflect/oobCodes`.
4. Save a journal entry. That waters the garden and plants your first seed.
5. Move time with `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node scripts/plant-time-travel.js <command>`,
   then reload the Growth tab:
   - `show`: print the saved garden.
   - `grow 20`: as if you had watered every day for 20 more days.
   - `skip 5`: as if 5 days passed with no watering (thirsty, wilting, dead).
   - `species oak`: change the first plant's species.
   - `reset`: delete the garden and start again.

## Server-kept garden

The garden lives at `gardens/{uid}`, which only the server writes
(`api/garden.ts`, using `src/features/garden/gardenActions.ts`). The app reads
it and asks for each change: water, plant, collect, trade, remove, clear, and
the seed gifts (send, accept, decline, take back). The server uses its own
clock (UTC+8, like the board) and its own dice, so a device can't choose a
seed's species, add growth, or backdate a watering. Seed gifts are created only
by the server, taking the species from the sender's pouch.

- **Offline:** only watering. The device keeps the days and sends them with the
  next request. The server counts each day once, only days within the last 3,
  never a future day. Planting, collecting, trading and gifting need a connection.
- **Older gardens:** a garden saved at `users/{uid}/garden/main` is copied over
  by the first request. That old path can no longer be written from the app.
- **Before release:** needs a rules deploy, and `/api/garden` live on Vercel
  (it uses the same `FIREBASE_SERVICE_ACCOUNT` as the other functions).
