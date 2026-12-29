import { beforeEach, describe, expect, it, vi } from "vitest";
import { takeTurn } from "@/lib/agent/apply";
import { checkTurn } from "@/lib/agent/check";
import { TurnOutput } from "@/lib/agent/contract";
import { editDetail, settleDetail, shownDetails } from "@/lib/agent/details";
import { fromEml, readEmail } from "@/lib/agent/email";
import { approve, reject } from "@/lib/agent/propose";
import { redactProject, turnContext } from "@/lib/agent/run";
import { linesOf, readThread } from "@/lib/agent/thread";
import { compare, isCurrent, keepVersion, restoreVersion, saveVersion } from "@/lib/agent/versions";
import { briefMarkdown } from "@/lib/export/text";
import { blankProject, pendingProposals, Project, type Message } from "@/lib/state/project";

let n = 0;
const newId = () => `id${++n}`;
const stamp = { newId, now: "2026-12-29T10:00:00.000Z" };
const said = (id: string, text: string, over: Partial<Message> = {}): Message => ({ id, kind: "request", text, at: stamp.now, ...over });
const begin = (text: string, over: Partial<Message> = {}): Project => ({ ...blankProject("p", stamp.now), messages: [said("m1", text, over)], pending: "request" });
const found = (topic: string, quote: string, over: object = {}) => ({ topic, category: "scope", text: topic, status: "confirmed", quote, why: "", nature: "requirement", relation: "answers", impact: "", ...over });
const answer = (over: object) => TurnOutput.parse({ title: "T", reply: "", found: [], gaps: [], mismatches: [], questions: [], suggestions: [], next: { action: "write_brief", reason: "" }, ...over });
const turn = (p: Project, event: "request" | "reply", over: object) => takeTurn(p, event, checkTurn(p, answer(over)).output, stamp);
const reply = (p: Project, id: string, text: string): Project => ({ ...p, messages: [...p.messages, said(id, text, { kind: "reply" })], pending: "reply" });

const catering = () => turn(begin("We need lunch for 200 guests on 14 March, vegetarian only."), "request", {
  kind: "Wedding catering",
  details: [{ label: "Guests", value: "200", quote: "200 guests" }, { label: "Event date", value: "14 March", quote: "14 March" }, { label: "Budget", value: "2 lakh", quote: "two lakh rupees" }],
  found: [found("guests", "lunch for 200 guests"), found("menu", "vegetarian only")],
});

describe("project details", () => {
  it("takes any kind of work and drops a detail the client never stated", () => {
    const p = catering();
    expect(p.kind).toBe("Wedding catering");
    expect(p.details.map((d) => [d.label, d.value])).toEqual([["Guests", "200"], ["Event date", "14 March"]]);
  });
  it("offers a changed value and never replaces the saved one by itself", () => {
    const p = turn(reply(catering(), "m2", "It will be 260 guests now"), "reply", { details: [{ label: "guests", value: "260", quote: "260 guests" }], found: [found("guests", "260 guests now", { relation: "corrects", text: "Lunch for 260 guests" })] });
    expect(p.details[0]).toMatchObject({ value: "200", offer: { value: "260" } });
    expect(p.facts.find((f) => f.topic === "guests")?.quote).toBe("lunch for 200 guests");
    const id = pendingProposals(p)[0].id;
    expect(approve(p, id, stamp).details[0]).toMatchObject({ value: "260", offer: null });
    expect(reject(p, id, stamp).details[0]).toMatchObject({ value: "200", offer: null, refused: "260" });
  });
  it("does not offer again what was refused or removed", () => {
    let p = turn(reply(catering(), "m2", "Venue is Anna Nagar hall"), "reply", { details: [{ label: "Venue", value: "Anna Nagar hall", quote: "Anna Nagar hall" }] });
    p = { ...p, details: settleDetail(p.details, p.details[2].id, false) };
    p = { ...p, details: editDetail(p.details, p.details[1].id, "Event date", "", newId) };
    expect(shownDetails(p).map((d) => d.label)).toEqual(["Guests"]);
    const again = turn(reply(p, "m3", "ok"), "reply", { details: [{ label: "Venue", value: "Anna Nagar hall", quote: "Anna Nagar hall" }, { label: "Event date", value: "14 March", quote: "14 March" }] });
    expect(shownDetails(again).map((d) => d.label)).toEqual(["Guests"]);
  });
  it("marks the freelancer's own entry as theirs", () => {
    const p = catering();
    const [guests] = editDetail(p.details, p.details[0].id, "Guests", "about 220", newId);
    expect(guests).toMatchObject({ value: "about 220", by: "you", quote: "" });
    expect(editDetail(p.details, null, "Kitchen", "On site", newId).at(-1)).toMatchObject({ label: "Kitchen", by: "you" });
  });
});

