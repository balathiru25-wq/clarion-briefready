import { describe, expect, it } from "vitest";
import { newAgentState } from "@/lib/state/project";
import { applyTurn } from "@/lib/agent/apply";
import { checkTurn } from "@/lib/agent/check";
import type { TurnOutput } from "@/lib/agent/contract";
import { briefMarkdown, openQuestions } from "@/lib/export/text";
import { checkPlan } from "@/lib/plan/check";
import type { PlanOutput } from "@/lib/plan/contract";
import { applyPlan, applyVague, markSent, noReply, planMessage, safeStart, setRoute, undoSent, waitingFor } from "@/lib/plan/flow";
import { bareReply, readReply } from "@/lib/plan/reply";
import { openTopics } from "@/lib/preview/check";
import { buildReply, wantedText } from "@/lib/share/reply";
import { Project, type Category, type Fact } from "@/lib/state/project";

let n = 0;
const stamp = { newId: () => `id${++n}`, now: "now" };
const fact = (topic: string, category: Category, status: Fact["status"] = "missing", over: Partial<Fact> = {}): Fact => ({
  id: topic, topic, text: topic, status, category, addedAfterOriginal: false, importance: "important", why: "", nature: "requirement", ...over,
});
const project = (over: Partial<Project> = {}): Project => ({
  id: "p", schemaVersion: 1, kind: "", details: [], versions: [], shelf: { pinned: false, archivedAt: null, deletedAt: null }, title: "Gym", titleEdited: false,
  messages: [{ id: "m1", kind: "request", text: "Need website for my gym. Asap.", at: "" }],
  interpretation: "", mismatches: [], questions: [], suggestions: [],
  facts: [fact("gym", "goal", "confirmed", { quote: "website for my gym" }), fact("pages", "scope"), fact("joining", "feature"), fact("deadline", "timeline", "unclear", { quote: "Asap" })],
  next: null, brief: null, plan: null, decisions: [], preview: null, agent: newAgentState(), revision: 1, pending: null, createdAt: "", updatedAt: "", ...over,
});
type RawItem = PlanOutput["items"][number];
type RawDecision = PlanOutput["decisions"][number];
type Raw = Omit<RawItem & RawDecision, "route"> & { route: RawItem["route"] | "decide" };
const item = (topic: string, route: Raw["route"], over: Partial<Raw> = {}): Raw => ({ topic, label: topic, category: "scope", route, undo: "easy", say: `I'll sort ${topic}.`, question: `${topic}?`, answer: "open", options: [], covers: [], reason: "", ...over });
const raw = (...all: Raw[]): PlanOutput => ({
  opening: "Hi.", showLine: "Tap it.", nudge: "One thing.", whichPart: "Which part?",
  decisions: all.filter((i) => i.route === "decide"),
  items: all.flatMap((i) => (i.route === "decide" ? [] : [{ ...i, route: i.route }])),
});
const planned = (p: Project, ...items: Raw[]) => applyPlan(p, checkPlan(p, raw(...items)).output, stamp);
const send = (p: Project) => markSent(p, planMessage(p), stamp);
const choice = item("joining", "ask", { question: "Join by calling or by a form?", answer: "choice", options: ["Calling", "Form"] });
const turn = (over: Partial<TurnOutput>): TurnOutput => ({ title: "", kind: "", details: [], reply: "", found: [], gaps: [], mismatches: [], matches: [], questions: [], undecided: [], suggestions: [], next: { action: "write_brief", reason: "" }, ...over });
const found = (topic: string, quote: string, status: "confirmed" | "unclear" = "confirmed") => ({ topic, category: "scope" as const, text: topic, status, quote, why: "", nature: "requirement" as const, relation: "answers" as const, impact: "" });

