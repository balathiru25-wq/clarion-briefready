// Who may settle an open topic. Plain code only: the AI proposes, these rules decide.
import { topicKey } from "@/lib/agent/check";
import { alreadyAnswered, byPriority, questionLimit, sameQuestion } from "@/lib/agent/priority";
import { makesCommitment, TECHNICAL } from "@/lib/agent/authority";
import { openTopics, WEB_ADDRESS } from "@/lib/preview/check";
import { putOff, type Category, type PlanItem, type Project } from "@/lib/state/project";
import { alike } from "@/lib/validation/values";
import { MAX_DECISIONS, type PlanOutput } from "./contract";

const CLIENT_ONLY = new Set<Category>(["goal", "audience", "content", "budget", "timeline"]);

/** Topics the freelancer may never settle alone, whatever the AI or the freelancer picks. */
export const isClientOnly = (p: Project, topic: string) =>
  p.facts.some((f) => f.topic === topic && CLIENT_ONLY.has(f.category)) ||
  p.mismatches.some((m) => m.topic === topic && m.kind === "client_conflict" && m.status === "open");

/** After this many tries another question only annoys the client. */
export const MAX_ASKS = 2;
export const timesAsked = (p: Project, topic: string) => p.messages.reduce((n, m) => n + (m.sent?.questions.some((q) => q.topic === topic || q.covers.includes(topic)) ? 1 : 0), 0);

export type CheckedPlan = Pick<PlanOutput, "opening" | "showLine" | "nudge" | "whichPart"> & { items: PlanItem[] };

