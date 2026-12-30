// The release check with real Gemini: the badminton request, its preview and reply, and the bakery sample. At most 8 calls. Needs GEMINI_API_KEY in .env.local.
import { beforeAll, expect, it } from "vitest";
import { SAMPLES } from "@/components/home/samples";
import { takeTurn } from "@/lib/agent/apply";
import { runTurn } from "@/lib/agent/run";
import { applyPreview } from "@/lib/preview/apply";
import { runPreview } from "@/lib/preview/run";
import { blankProject, pendingProposals, type Message, type Project } from "@/lib/state/project";

beforeAll(() => process.loadEnvFile(".env.local"));
let n = 0;
const stamp = () => ({ newId: () => `id${++n}`, now: new Date().toISOString() });
const start = (text: string): Project => ({ ...blankProject("p", new Date().toISOString()), messages: [{ id: "m0", kind: "request", text, at: "" } as Message], pending: "request" });
const show = (p: Project) => console.log(p.facts.map((f) => `  ${f.status}/${f.nature}/${f.category} ${f.topic}: ${f.text}${f.quote ? ` <${f.quote}>` : ""}`).join("\n") + "\n" + p.questions.map((q) => `  ? ${q.question}`).join("\n"));

it("badminton: request, preview, reply", async () => {
  const t0 = Date.now();
  let p = start("We need a single mobile-friendly page for North Star Badminton in Chennai. Show coaching hours and a WhatsApp enquiry button. No online booking or payments. Maybe add a gallery later. We have no fixed budget yet.");
  p = takeTurn(p, "request", (await runTurn(p, "request")).output, stamp());
  console.log(`request ${Date.now() - t0}ms`); show(p);
  const on = (words: RegExp) => p.facts.filter((f) => words.test(f.quote ?? ""));
  expect(on(/gallery/i).map((f) => f.status)).toEqual(["unclear"]);
  expect(on(/budget/i).map((f) => f.status)).toEqual(["unclear"]);
  expect(p.facts.some((f) => f.category === "audience" && f.quote)).toBe(false);
  expect(p.facts.some((f) => f.nature === "exclusion" && /booking/i.test(f.text))).toBe(true);

  const t1 = Date.now();
  p = applyPreview(p, (await runPreview(p)).output, stamp());
  console.log(`preview ${Date.now() - t1}ms\n` + p.preview!.flaws.map((f) => `  ${f.topic}: ${f.bad} <${f.quote}> ${f.why}`).join("\n"));
  for (const f of p.preview!.flaws) if (p.facts.find((x) => x.topic === f.topic)?.status === "missing") expect(f.quote, f.topic).toBe("");

  const t2 = Date.now();
  p = { ...p, messages: [...p.messages, { id: "m1", kind: "reply", text: "Launch by 15 March 2027. We will provide all photos and text. Leave the gallery out of this version.", at: "" } as Message], pending: "reply" };
  p = takeTurn(p, "reply", (await runTurn(p, "reply")).output, stamp());
  const waiting = pendingProposals(p);
  console.log(`reply ${Date.now() - t2}ms\n` + waiting.map((x) => `  ${x.kind} ${JSON.stringify(x.fact)}`).join("\n"));
  expect(JSON.stringify(waiting)).toMatch(/15 March 2027/);
  expect(JSON.stringify(waiting)).toMatch(/gallery/i);
}, 170_000);

it("bakery: vague words stay open and Pongal is not a deadline", async () => {
  const t0 = Date.now();
  let p = start(SAMPLES[0].text);
  p = takeTurn(p, "request", (await runTurn(p, "request")).output, stamp());
  console.log(`bakery ${Date.now() - t0}ms`); show(p);
  const open = p.facts.filter((f) => f.status === "unclear").map((f) => f.quote).join(" | ");
  expect(open).toMatch(/modern/i);
  expect(open).toMatch(/quickly/i);
  expect(open).toMatch(/big brands/i);
  expect(p.facts.some((f) => f.status === "confirmed" && /pongal/i.test(f.quote ?? ""))).toBe(false);
}, 60_000);
