import { beforeEach, describe, expect, it, vi } from "vitest";
import { approvalQueue, changesSince, notices, stateOf, stepQueue } from "@/lib/agent/events";
import { approve, canReconsider, reconsider, reject, reword, setLater } from "@/lib/agent/propose";
import { readiness } from "@/lib/agent/readiness";
import { nextStep } from "@/lib/agent/workspace";
import { checkAssist } from "@/lib/assist/run";
import { blankProject, pendingProposals, Project, withAgent, type Fact, type Proposal } from "@/lib/state/project";
import { isQuiet } from "@/lib/store/ui";

let n = 0;
const at = "2026-12-29T10:00:00.000Z";
const stamp = { newId: () => `id${++n}`, now: at };
const fact = (topic: string, over: Partial<Fact> = {}): Fact => Project.shape.facts.element.parse({ id: topic, topic, category: "feature", text: topic, status: "confirmed", source: "client_message", quote: `we need ${topic}`, messageId: "m1", ...over });
const proposal = (topic: string, over: Partial<Proposal> = {}): Proposal => ({ id: `x-${topic}`, kind: "scope", origin: "client", fact: fact(topic), before: null, impact: "", status: "pending", later: false, at, ...over });
const project = (id: string, over: Partial<Project> = {}, proposals: Proposal[] = []): Project =>
  withAgent({ ...blankProject(id, at), title: id, messages: [{ id: "m1", kind: "request", text: "we need menu. we need orders. we need blog", at }], facts: [fact("menu")], revision: 1, ...over }, { proposals });

describe("settling a proposed change", () => {
  it("rewords the requirement and never touches the client's quote", () => {
    const [x] = pendingProposals(reword(project("p", {}, [proposal("orders")]), "x-orders", "  Online orders  ", stamp));
    expect(x.fact.text).toBe("Online orders");
    expect(x.fact.quote).toBe("we need orders");
  });
  it("still counts a change set aside as waiting", () => {
    const before = project("p", {}, [proposal("orders")]);
    const p = setLater(before, "x-orders", true);
    expect(pendingProposals(p)).toHaveLength(1);
    expect(readiness(p).blocked("estimation")).toEqual(readiness(before).blocked("estimation"));
    expect(approvalQueue([p])).toHaveLength(0);
    expect(nextStep(before).step).toBe("approvals");
  });
  it("takes an approval back and restores what was there", () => {
    const old = fact("menu", { text: "Printed menu" });
    const p = project("p", { facts: [old] }, [proposal("menu", { kind: "change", before: old })]);
    const back = reconsider(approve(p, "x-menu", stamp), "x-menu", stamp);
    expect(back.facts).toEqual([old]);
    expect(pendingProposals(back)).toHaveLength(1);
  });
  it("does not take back an approval that something newer replaced", () => {
    const done = approve(project("p", {}, [proposal("orders")]), "x-orders", stamp);
    const newer = { ...done, facts: done.facts.map((f) => (f.topic === "orders" ? { ...f, text: "Orders by phone" } : f)) };
    expect(canReconsider(newer, newer.agent.proposals[0])).toBe(false);
    expect(reconsider(newer, "x-orders", stamp)).toBe(newer);
  });
  it("can look again at a change that was turned down", () => {
    const no = reject(project("p", {}, [proposal("orders")]), "x-orders", stamp);
    expect(pendingProposals(reconsider(no, "x-orders", stamp))).toHaveLength(1);
  });
});

