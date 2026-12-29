// Saving, revisions, approval and exports when something goes wrong: two tabs, lost answers, late changes and old files.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyBrief, refreshBrief } from "@/lib/agent/draft";
import { readApproval, recordClientApproval } from "@/lib/agent/clientApproval";
import { basis, briefKey } from "@/lib/agent/interaction";
import { linesToCheck, noteBasis, stillRight } from "@/lib/agent/lines";
import { approve } from "@/lib/agent/propose";
import { readiness, setStage } from "@/lib/agent/readiness";
import { keepVersion } from "@/lib/agent/versions";
import { addGuestProjects, EMPTY_COPY, mergeCloud } from "@/lib/cloud/merge";
import type { Cloud, CloudProject } from "@/lib/cloud/types";
import { briefMarkdown, briefStatus } from "@/lib/export/text";
import { withoutNotes } from "@/lib/share/link";
import { blankProject, Project, withAgent, type Brief, type Fact, type Flaw, type Proposal } from "@/lib/state/project";

let n = 0;
const at = "2026-12-29T10:00:00.000Z";
const stamp = { newId: () => `id${++n}`, now: at };
const fact = (topic: string, text: string, over: Partial<Fact> = {}): Fact => Project.shape.facts.element.parse({ id: topic, topic, category: "feature", text, status: "confirmed", source: "client_message", quote: text, messageId: "m1", ...over });
const project = (id = "p", over: Partial<Project> = {}): Project => ({
  ...blankProject(id, at), title: id, revision: 1,
  messages: [{ id: "m1", kind: "request", text: "A menu page. Orders by phone.", at }],
  facts: [fact("menu", "A menu page"), fact("orders", "Orders by phone")], ...over,
});
const change = (topic: string, text: string, before: Fact): Proposal => ({ id: `x-${topic}`, kind: "change", origin: "client", fact: fact(topic, text), before, impact: "", status: "pending", later: false, at });
const withBrief = (p = project()): Project => refreshBrief(p, stamp);
const edit = (p: Project, f: (b: Brief) => Brief): Project => ({ ...p, brief: noteBasis(p, p.brief!, f(p.brief!)) });
const reworded = (p: Project, topic: string, text: string) => edit(p, (b) => ({ ...b, deliverables: b.deliverables.map((i) => (i.topics.includes(topic) ? { ...i, text, origin: "freelancer" as const } : i)) }));

describe("lines the freelancer wrote", () => {
  it("stay when the brief is brought up to date, without a second line for the same point", () => {
    const p = reworded(withBrief(), "menu", "A menu page with photos I take");
    const again = refreshBrief({ ...p, revision: 2 }, stamp);
    expect(again.brief!.deliverables.map((d) => d.text).sort()).toEqual(["A menu page with photos I take", "Orders by phone"]);
    expect(linesToCheck(again)).toBe(0);
  });
  it("are marked, not replaced, when the client changes the point under them", () => {
    const p = withAgent(reworded(withBrief(), "orders", "Phone orders, answered by staff"), { proposals: [change("orders", "Orders by WhatsApp", fact("orders", "Orders by phone"))] });
    const after = refreshBrief(approve(p, "x-orders", stamp), stamp);
    const texts = after.brief!.deliverables.map((d) => d.text);
    expect(texts).toContain("Phone orders, answered by staff");
    expect(texts).toContain("Orders by WhatsApp");
    expect(linesToCheck(after)).toBe(1);
    expect(briefMarkdown(after)).toContain("1 line written by the freelancer may no longer fit");
    expect(readiness(after).blocked("approved").map((b) => b.text).join()).toContain("1 line you wrote");
    const id = after.brief!.deliverables.find((d) => d.origin === "freelancer")!.id;
    expect(linesToCheck({ ...after, brief: stillRight(after, after.brief!, id) })).toBe(0);
  });
  it("are marked when they bring back what the client ruled out", () => {
    const p = withBrief(project("p", { facts: [fact("menu", "A menu page"), fact("chat", "No live chat", { nature: "exclusion" })] }));
    const add = (text: string) => edit(p, (b) => ({ ...b, deliverables: [...b.deliverables, { id: "own", text, topics: [], origin: "freelancer", done: false }] }));
    expect(linesToCheck(add("Live chat on every page"))).toBe(1);
    expect(linesToCheck(add("No live chat"))).toBe(0);
  });
  it("the overview keeps the freelancer's words and is marked when the points change", () => {
    const p = edit(withBrief(), (b) => ({ ...b, overview: "My words", overviewEdited: true }));
    const more = applyBrief({ ...p, revision: 2, facts: [...p.facts, fact("map", "A map")] }, { overview: "AI words", deliverables: [], acceptance: [] }, stamp);
    expect(more.brief!.overview).toBe("My words");
    expect(linesToCheck(p)).toBe(0);
    expect(linesToCheck(more)).toBe(1);
  });
});

