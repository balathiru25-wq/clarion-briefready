// The life of a message to the client: planned, sent, answered or left without a reply. Pure functions, no AI.
import { liveFlaws } from "@/lib/preview/apply";
import { isClientMessage, isRequirement, pendingProposals, withAgent, type Decision, type Fact, type Flaw, type PlanItem, type Project, type Route } from "@/lib/state/project";
import { questionLimit } from "@/lib/agent/priority";
import { isClientOnly, type CheckedPlan } from "./check";
import { MAX_DECISIONS } from "./contract";
import { lastSent, type Bare } from "./reply";

interface Stamp {
  newId: () => string;
  now: string;
}

/** The sent message still waiting for a reply. */
export const waitingFor = (p: Project) => {
  const sent = lastSent(p);
  return sent && !p.messages.slice(p.messages.indexOf(sent)).some(isClientMessage) ? sent : undefined;
};

export const applyPlan = (p: Project, output: CheckedPlan, { now }: Stamp): Project => ({
  ...p,
  plan: { ...output, stage: "first", draft: true, revision: p.revision, at: now },
});

const isOpen = (p: Project, i: PlanItem) => !p.decisions.some((d) => d.topic === i.topic) && !p.facts.some((f) => f.topic === i.topic && f.status === "confirmed") && !pendingProposals(p).some((x) => x.fact.topic === i.topic);
const itemsFor = (p: Project, route: Route) => p.plan?.items.filter((i) => i.route === route && isOpen(p, i)) ?? [];

export interface PlannedMessage {
  text: string;
  decisions: PlanItem[];
  questions: PlanItem[];
}

/** Flaws for the link in the message, leaving out anything the message already asks. */
export function messageFlaws(p: Project): Flaw[] {
  const asked = new Set(itemsFor(p, "ask").slice(0, questionLimit(p)).map((i) => i.topic));
  return p.plan?.stage === "first" && itemsFor(p, "show").length > 0 ? liveFlaws(p).filter((f) => !asked.has(f.topic)) : [];
}

export function planMessage(p: Project, link = ""): PlannedMessage {
  const plan = p.plan;
  if (!plan) return { text: "", decisions: [], questions: [] };
  if (plan.stage === "which") return { text: plan.whichPart, decisions: [], questions: [] };
  const first = plan.stage === "first";
  // Choices the freelancer made earlier are told first.
  const own = p.decisions.filter((d) => d.state === "own").map((d): PlanItem => ({ topic: d.topic, label: d.text, route: "decide", say: d.text, question: "", answer: "open", options: [], covers: [], reason: "" }));
  const decisions = first ? [...own, ...itemsFor(p, "decide").filter((i) => i.say.trim())].slice(0, MAX_DECISIONS) : [];
  const questions = itemsFor(p, "ask").filter((i) => i.question.trim()).slice(0, first ? questionLimit(p) : 1);
  // Numbers are only used when there is one question, so a reply of "1" has one meaning.
  const asked = questions.map((q) => (questions.length === 1 && q.options.length > 1 ? `${q.question.trim()}\n${q.options.map((o, i) => `${i + 1}) ${o}`).join("\n")}` : q.question.trim()));
  if (decisions.length + questions.length === 0 && !link) return { text: "", decisions, questions };
  const text = [[first ? plan.opening : plan.nudge, ...decisions.map((d) => d.say.trim())].filter(Boolean).join(" "), link && `${messageFlaws(p).length ? plan.showLine : "Or tap your answers here:"}\n${link}`, ...asked].filter(Boolean).join("\n\n");
  return { text, decisions, questions };
}

export function markSent(p: Project, message: PlannedMessage, { newId, now }: Stamp): Project {
  const id = newId();
  return {
    ...p,
    messages: [
      ...p.messages,
      { id, kind: "sent", text: message.text, at: now, sent: { decisions: message.decisions.map((d) => d.topic), questions: message.questions.map(({ topic, question, answer, options, covers }) => ({ topic, question, answer, options, covers })) } },
    ],
    decisions: [...p.decisions.filter((d) => !message.decisions.some((m) => m.topic === d.topic)), ...message.decisions.map((d): Decision => ({ id: newId(), topic: d.topic, text: d.say.trim(), state: "told", messageId: id }))],
    plan: p.plan && { ...p.plan, draft: false },
  };
}

/** For a message that was copied but never sent. */
export function undoSent(p: Project): Project {
  const sent = waitingFor(p);
  if (!sent) return p;
  return { ...p, messages: p.messages.filter((m) => m !== sent), decisions: p.decisions.flatMap((d): Decision[] => {
      if (d.messageId !== sent.id) return [d];
      // A choice the freelancer had made before writing the message is still theirs.
      return p.plan?.items.some((i) => i.topic === d.topic && i.route === "decide") ? [] : [{ ...d, state: "own", messageId: "" }];
    }), plan: p.plan && { ...p.plan, draft: true } };
}

