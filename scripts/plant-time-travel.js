#!/usr/bin/env node
/* global __dirname */
// Test helper for the devo plant. It edits the garden saved in the LOCAL
// Firestore emulator so you can see what days passing does, without waiting.
// It refuses to run unless FIRESTORE_EMULATOR_HOST is set, so it can never
// touch the real project.
//
//   npm run emulators                       (one terminal)
//   EXPO_PUBLIC_USE_FIREBASE_EMULATOR=true EXPO_PUBLIC_FIREBASE_API_KEY=demo-key \
//     EXPO_PUBLIC_FIREBASE_APP_ID=demo-app npx expo start --web   (another)
//   sign up in the app, save a journal entry (that waters and plants), then:
//   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node scripts/plant-time-travel.js <command>
//
// Commands (reload the Growth tab afterwards):
//   show               print the garden as saved
//   skip <days>        pretend <days> days passed with no watering
//   grow <days>        pretend you watered every day for <days> more days
//   species <id> [n]   make plant n (default 1) a different species, e.g. oak
//   reset              delete the garden, to start again
//
// The test account is the one signed up in the emulator; pass --uid <uid> if
// there is more than one.

const fs = require("fs");
const path = require("path");
const admin = require("firebase-admin");

const host = process.env.FIRESTORE_EMULATOR_HOST;
if (!host) {
  console.error("FIRESTORE_EMULATOR_HOST is not set. This only works on the local emulator, e.g. FIRESTORE_EMULATOR_HOST=127.0.0.1:8080");
  process.exit(1);
}
if (!/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host)) {
  console.error(`Refusing to run against ${host}: not a local address.`);
  process.exit(1);
}

admin.initializeApp({ projectId: "demo-devo-reflect" });
const db = admin.firestore();

/** "YYYY-MM-DD" shifted by a whole number of days (calendar arithmetic, no time zone). */
function shift(day, days) {
  const [y, m, d] = day.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

/** Every species id the app knows, read from its constants file. */
function knownSpecies() {
  const file = path.join(__dirname, "..", "src", "features", "garden", "gardenConstants.ts");
  const ids = [...fs.readFileSync(file, "utf8").matchAll(/\{ id: "([a-z-]+)", name:/g)].map((m) => m[1]);
  if (ids.length === 0) throw new Error("Could not read the species list from gardenConstants.ts");
  return ids;
}

async function findUid(uidFlag) {
  if (uidFlag) return uidFlag;
  const users = await db.collection("users").get();
  if (users.size !== 1) {
    throw new Error(`Found ${users.size} users in the emulator; pass --uid <uid>`);
  }
  return users.docs[0].id;
}

function summary(garden) {
  const lines = [`lastWateredOn ${garden.lastWateredOn}`, `pouch ${JSON.stringify(garden.pouch ?? [])}`];
  garden.plants.forEach((p, i) =>
    lines.push(`plant ${i + 1}: ${p.species}, planted ${p.plantedOn}, ${p.growthDays} growth days${p.dead ? ", dead" : ""}`),
  );
  return lines.join("\n");
}

async function main() {
  // --uid <uid> can go anywhere; take it out before reading the command
  const args = process.argv.slice(2);
  let uidFlag;
  const i = args.indexOf("--uid");
  if (i >= 0) {
    uidFlag = args[i + 1];
    if (!uidFlag) throw new Error("--uid needs a value");
    args.splice(i, 2);
  }
  const [cmd, a, b] = args;
  const uid = await findUid(uidFlag);
  const ref = db.doc(`users/${uid}/garden/main`);
  const snap = await ref.get();

  if (cmd === "reset") {
    await ref.delete();
    console.log("Garden deleted.");
    return;
  }
  if (!snap.exists) {
    console.error("No garden yet. Water once in the app first (save a journal entry).");
    process.exit(1);
  }
  const garden = snap.data();

  if (cmd === "show" || !cmd) {
    console.log(summary(garden));
    return;
  }

  const n = Number(a);
  if (cmd === "skip" || cmd === "grow") {
    if (!Number.isInteger(n) || n < 1) throw new Error(`${cmd} needs a whole number of days, like: ${cmd} 5`);
  }

  if (cmd === "skip") {
    // Everything moves back together, as it would if the days really passed
    garden.lastWateredOn = shift(garden.lastWateredOn, -n);
    garden.plants = garden.plants.map((p) => ({ ...p, plantedOn: shift(p.plantedOn, -n) }));
    if (Array.isArray(garden.watered)) garden.watered = garden.watered.map((d) => shift(d, -n));
  } else if (cmd === "grow") {
    garden.plants = garden.plants.map((p) =>
      p.dead ? p : { ...p, growthDays: (p.growthDays || 0) + n, plantedOn: shift(p.plantedOn, -n) },
    );
  } else if (cmd === "species") {
    const idx = (b ? Number(b) : 1) - 1;
    if (!a || !garden.plants[idx]) throw new Error("usage: species <id> [plant number]");
    const species = knownSpecies();
    if (!species.includes(a)) throw new Error(`"${a}" is not a species. Use one of: ${species.join(", ")}`);
    garden.plants[idx] = { ...garden.plants[idx], species: a };
  } else {
    throw new Error(`Unknown command "${cmd}". Use show, skip, grow, species or reset.`);
  }

  await ref.set(garden);
  console.log(summary(garden));
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