describe("approval", () => {
  const approved = () => setStage(withBrief(), "approved", "", stamp);
  it("is refused for a brief older than the project, whatever the reason", () => {
    const old = { ...withBrief(), revision: 2 };
    expect(setStage(old, "approved", "I am sure", stamp)).toBe(old);
    const unread = { ...withBrief(), pending: "reply" as const };
    expect(setStage(unread, "approved", "I am sure", stamp)).toBe(unread);
  });
  it("stops being current as soon as the client says something new", () => {
    const p = approved();
    expect(briefStatus(p).kind).toBe("approved");
    const unread = { ...p, pending: "reply" as const };
    const asked = withAgent(p, { proposals: [change("orders", "Orders by WhatsApp", p.facts[1])] });
    for (const x of [unread, asked]) {
      expect(briefStatus(x).kind).toBe("outdated");
      expect(briefMarkdown(x)).not.toContain("Approved by the freelancer");
      expect(readApproval(x, `I approve brief ${briefKey(x)}`).ok).toBe(false);
    }
  });
  it("of the client ends when the scope changes after it", () => {
    const yes = recordClientApproval(approved(), `I approve brief ${briefKey(approved())}`, stamp);
    expect(briefMarkdown(yes)).toContain("Approved by the client");
    const asked = withAgent(yes, { proposals: [change("orders", "Orders by WhatsApp", yes.facts[1])] });
    const after = refreshBrief(approve(asked, "x-orders", stamp), stamp);
    expect(readiness(after).outdated).toBe(true);
    expect(briefMarkdown(after)).toContain("Outdated draft");
    expect(briefMarkdown(after)).not.toContain("Approved by");
  });
  it("names what is still open", () => {
    const p = withBrief(project("p", { facts: [...project().facts, fact("hours", "Opening hours", { status: "missing", quote: undefined, importance: "nice" })] }));
    expect(briefStatus(p)).toMatchObject({ kind: "draft", text: "1 point is still to be confirmed." });
    expect(briefStatus(setStage(p, "approved", "Can wait", stamp)).text).toContain("with 1 point still to be confirmed");
  });
});

