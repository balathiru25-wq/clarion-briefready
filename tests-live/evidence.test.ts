// One hard message with a real Gemini call: a refusal, a correction, a story about someone else, a maybe and mixed Tamil and English.
import { beforeAll, expect, it } from "vitest";
import { takeTurn } from "@/lib/agent/apply";
import { runTurn } from "@/lib/agent/run";
import { blankProject, type Message } from "@/lib/state/project";

beforeAll(() => process.loadEnvFile(".env.local"));
it("confirms only what the client asked for", async () => {
  const now = new Date().toISOString();
  const text = "Vanakkam, enoda pottery studio ku 60 clay lamps and a display rack venum. Online payments venam. We need it by 20 March. Actually, make it 10 March. My friend's studio has a kiln tour. Maybe add gift boxes later.";
  const p = { ...blankProject("live", now), messages: [{ id: "m", kind: "request", text, at: now } as Message], pending: "request" as const };
  const { output, dropped } = await runTurn(p, "request");
  let n = 0;
  const { facts, details } = takeTurn(p, "request", output, { newId: () => `i${++n}`, now });
  console.log([`dropped ${dropped}`, ...facts.map((f) => `${f.status}/${f.nature}: ${f.text} <${f.quote ?? ""}> ${f.why}`), ...details.map((d) => `${d.label}: ${d.value}`)].join("\n"));
  const wanted = facts.filter((f) => f.status === "confirmed" && f.nature === "requirement").map((f) => f.text).join(" | ");
  expect(wanted).toMatch(/lamps/i);
  expect(wanted).toMatch(/10 March/);
  expect(wanted).not.toMatch(/payment|20 March|kiln|gift/i);
}, 150_000);
