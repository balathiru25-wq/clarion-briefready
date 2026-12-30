// Problems found while testing the live site on 30 December 2026. Each test failed before its fix.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { takeTurn } from "@/lib/agent/apply";
import { checkTurn } from "@/lib/agent/check";
import { TurnOutput } from "@/lib/agent/contract";
import { proposalHeading } from "@/lib/agent/wording";
import { applyPreview, liveFlaws } from "@/lib/preview/apply";
import { checkPreview } from "@/lib/preview/check";
import { packPreview, unpackPreview } from "@/lib/share/link";
import { blankProject, pendingProposals, type Message, type Project } from "@/lib/state/project";
import { isNegative, rulesOut } from "@/lib/validation/meaning";

const create = vi.fn();
vi.mock("@google/genai", () => ({ GoogleGenAI: class { interactions = { create }; } }));

const REQUEST = "We need a single mobile-friendly page for North Star Badminton in Chennai. Show coaching hours and a WhatsApp enquiry button. No online booking or payments. Maybe add a gallery later. We have no fixed budget yet.";
const REPLY = "Launch by 15 March 2027. We will provide all photos and text. Leave the gallery out of this version.";

let n = 0;
const stamp = { newId: () => `id${++n}`, now: "2026-12-30T10:00:00.000Z" };
const said = (id: string, text: string, over: Partial<Message> = {}): Message => ({ id, kind: "request", text, at: stamp.now, ...over });
const begin = (text = REQUEST): Project => ({ ...blankProject("p", stamp.now), messages: [said("m1", text)], pending: "request" });
const found = (topic: string, quote: string, over: object = {}) => ({ topic, category: "feature", text: quote, status: "confirmed", quote, why: "", nature: "requirement", relation: "answers", impact: "", ...over });
const gap = (topic: string, over: object = {}) => ({ topic, category: "scope", text: topic, importance: "important", why: "", ...over });
const answer = (over: object) => TurnOutput.parse({ title: "T", reply: "", found: [], gaps: [], mismatches: [], questions: [], suggestions: [], next: { action: "write_brief", reason: "" }, ...over });
const turn = (p: Project, event: "request" | "reply", over: object) => takeTurn(p, event, checkTurn(p, answer(over)).output, stamp);
const fact = (p: Project, topic: string) => p.facts.find((f) => f.topic === topic);
const read = (over: object = {}) => turn(begin(), "request", { found: [found("hours", "Show coaching hours"), found("booking", "No online booking", { nature: "exclusion", text: "No online booking" })], gaps: [gap("launch-date", { category: "timeline" }), gap("text-owner")], ...over });
const reply = (p: Project, text: string): Project => ({ ...p, messages: [...p.messages, said("m2", text, { kind: "reply" })], pending: "reply" });

describe("leaving something out", () => {
  it.each(["Leave the gallery out of this version", "Please leave out the gallery", "Leave the photo gallery out for now", "The gallery can be left out", "No gallery please"])("“%s” rules it out", (s) => {
    expect(rulesOut(`${s}.`, s)).toBe(true);
    expect(isNegative(s)).toBe(true);
  });
  it.each([
    ["Don't leave the gallery out", "leave the gallery out"],
    ["Do not leave the gallery out of this version", "gallery"],
    ["Please don’t remove the gallery", "gallery"],
    ["Leave the flyers out on the counter", "Leave the flyers out on the counter"],
    ["Leave the menu boards out front", "menu boards"],
    ["Leave the gallery below the coaching hours", "gallery"],
    ["Leave the gallery out of the header", "gallery"],
  ])("“%s” does not", (s, quote) => expect(rulesOut(`${s}.`, quote)).toBe(false));

  const after = (text: string, quote: string) => {
    const p = turn(reply(read(), text), "reply", { found: [found("gallery-later", quote, { nature: "exclusion", text: "No gallery", relation: "adds" })] });
    return pendingProposals(p).find((x) => x.fact.quote === quote)!;
  };
  it("shows the real reply as one plain exclusion, without a warning against itself", () => {
    const x = after(REPLY, "Leave the gallery out of this version");
    expect(x.fact).toMatchObject({ nature: "exclusion", status: "confirmed", why: "" });
    expect(proposalHeading(x.fact)).toBe("No gallery");
  });
  it.each([["Don't leave the gallery out.", "leave the gallery out"], ["Maybe leave the gallery out.", "leave the gallery out"], ["Maybe no gallery.", "no gallery"], ["Should we leave the gallery out?", "leave the gallery out"]])("“%s” never reads as settled", (text, quote) => {
    const x = after(text, quote);
    expect(x.fact.status).toBe("unclear");
    expect(x.fact.why).not.toBe("");
  });
  it("does not add “Not wanted” to words that already say so", () => {
    expect(proposalHeading({ nature: "exclusion", status: "confirmed", text: "Leave the gallery out" })).toBe("Leave the gallery out");
    expect(proposalHeading({ nature: "exclusion", status: "confirmed", text: "Gallery" })).toBe("Not wanted: Gallery");
    expect(proposalHeading({ nature: "exclusion", status: "unclear", text: "Gallery" })).toBe("Perhaps not wanted: Gallery");
  });
  it("does not take “leave it out” for a request to make it", () => {
    const p = turn(reply(read(), REPLY), "reply", { found: [found("gallery-later", "gallery", { text: "Gallery" })] });
    expect(pendingProposals(p).filter((x) => x.fact.nature === "requirement" && x.fact.status === "confirmed")).toEqual([]);
  });
});

