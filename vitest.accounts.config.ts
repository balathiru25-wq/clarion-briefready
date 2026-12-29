// Tests against the real security rules in the local Firebase emulators. Run with: npm run test:accounts
import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    include: ["tests-accounts/**/*.test.ts"],
    testTimeout: 15_000,
    env: {
      NEXT_PUBLIC_FIREBASE_API_KEY: "demo",
      NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "demo-briefready.firebaseapp.com",
      NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-briefready",
      NEXT_PUBLIC_FIREBASE_APP_ID: "demo",
      NEXT_PUBLIC_FIREBASE_EMULATORS: "1",
    },
  },
});
