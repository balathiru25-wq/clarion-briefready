// Whole journeys through the store, the routes and the checks, with a fake Gemini that counts every call.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Project } from "@/lib/state/project";

type Task = "turn" | "investigate" | "plan" | "brief" | "preview";
const calls: { task: Task; model: string; input: string }[] = [];
let script: Partial<Record<Task, (input: Record<string, unknown>) => unknown>> = {};
const taskOf = (schema: { properties: object }): Task => ("found" in schema.properties ? "turn" : "triage" in schema.properties ? "investigate" : "opening" in schema.properties ? "plan" : "overview" in schema.properties ? "brief" : "preview");
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    interactions = {
      create: async (body: { model: string; input: string; response_format: { schema: { properties: object } } }) => {
        const task = taskOf(body.response_format.schema);
        calls.push({ task, model: body.model, input: body.input });
        await new Promise((r) => setTimeout(r, 5));
        const answer = script[task]!(JSON.parse(body.input.split("\n\nYour previous answer:")[0]));
        if (answer instanceof Error) throw answer;
        return { output_text: JSON.stringify(answer), usage: { total_input_tokens: 100, total_output_tokens: 10 } };
      },
    };
  },
}));

const found = (topic: string, quote: string, over: object = {}) => ({ topic, category: "feature", text: quote, status: "confirmed", quote, why: "", nature: "requirement", relation: "answers", impact: "", ...over });
const gap = (topic: string, over: object = {}) => ({ topic, category: "feature", text: `Which ${topic}`, importance: "blocker", why: "It changes the work", ...over });
const turn = (over: object) => ({ title: "", kind: "", reply: "", found: [], gaps: [], mismatches: [], matches: [], questions: [], undecided: [], suggestions: [], details: [], next: { action: "write_brief", reason: "" }, ...over });
const last = (input: Record<string, unknown>) => (input.clientMessages as { text: string }[]).at(-1)!.text;
const look = (input: Record<string, unknown>) => ({ resolved: [], doubts: [], inferences: [], alternatives: [], features: (input.confirmedFeatures as { topic: string }[]).map((f) => ({ topic: f.topic, meanings: ["one"] })), triage: (input.openTopics as { topic: string }[]).map((t) => ({ topic: t.topic, risk: "blocking", handler: "client", affects: ["scope"], reason: "Only they know" })) });
const ask = (input: Record<string, unknown>) => ({ opening: "Thanks for the details.", showLine: "Have a look.", nudge: "One thing.", whichPart: "Which part?", decisions: [{ topic: "order-of-work", label: "Order", category: "operations", undo: "easy", say: "I'll start with a sample.", reason: "" }], items: (input.openTopics as { topic: string }[]).map((t) => ({ topic: t.topic, route: "ask", question: `Which ${t.topic} do you want?`, answer: "open", options: [], covers: [], reason: "" })) });
const write = (input: Record<string, unknown>) => ({ overview: (input.confirmedFacts as { text: string }[])[0].text, deliverables: (input.confirmedFacts as { topic: string; text: string }[]).map((f) => ({ text: f.text, topics: [f.topic] })), acceptance: [] });

const ROUTES = import.meta.glob("../src/app/api/*/route.ts");
const kept = new Map<string, string>();
beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  calls.length = 0;
  kept.clear();
  script = { investigate: look, plan: ask, brief: write };
  vi.stubEnv("GEMINI_API_KEY", "test");
  vi.stubEnv("GEMINI_MODEL", "main");
  vi.stubEnv("GEMINI_BACKUP_MODEL", "backup");
  vi.spyOn(console, "info").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  vi.stubGlobal("window", { addEventListener: () => undefined });
  vi.stubGlobal("document", { addEventListener: () => undefined, visibilityState: "visible" });
  const loaded = new Map<string, Promise<{ POST: (r: Request) => Promise<Response> }>>();
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (!init?.body) return Response.json({ aiConfigured: true });
    const name = url.split("/").at(-1)!;
    if (!loaded.has(name)) loaded.set(name, ROUTES[`../src/app/api/${name}/route.ts`]() as never);
    return (await loaded.get(name)!).POST(new Request(`http://localhost${url}`, init));
  });
});