describe("what the freelancer hears about", () => {
  it("shows one approval that can be settled in place, and groups several", () => {
    const [one] = notices([project("a", {}, [proposal("orders")])]);
    expect(one).toMatchObject({ kind: "approval", high: true, title: "orders" });
    expect(one.proposal?.id).toBe("x-orders");
    const many = notices([project("a", {}, [proposal("orders"), proposal("blog")])]).filter((x) => x.kind === "approval");
    expect(many).toHaveLength(1);
    expect(many[0].proposal).toBeUndefined();
  });
  it("gives the same event the same id every time", () => {
    const list = [project("a", {}, [proposal("orders")]), project("b")];
    const ids = notices(list, { b: { message: "Busy", at } }).map((x) => x.id);
    expect(notices(list, { b: { message: "Busy", at } }).map((x) => x.id)).toEqual(ids);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("stays silent about archived and deleted projects", () => {
    const shelf = { pinned: false, archivedAt: at, deletedAt: null };
    const list = [project("a", { shelf }, [proposal("orders")]), project("b", { shelf: { ...shelf, archivedAt: null, deletedAt: at } }, [proposal("orders")])];
    expect([notices(list), approvalQueue(list), stepQueue(list)]).toEqual([[], [], []]);
  });
  it("puts doubts about confirmed work before new details", () => {
    const p = project("a", {}, [proposal("orders", { kind: "answer" }), proposal("menu", { kind: "doubt" })]);
    expect(approvalQueue([p]).map((x) => x.proposal.kind)).toEqual(["doubt", "answer"]);
  });
  it("lists only what the agent or a client did since the last visit", () => {
    const p = withAgent(project("a"), { activity: [{ id: "1", at, by: "agent", text: "Old" }, { id: "2", at: "2026-12-29T12:00:00.000Z", by: "you", text: "Mine" }, { id: "3", at: "2026-12-29T13:00:00.000Z", by: "agent", text: "New" }] });
    expect(changesSince([p], "2026-12-29T11:00:00.000Z")[0].items.map((i) => i.text)).toEqual(["New"]);
    expect(changesSince([p], null)).toEqual([]);
  });
  it("uses the project's own readiness to sort the inbox", () => {
    expect(stateOf(project("a", {}, [proposal("orders")]))).toBe("attention");
    expect(stateOf(project("b", { facts: [fact("menu", { status: "unclear", importance: "blocker" })] }))).toBe("attention");
    expect(stateOf(project("c", { interpretation: "A menu" }))).toBe("ready");
  });
  it("understands quiet hours that run past midnight", () => {
    const quiet = { on: true, from: "20:00", to: "08:00" };
    const time = (h: number) => new Date(2026, 11, 29, h);
    expect([22, 3, 12].map((h) => isQuiet(quiet, time(h)))).toEqual([true, true, false]);
    expect(isQuiet({ ...quiet, on: false }, time(22))).toBe(false);
  });
});

describe("what the assistant may suggest", () => {
  const p = project("p", { facts: [fact("menu"), fact("orders", { status: "unclear" }), fact("price", { category: "budget", status: "missing", quote: undefined, messageId: undefined })] });
  const ask = (type: string, topic = "", value = "") => checkAssist(p, { answer: "Yes.", quotes: [], open: "none", action: { type: type as "decide", topic, value } });
  it("never lets the assistant claim it did something, or show internal keys", () => {
    const own = project("p", { facts: [fact("track-method", { text: "How customers track", status: "unclear" })] });
    const say = (answer: string) => checkAssist(own, { answer, quotes: [], open: "none", action: { type: "decide", topic: "track-method", value: "I'll use a page" } });
    const { output, problems } = say("Settle track-method first. I have recorded your decision.");
    expect(output.answer).toBe("Settle “How customers track” first.");
    expect(problems).toHaveLength(1);
    expect(say("I've saved it.").output.answer).toBe("Press the button to do that.");
    expect(say("The client has approved nothing yet.").problems).toEqual([]);
  });
  it("keeps an action that fits an open point", () => expect(ask("decide", "orders", "I'll start with a phone number").output.action.type).toBe("decide"));
  it.each([["decide", "menu", "I'll do it"], ["decide", "price", "I'll keep it small"], ["decide", "orders", "I'll finish it for ₹20,000"], ["set_risk", "orders", "urgent"], ["remember", "", "Call me on 98400 12345"]])("drops %s on %s: %s", (type, topic, value) => {
    const { output, problems } = ask(type, topic, value);
    expect(output.action.type).toBe("none");
    expect(problems).toHaveLength(1);
  });
});

describe("the project store", () => {
  const KEY = "briefready.projects.v1";
  let kept: Map<string, string>;
  let answer: (signal: AbortSignal) => Promise<Response>;
  const boot = async (projects: unknown[]) => {
    kept.set(KEY, JSON.stringify({ projects, activeId: null }));
    const store = await import("@/lib/store/store");
    store.leaveAccount({ forget: false });
    return store;
  };
  beforeEach(() => {
    vi.resetModules();
    kept = new Map();
    answer = async () => Response.json({});
    vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("document", { addEventListener: () => undefined, visibilityState: "visible" });
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => (init?.signal ? answer(init.signal) : Response.json({ aiConfigured: true })));
  });

  it("duplicates a project without anything the client wrote", async () => {
    const { actions, currentState } = await boot([project("secret bakery", { kind: "Website", interpretation: "private notes" }, [proposal("orders")])]);
    const id = actions.duplicate("secret bakery", false)!;
    const copy = currentState().projects.find((p) => p.id === id)!;
    expect(copy.kind).toBe("Website");
    expect(JSON.stringify(copy)).not.toMatch(/menu|orders|bakery|private/);
    const fullId = actions.duplicate("secret bakery", true);
    const full = currentState().projects.find((p) => p.id === fullId)!;
    expect(full.messages).toHaveLength(1);
  });
  it("keeps a project it cannot read instead of dropping it", async () => {
    const strange = { id: "future", schemaVersion: 2, title: "From a newer version" };
    const { actions, currentState } = await boot([project("a"), strange]);
    expect(currentState().unreadable).toBe(1);
    actions.rename("a", "Renamed");
    await actions.saveNow();
    expect(JSON.parse(kept.get(KEY)!).projects).toEqual(expect.arrayContaining([strange, expect.objectContaining({ title: "Renamed" })]));
  });
  it("stops a running request, keeps the text and starts nothing else", async () => {
    let calls = 0;
    answer = (signal) => new Promise((_, no) => { calls++; signal.addEventListener("abort", () => no(new DOMException("stopped", "AbortError"))); });
    const { actions, currentState } = await boot([]);
    const id = actions.createProject("We need a menu", { mode: "assisted" });
    await vi.waitFor(() => expect(calls).toBe(1));
    actions.cancel(id);
    await vi.waitFor(() => expect(currentState().busy[id]).toBeUndefined());
    await new Promise((r) => setTimeout(r, 20));
    expect(calls).toBe(1);
    expect(currentState().errors[id]).toBeUndefined();
    expect(currentState().projects[0]).toMatchObject({ pending: "request", messages: [{ text: "We need a menu" }] });
  });
  it("shows a failure and leaves saved results alone", async () => {
    answer = async () => Response.json({ error: { code: "busy", message: "Gemini is busy." } }, { status: 503 });
    const { actions, currentState } = await boot([project("a")]);
    const before = currentState().projects[0].facts;
    actions.addReply("a", "We also need delivery to three areas");
    await vi.waitFor(() => expect(currentState().errors.a).toBeDefined());
    expect(currentState().projects[0].facts).toEqual(before);
    expect(currentState().projects[0].pending).toBe("reply");
  });
});