describe("who decides", () => {
  const routes = (p: Project, ...items: Raw[]) => Object.fromEntries(checkPlan(p, raw(...items)).output.items.map((i) => [i.topic, i.route]));
  it("lets the freelancer decide what is easy to change", () => expect(routes(project(), item("pages", "decide")).pages).toBe("decide"));
  it("never lets the freelancer decide dates, or anything costly or blocking", () => {
    expect(routes(project(), item("deadline", "decide"), item("joining", "decide", { undo: "costly" }))).toMatchObject({ deadline: "leave", joining: "leave" });
    // A new topic cannot be used to slip a client's decision past the rules.
    expect(routes(project(), item("launch-day", "decide", { category: "timeline" }))).not.toHaveProperty("launch-day");
    expect(routes(project(), item("gym", "decide"))).not.toHaveProperty("gym");
    const blocker = project({ facts: [fact("pages", "scope", "missing", { importance: "blocker" })] });
    expect(routes(blocker, item("pages", "decide"))).toEqual({ pages: "leave" });
  });
  it("allows a sensible choice nobody raised", () => expect(routes(project(), item("phone-first", "decide", { category: "technical" }))["phone-first"]).toBe("decide"));
  it("does not decide when the client contradicted themselves", () => {
    const p = project({ mismatches: [{ id: "x", kind: "client_conflict", topic: "pages", freelancerQuote: "", clientQuote: "a", otherClientQuote: "b", explanation: "", consequence: "", severity: "blocker", status: "open" }] });
    expect(routes(p, item("pages", "decide")).pages).toBe("leave");
  });
  it("does not let the freelancer override that by hand", () => {
    const p = planned(project(), item("deadline", "ask"), item("pages", "ask"));
    expect(setRoute(p, "deadline", "decide").plan!.items[0].route).toBe("ask");
    expect(setRoute(p, "pages", "decide").plan!.items[1].route).toBe("decide");
  });
  it("keeps every open point, even one the AI forgot or asked too many about", () => {
    const two = project({ agent: { ...newAgentState(), questionBudget: 2 } });
    expect(routes(two, item("pages", "ask"), item("joining", "ask"), item("deadline", "ask"))).toEqual({ pages: "ask", joining: "ask", deadline: "leave" });
    expect(routes(project())).toEqual({ pages: "leave", joining: "leave", deadline: "leave" });
  });
  it("never tells the client the same decision twice, even under a new key", () => {
    const say = "I'll build the site for phones first, since most members use mobile.";
    const told = send(planned(project(), item("layout", "decide", { say })));
    const again = checkPlan(told, raw(item("mobile", "decide", { say: "I'll build the site for phones first since members mostly use mobile." }), item("pages", "ask")));
    expect(again.output.items.map((i) => i.topic)).not.toContain("mobile");
    const noNew = checkPlan(told, raw(item("pages", "ask")));
    expect(noNew.problems).toEqual([]); // a later message does not need a new decision
  });
  it("drops invented topics and web addresses", () => {
    const { output, problems } = checkPlan(project(), raw(item("chatbot", "ask"), item("pages", "decide", { say: "I'll host it on fasthost.com." })));
    expect(problems).toHaveLength(3); // the third asks for a usable decision
    expect(JSON.stringify(output)).not.toMatch(/chatbot|fasthost/);
  });
});

describe("the message", () => {
  it("states decisions, then asks, and numbers options only for a single question", () => {
    const one = planMessage(planned(project(), item("pages", "decide"), choice)).text;
    expect(one).toBe("Hi. I'll sort pages.\n\nJoin by calling or by a form?\n1) Calling\n2) Form");
    expect(planMessage(planned(project(), choice, item("deadline", "ask"))).text).not.toContain("1)");
  });
  it("can be undone if it was never sent", () => {
    const p = send(planned(project(), item("pages", "decide"), choice));
    expect(p.decisions).toHaveLength(1);
    expect(waitingFor(p)).toBeTruthy();
    const back = undoSent(p);
    expect([back.decisions.length, back.messages.length, planMessage(back).decisions.length]).toEqual([0, 1, 1]);
  });
  it("is never evidence of what the client wants", () => {
    const p = send(planned(project(), item("pages", "decide", { say: "I'll build one page." })));
    expect(checkTurn(p, turn({ found: [found("pages", "one page")] })).output.found).toEqual([]);
  });
});

