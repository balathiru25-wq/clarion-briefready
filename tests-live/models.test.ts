// Asks each configured Gemini model for one small structured answer with the real key.
import { beforeAll, expect, it } from "vitest";
import { checkModels } from "@/lib/ai/models";

beforeAll(() => process.loadEnvFile(".env.local"));
it("at least one configured model answers this key with structured output", async () => {
  const states = await checkModels().states;
  for (const s of states) console.log(`${s.role} ${s.model}: ${s.ok ? "works" : s.problem}`);
  expect(states.some((s) => s.ok)).toBe(true);
}, 60_000);
