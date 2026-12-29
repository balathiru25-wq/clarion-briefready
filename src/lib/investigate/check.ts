// Rules an investigation must pass, and how it is added to a project. Plain code only, no AI.
import { evidenceMessages, support, topicKey } from "@/lib/agent/check";
import { log, plural, track, type Stamp } from "@/lib/agent/activity";
import { makesCommitment, TECHNICAL } from "@/lib/agent/authority";
import { addProposals, wasRejected } from "@/lib/agent/propose";
import { isClientOnly } from "@/lib/plan/check";
import { openTopics } from "@/lib/preview/check";
import type { Alternatives, Triage } from "@/lib/state/agent";
import { isRequirement, pendingProposals, withAgent, type Fact, type Project, type Proposal } from "@/lib/state/project";
import { findSource } from "@/lib/validation/evidence";
import { unsupported } from "@/lib/validation/claims";
import { correctedBy, doubtAbout } from "@/lib/validation/meaning";
import type { InvestigateOutput } from "./contract";

export type Investigation = Pick<InvestigateOutput, "resolved" | "doubts" | "inferences"> & { triage: Triage[]; alternatives: Alternatives[] };

/** Confirmed things to build, whose words might still allow two different products. */
export const confirmedFeatures = (p: Project) => {
  const known = new Set(p.agent.proposals.filter((x) => x.status === "pending" || (x.kind === "doubt" && x.status === "rejected")).map((x) => x.fact.topic));
  return p.facts.filter((f) => f.status === "confirmed" && isRequirement(f) && (f.category === "feature" || f.category === "scope" || f.category === "technical" || f.category === "operations") && !known.has(f.topic));
};

const examineKey = (f: Pick<Fact, "topic" | "status" | "quote">) => [f.topic, f.status, f.quote ?? ""].join("|");
/** Only what is new or has changed since the last look. When nothing has, the freelancer asked for another look at everything. */
export function toExamine(p: Project) {
  const known = new Set(p.agent.examined);
  const [open, features] = [openTopics(p), confirmedFeatures(p)];
  const isNew = (f: Fact) => !known.has(examineKey(f));
  const repeated = ![...open, ...features].some(isNew);
  return repeated ? { open, features, repeated } : { open: open.filter(isNew), features: features.filter(isNew), repeated };
}

export const canInvestigate = (p: Project) => openTopics(p).length + confirmedFeatures(p).length > 0;

export function checkInvestigation(p: Project, raw: InvestigateOutput): { output: Investigation; problems: string[] } {
  const problems: string[] = [];
  const messages = evidenceMessages(p);
  const open = new Map(openTopics(p).map((f) => [f.topic, f]));
  const keyed = <T extends { topic: string }>(items: T[]) => {
    const seen = new Set<string>();
    return items.map((i) => ({ ...i, topic: topicKey(i.topic) })).filter((i) => !seen.has(i.topic) && Boolean(seen.add(i.topic)));
  };

  const resolved = keyed(raw.resolved).filter((r) => {
    if (!open.has(r.topic) || !r.text) return false;
    const source = findSource(messages, r.quote);
    if (!source) {
      problems.push(`resolved "${r.topic}": the quote is not in any client message.`);
      return false;
    }
    // Quoting the very words that made it unclear settles nothing.
    return r.quote !== open.get(r.topic)!.quote && !doubtAbout(source.text, r.quote, r.text) && !correctedBy(source.text, r.quote, r.text) && !wasRejected(p, r, source.id);
  }).map((r) => (unsupported(r.text, support(findSource(messages, r.quote)!, r.quote)).length ? { ...r, text: r.quote } : r));
  const settled = new Set(resolved.map((r) => r.topic));

  const triage = keyed(raw.triage).filter((t) => open.has(t.topic)).map((t): Triage => {
    const important = open.get(t.topic)!.importance === "blocker";
    let { handler, risk } = t;
    if (handler === "evidence" && !settled.has(t.topic)) handler = "client";
    if (settled.has(t.topic)) handler = "evidence";
    if (handler === "client" && TECHNICAL.test(open.get(t.topic)!.text)) handler = "freelancer"; // the client should not have to know this
    if (handler === "freelancer" && isClientOnly(p, t.topic)) handler = "client";
    if (risk === "judgement" && isClientOnly(p, t.topic)) risk = important ? "blocking" : "deferrable";
    return { ...t, handler, risk };
  });

  const confirmed = new Map(p.facts.filter((f) => f.status === "confirmed" && isRequirement(f)).map((f) => [f.topic, f]));
  const waiting = new Set(pendingProposals(p).map((x) => x.fact.topic));
  // A freelancer who said "keep it confirmed" is not asked again.
  const mayDoubt = (topic: string) => confirmed.has(topic) && !waiting.has(topic) && !p.agent.proposals.some((x) => x.kind === "doubt" && x.status === "rejected" && x.fact.topic === topic);

  const alternatives = keyed(raw.alternatives).flatMap((a): Alternatives[] => {
    const fact = open.get(a.topic) ?? (mayDoubt(a.topic) ? confirmed.get(a.topic) : undefined);
    if (!fact || settled.has(a.topic) || fact.importance === "nice") return [];
    const titles = new Set<string>();
    const options = a.options.filter((o) => o.title && o.works && !titles.has(o.title.toLowerCase()) && Boolean(titles.add(o.title.toLowerCase()))).slice(0, 3);
    if (options.length < 2 || !a.question || makesCommitment(a.question)) {
      problems.push(`alternatives "${a.topic}": give two or three different options and one plain question without prices or promises.`);
      return [];
    }
    // If every version is quick and simple, a wrong guess costs little.
    if (options.every((o) => o.effort === "low" && o.complexity === "low") || triage.some((t) => t.topic === a.topic && t.risk === "deferrable")) return [];
    return [{ topic: a.topic, decision: a.decision, question: a.question, quote: fact.quote ?? "", options }];
  }).slice(0, 3);

  for (const f of keyed(raw.features)) {
    if (f.meanings.length > 1 && confirmedFeatures(p).some((c) => c.topic === f.topic) && !raw.alternatives.some((a) => topicKey(a.topic) === f.topic)) {
      problems.push(`feature "${f.topic}" can mean ${f.meanings.join(" or ")}. Compare them in "alternatives", or list one meaning if the difference is small.`);
    }
  }
  // Words that allow two different products do not confirm either of them.
  const vague = alternatives.filter((a) => confirmed.has(a.topic)).map((a) => ({ topic: a.topic, reason: `These words fit ${a.options.length} different things to build. ${a.decision}` }));
  const doubts = keyed([...vague, ...raw.doubts]).filter((d) => mayDoubt(d.topic));
  const inferences = keyed(raw.inferences).filter((i) => i.text && findSource(messages, i.quote) && !confirmed.has(i.topic)).slice(0, 4);
  return { output: { resolved, doubts, triage, alternatives, inferences }, problems };
}

