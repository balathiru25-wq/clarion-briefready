// What the front page shows. The answers were written by hand, and they pass through the same checks, rules and approvals as a real answer from the AI.
// Everything here is worked out while the site is built, so a visitor's browser gets plain results: no AI call and no store.
import { takeTurn } from "@/lib/agent/apply";
import { checkTurn } from "@/lib/agent/check";
import type { TurnOutput } from "@/lib/agent/contract";
import { reviewRef } from "@/lib/agent/interaction";
import { approve } from "@/lib/agent/propose";
import { exclusions, factsWith, openFacts } from "@/lib/export/text";
import { currentLayout } from "@/lib/preview/adapt";
import { liveFlaws } from "@/lib/preview/apply";
import type { Layout } from "@/lib/preview/layout";
import { readAnswers } from "@/lib/share/read";
import { buildReply } from "@/lib/share/reply";
import { blankProject, pendingProposals, type Fact, type Flaw, type Project } from "@/lib/state/project";
import { exampleProject } from "./answers";

/** The same names and the same time on every build, so the page never differs between server and browser. */
const steady = () => {
  let n = 0;
  return { newId: () => `s${++n}`, now: "2026-12-30T09:00:00.000Z" };
};

export const LAB_REQUEST = "I need a five-page website for my bakery. Make it modern and affordable. I don't want online payments. I need it soon.";

type Found = TurnOutput["found"][number];
const found = (topic: string, category: Found["category"], text: string, quote: string, more: Partial<Found> = {}): Found => ({ topic, category, text, status: "confirmed", quote, why: "", nature: "requirement", relation: "answers", impact: "", sameWords: [], ...more });
const vague = (topic: string, category: Found["category"], quote: string, why: string) => found(topic, category, quote, quote, { status: "unclear", why });
const question = (topic: string, text: string, why: string, risk: string, options: string[]) => ({ topic, question: text, why, risk, importance: "important" as const, options: options.map((label) => ({ label, consequence: "" })) });

/** Put in on purpose: a claim whose quote is not in the message. The check has to refuse it. */
export const INVENTED = { text: "Customers can book a table online", quote: "book a table online" };

const LAB_ANSWER: TurnOutput = {
  title: "Bakery website", kind: "Website", details: [], reply: "",
  found: [
    found("five-pages", "scope", "A five-page website", "a five-page website"),
    found("payments", "feature", "No online payments", "I don't want online payments", { nature: "exclusion" }),
    vague("modern", "design", "modern", "Two people would picture a modern website differently."),
    vague("affordable", "budget", "affordable", "They care about the price but gave no amount."),
    vague("soon", "timeline", "I need it soon", "They are in a hurry but gave no date."),
    found("table-booking", "feature", INVENTED.text, INVENTED.quote),
  ],
  gaps: [{ topic: "five-pages-content", category: "content", text: "Which five pages", importance: "important", why: "They counted the pages but did not name them." }],
  undecided: [], mismatches: [], matches: [], suggestions: [],
  questions: [
    question("affordable", "What amount do you have in mind, even roughly?", "“Affordable” is not a number.", "You could plan far more, or far less, than they can pay for.", []),
    question("soon", "Which date do you need it by?", "“Soon” could be next week or next season.", "You and the client may have different dates in mind.", []),
    question("modern", "Can you share one website that feels modern to you?", "“Modern” means different things to different people.", "The first design could miss completely.", []),
    question("five-pages-content", "Which five pages do you want?", "The number is clear. The pages are not.", "You could build five pages and still miss the one they need.", []),
  ],
  next: { action: "ask_client", reason: "Budget, date and look are still open." },
};

export type LabState = "confirmed" | "unclear" | "excluded" | "missing";
export interface LabPoint { topic: string; state: LabState; text: string; quote: string; why: string; question: string }
const REST: Record<LabState, string> = {
  confirmed: "The client said this in plain words, so it needs no question.",
  excluded: "The client ruled this out. It goes into the brief as not included.",
  unclear: "",
  missing: "",
};

export function labProject() {
  const stamp = steady();
  const blank = blankProject("lab", stamp.now);
  const asked: Project = { ...blank, messages: [{ id: stamp.newId(), kind: "request", text: LAB_REQUEST, at: stamp.now }], agent: { ...blank.agent, mode: "manual" }, pending: "request" };
  const checked = checkTurn(asked, LAB_ANSWER);
  return { project: takeTurn(asked, "request", checked.output, stamp), problems: checked.problems, sent: LAB_ANSWER.found.length };
}

export function lab() {
  const { project } = labProject();
  const point = (state: LabState) => (f: Fact): LabPoint => ({ topic: f.topic, state, text: f.text, quote: f.quote ?? "", why: f.why || REST[state], question: project.questions.find((q) => q.topic === f.topic)?.question ?? "" });
  const open = openFacts(project);
  const points = [
    ...factsWith(project, "confirmed").map(point("confirmed")),
    ...open.filter((f) => f.status === "unclear").map(point("unclear")),
    ...exclusions(project).map(point("excluded")),
    ...open.filter((f) => f.status === "missing").map(point("missing")),
  ];
  return { request: LAB_REQUEST, points: points.filter((p, i) => points.findIndex((x) => x.topic === p.topic) === i), refused: project.facts.some((f) => f.text === INVENTED.text) ? null : INVENTED };
}
export type Lab = ReturnType<typeof lab>;

/** One correction of the bakery's checkout, through each step the app would take. */
export function notThat() {
  const stamp = steady();
  const start = exampleProject(stamp);
  const flaw = start.preview!.flaws.find((f) => f.topic === "payment-method")!;
  const view = (p: Project) => ({ layout: currentLayout(p) as Layout, flaws: liveFlaws(p) });
  const outcomes = flaw.options.map((option) => {
    const text = buildReply(start.preview!.flaws, { [flaw.id]: option }, { ref: reviewRef(start, true) });
    const said: Project = { ...start, messages: [...start.messages, { id: stamp.newId(), kind: "reply", text, at: stamp.now }] };
    const read = takeTurn(said, "reply", readAnswers(start, text)!, stamp);
    const waiting = pendingProposals(read);
    const after = waiting.reduce((p, x) => approve(p, x.id, stamp), read);
    const settled = after.facts.find((f) => f.topic === "payment-method")!;
    return { option, waiting: waiting.map((x) => x.fact.text), settled: { text: settled.text, excluded: settled.nature === "exclusion" }, after: view(after) };
  });
  return { surface: start.preview!.surface, flaw: flaw as Flaw, before: view(start), outcomes };
}
export type NotThatStory = ReturnType<typeof notThat>;