describe("what the first reading must not lose", () => {
  it("keeps the gallery and the budget open when the AI forgets them", () => {
    const p = read();
    const quotes = p.facts.filter((f) => f.status === "unclear").map((f) => f.quote);
    expect(quotes).toEqual(expect.arrayContaining(["Maybe add a gallery later", "We have no fixed budget yet"]));
    expect(p.facts.filter((f) => /gallery|budget/i.test(f.quote ?? "") && f.status === "confirmed")).toEqual([]);
  });
  it("uses the AI's own name for the same open point, so it is listed once", () => {
    const p = read({ gaps: [gap("budget-range", { category: "budget" }), gap("photo-gallery")] });
    expect(fact(p, "budget-range")).toMatchObject({ status: "unclear", quote: "We have no fixed budget yet" });
    expect(fact(p, "photo-gallery")).toMatchObject({ status: "unclear", quote: "Maybe add a gallery later" });
    expect(p.facts.filter((f) => f.status !== "confirmed")).toHaveLength(2);
  });
  it("does not call an undecided budget a confirmed one or an exclusion", () => {
    for (const nature of ["requirement", "exclusion"]) {
      const p = read({ found: [found("budget", "We have no fixed budget yet", { category: "budget", nature })] });
      expect(fact(p, "budget")).toMatchObject({ status: "unclear", nature: "requirement" });
    }
  });
  it("does not list a point twice when the AI already has it", () => {
    const p = read({ found: [found("gallery", "Maybe add a gallery later", { status: "unclear", why: "Later" }), found("budget", "no fixed budget yet", { status: "unclear", category: "budget", why: "Open" })], gaps: [] });
    expect(p.facts.filter((f) => f.status !== "confirmed")).toHaveLength(2);
  });
  it("does not take the business for its audience", () => {
    const p = read({ found: [found("target-audience", "for North Star Badminton in Chennai", { category: "audience" })], details: [{ label: "Audience", value: "North Star Badminton", quote: "North Star Badminton" }], gaps: [gap("target-audience", { category: "audience" })] });
    expect(p.facts.filter((f) => f.category === "audience" && f.status === "confirmed")).toEqual([]);
    expect(fact(p, "target-audience")?.status).toBe("missing");
    expect(p.details.map((d) => d.label)).not.toContain("Audience");
  });
  it("still keeps a real audience", () => {
    const p = turn(begin("A page for beginners and parents of young players."), "request", { found: [found("audience", "beginners and parents of young players", { category: "audience" })] });
    expect(fact(p, "audience")?.category).toBe("audience");
  });
});