describe("what leaves the app", () => {
  it("never holds private notes, the freelancer's reading or AI ideas", () => {
    const p = withBrief(project("p", {
      messages: [{ id: "m1", kind: "request", text: "A menu page", at }, { id: "m2", kind: "reply", text: "Seems tight on money, says yes to a map", at, notes: true }],
      facts: [fact("menu", "A menu page"), fact("map", "A map", { quote: "Seems tight on money, says yes to a map", messageId: "m2" })],
      mismatches: [{ id: "x", kind: "unsupported_assumption", topic: "blog", freelancerQuote: "I bet they want a blog", clientQuote: "", otherClientQuote: "", explanation: "", consequence: "", severity: "nice", status: "open" }],
      suggestions: [{ id: "s", topic: "seo", text: "Add search ads", reason: "", status: "open" }],
      decisions: [{ id: "d", topic: "font", text: "I choose the font", state: "own", messageId: "" }],
    }));
    const md = briefMarkdown(p);
    expect(md).not.toMatch(/tight on money|blog|search ads|has not been told/);
    expect(md).toMatch(/A map/);
    expect(md).toContain("I choose the font (Decided by the freelancer. Not confirmed by the client)");
  });
  it("does not quote the freelancer's notes in a client link", () => {
    const p = project("p", { messages: [{ id: "m1", kind: "request", text: "A menu page, please", at }, { id: "m2", kind: "reply", text: "Client seems unsure about money", at, notes: true }] });
    const flaw = (quote: string) => ({ quote }) as Flaw;
    expect(withoutNotes(p, [flaw("A menu page"), flaw("unsure about money")]).map((f) => f.quote)).toEqual(["A menu page", ""]);
  });
  it("keeps every value on its own line", () => {
    const p = withBrief(project("p", { facts: [fact("menu", "A menu page", { quote: "A menu\n\n# page" })] }));
    expect(briefMarkdown(p)).toContain('(client: "A menu # page")');
  });
});

it("an AI answer from before a decision is not used after it", () => {
  const p = project();
  expect(basis({ ...p, decisions: [{ id: "d", topic: "font", text: "Serif", state: "own", messageId: "" }] })).not.toBe(basis(p));
});
it("old versions make room before approved briefs do", () => {
  let p = keepVersion(project("p", { revision: 0 }), project(), "first", "First", stamp);
  p = keepVersion(p, { ...p, title: "a" }, "brief", "Approved the brief", stamp);
  for (let i = 0; i < 20; i++) p = keepVersion(p, { ...p, title: `t${i}` }, "saved", `Saved ${i}`, stamp);
  expect(p.versions).toHaveLength(15);
  expect(p.versions[1].kind).toBe("brief");
});

describe("moving into an account", () => {
  it("adds a guest project that was changed after it moved as a copy, once", () => {
    const local = { ...EMPTY_COPY, projects: [project("a")], versions: { a: 1 } };
    const guest = [project("a", { title: "Edited as a guest", updatedAt: "2026-12-29T11:00:00.000Z" })];
    const once = addGuestProjects(local, guest);
    expect(once.projects.map((p) => p.title).sort()).toEqual(["Edited as a guest (copy)", "a"]);
    expect(addGuestProjects(once, guest).projects).toHaveLength(2);
  });
  it("keeps this browser's copy when the account's cannot be read", () => {
    const merged = mergeCloud({ ...EMPTY_COPY, projects: [project("a")], versions: { a: 1 }, deleted: ["b"] }, [{ id: "a", project: null }, { id: "b", project: null }]);
    expect(merged).toMatchObject({ projects: [{ id: "a" }], versions: { a: 1 }, deleted: ["b"] });
  });
});