export function applyInvestigation(p: Project, output: Investigation, stamp: Stamp): Project {
  const messages = evidenceMessages(p);
  const fact = (topic: string) => p.facts.find((f) => f.topic === topic);
  const base = { id: "", at: stamp.now, status: "pending" as const, later: false, origin: "evidence" as const };
  const proposals: Proposal[] = [
    ...output.resolved.flatMap((r): Proposal[] => {
      const before = fact(r.topic);
      return before ? [{ ...base, id: stamp.newId(), kind: "answer", before, impact: "", fact: { ...before, text: r.text, quote: r.quote, status: "confirmed", source: "client_message", why: "", messageId: findSource(messages, r.quote)?.id } }] : [];
    }),
    ...output.doubts.flatMap((d): Proposal[] => {
      const before = fact(d.topic);
      return before ? [{ ...base, id: stamp.newId(), kind: "doubt", before, impact: "", fact: { ...before, status: "unclear", why: d.reason } }] : [];
    }),
  ];
  // What was found out about the other points still holds, as long as the client's words behind it are the same.
  const { open, features, repeated } = toExamine(p);
  const again = new Set(repeated ? p.facts.map((f) => f.topic) : [...open, ...features].map((f) => f.topic));
  const stillOpen = new Set(openTopics(p).map((f) => f.topic));
  const next = withAgent(p, {
    triage: [...output.triage, ...p.agent.triage.filter((t) => !again.has(t.topic) && stillOpen.has(t.topic) && !output.triage.some((x) => x.topic === t.topic))],
    alternatives: [...output.alternatives, ...p.agent.alternatives.filter((a) => !again.has(a.topic) && (fact(a.topic)?.quote ?? "") === a.quote && fact(a.topic) && !output.alternatives.some((x) => x.topic === a.topic))].slice(0, 5),
    inferences: [...output.inferences, ...p.agent.inferences.filter((i) => !again.has(i.topic) && fact(i.topic)?.status !== "confirmed" && !output.inferences.some((x) => x.topic === i.topic))].slice(0, 4),
    examined: [...openTopics(p), ...confirmedFeatures(p)].map(examineKey),
    investigated: p.revision,
  });
  const noted = log(next, "agent", `Investigated ${output.triage.length ? plural(output.triage.length, "open point") : "the confirmed features"}${output.alternatives.length ? ` and compared ways to build ${plural(output.alternatives.length, "of them", "of them")}` : ""}.`, stamp);
  return track(addProposals(noted, proposals, stamp));
}