async function open() {
  const store = await import("@/lib/store/store");
  store.leaveAccount({ forget: false });
  const project = () => store.currentState().projects[0];
  /** Waits until nothing has been running for a moment. */
  const quiet = async () => {
    for (let still = 0; still < 4; ) {
      await new Promise((r) => setTimeout(r, 15));
      still = Object.keys(store.currentState().busy).length ? 0 : still + 1;
    }
    expect(store.currentState().errors).toEqual({});
  };
  const approveAll = async () => {
    const { proposalKey } = await import("@/lib/agent/interaction");
    for (const x of project().agent.proposals.filter((y) => y.status === "pending")) store.actions.settleProposal(project().id, x.id, true, proposalKey(project(), x));
    await quiet();
  };
  return { ...store, project, quiet, approveAll };
}
const spent = () => calls.map((c) => c.task).join(" ");
const report = (name: string) => process.env.SHOW_CALLS && process.stdout.write(`${name}: ${calls.length} calls (${spent()})\n`);
const strict = !process.env.SHOW_CALLS; // the same journeys are run on older code to compare, without the expectations

describe("calls a whole journey costs", () => {
  it("a vague request with a reading, a reply that settles it, and a brief", async () => {
    script.turn = (input) =>
      last(input).includes("Round")
        ? turn({ found: [found("shape", "Round ones please")], matches: [] })
        : turn({ found: [found("hives", "We need new beehives")], gaps: (input.facts as unknown[]).length && !String(input.event).includes("reply") ? [gap("shape")] : [gap("shape")] });
    const { actions, project, quiet, approveAll } = await open();
    actions.createProject("We need new beehives for our orchard.", { mode: "autonomous", interpretation: "New hives for the orchard" });
    await quiet();
    if (strict) expect(spent()).toBe("turn investigate plan");
    const { planMessage } = await import("@/lib/plan/flow");
    actions.markSent(project().id, planMessage(project()));
    actions.addReply(project().id, "Round ones please, like the old set.");
    await quiet();
    await approveAll();
    report("vague request");
    if (strict) {
      // The reply left one new thing to look at, so only that is sent.
      expect(spent()).toBe("turn investigate plan turn investigate");
      expect(JSON.parse(calls[4].input)).toMatchObject({ openTopics: [], confirmedFeatures: [{ topic: "shape" }] });
      expect(project().agent.activity.at(-1)!.text).toMatch(/^I chose to .* I stopped here: /);
    }
    expect(project().brief?.revision).toBe(project().revision);
  });

  it("a detailed request needs one call for the reading and the draft, and no questions", async () => {
    script.turn = () => turn({ found: [found("robes", "24 choir robes"), found("deadline", "by 14 March", { category: "timeline" })] });
    const { actions, project, quiet } = await open();
    actions.createProject("We need 24 choir robes by 14 March.", { interpretation: "24 robes for the choir" });
    await quiet();
    report("detailed request");
    if (strict) expect(spent()).toBe("turn");
    expect(project().brief?.deliverables.map((d) => d.text)).toEqual(["24 choir robes"]);
    expect(project().plan).toBeNull();
    expect(project().questions).toEqual([]);
  });

  it("small talk and repetitions do not start the whole round again", async () => {
    script.turn = (input) =>
      (input.clientMessages as unknown[]).length === 1
        ? turn({ found: [found("robes", "24 choir robes")] })
        : turn({ found: last(input).includes("two dozen") ? [found("robes", "robes for the singers", { relation: "repeats" })] : [] });
    const { actions, project, quiet, approveAll } = await open();
    actions.createProject("We need 24 choir robes.", { mode: "autonomous" });
    await quiet();
    const first = project().brief;
    actions.addReply(project().id, "Thanks, talk soon and have a good weekend");
    await quiet();
    actions.addReply(project().id, "Thanks, talk soon and have a good weekend");
    await quiet();
    actions.addReply(project().id, "So yes, two dozen robes for the singers, as I said");
    await quiet();
    await approveAll();
    actions.submitInterpretation(project().id, "Robes for a choir");
    await quiet();
    actions.submitInterpretation(project().id, "Robes for a choir");
    await quiet();
    report("small talk and repetitions");
    if (strict) {
      expect(spent()).toBe("turn investigate turn turn turn");
      expect(project().agent.proposals).toEqual([]);
      expect([project().brief?.at, project().brief?.revision]).toEqual([first?.at, project().revision]);
      expect(project().messages.at(-2)?.text + project().messages.map((m) => m.text).join()).toContain("same point");
    }
  });

  it("two tabs, and one wrong choice in a draft that is fine otherwise", async () => {
    script.turn = () => turn({ found: [found("robes", "24 choir robes")], gaps: [gap("fabric")] });
    script.plan = (input) => ({ ...ask(input), decisions: [...ask(input).decisions, { topic: "price", label: "Price", category: "budget", undo: "easy", say: "I'll keep it cheap.", reason: "" }] });
    const { actions, project, quiet } = await open();
    actions.createProject("We need 24 choir robes.", { mode: "manual" });
    const send = (route: string, extra = {}) => fetch(`/api/${route}`, { method: "POST", body: JSON.stringify({ project: project(), ...extra }) });
    const both = await Promise.all([send("extract"), send("extract")]);
    expect(await both[0].json()).toEqual(await both[1].json());
    actions.analyse(project().id);
    await quiet();
    actions.createPlan(project().id);
    await quiet();
    report("two tabs and a small mistake");
    if (strict) expect(spent()).toBe("turn plan");
    // Asking again on purpose is a wish for a new answer.
    actions.createPlan(project().id);
    await quiet();
    if (strict) expect(spent()).toBe("turn plan plan");
  });
});

