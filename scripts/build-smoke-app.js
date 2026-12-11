/* global __dirname */
// Builds the web app for the browser smoke test (npm run test:smoke) into
// .smoke-dist, pointed at the local Firebase emulators with a made-up project,
// so it can never touch the real database. Then runs the same offline-copy
// step as the production build.
//
// Note: this passes --clear, which empties Expo's build cache; the next normal
// build will be slower once.

const { spawnSync } = require("child_process");
const path = require("path");

const root = path.resolve(__dirname, "..");
const out = ".smoke-dist";

const env = {
  ...process.env,
  // Ignore any real .env file: nothing here may point at the real project
  EXPO_NO_DOTENV: "1",
  EXPO_PUBLIC_USE_FIREBASE_EMULATOR: "true",
  EXPO_PUBLIC_FEATURE_BRETHREN: "true",
  EXPO_PUBLIC_FIREBASE_API_KEY: "demo-key",
  EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN: "demo-devo-reflect.firebaseapp.com",
  EXPO_PUBLIC_FIREBASE_PROJECT_ID: "demo-devo-reflect",
  EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET: "demo-devo-reflect.appspot.com",
  EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: "000000000000",
  EXPO_PUBLIC_FIREBASE_APP_ID: "1:000000000000:web:0000000000000000",
};

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, env, stdio: "inherit" });
  if (result.status !== 0) {
    console.error(`build-smoke-app: "${command} ${args.join(" ")}" failed`);
    process.exit(result.status || 1);
  }
}

run("npx", ["expo", "export", "--platform", "web", "--clear", "--output-dir", out]);
run("node", ["scripts/build-precache-manifest.js", out]);