describe("two tabs and broken connections", () => {
  const GUEST = "briefready.projects.v1";
  const MEMBER = "briefready.account.v1.u1";
  let disk: Map<string, string>;
  let full = false;
  type Tab = typeof import("@/lib/store/store") & { hear: (key: string) => void };
  /** Each tab has its own memory. They share only what is on the disk. */
  const openTab = async (): Promise<Tab> => {
    vi.resetModules();
    let hear: (e: { key: string; newValue: string | null }) => void = () => undefined;
    vi.stubGlobal("window", { addEventListener: (type: string, f: typeof hear) => type === "storage" && (hear = f) });
    const store = await import("@/lib/store/store");
    return { ...store, hear: (key) => hear({ key, newValue: disk.get(key) ?? null }) };
  };
  const guestTab = async () => {
    const tab = await openTab();
    tab.leaveAccount({ forget: false });
    return tab;
  };
  const titles = (key = GUEST) => (JSON.parse(disk.get(key)!) as { projects: Project[] }).projects.map((p) => p.title).sort();
  const fakeCloud = (over: Partial<Cloud> = {}) => {
    const saved = new Map<string, CloudProject>();
    const cloud: Cloud = {
      list: async () => [...saved.values()],
      save: async (p, from) => {
        const now = saved.get(p.id);
        if (now && now.version !== from) return { status: "conflict", current: now };
        saved.set(p.id, { project: Project.parse(JSON.parse(JSON.stringify(p))), version: from + 1 });
        return { status: "saved", version: from + 1 };
      },
      remove: async (id) => void saved.delete(id),
      token: async () => "t",
      ...over,
    };
    return { cloud, saved };
  };
  beforeEach(() => {
    full = false;
    disk = new Map([[GUEST, JSON.stringify({ projects: [project("a"), project("b")], activeId: null })]]);
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => disk.get(k) ?? null,
      setItem: (k: string, v: string) => { if (full) throw new Error("QuotaExceededError"); disk.set(k, v); },
      removeItem: (k: string) => void disk.delete(k),
    });
    vi.stubGlobal("document", { addEventListener: () => undefined, visibilityState: "visible" });
    vi.stubGlobal("fetch", async () => Response.json({ aiConfigured: true }));
  });

  it("two tabs working on different projects keep both changes, even before they hear from each other", async () => {
    const [one, two] = [await guestTab(), await guestTab()];
    one.actions.rename("a", "A from one");
    two.actions.rename("b", "B from two");
    expect(titles()).toEqual(["A from one", "B from two"]);
    one.hear(GUEST);
    expect(one.currentState().projects.map((p) => p.title).sort()).toEqual(["A from one", "B from two"]);
  });
  it("two tabs changing the same project keep both versions", async () => {
    const [one, two] = [await guestTab(), await guestTab()];
    one.actions.rename("a", "From one");
    two.actions.rename("a", "From two");
    expect(titles()).toEqual(["From one", "From two (copy)", "b"]);
    expect(two.currentState().notice).toContain("another tab");
  });
  it("a project deleted in one tab does not come back from the other, and a new one is not lost", async () => {
    const [one, two] = [await guestTab(), await guestTab()];
    one.actions.remove("a");
    const id = one.actions.createProject("Paint my boat", { mode: "manual" });
    two.actions.rename("b", "B");
    expect((JSON.parse(disk.get(GUEST)!) as { projects: Project[] }).projects.map((p) => p.id).sort()).toEqual(["b", id].sort());
  });
  it("two tabs saving the same change to the account do not make a copy", async () => {
    const { cloud, saved } = fakeCloud();
    const one = await openTab();
    await one.enterAccount("u1", cloud);
    const two = await openTab();
    await two.enterAccount("u1", cloud);
    one.actions.rename("a", "Renamed");
    two.hear(MEMBER);
    await Promise.all([one.actions.saveNow(), two.actions.saveNow()]);
    expect([...saved.values()].map((c) => c.project.title).sort()).toEqual(["Renamed", "b"]);
    expect(titles(MEMBER)).toEqual(["Renamed", "b"]);
  });
  it("a save whose answer was lost is not a conflict with itself", async () => {
    let drop = false;
    const { cloud, saved } = fakeCloud();
    const flaky: Cloud = { ...cloud, save: async (p, from) => { const r = await cloud.save(p, from); if (drop) { drop = false; throw { code: "unavailable" }; } return r; } };
    const tab = await openTab();
    await tab.enterAccount("u1", flaky);
    drop = true;
    tab.actions.rename("a", "First");
    expect(await tab.actions.saveNow()).toBe(false);
    tab.actions.rename("a", "Second");
    expect(await tab.actions.saveNow()).toBe(true);
    expect([...saved.values()].map((c) => c.project.title).sort()).toEqual(["Second", "b"]);
  });
  it("a page closed while a save is on its way still knows the change is not safe", async () => {
    const { cloud } = fakeCloud();
    let hang = false;
    const tab = await openTab();
    await tab.enterAccount("u1", { ...cloud, save: (p, from) => (hang ? new Promise(() => undefined) : cloud.save(p, from)) });
    hang = true;
    tab.actions.rename("a", "On its way");
    void tab.actions.saveNow();
    await new Promise((r) => setTimeout(r, 5));
    tab.actions.select("a"); // writes this browser's copy again
    expect((JSON.parse(disk.get(MEMBER)!) as { dirty: string[] }).dirty).toEqual(["a"]);
    tab.leaveAccount({ forget: false }); // the sign-in ran out
    const back = await openTab();
    const { cloud: next, saved } = fakeCloud();
    await back.enterAccount("u1", next);
    expect(saved.get("a")?.project.title).toBe("On its way");
  });
  it("one project that is too large does not hold up the others", async () => {
    const { cloud, saved } = fakeCloud();
    const text = "ஆ".repeat(8000); // three bytes a letter
    const large = project("large", { messages: Array.from({ length: 59 }, (_, i) => ({ id: `m${i}`, kind: "reply" as const, text, at })) });
    disk.set(GUEST, JSON.stringify({ projects: [large, project("b")], activeId: null }));
    const tab = await openTab();
    await tab.enterAccount("u1", cloud);
    expect([...saved.keys()]).toEqual(["b"]);
    expect(tab.currentState()).toMatchObject({ sync: "failed", syncProblem: expect.stringContaining("“large” is too large") });
    expect(titles(MEMBER)).toEqual(["b", "large"]);
    expect(tab.actions.addReply("large", "More")).toBe(false);
  });
  it("says so when this browser cannot hold the change, and keeps it on the page", async () => {
    const tab = await guestTab();
    full = true;
    tab.actions.rename("a", "Only here");
    expect(tab.currentState().notice).toContain("storage is full");
    expect(tab.currentState().projects[0].title).toBe("Only here");
  });
  it("keeps a damaged file and says so", async () => {
    disk.set(GUEST, "{broken");
    const tab = await guestTab();
    expect(tab.currentState().notice).toContain("Nothing was deleted");
    tab.actions.createProject("Paint my boat", { mode: "manual" });
    expect(disk.get("briefready.damaged")).toBe("{broken");
  });
  it("opens a project saved before previews, versions and approvals existed", async () => {
    const { plan: _p, decisions: _d, preview: _v, agent: _a, kind: _k, details: _t, versions: _s, shelf: _h, ...old } = project("a", { title: "Old" });
    void [_p, _d, _v, _a, _k, _t, _s, _h];
    disk.set(GUEST, JSON.stringify({ projects: [old, project("bad", { preview: { surface: "page", flaws: [], revision: 1, at, layout: { nonsense: true } } as never })], activeId: null }));
    const tab = await guestTab();
    expect(tab.currentState()).toMatchObject({ unreadable: 0, projects: [{ title: "Old", versions: [] }, { preview: { surface: "page" } }] });
    expect(tab.currentState().projects[1].preview!.layout).toBeUndefined();
  });
  it("a copy of an approved project is not approved", async () => {
    const yes = recordClientApproval(setStage(withBrief(), "approved", "", stamp), "Yes, I approve the brief you sent", stamp);
    disk.set(GUEST, JSON.stringify({ projects: [yes], activeId: null }));
    const tab = await guestTab();
    const id = tab.actions.duplicate("p", true)!;
    expect(tab.currentState().projects.find((p) => p.id === id)!.agent).toMatchObject({ readiness: null, clientApproval: null });
  });
  it("archives, restores and deletes without touching the work", async () => {
    const tab = await guestTab();
    const facts = tab.currentState().projects[0].facts;
    tab.actions.shelve("a", { archivedAt: at });
    tab.actions.shelve("a", { deletedAt: at });
    const later = await guestTab();
    later.actions.shelve("a", { archivedAt: null, deletedAt: null });
    expect((await guestTab()).currentState().projects.find((p) => p.id === "a")).toMatchObject({ facts, shelf: { archivedAt: null, deletedAt: null } });
  });
});