describe("a draft brief, whatever happens to Gemini", () => {
  const WORDS = "I need a platform for a local music academy. Students should see class schedules and teachers should record attendance. Fees are collected offline. I need it soon.";
  const academy = (over: object = {}) =>
    turn({
      title: "Music Academy Platform",
      found: [
        found("platform", "a platform for a local music academy", { category: "scope" }),
        found("schedules", "Students should see class schedules"),
        found("attendance", "teachers should record attendance"),
        found("fees", "Fees are collected offline", { category: "scope", nature: "exclusion" }),
        found("deadline", "I need it soon", { category: "timeline" }),
      ],
      gaps: [gap("sign-in", { text: "How students and teachers sign in" })],
      questions: [{ topic: "deadline", question: "What date do you need it by?", why: "It sets the scope", risk: "", importance: "blocker", options: [] }],
      ...over,
    });
  const line = (text: string, ...topics: string[]) => ({ text, topics });
  const draft = {
    overview: "A platform for a local music academy where students see class schedules and teachers record attendance.",
    deliverables: [line("Class schedules for students", "schedules"), line("Attendance record for teachers", "attendance"), line("Online fee payments with receipts", "fees")],
    acceptance: [line("A student can see class schedules", "schedules")],
  };
  const overloaded = () => Object.assign(new Error("The model is overloaded. UNAVAILABLE"), { status: 503 });

  it("comes with the first call, while questions are still open", async () => {
    script.turn = () => academy({ draft });
    const { actions, project, quiet } = await open();
    actions.createProject(WORDS, { mode: "manual" });
    actions.analyse(project().id);
    await quiet();
    expect(spent()).toBe("turn");
    const { exclusions, openFacts, briefMarkdown } = await import("@/lib/export/text");
    const p = project();
    expect(p.brief).toMatchObject({ by: "ai", overview: draft.overview });
    expect(p.brief!.deliverables.map((d) => d.text).join("|")).toMatch(/schedules.*attendance/i);
    expect(JSON.stringify(p.brief)).not.toMatch(/online|receipts/i);
    expect(exclusions(p).map((f) => f.quote)).toEqual(["Fees are collected offline"]);
    expect(p.facts.find((f) => f.topic === "deadline")).toMatchObject({ status: "unclear", quote: "I need it soon" });
    expect(openFacts(p).map((f) => f.topic)).toContain("deadline");
    const md = briefMarkdown(p);
    for (const part of ["## Deliverables", "## Acceptance checks", "Unclear wording", "Missing decision", "## Questions for the client", "What date do you need it by?"]) expect(md).toContain(part);
  });
  it("is put together in code when the later brief call fails, and says so", async () => {
    script.turn = () => academy();
    script.brief = overloaded;
    vi.stubEnv("GEMINI_BACKUP_MODEL", "main");
    const { actions, project, currentState } = await open();
    actions.createProject(WORDS, { mode: "manual" });
    actions.analyse(project().id);
    await vi.waitFor(() => expect(project().brief).not.toBeNull());
    expect(project().brief!.by).toBe("evidence");
    actions.editBrief(project().id, (b) => ({ ...b, deliverables: [{ ...b.deliverables[0], text: "My own line", origin: "freelancer" }, ...b.deliverables.slice(1)] }));
    actions.writeBrief(project().id);
    await vi.waitFor(() => expect(currentState().notice).toMatch(/AI could not write/), { timeout: 9_000 });
    const b = project().brief!;
    expect(b).toMatchObject({ by: "evidence", reason: expect.stringMatching(/busy/) });
    const quoted = project().facts.map((f) => f.text);
    for (const d of b.deliverables) expect(d.origin === "freelancer" ? "My own line" : quoted.find((q) => q === d.text)).toBe(d.text);
    expect(b.deliverables.map((d) => d.text)).toContain("My own line");
    expect(currentState().errors).toEqual({});
  }, 12_000);
  it("exists even when nothing is confirmed, without claiming anything", async () => {
    script.turn = () => turn({ gaps: [gap("purpose")] });
    const { actions, project, quiet } = await open();
    actions.createProject("Need something nice, you know what I mean?", { mode: "manual" });
    actions.analyse(project().id);
    await quiet();
    expect(project().brief).toMatchObject({ by: "evidence", deliverables: [], acceptance: [], overview: expect.stringContaining("Nothing is clearly confirmed yet") });
  });
  it("is never invented when the reading itself failed", async () => {
    script.turn = () => Object.assign(new Error("Invalid argument"), { status: 400 });
    const { actions, project, currentState } = await open();
    actions.createProject(WORDS, { mode: "manual" });
    actions.analyse(project().id);
    await vi.waitFor(() => expect(currentState().errors[project().id]?.code).toBe("bad_request"));
    expect(project()).toMatchObject({ brief: null, facts: [], pending: "request" });
  });
  it("keeps the reading when one item or the draft has the wrong shape", async () => {
    script.turn = () => { const a = academy({ draft: "oops" }); return { ...a, found: [...a.found, { topic: 5 }] }; };
    const { actions, project, quiet } = await open();
    actions.createProject(WORDS, { mode: "manual" });
    actions.analyse(project().id);
    await quiet();
    expect(project().facts.map((f) => f.topic)).toEqual(expect.arrayContaining(["schedules", "attendance"]));
    expect(project().brief!.by).toBe("evidence");
  });
});

