# Devo Reflect

A personal devotional app built with React Native and Expo. It is designed around a daily reading habit — providing a verse of the day, a full Bible reader, SOAP journaling, prayer tracking, verse bookmarking, memory verses and reading plans, all synced to the cloud per user account. It runs as a web app (the live site, deployed on Vercel) and as an iPhone and iPad app.

---

## Features

### Home

Displays a daily verse drawn from a curated list, rotating once every calendar day (Philippine Time). The verse is cached locally so it loads instantly on repeat visits. The screen also surfaces a resume-reading shortcut to the last opened chapter, a bookmark count, and quick links to the Bible browser and concordance.

### Bible Browser

A full 66-book Bible reader supporting five built-in translations — ASV, KJV, WEB, BBE, and YLT — plus ESV, NASB, NKJV and NLT, which are fetched from their publishers while online and cached briefly (see `src/services/bible.ts`). Users can browse by collection (Pentateuch, Historical Books, Wisdom and Poetry, The Prophets, The Gospels, The Epistles, Revelation), search within a chapter, highlight (in colors) or underline verses, bookmark individual verses, and share a verse as text or as an image. Reading position is saved automatically on every chapter open.

- **Reading text settings** — five text sizes and three line spacings, remembered on the device (the "Aa" button in the header on wide screens, "Text size and spacing" in the version list on phones).
- **Share as image** (web) — draws the verse, its reference, an optional personal line and a Devo Reflect watermark on a canvas, as a Post (square) or Story size in dark, light or paper style. Phones open the share sheet; computers download the image. The code is in `src/features/shareImage/`.
- **Read without a connection** (web) — see [Offline reading](#offline-reading-web).
- **Highlights and underlines** sync across devices and keep working offline.

### Concordance

A full-text search across the ASV Bible. Results are grouped by book and show the matching verse inline. Intended for word or phrase lookups without knowing the exact reference.

### SOAP Journal

Structured journaling based on the SOAP method — Scripture, Observation, Application, Prayer. Each entry can have one or more attached verse references (pre-filled when launched from the Bible browser), free-text fields for each SOAP section, and user-defined tags. Entries are stored in Firestore and listed newest-first with section grouping by date. Settings → Export journal saves every entry as a text file (the share sheet on iPhone and iPad, a download elsewhere).

### Prayers

A personal prayer log. Users add prayer requests as text entries and mark them answered or unanswered. Answered prayers are visually distinguished in the list. All prayer data is stored in Firestore.

### Bookmarks

A saved-verse list pulled from Firestore. Each bookmark shows the verse reference and full text, and tapping it opens the verse in context in the Bible browser. Bookmarks can be deleted with a swipe action.

### Memory Verses, Reading Plans and Growth

Memory verses are practised in short sessions. Reading plans tick chapters off automatically as they are opened in the Bible reader. Growth shows reading and journaling activity (calendar, stats, prayers and topics).

### The devo plant

A garden on the Growth tab (and a small view on Home) that grows with daily devotion: a journal entry, a reading-plan day, a memory-verse review or 30 seconds on a chapter waters it once a day. Plants grow through eight stages, wilt and die if left, and give seeds that can be planted, traded, shared as a picture, video or link, and gifted to Brethren. An opt-in Faithfulness board is switched on with `EXPO_PUBLIC_FEATURE_LEADERBOARD=true`. Step by step: [`docs/devo-plant.md`](docs/devo-plant.md).

### Brethren

Connections between people who share verses with each other, with an activity bell. It is switched on with `EXPO_PUBLIC_FEATURE_BRETHREN=true` (set in production; see `src/constants/features.ts`).

### Notifications (web)

Web push for a daily Verse of the Day reminder (6 AM and 8 PM Philippine Time, sent by the Vercel cron job `api/cron/reminders.ts`) and for Brethren activity. Each is switched on or off in Settings → Notifications, and per device. Push uses the same service worker as offline reading (`public/sw.js`).

### Settings

Controls for appearance (light, dark, or system-matched color mode) and eight color themes: Default, Sepia, Ocean, Forest, Rose, Lavender, Slate, and Dusk. Also reading text settings, notification settings, journal export, a bug report form, and account management — change password, sign out, and permanent account deletion.

### Verse of the Day API

`GET /api/public/verse-of-the-day?key=…` returns a Verse of the Day with a short devotional, for other apps to show (the first user is a church management system). Keys are kept in the Vercel environment variable `VOTD_API_KEYS`; make one with `node scripts/generate-api-key.js`. The JSON shape is a contract with outside apps, so keep it backward compatible. See `api/public/verse-of-the-day.ts`.

---

## Authentication

Accounts use email and password via Firebase Auth. New accounts require email verification before accessing the app. Password reset is available from the sign-in screen.

---

## Tech Stack

| Layer             | Choice                                                       |
| ----------------- | ------------------------------------------------------------ |
| Framework         | React Native 0.86 + Expo 57                                  |
| Navigation        | expo-router (file-based)                                     |
| Auth and database | Firebase Auth + Firestore                                    |
| Local storage     | AsyncStorage (verse cache, reading position, highlights, reading text settings) |
| Hosting and API   | Vercel (web app from the `release` branch, `api/` serverless functions and cron jobs) |
| UI                | Custom theme system with light/dark variants per color theme |
| Typography        | Oswald 700 Bold (headers), system sans-serif (body)          |
| Target devices    | Web (phone, tablet and desktop layouts), iPhone and iPad (iPad 11th gen layout tested) |

---

## Data Storage

User data is organized in Firestore under `users/{uid}` in sub-collections such as `bookmarks`, `journal`, `prayers` and `verse-marks` (highlights and underlines, one document per book, kept on the device too so they work offline). The daily verse cache is stored only on the device.

When something in the app breaks, a report without the account is sent to `api/error` and saved in the `errorReports` collection (server only; read it in the Firebase console). Reports are limited to 200 a day and deleted after 30 days by the morning reminder job.

The Bible text itself (ASV, KJV, WEB, BBE and YLT — all 66 books) is part of the app, under `assets/bible/<version>/<book>.json`. WEB, ASV and KJV come from eBible.org (`node scripts/import-ebible-usfm.js`, which checks every verse against eBible's verse-per-line file and keeps the verse numbering unchanged); the others come from `scripts/build-bible-data.js`. The phone apps carry every book. On the web each book is a separate file, downloaded when first needed; after sign-in the version in use is fetched in the background, so it keeps working if the connection drops while the app is open. To regenerate it, run `node scripts/build-bible-data.js`; it downloads the text and rewrites `src/services/bibleData.ts`. Only the concordance search still needs the network.

---

## Offline reading (web)

The web app saves itself in the browser through a service worker (`public/sw.js`), so it opens with no connection, and keeps each Bible book the first time it is downloaded. The built-in versions then read offline; a small banner shows while the device is offline. ESV, NASB, NKJV, NLT, the concordance, the journal, prayers, bookmarks, reading plans and Brethren still need a connection. The production build runs `scripts/build-precache-manifest.js` after `expo export` (see `vercel.json`); do not remove that step. How it works, how to try it and how to roll it back: [`docs/offline-mode.md`](docs/offline-mode.md).

---

## Development

| Command | What it does |
| --- | --- |
| `npm start` / `npm run web` | Dev server (web) |
| `npm run lint`, `npm run typecheck`, `npm test` | Checks |
| `npm run test:rules` | Firestore rules tests (needs the Firestore emulator) |
| `npm run test:smoke` | Builds the web app against the emulators and drives it in Chrome: sign in, read a chapter, switch version, read offline (also runs in CI) |
| `npx expo export --platform web` | The production web build |

Work happens on `dev`; `release` is the production branch that Vercel deploys from. See `CLAUDE.md` for the project's rules.

---

## Running the App

```bash
npm install
npm start
```

Requires a Firebase project with Authentication (email/password) and Firestore enabled. Add your Firebase config to the appropriate environment file before running.