describe("short replies", () => {
  it("recognises them inside chat exports, in several forms", () => {
    for (const t of ["ok", "Ok 👍", "Yes, sounds good to me.", "[28/12/26, 10:02 PM] Ravi: ok sir", "28/12/26, 10:02 pm - Ravi: OK", "சரி", "go ahead", "thanks"]) expect(bareReply(t), t).toBe("ok");
    for (const t of ["no", "No thanks", "வேண்டாம்"]) expect(bareReply(t), t).toBe("no");
    expect([bareReply("2"), bareReply("Option 1."), bareReply("[28/12/26, 10:02 PM] Ravi: 2")]).toEqual([2, 1, 2]);
    for (const t of ["ok but not red", "WhatsApp is fine", "that is it", "12", "1 page", "no problem, use red", "", "do it to me"]) expect(bareReply(t), t).toBeNull();
  });
  it("lets ok confirm only a single yes/no question", () => {
    const yesNo = item("joining", "ask", { question: "Should people join online?", answer: "yes_no" });
    expect(readReply(send(planned(project(), yesNo)), "ok")).toEqual({ kind: "answer", context: "Should people join online?" });
    expect(readReply(send(planned(project(), item("pages", "decide"), yesNo)), "ok").kind).toBe("vague");
    expect(readReply(send(planned(project(), choice)), "ok").kind).toBe("vague");
    expect(readReply(project(), "ok").kind).toBe("vague");
  });
  it("lets a number answer only a single numbered question", () => {
    expect(readReply(send(planned(project(), choice)), "2")).toEqual({ kind: "answer", context: "Join by calling or by a form? 1) Calling 2) Form" });
    expect(readReply(send(planned(project(), choice)), "3").kind).toBe("vague");
    expect(readReply(send(planned(project(), choice, item("deadline", "ask"))), "1").kind).toBe("vague");
  });
  it("turns ok to a plan into no objection, confirms nothing, and drafts one question", () => {
    const sent = send(planned(project(), item("pages", "decide"), choice));
    const p = applyVague(sent, "ok", "ok", stamp);
    expect(p.decisions[0].state).toBe("no_objection");
    expect(p.facts).toEqual(sent.facts);
    expect(planMessage(p).text).toBe("One thing.\n\nJoin by calling or by a form?\n1) Calling\n2) Form");
    expect(p.messages.at(-1)!.text).toContain("Join by calling or by a form?");
  });
  it("asks which part when the client just says no", () => {
    const p = applyVague(send(planned(project(), item("pages", "decide"))), "no", "no", stamp);
    expect([p.decisions[0].state, planMessage(p).text, p.next!.action]).toEqual(["objected", "Which part?", "ask_client"]);
    expect(openTopics(p).map((f) => f.topic)).toContain("pages");
  });
  it("refuses a bare ok as proof even when the AI offers it", () => {
    const p = project();
    p.messages.push({ id: "m2", kind: "reply", text: "ok, before Pongal", at: "" });
    const { output } = checkTurn(p, turn({ found: [found("pages", "ok"), found("deadline", "before Pongal")] }));
    expect(output.found.map((f) => f.topic)).toEqual(["deadline"]);
    p.messages.push({ id: "m3", kind: "answer", text: "1", context: "Join by? 1) Calling us 2) Form", at: "" });
    expect(checkTurn(p, turn({ found: [{ ...found("joining", "1"), text: "1" }] })).output.found).toMatchObject([{ text: "Calling us", quote: "1" }]);
  });
});

describe("after a real reply", () => {
  const sent = send(planned(project(), item("pages", "decide"), choice));
  const reply = (text: string, ...f: TurnOutput["found"]) => {
    const p = { ...sent, messages: [...sent.messages, { id: "r", kind: "reply" as const, text, at: "" }] };
    return applyTurn(p, "reply", checkTurn(p, turn({ found: f })).output, stamp);
  };
  it("keeps an unmentioned decision as no objection and plans afresh", () => {
    const p = reply("By phone", found("joining", "By phone"));
    expect([p.decisions[0].state, p.plan]).toEqual(["no_objection", null]);
  });
  it("lets the client's words replace a decision", () => {
    expect(reply("I want 5 pages", found("pages", "5 pages")).decisions).toEqual([]);
    expect(reply("not one page", found("pages", "not one page", "unclear")).decisions).toEqual([]);
  });
  it("stops asking about what the freelancer decided", () => {
    const q = { topic: "pages", question: "How many?", why: "", risk: "", importance: "important" as const, options: [] };
    expect(checkTurn(sent, turn({ questions: [q] })).output.questions).toEqual([]);
    expect(openQuestions({ ...sent, questions: [{ ...q, id: "q", status: "open" }] })).toEqual([]);
  });
  it("lists decisions in the brief apart from confirmed points", () => {
    const md = briefMarkdown(sent);
    expect(md.indexOf("I'll sort pages.")).toBeGreaterThan(md.indexOf("Freelancer's decisions, not confirmed"));
    expect(md.match(/## To be confirmed[\s\S]*?\n\n(?=##|Prepared)/)![0]).not.toContain("- pages");
  });
});

describe("a client who goes quiet", () => {
  it("gets one reminder with one question, and is then left alone", () => {
    const sent = send(planned(project(), item("pages", "decide"), choice, item("deadline", "ask")));
    const chase = noReply(sent);
    expect(planMessage(chase).questions).toHaveLength(1);
    const quiet = noReply(send(chase));
    expect(quiet.plan!.stage).toBe("stalled");
    expect(quiet.facts).toEqual(sent.facts);
    expect(quiet.decisions[0].state).toBe("told");
    expect(safeStart(quiet)).toMatchObject({ ready: ["gym", "I'll sort pages."], wait: [{ topic: "joining" }, { topic: "deadline" }] });
  });
});

it("still opens projects saved before plans existed", () => {
  const { plan, decisions, ...old } = project();
  expect([plan, decisions]).toEqual([null, []]);
  expect(Project.parse(old)).toMatchObject({ plan: null, decisions: [] });
});

it("lets a client accept something on the review page", () => {
  const reply = buildReply([{ id: "a", label: "Ordering", bad: "Call us to order" }], { a: "Call us to order" });
  expect(reply).toContain("I'm happy with: Call us to order");
  expect(wantedText(reply)).toBe("Call us to order");
});
