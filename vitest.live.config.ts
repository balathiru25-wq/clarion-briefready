import { defineConfig } from "vitest/config";
import path from "node:path";

// These use the real Gemini allowance, so they only start when that is asked for by name.
if (process.env.ALLOW_REAL_GEMINI !== "1") throw new Error("Refused: this would call the real Gemini API. Set ALLOW_REAL_GEMINI=1 to allow it.");

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: { include: ["tests-live/**/*.test.ts"] },
});
