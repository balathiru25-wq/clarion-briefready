// Browser tests. The app, its routes and its checks are real. Gemini is a local stand-in with fixed answers, and accounts live in the Firebase emulators.
// Run with: npm run test:e2e
import { defineConfig } from "@playwright/test";

const APP = 3100;
const GEMINI = 3199;

export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: 3,
  reporter: [["list"], ["json", { outputFile: "test-results/report.json" }]],
  use: {
    baseURL: `http://localhost:${APP}`,
    // The browser already on this computer, so nothing has to be downloaded.
    channel: process.env.E2E_CHANNEL ?? "msedge",
    viewport: { width: 1440, height: 900 },
    permissions: ["clipboard-read", "clipboard-write"],
    trace: "off", // a trace would keep request bodies
  },
  // Servers left running from an earlier run are used again.
  webServer: [
    { command: "node e2e/fake-gemini.mjs", port: GEMINI, reuseExistingServer: true, env: { PORT: String(GEMINI) } },
    { command: "npx -y firebase-tools@14 emulators:start --project demo-briefready --only auth,firestore", port: 8080, reuseExistingServer: true, timeout: 90_000 },
    {
      command: `npx next dev -p ${APP}`,
      url: `http://localhost:${APP}/api/health`,
      reuseExistingServer: true,
      timeout: 90_000,
      env: {
        // Set here so nothing from .env.local is used.
        GEMINI_TEST_ONLY: "1", // the server refuses to ask anything but the stand-in
        GEMINI_API_KEY: "local-stand-in",
        GOOGLE_GEMINI_BASE_URL: `http://127.0.0.1:${GEMINI}`,
        GEMINI_MODEL: "main",
        GEMINI_PREVIEW_MODEL: "main",
        GEMINI_BACKUP_MODEL: "backup",
        GEMINI_MAX_PER_MINUTE: "10000",
        NEXT_PUBLIC_FIREBASE_API_KEY: "demo",
        NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "demo-briefready.firebaseapp.com",
        NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-briefready",
        NEXT_PUBLIC_FIREBASE_APP_ID: "demo",
        NEXT_PUBLIC_FIREBASE_EMULATORS: "1",
      },
    },
  ],
});