/** One reminder with one question. After that the client is left alone. */
export function noReply(p: Project): Project {
  if (!waitingFor(p)) return p;
  // Questions sent straight from the list have no plan. They simply become open again for the next message.
  if (!p.plan) return p;
  const lastReply = p.messages.findLastIndex(isClientMessage);
  const chased = p.messages.slice(lastReply + 1).filter((m) => m.kind === "sent").length > 1;
  const canChase = !chased && planMessage({ ...p, plan: { ...p.plan, stage: "nudge" } }).questions.length > 0;
  return { ...p, plan: { ...p.plan, stage: canChase ? "nudge" : "stalled", draft: canChase } };
}

/** What can start without another reply, and what must wait for one. */
export function safeStart(p: Project) {
  const labels = new Map(p.facts.map((f) => [f.topic, f]));
  return {
    ready: [...p.facts.filter((f) => f.status === "confirmed" && isRequirement(f)).map((f) => f.text), ...p.decisions.filter((d) => d.state !== "objected").map((d) => d.text)],
    wait: itemsFor(p, "ask").map((i) => ({ topic: i.topic, text: labels.get(i.topic)?.text ?? i.question, why: labels.get(i.topic)?.why || i.reason })),
  };
}

/** Records an "ok", "no" or stray number that does not settle anything. Nothing becomes confirmed here. */
export function applyVague(p: Project, text: string, bare: Bare, { newId, now }: Stamp): Project {
  const asked = lastSent(p)?.sent?.questions.filter((q) => !p.facts.some((f) => f.topic === q.topic && f.status === "confirmed")) ?? [];
  const told = p.decisions.some((d) => d.state === "told");
  const still = asked.length ? ` Still open: ${asked.map((q) => q.question).join(" ")}` : "";
  const note = !lastSent(p)
    ? "This reply does not say what it answers. Record it under the question the client was answering."
    : bare === "no"
      ? `The client said no, but not to what. Ask which part they mean before you start.${still}`
      : bare === "ok"
        ? `${told ? "The client raised no objection to your plan. That is not the same as confirming it." : asked.length ? "This does not answer what you asked." : "Nothing was waiting for an answer, so this changes nothing."}${still}`
        : `The client wrote ${bare}, but it is not clear which question that answers.${still}`;
  const decisions = p.decisions.map((d) => (d.state === "told" && typeof bare !== "number" ? { ...d, state: bare === "no" ? ("objected" as const) : ("no_objection" as const) } : d));
  const after: Project = {
    ...p,
    messages: [...p.messages, { id: newId(), kind: "reply", text, at: now }, { id: newId(), kind: "assistant", text: note, at: now }],
    decisions,
    plan: p.plan && { ...p.plan, stage: bare === "no" ? "which" : "nudge", draft: true },
  };
  if (!after.plan) return { ...after, next: p.next };
  if (bare === "no" || planMessage(after).text) return { ...after, next: { action: "ask_client", reason: bare === "no" ? "The client objected without saying to what." : "The client's reply left a question open." } };
  return { ...after, plan: null, next: { action: "write_brief", reason: "The client raised no objection and nothing you asked is still open." } };
}

/** The client has not decided yet. The point stays open, and nobody asks about it again until they raise it. */
export function leaveForLater(p: Project, topic: string, context: string, text: string, { newId, now }: Stamp): Project {
  const next = withAgent(p, { later: [...p.agent.later.filter((x) => x.topic !== topic), { topic, quote: text, at: now }] });
  // The brief lists what is still open, so a question without a point of its own gets one.
  const open: Fact[] = p.facts.some((f) => f.topic === topic) ? [] : [{ id: newId(), topic, text: context, status: "missing", addedAfterOriginal: true, category: "scope", importance: "important", why: "The client will decide this later.", nature: "requirement" }];
  return { ...next, facts: [...p.facts, ...open], messages: [...p.messages, { id: newId(), kind: "answer", text, context, at: now }], questions: p.questions.map((q) => (q.topic === topic && q.status === "open" ? { ...q, status: "skipped" } : q)), plan: null };
}

/** Moves an item to another route. The freelancer cannot take over what only the client can settle. */
export const setRoute = (p: Project, topic: string, route: Route): Project =>
  !p.plan || (route === "decide" && isClientOnly(p, topic)) ? p : { ...p, plan: { ...p.plan, items: p.plan.items.map((i) => (i.topic === topic ? { ...i, route } : i)) } };

/** The freelancer settles a point. What only the client can settle is refused. The next message tells the client. */
export const decideAlone = (p: Project, topic: string, text: string, { newId }: Stamp): Project =>
  isClientOnly(p, topic) || !text.trim()
    ? p
    : { ...p, decisions: [...p.decisions.filter((d) => d.topic !== topic), { id: newId(), topic, text: text.trim().slice(0, 240), state: "own", messageId: "" }] };