describe("reusing answers", () => {
  const send = (project: Project, extra = {}) => fetch("/api/extract", { method: "POST", body: JSON.stringify({ project, ...extra }) });
  const start = async () => {
    script.turn = () => turn({ found: [found("robes", "24 choir robes")] });
    const { actions, project } = await open();
    actions.createProject("We need 24 choir robes.", { mode: "manual" });
    return project();
  };
  it.runIf(strict)("asks again as soon as anything the AI would see has changed", async () => {
    const p = await start();
    await send(p);
    await send(p);
    expect(calls).toHaveLength(1);
    await send({ ...p, interpretation: "Robes for a choir" });
    expect(calls).toHaveLength(2);
    await send({ ...p, messages: [{ ...p.messages[0], text: "We need 24 choir robes, blue." }] });
    expect(calls).toHaveLength(3);
    await send(p, { again: true });
    expect(calls).toHaveLength(4);
  });
  it.runIf(strict)("never keeps a failure", async () => {
    const p = await start();
    script.turn = () => Object.assign(new Error("API key not valid"), { status: 400 });
    expect((await send(p)).status).toBe(503);
    script.turn = () => turn({ found: [found("robes", "24 choir robes")] });
    expect((await send(p)).status).toBe(200);
  });
  it.runIf(strict)("a tab that is closed does not take the other one's answer with it", async () => {
    const p = await start();
    const { askOnce } = await import("@/lib/ai/reuse");
    const { callerSignal } = await import("@/lib/ai/gemini");
    const { TurnOutput } = await import("@/lib/agent/contract");
    let n = 0;
    script.turn = () => (n++ ? turn({ reply: "ok" }) : (stop.abort(), Object.assign(new Error("aborted"), { name: "AbortError" })));
    const stop = new AbortController();
    const req = () => ({ system: "", input: JSON.stringify({ p: p.id }), jsonSchema: { properties: { found: {} } }, schema: TurnOutput, deadline: Date.now() + 50_000 });
    const closed = callerSignal.run(stop.signal, () => askOnce(req())).catch(() => "stopped");
    const other = callerSignal.run(new AbortController().signal, () => askOnce(req()));
    expect(await closed).toBe("stopped");
    expect(await other).toMatchObject({ reply: "ok" });
  });
  it.runIf(strict)("counts calls and tokens, and logs no client words", async () => {
    const p = await start();
    await send(p);
    await send(p);
    const lines = vi.mocked(console.info).mock.calls.map(([l]) => String(l));
    expect(lines.filter((l) => l.startsWith("[ai] extract:"))).toEqual([expect.stringMatching(/1 calls, 0 reused, \d+ms, 100 tokens in, 10 out/), expect.stringMatching(/0 calls, 1 reused, 0ms, 0 tokens in, 0 out/)]);
    expect(lines.join()).not.toMatch(/robes|choir/i);
  });
});