describe("a story about someone else", () => {
  it("is held back, while a wish that mentions them is not", () => {
    const p = turn(begin("My neighbour lost half his bees because it was done in the day. I want the same boxes my neighbour has."), "request", { found: [found("night", "My neighbour lost half his bees because it was done in the day"), found("boxes", "I want the same boxes my neighbour has")] });
    expect(p.facts.map((f) => [f.topic, f.status])).toEqual([["night", "unclear"], ["boxes", "confirmed"]]);
  });
});

describe("a correction that names the old value", () => {
  it("is not read as a no", () => {
    const status = (text: string, quote = text) => turn(begin(text), "request", { found: [found("x", quote, { text: "Ready by 12 March with payment" })] }).facts[0].status;
    expect(status("It must be ready by 12 March, not 28 March.")).toBe("confirmed");
    expect(status("Online payment, not now.")).toBe("unclear");
    expect(turn(begin("We do not need online payment, not even later."), "request", { found: [found("x", "online payment")] }).facts[0]).toMatchObject({ nature: "exclusion", status: "confirmed" });
  });
});

describe("versions", () => {
  const changed = () => {
    let p = turn(reply(catering(), "m2", "Add a dosa counter. Also 260 guests"), "reply", { found: [found("dosa", "Add a dosa counter", { relation: "adds" }), found("guests", "260 guests", { relation: "corrects", text: "260 guests" })] });
    for (const x of pendingProposals(p)) p = approve(p, x.id, stamp);
    return p;
  };
  it("keeps one after the first analysis and one for all approvals from a reply", () => {
    const p = changed();
    expect(p.versions.map((v) => [v.n, v.kind, v.reason])).toEqual([[1, "first", "First analysis of the request"], [2, "approved", "Approved 2 changes"]]);
    expect(compare(p.versions[0].saved, p.versions[1].saved)).toEqual({ added: ["dosa"], removed: [], changed: [{ before: "guests", after: "260 guests" }] });
    expect(isCurrent(p, p.versions[1])).toBe(true);
  });
  it("goes back without losing the conversation, and can come forward again", () => {
    const p = { ...changed(), decisions: [{ id: "d", topic: "plates", text: "Banana leaf", state: "own" as const, messageId: "" }] };
    const back = restoreVersion(p, p.versions[0].id, stamp);
    expect(back.facts).toEqual(p.versions[0].saved.facts);
    expect(back.messages).toEqual(p.messages);
    expect(back.revision).toBeGreaterThan(p.revision);
    expect(back.versions.map((v) => v.kind)).toEqual(["first", "approved", "saved", "restored"]);
    const forward = restoreVersion(back, back.versions[2].id, stamp);
    expect(forward.facts).toEqual(p.facts);
    expect(forward.decisions).toEqual(p.decisions);
  });
  it("never throws away a brief when going back to a time before it", () => {
    const now = changed();
    const p = { ...now, versions: now.versions.map((v) => ({ ...v, saved: { ...v.saved, brief: null } })) };
    const brief = { overview: "Lunch", overviewEdited: true, deliverables: [], acceptance: [], revision: p.revision, at: "" };
    const back = restoreVersion({ ...p, brief }, p.versions[0].id, stamp);
    expect(back.brief?.overview).toBe("Lunch");
    expect(back.brief!.revision).toBeLessThan(back.revision);
  });
  it("keeps how an older project was before its first saved change", () => {
    const old = { ...catering(), versions: [] };
    const next = keepVersion(old, { ...old, facts: [] }, "approved", "x", stamp);
    expect(next.versions.map((v) => v.saved.facts.length)).toEqual([2, 0]);
  });
  it("stays small, and never drops the first version", () => {
    let p = catering();
    for (let i = 0; i < 40; i++) p = saveVersion({ ...p, interpretation: "மொழி ".repeat(1500) + i }, `v${i}`, stamp);
    expect(p.versions[0].kind).toBe("first");
    expect(p.versions.at(-1)!.reason).toBe("v39");
    expect(new TextEncoder().encode(JSON.stringify(p.versions)).length).toBeLessThan(170_000);
    expect(Project.parse(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });
});

describe("an email", () => {
  it("gives only the client's part of a chain as evidence", () => {
    const mail = readEmail("From: Meera Nair <meera@example.com>\nTo: Bala\nSubject: Re: Subtitles\n\nYes, Tamil and Hindi please.\n\nOn Mon, 5 Jan 2026 at 10:12, Bala Kumar\n<bala@example.com> wrote:\n> Do you need Hindi as well?\n> I can also do Telugu.")!;
    expect(mail.speakers).toEqual(["Meera Nair", "Bala Kumar"]);
    expect(linesOf(mail, "Meera Nair")).toBe("Yes, Tamil and Hindi please.");
    expect(linesOf(mail, "Bala Kumar")).toContain("I can also do Telugu");
  });
  it("drops the header of a single email but keeps its subject", () => {
    const mail = readEmail("From: Ravi <ravi@example.com>\nDate: 3 Jan\nSubject: Soil survey for 12 acres\n\nWe need it before sowing.\nBudget: 40k")!;
    expect(mail.lines).toEqual([{ who: "Ravi", text: "Soil survey for 12 acres\n\nWe need it before sowing.\nBudget: 40k" }]);
  });
  it("reads a forwarded one, and leaves ordinary writing and chats alone", () => {
    expect(readEmail("---------- Forwarded message ---------\nFrom: Asha <a@b.in>\nSubject: Fwd: Mural\n\nPaint our wall")!.lines).toEqual([{ who: "Asha", text: "Paint our wall" }]);
    expect(readEmail("Subject: a mural\nWe want a mural from March to April.")).toBeNull();
    expect(readThread("Asha: hi\nBala: hello\nAsha: paint our wall")!.speakers).toEqual(["Asha", "Bala"]);
  });
  it("decodes an .eml file and leaves attachments out", () => {
    const body = Buffer.from("எங்களுக்கு ஒரு சுவரோவியம் வேண்டும்").toString("base64");
    const raw = `From: =?UTF-8?B?${Buffer.from("ஆஷா").toString("base64")}?= <a@b.in>\r\nSubject: Wall\r\nContent-Type: multipart/mixed; boundary="X"\r\n\r\n--X\r\nContent-Type: text/plain; charset="utf-8"\r\nContent-Transfer-Encoding: base64\r\n\r\n${body}\r\n--X\r\nContent-Type: image/png\r\nContent-Transfer-Encoding: base64\r\n\r\nAAAA\r\n--X--\r\n`;
    expect(fromEml(raw)).toBe("From: ஆஷா <a@b.in>\nSubject: Wall\n\nஎங்களுக்கு ஒரு சுவரோவியம் வேண்டும்");
    expect(fromEml("From: a@b.in\nContent-Type: text/html\nContent-Transfer-Encoding: quoted-printable\n\n<p>Caf=C3=A9 menu &amp; sign</p>")).toBe("From: a@b.in\n\nCafé menu & sign");
  });
});

describe("the freelancer's own description", () => {
  const notes = "Client runs a pottery studio and wants 30 mugs glazed. I think they also want plates.";
  it("is used, but never shown as the client's words", () => {
    const p = turn(begin(notes, { notes: true }), "request", { found: [found("mugs", "wants 30 mugs glazed"), found("plates", "they also want plates")] });
    expect(p.facts.map((f) => [f.topic, f.status])).toEqual([["mugs", "confirmed"], ["plates", "unclear"]]);
    const text = briefMarkdown(p);
    expect(text).not.toContain("## Confirmed by the client");
    expect(text).toContain("From the freelancer's notes, not in the client's own words");
    expect(text).not.toContain('client: "');
    expect(turnContext(p, "request")).toContain("the freelancer, from what the client told them");
  });
});

describe("projects side by side", () => {
  const KEY = "briefready.projects.v1";
  let kept: Map<string, string>;
  let sent: { project: Project; release: (r: Response) => void }[];
  beforeEach(() => {
    vi.resetModules();
    kept = new Map();
    sent = [];
    vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("document", { addEventListener: () => undefined, visibilityState: "visible" });
    vi.stubGlobal("fetch", (_: string, init?: RequestInit) => (init?.body ? new Promise<Response>((release) => sent.push({ project: JSON.parse(String(init.body)).project, release })) : Promise.resolve(Response.json({ aiConfigured: true }))));
  });
  const boot = async () => {
    const store = await import("@/lib/store/store");
    store.leaveAccount({ forget: false });
    return store;
  };
  const about = (word: string, quote: string) => Response.json({ output: answer({ title: word, kind: word, found: [found(word.toLowerCase(), quote)], details: [{ label: word, value: quote, quote }] }), dropped: 0 });

  it("sends one project's words only, and each answer lands in its own project", async () => {
    const { actions, currentState } = await boot();
    const a = actions.createProject("We need beehives moved to a new orchard", { interpretation: "" });
    const b = actions.createProject("Please restore my grandfather's violin");
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    for (const [i, own, other] of [[0, /beehives/, /violin/], [1, /violin/, /beehives/]] as const) {
      const context = turnContext(redactProject(Project.parse(sent[i].project)), "request");
      expect(context).toMatch(own);
      expect(context).not.toMatch(other);
      expect(JSON.stringify(sent[i].project)).not.toMatch(other);
    }
    sent[1].release(about("Restoration", "restore my grandfather's violin"));
    sent[0].release(about("Beekeeping", "beehives moved"));
    await vi.waitFor(() => expect(currentState().projects.every((p) => p.revision === 1)).toBe(true));
    const get = (id: string) => currentState().projects.find((p) => p.id === id)!;
    expect([get(a).kind, get(b).kind]).toEqual(["Beekeeping", "Restoration"]);
    expect(JSON.stringify(get(a))).not.toMatch(/violin|Restoration/);
    expect(JSON.stringify(get(b))).not.toMatch(/beehives|Beekeeping/);
    // Everything is back after the page is closed and opened again.
    vi.resetModules();
    const again = await boot();
    expect(again.currentState().projects).toEqual(currentState().projects);
    expect(kept.has(KEY)).toBe(true);
  });
  it("never sends saved versions to the AI, and shares nothing between a copy and its original", async () => {
    const { actions, currentState } = await boot();
    const id = actions.createProject("We need beehives moved to a new orchard");
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    sent[0].release(about("Beekeeping", "beehives moved"));
    await vi.waitFor(() => expect(currentState().projects[0].versions).toHaveLength(1));
    const copy = actions.duplicate(id, true)!;
    actions.editDetail(copy, currentState().projects[0].details[0].id, "Hives", "12", );
    expect(currentState().projects.find((p) => p.id === id)!.details[0].value).toBe("beehives moved");
    const empty = actions.duplicate(id, false)!;
    expect(JSON.stringify(currentState().projects.find((p) => p.id === empty))).not.toContain("orchard");
    actions.submitInterpretation(id, "I move the hives at night");
    await vi.waitFor(() => expect(sent.length).toBeGreaterThan(1));
    expect(sent.at(-1)!.project.versions).toEqual([]);
  });
});