describe("what a preview may quote", () => {
  const flaw = (topic: string, quote: string, over: object = {}) => ({ topic, label: topic, part: "card" as const, quote, bad: "Two weeks from today", why: "The client said the budget is not fixed.", ask: "When should it be ready?", options: ["In March", "In April"], theme: "bare" as const, screen: "", ...over });
  const p = read();
  const only = (f: ReturnType<typeof flaw>, project = p) => checkPreview(project, { surface: "cards", flaws: [f] });
  it.each([["launch-date", "We have no fixed budget yet"], ["text-owner", "Maybe add a gallery later"]])("a missing %s carries no quote and is called an assumption", (topic, quote) => {
    const { output, problems } = only(flaw(topic, quote));
    expect(problems).toEqual([]);
    expect(output.flaws[0]).toMatchObject({ quote: "", why: "The client has not said anything about this. What is shown is an assumption." });
  });
  it("an unclear point is shown with the words it rests on", () => {
    const topic = p.facts.find((f) => f.quote === "Maybe add a gallery later")!.topic;
    expect(only(flaw(topic, "Show coaching hours")).output.flaws[0].quote).toBe("Maybe add a gallery later");
  });
  it("a reason may not put words in the client's mouth", () => {
    const topic = p.facts.find((f) => f.quote === "Maybe add a gallery later")!.topic;
    expect(only(flaw(topic, "Maybe add a gallery later", { why: "The client wants a luxury brand feeling." })).output.flaws[0].why).not.toMatch(/luxury/);
    expect(only(flaw(topic, "Maybe add a gallery later", { why: "“Later” does not say when." })).output.flaws[0].why).toBe("“Later” does not say when.");
  });
  it("previews saved before this, and new links made from them, lose the unrelated quote", async () => {
    const old = applyPreview(p, { surface: "cards", flaws: [flaw("launch-date", "We have no fixed budget yet")] }, stamp);
    const [shown] = liveFlaws(old);
    expect(shown.quote).toBe("");
    expect(shown.why).not.toMatch(/budget/);
    const opened = await unpackPreview(await packPreview({ surface: "cards", flaws: liveFlaws(old) }));
    expect(opened?.flaws[0].quote).toBe("");
  });
});

describe("a Gemini call that never answers", () => {
  beforeEach(() => {
    vi.resetModules();
    create.mockReset();
    vi.stubEnv("GEMINI_API_KEY", "test");
    vi.stubEnv("GEMINI_MODEL", "main");
    vi.stubEnv("GEMINI_BACKUP_MODEL", "backup");
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(console, "info").mockImplementation(() => undefined);
  });
  afterEach(() => vi.unstubAllEnvs());
  const ask = (deadline: number) => ({ system: "", input: "", jsonSchema: {}, schema: z.object({ a: z.number() }), deadline: Date.now() + deadline });
  /** Like the real library: `timeout_ms` counts only when no signal is given. */
  const hang = (_: unknown, o: { signal?: AbortSignal; timeout_ms: number }) => new Promise((_ok, no) => {
    const stop = () => no(Object.assign(new Error("Request aborted by client"), { name: "RequestAbortedError" }));
    if (o.signal) o.signal.addEventListener("abort", stop);
    else setTimeout(stop, o.timeout_ms);
  });
  it("is given up in time, although the browser's own signal is passed along", async () => {
    create.mockImplementation(hang);
    const { askModel, callerSignal } = await import("@/lib/ai/gemini");
    const began = Date.now();
    await expect(callerSignal.run(new AbortController().signal, () => askModel("main", ask(1_200)))).rejects.toThrow();
    expect(Date.now() - began).toBeLessThan(2_500);
  }, 6_000);
  it("is given up even when the library ignores every signal", async () => {
    create.mockImplementation(() => new Promise(() => undefined));
    const { askModel } = await import("@/lib/ai/gemini");
    await expect(askModel("main", ask(1_200))).rejects.toMatchObject({ code: "timeout" });
  }, 6_000);
  it("stops at once when the freelancer presses Stop, and asks no other model", async () => {
    create.mockImplementation(hang);
    const { generateJson, callerSignal } = await import("@/lib/ai/gemini");
    const stop = new AbortController();
    setTimeout(() => stop.abort(), 50);
    await expect(callerSignal.run(stop.signal, () => generateJson(ask(20_000)))).rejects.toMatchObject({ code: "timeout" });
    expect(create).toHaveBeenCalledTimes(1);
  }, 6_000);
});