export function checkPlan(project: Project, raw: PlanOutput, max = { decisions: MAX_DECISIONS, questions: questionLimit(project) }): { output: CheckedPlan; problems: string[] } {
  const problems: string[] = [];
  const open = new Map(openTopics(project).map((f) => [f.topic, f]));
  const closed = new Set([
    ...project.facts.filter((f) => !open.has(f.topic)).map((f) => f.topic),
    ...project.decisions.filter((d) => d.state !== "objected").map((d) => d.topic),
    ...putOff(project),
  ]);
  const known = (topic: string) => project.questions.find((q) => q.status === "open" && q.topic === topic);
  const seen = new Set<string>();

  const decisions = raw.decisions.flatMap((d): PlanItem[] => {
    const topic = topicKey(d.topic);
    const problem = !topic || !d.say || seen.has(topic)
      ? "is empty or repeated"
      : closed.has(topic) || project.decisions.some((made) => alike(made.text, d.say))
        ? "is already settled"
        : CLIENT_ONLY.has(d.category) || isClientOnly(project, topic)
          ? "is something only the client can settle"
          : d.undo === "costly" || open.get(topic)?.importance === "blocker"
            ? "would be costly to change later, so the client must be asked"
            : WEB_ADDRESS.test(d.say)
              ? "contains a web address"
              : makesCommitment(d.say)
                ? "promises a price, a date or a contract term"
                : project.mismatches.some((m) => m.status === "open" && (m.topic === topic || (m.freelancerQuote && alike(m.freelancerQuote, d.say))))
                  ? "rests on an assumption the client never confirmed"
                  : d.category === "feature" && !open.get(topic)?.quote
                    ? "adds a feature the client did not ask for"
                    : null;
    if (problem) {
      problems.push(`decision "${topic}" ${problem}.`);
      return [];
    }
    seen.add(topic);
    return [{ topic, label: d.label || topic, route: "decide", say: d.say, question: known(topic)?.question ?? "", answer: "open", options: [], covers: [], reason: d.reason }];
  });
  // Without this the message is only questions, which hands the freelancer's job back to the client.
  if (decisions.length === 0 && project.decisions.length === 0) problems.push('"decisions" has no usable choice. Make at least one professional choice that is easy to change and is not about budget, dates, audience, goal or who supplies material.');
  // Any beyond the limit stay in the plan and wait for a later message.
  const count = { ask: 0, show: 0, leave: 0 };
  const limit = { ask: max.questions, show: 2, leave: Infinity };

  const items = decisions.slice(0, max.decisions);
  for (const d of decisions.slice(max.decisions)) seen.delete(d.topic);
  // With more questions than fit, the ones a wrong guess would hurt most go in.
  if (raw.items.filter((i) => i.route === "ask").length > max.questions) raw = { ...raw, items: byPriority(project, raw.items, (i) => topicKey(i.topic)) };
  // One question can settle several topics, so those are not asked again on their own.
  const coveredBy = new Map<string, string>();
  for (const i of raw.items) {
    const main = topicKey(i.topic);
    if (i.route !== "ask" || !open.has(main) || coveredBy.has(main)) continue;
    for (const t of i.covers.map(topicKey)) if (t !== main && open.has(t) && !seen.has(t) && ![...coveredBy.values()].includes(t)) coveredBy.set(t, main);
  }
  // Two wordings of one question are sent once.
  const asks = raw.items.filter((i) => i.route === "ask" && open.has(topicKey(i.topic)) && !seen.has(topicKey(i.topic)) && !coveredBy.has(topicKey(i.topic)));
  asks.forEach((i, n) => {
    const first = asks.slice(0, n).find((x) => !coveredBy.has(topicKey(x.topic)) && topicKey(x.topic) !== topicKey(i.topic) && sameQuestion(x.question, i.question));
    if (first && ![...coveredBy.values()].includes(topicKey(i.topic))) coveredBy.set(topicKey(i.topic), topicKey(first.topic));
  });
  const asked = new Set<string>();
  for (const i of raw.items) {
    const topic = topicKey(i.topic);
    if (seen.has(topic)) continue; // settled by a decision above, or listed twice
    if (!open.has(topic)) {
      problems.push(`item "${topic}" is not an open topic.`);
      continue;
    }
    seen.add(topic);
    let { route, reason } = i;
    const unsafe = [i.question, ...i.options].some((t) => WEB_ADDRESS.test(t));
    if (unsafe) problems.push(`item "${topic}" contains a web address.`);
    const technical = route === "ask" && TECHNICAL.test(i.question);
    if (technical) {
      problems.push(`item "${topic}" asks the client something technical. Ask how their business works instead, or leave it.`);
      route = "leave";
      reason = "Too technical to ask the client. Find it out yourself, or decide it.";
    }
    const question = (unsafe || technical ? "" : i.question) || known(topic)?.question || "";
    if (route === "ask" && !question) {
      problems.push(`item "${topic}" needs a "question", written to the client.`);
      route = "leave";
    }
    if (coveredBy.has(topic)) {
      route = "leave";
      reason = "One question in this message should settle this too.";
    } else if (route === "ask" && alreadyAnswered(project, question)) {
      route = "leave";
      reason = "The client has already answered this question.";
    } else if (route === "ask" && timesAsked(project, topic) >= MAX_ASKS) {
      route = "leave";
      reason = "You have already asked twice. Decide it yourself, defer it, or raise it in a call.";
    }
    if (count[route] >= limit[route]) {
      reason = "Kept for a later message, so this one stays short.";
      route = "leave";
    }
    count[route]++;
    if (route === "ask") asked.add(topic);
    const options = unsafe || i.answer !== "choice" ? [] : [...new Set(i.options.filter(Boolean))].slice(0, 3);
    const real = options.length > 1;
    items.push({ topic, label: open.get(topic)!.text, route, say: "", question, answer: i.answer === "choice" && !real ? "open" : i.answer, options: real ? options : [], covers: [], reason });
  }
  // Nothing open may disappear just because the AI left it out.
  for (const topic of open.keys()) {
    if (!seen.has(topic)) items.push({ topic, label: open.get(topic)!.text, route: "leave", say: "", question: known(topic)?.question ?? "", answer: "open", options: [], covers: [], reason: "" });
  }
  for (const i of items) if (asked.has(i.topic)) i.covers = [...coveredBy].filter(([, main]) => main === i.topic).map(([t]) => t);
  // A message with nothing in it helps nobody, so the most serious point that can still be asked goes in.
  if (decisions.length + count.ask + count.show === 0) {
    const rank = { blocker: 0, important: 1, nice: 2 };
    const best = items
      .filter((i) => i.route === "leave" && i.question && open.get(i.topic)!.importance !== "nice" && timesAsked(project, i.topic) < MAX_ASKS)
      .toSorted((a, b) => rank[open.get(a.topic)!.importance] - rank[open.get(b.topic)!.importance])[0];
    if (best) best.route = "ask";
  }
  const line = (key: "opening" | "showLine" | "nudge" | "whichPart") => {
    if (raw[key] && !WEB_ADDRESS.test(raw[key]) && !makesCommitment(raw[key])) return raw[key];
    problems.push(`"${key}" is empty, contains a web address, or promises a price or a date.`);
    return "";
  };
  return { output: { opening: line("opening"), showLine: line("showLine"), nudge: line("nudge"), whichPart: line("whichPart"), items }, problems };
}
