import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  // A few tests include real retry pauses and take 4 to 5 seconds.
  test: { include: ["tests/**/*.test.ts"], setupFiles: ["tests/no-network.ts"], testTimeout: 20_000 },
});