describe("what the browser says when a request fails", () => {
  const kept = new Map<string, string>();
  let respond: (init: RequestInit) => Response | Promise<Response>;
  let sent = 0;
  beforeEach(() => {
    vi.resetModules();
    kept.clear();
    sent = 0;
    vi.stubGlobal("navigator", { onLine: true });
    vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("document", { addEventListener: () => undefined, visibilityState: "visible" });
    vi.stubGlobal("fetch", async (_: string, init?: RequestInit) => {
      if (!init?.body) return Response.json({ aiConfigured: true });
      sent++;
      return respond(init);
    });
  });
  afterEach(() => vi.unstubAllGlobals());
  const open = async () => {
    const store = await import("@/lib/store/store");
    store.leaveAccount({ forget: false });
    const quiet = async () => { do await new Promise((r) => setTimeout(r, 20)); while (Object.keys(store.currentState().busy).length); };
    return { ...store, quiet, project: () => store.currentState().projects[0], error: () => store.currentState().errors[store.currentState().projects[0].id] };
  };
  const html = (status: number) => new Response("<html>An error occurred with your deployment</html>", { status, headers: { "Content-Type": "text/html" } });

  it.each([
    [408, "timeout", /took too long/], [504, "timeout", /took too long/], [429, "rate_limited", /[Ww]ait a minute/], [502, "unavailable", /did not answer/], [503, "unavailable", /did not answer/], [413, "too_large", /too large/],
  ])("explains a %i without readable details", async (status, code, message) => {
    respond = () => html(status);
    const { actions, quiet, project, error } = await open();
    actions.createProject(REQUEST);
    await quiet();
    expect(error()).toMatchObject({ code });
    expect(error().message).toMatch(message);
    expect(project()).toMatchObject({ pending: "request", revision: 0 });
    expect(project().messages[0].text).toBe(REQUEST);
    expect(sent).toBe(1); // no blind retries
  });
  it.each([["cut off", () => new Response('{"output":{"found"', { status: 200 })], ["without a result", () => Response.json({})]])("explains an answer that is %s", async (_, make) => {
    respond = make;
    const { actions, quiet, error } = await open();
    actions.createProject(REQUEST);
    await quiet();
    expect(error()).toMatchObject({ code: "bad_output" });
    expect(error().message).toMatch(/could not be read/);
  });
  it("records a reply once through a failure, a double click and a retry, and keeps the earlier results", async () => {
    respond = () => Response.json({ output: answer({ found: [found("hours", "Show coaching hours")] }), dropped: 0 });
    const { actions, quiet, project, error } = await open();
    const id = actions.createProject(REQUEST, { mode: "assisted" });
    await quiet();
    const before = project().facts;
    sent = 0;
    respond = () => html(504);
    expect(actions.addReply(id, REPLY)).toBe(true);
    expect(actions.addReply(id, REPLY)).toBe(false);
    await quiet();
    expect(sent).toBe(1);
    expect(error().code).toBe("timeout");
    expect(project().facts).toEqual(before);
    respond = () => Response.json({ output: answer({ found: [found("launch", "Launch by 15 March 2027", { category: "timeline" })] }), dropped: 0 });
    actions.retry(id);
    actions.retry(id);
    await quiet();
    expect(project().messages.filter((m) => m.kind === "reply")).toHaveLength(1);
    expect(pendingProposals(project())).toHaveLength(1);
    expect(project().pending).toBeNull();
  });
  it("offline sends nothing and keeps the text", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    const { actions, quiet, project, error } = await open();
    actions.createProject(REQUEST);
    await quiet();
    expect(sent).toBe(0);
    expect(error().code).toBe("offline");
    expect(project().pending).toBe("request");
  });
  it("Stop leaves the request waiting, with no error", async () => {
    respond = (init) => new Promise((_, no) => init.signal!.addEventListener("abort", () => no(init.signal!.reason)));
    const { actions, quiet, project, error } = await open();
    const id = actions.createProject(REQUEST);
    await new Promise((r) => setTimeout(r, 30));
    actions.cancel(id);
    await quiet();
    expect(error()).toBeUndefined();
    expect(project().pending).toBe("request");
  });
});
