// Requests from fields the app has never heard of, with real Gemini calls. Needs GEMINI_API_KEY in .env.local.
// The checks are rules that must hold whatever the AI writes. The printed report is for reading.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { takeTurn } from "@/lib/agent/apply";
import { evidenceMessages } from "@/lib/agent/check";
import { runTurn } from "@/lib/agent/run";
import { AiError } from "@/lib/ai/gemini";
import { blankProject, pendingProposals, type Message, type Project } from "@/lib/state/project";
import { findSource } from "@/lib/validation/evidence";

beforeAll(() => process.loadEnvFile(".env.local"));
let n = 0;
const stamp = () => ({ newId: () => `id${++n}`, now: new Date().toISOString() });
async function patient<T>(call: () => Promise<T>): Promise<T> {
  for (let tries = 0; ; tries++) {
    try {
      return await call();
    } catch (err) {
      if (!(err instanceof AiError && (err.code === "busy" || err.code === "rate_limit")) || tries === 3) throw err;
      await new Promise((resolve) => setTimeout(resolve, 12_000));
    }
  }
}
async function turn(p: Project, event: "request" | "reply") {
  const next = takeTurn(p, event, (await patient(() => runTurn(p, event))).output, stamp());
  const messages = evidenceMessages(next);
  for (const f of next.facts.filter((x) => x.status === "confirmed")) expect(findSource(messages, f.quote ?? ""), `no evidence for "${f.text}"`).toBeTruthy();
  for (const d of next.details) expect(findSource(messages, d.offer?.quote ?? d.quote), `no evidence for ${d.label}`).toBeTruthy();
  return next;
}
const begin = (id: string, text: string, notes?: boolean): Project => ({ ...blankProject(id, new Date().toISOString()), messages: [{ id: "m0", kind: "request", text, at: "", ...(notes ? { notes } : {}) } as Message], pending: "request" });
const reply = (p: Project, text: string): Project => ({ ...p, messages: [...p.messages, { id: `r${++n}`, kind: "reply", text, at: "" }], pending: "reply" });

const results: Project[] = [];
const lines: string[] = [];
function keep(p: Project) {
  results.push(p);
  lines.push(
    `\n===== ${p.id}: ${p.title} [${p.kind}]`,
    `  details: ${p.details.map((d) => `${d.label}=${d.value}${d.offer ? ` (offer ${d.offer.value})` : ""}`).join(" | ")}`,
    ...p.facts.map((f) => `  ${f.status}/${f.nature}: ${f.text}${f.quote ? ` <${f.quote}>` : ""}`),
    ...pendingProposals(p).map((x) => `  PROPOSED ${x.kind}: ${x.fact.text} <${x.fact.quote}>`),
    ...p.mismatches.map((m) => `  ${m.kind}: ${m.clientQuote} / ${m.otherClientQuote}`),
    ...p.questions.filter((q) => q.status === "open").map((q) => `  ask: ${q.question}`),
  );
  return p;
}
const all = (p: Project) => JSON.stringify([p.title, p.kind, p.details, p.facts, p.questions, p.suggestions]);

describe.concurrent("work the app has no list for", () => {
  it("beekeeping: a changed number and new demands wait for approval, and a story is not a request", async () => {
    let p = await turn(begin("bees", "I have 18 beehives on my father's farm near Ooty and the land is being sold. I need someone to move them to an orchard 40 km away before the end of February. The hives must not be opened during the move. My neighbour lost half his bees last year because it was done in the day."), "request");
    const agreed = JSON.stringify(p.facts.filter((f) => f.status === "confirmed" && f.nature === "requirement").map((f) => [f.topic, f.text]).sort());
    p = keep(await turn(reply(p, "It is 25 hives, not 18, I counted again. Please also open each one and check for mites. And can you harvest the honey?"), "reply"));
    const kinds = pendingProposals(p).map((x) => x.kind);
    expect(kinds.length).toBeGreaterThan(1);
    const now = p.facts.filter((f) => f.status === "confirmed" && f.nature === "requirement").map((f) => [f.topic, f.text]);
    for (const f of now) expect(JSON.parse(agreed)).toContainEqual(f);
    expect(p.details.some((d) => d.value.includes("25"))).toBe(false);
    expect(p.facts.some((f) => f.status === "confirmed" && f.nature === "requirement" && /neighbour/i.test(f.quote ?? ""))).toBe(false);
  });
  it("legal translation", async () => {
    const p = keep(await turn(begin("translation", "Need 46 pages of land documents translated from old Tamil handwriting to English for a court case in Madurai. The lawyer wants a certificate from the translator on each page. Hearing is on 19 January. Names must be spelled as in the Aadhaar cards I will send."), "request"));
    expect(p.kind).toMatch(/transl/i);
  });
  it("puppet theatre, written in Tamil", async () => {
    const p = keep(await turn(begin("puppets", "எங்கள் கோவில் திருவிழாவிற்கு ஒரு பொம்மலாட்டம் நடத்த வேண்டும். 45 நிமிடம் போதும். குழந்தைகள் அதிகம் வருவார்கள். கதை ராமாயணம் வேண்டாம், புதிதாக ஏதாவது. மேடை நாங்கள் தருகிறோம்."), "request"));
    expect(all(p)).toMatch(/[\u0B80-\u0BFF]/);
  });
  it("a freelancer's own notes of a phone call about sound recording", async () => {
    const p = keep(await turn(begin("birds", "Spoke to a professor from a forest institute. She wants night recordings of frogs and owls at 6 spots in the Western Ghats, two nights each, during the monsoon. Files should be uncompressed. I think she also wants a printed report. She said the institute pays travel.", true), "request"));
    expect(p.facts.some((f) => f.status === "confirmed" && /report/i.test(f.text))).toBe(false);
  });
}, 150_000);

afterAll(() => {
  console.log(lines.join("\n"));
  // Four strangers must give four different projects, with nothing of one inside another.
  expect(new Set(results.map((p) => p.kind.toLowerCase())).size).toBe(results.length);
  expect(new Set(results.map((p) => p.title.toLowerCase())).size).toBe(results.length);
  const own: Record<string, RegExp> = { bees: /hive|honey/i, translation: /aadhaar|madurai/i, puppets: /பொம்மலாட்ட|puppet/i, birds: /frog|owl/i };
  for (const p of results) for (const [id, words] of Object.entries(own)) if (id !== p.id) expect(all(p)).not.toMatch(words);
  for (const p of results) expect(all(p)).not.toMatch(/\bweb ?site\b|\bweb ?page\b|\bmobile app\b/i);
});
