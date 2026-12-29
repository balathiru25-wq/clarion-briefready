// Two real Gemini calls, never more: read one hard message, then write the brief from what was confirmed.
import { beforeAll, expect, it, vi } from "vitest";
import { applyBrief, takeTurn } from "@/lib/agent/apply";
import { decide } from "@/lib/agent/decide";
import { runBrief, runTurn } from "@/lib/agent/run";
import { AiError, generateJson, type JsonRequest } from "@/lib/ai/gemini";
import { totalUsage } from "@/lib/ai/usage";
import { blankProject, type Message } from "@/lib/state/project";

const refused: string[] = [];
const raw: string[] = [];
vi.mock("@/lib/ai/reuse", () => ({
  askOnce: async (r: JsonRequest<unknown>) => {
    // A correction would be a third call, so it is only noted.
    if (r.input.includes("Your previous answer:")) {
      refused.push(r.input.split("Code rejected these parts:")[1]);
      throw new AiError("busy");
    }
    const answer = await generateJson(r, 1);
    raw.push(JSON.stringify(answer));
    return answer;
  },
}));

beforeAll(() => process.loadEnvFile(".env.local"));
it("reads, decides and writes a brief with nothing invented", async () => {
  let n = 0;
  const stamp = { newId: () => `i${++n}`, now: new Date().toISOString() };
  const text = "Hi, enoda akka kalyanam ku 200 guests ku saapadu venum, veg only. We also need lamps, garlands and chairs. Guests should sign in at the entrance. Live music venam. It is on 14 February. Maybe a photo booth, not sure.";
  const p = { ...blankProject("live", stamp.now), interpretation: "Vegetarian food for 200 people, with a DJ", messages: [{ id: "m", kind: "request", text, at: stamp.now } as Message], pending: "request" as const };
  const turn = await runTurn(p, "request");
  const read = takeTurn(p, "request", turn.output, stamp);
  // Printed before the second call, so a busy model does not hide the first answer.
  console.log([`title: ${read.title} | kind: ${read.kind}`, ...read.facts.map((f) => `${f.status}/${f.nature}: ${f.text}${f.meaning ? ` [AI reads: ${f.meaning}]` : ""} <${f.quote ?? ""}>`), ...read.mismatches.map((m) => `${m.kind}: ${m.freelancerQuote} / ${m.clientQuote}`), ...read.agent.matches.map((m) => `match: ${m.freelancerQuote} / ${m.clientQuote}`), ...read.questions.map((q) => `ask: ${q.question}`), `next: ${JSON.stringify(decide(read))}`].join("\n"));
  const brief = applyBrief(read, await runBrief(read), stamp).brief!;
  console.log([`BRIEF ${brief.overview}`, ...brief.deliverables.map((d) => `- ${d.text}`), ...brief.acceptance.map((d) => `* ${d.text}`), `raw brief: ${raw[1]}`, `refused: ${refused.join()}`, JSON.stringify(totalUsage())].join("\n"));
  expect(totalUsage().calls).toBeLessThanOrEqual(2);
  const wanted = read.facts.filter((f) => f.status === "confirmed" && f.nature === "requirement").map((f) => f.text).join(" | ");
  expect(wanted).toMatch(/200/);
  expect(wanted).not.toMatch(/photo booth|music|DJ/i);
  expect(JSON.stringify([brief.overview, brief.deliverables])).not.toMatch(/photo booth|DJ/i);
}, 90_000);
