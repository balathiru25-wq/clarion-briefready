// Reads the review page's reply without AI, when every answer was tapped from a choice this project offered.
// Anything typed, edited or from an older link returns null and is read by the AI instead. The result still waits for approval.
import type { TurnOutput } from "@/lib/agent/contract";
import { topicKey } from "@/lib/agent/check";
import { reviewRef } from "@/lib/agent/interaction";
import { clashes } from "@/lib/validation/money";
import { isNegative } from "@/lib/validation/meaning";
import { keyWords } from "@/lib/validation/claims";
import type { Project } from "@/lib/state/project";
import { answersOlderPreview, isPreviewReply, plain, replyLines, replyRef, spelledOut } from "./reply";

const label = (topic: string) => topic.replace(/-/g, " ").replace(/^\p{Ll}/u, (c) => c.toUpperCase());
const YES_NO = /^(?:yes|no)\b/i;
const refuses = (question: string, answer: string) => /^no$/i.test(answer) && !isNegative(question);

/** "No online payments" in place of "Customers pay online" turns the thing itself down. */
const turnsDown = (bad: string, option: string) => /^no\s+\S/i.test(option) && !isNegative(bad) && keyWords(option).some((w) => keyWords(bad).includes(w));

/** The reply belongs to a link made for another project. */
export const isForeign = (p: Project, text: string) => {
  const ref = replyRef(text);
  return Boolean(ref && ref.project !== reviewRef(p, false).slice(0, 4));
};
/** The reply answers a preview that has been replaced since. */
export const isOldReply = (p: Project, text: string) => {
  const ref = replyRef(text);
  const now = reviewRef(p, true).slice(-4);
  return Boolean(ref && ref.preview !== "ASKS" && ref.preview !== now) || answersOlderPreview(text, p.preview?.flaws ?? []);
};

export function readAnswers(p: Project, text: string): TurnOutput | null {
  if (!isPreviewReply(text) || p.revision === 0 || isForeign(p, text) || isOldReply(p, text)) return null;
  // The newest wording of a question comes first.
  const asked = [
    ...p.messages.toReversed().flatMap((m) => m.sent?.questions ?? []).map((q) => ({ topic: q.topic, question: q.question, options: q.options })),
    ...p.questions.map((q) => ({ topic: q.topic, question: q.question, options: q.options.map((o) => o.label) })),
    ...(p.plan?.items ?? []).filter((i) => i.question).map((i) => ({ topic: i.topic, question: i.question, options: i.options })),
  ];
  const found: TurnOutput["found"] = [];
  const undecided: TurnOutput["undecided"] = [];
  const add = (topic: string, claim: string, quote: string, nature: "requirement" | "exclusion" = "requirement") => {
    const old = p.facts.find((f) => f.topic === topic);
    found.push({ topic, category: old?.category ?? "scope", text: claim, status: "confirmed", quote, why: "", nature, relation: nature === "exclusion" && !old ? "adds" : old?.status === "confirmed" ? "corrects" : "answers", sameWords: [], impact: "" });
  };
  const later = (topic: string, about: string) => {
    if (!p.facts.some((f) => f.topic === topic && f.status === "confirmed")) undecided.push({ topic, text: about, quote: "Not sure yet" });
  };

  for (const line of replyLines(text)) {
    if (/^(?:Not answered:|Ref: [0-9A-Z]{4}-[0-9A-Z]{4}$)/.test(line)) continue;
    const body = line.match(/^\d+\.\s+(.+)$/)?.[1];
    if (!body) return null;
    const answer = body.match(/^(.+) Answer: (.+)$/);
    const unsure = body.match(/^(.+?)\.? Not sure yet\.$/);
    if (answer) {
      const same = asked.filter((x) => plain(x.question) === plain(answer[1]));
      const q = same.find((x) => x.options.some((o) => plain(o) === plain(answer[2])));
      if (!q || clashes(p, `${label(q.topic)} ${answer[2]}`)) return null;
      if (YES_NO.test(answer[2])) add(q.topic, `${answer[1]} ${answer[2]}`, `${answer[1]} Answer: ${answer[2]}`, refuses(q.question, answer[2]) ? "exclusion" : "requirement");
      else add(q.topic, `${label(q.topic)}: ${answer[2]}`, answer[2]);
      continue;
    }
    if (unsure) {
      const q = asked.find((x) => plain(x.question) === plain(unsure[1]));
      const flaw = p.preview?.flaws.find((f) => plain(f.label) === plain(unsure[1]));
      if (!q && !flaw) return null;
      later((q ?? flaw)!.topic, unsure[1]);
      continue;
    }
    const fine = body.match(/^(.+?)\. I[’']m happy with: (.+)$/);
    const not = body.match(/^(.+?)\. Not that: "(.+)"\. (?:I want: (.+)|I(?: don[’']t know what I want instead|[’']m not sure what I[’']d prefer)\.)$/);
    const flaw = p.preview?.flaws.find((f) => plain(f.label) === plain((fine ?? not)?.[1] ?? "") && plain(f.bad) === plain((fine ?? not)?.[2] ?? ""));
    if (!flaw) return null;
    if (fine || not?.[3]) {
      const choice = fine ? fine[2] : not![3];
      const option = fine ? choice : flaw.options.find((o) => plain(spelledOut(flaw.ask, o)) === plain(choice));
      if (!option || clashes(p, `${flaw.label} ${choice}`)) return null;
      if (!fine && turnsDown(flaw.bad, option)) add(flaw.topic, option, option, "exclusion");
      else if (!fine && YES_NO.test(option)) add(flaw.topic, choice, choice, refuses(flaw.ask, option) ? "exclusion" : "requirement");
      else add(flaw.topic, `${flaw.label}: ${choice}`, choice);
    } else {
      // Turning one version down does not say what they want, so the open point stays open.
      add(topicKey(`${flaw.topic} not this`), not![2], `Not that: "${not![2]}"`, "exclusion");
    }
  }
  if (found.length + undecided.length === 0) return null;
  // One point answered twice in the same reply needs a reader.
  if (new Set([...found, ...undecided].map((x) => x.topic)).size < found.length + undecided.length) return null;

  const settled = new Set(found.map((f) => f.topic));
  const openQs = p.questions.filter((q) => q.status === "open");
  const left = openQs.some((q) => !settled.has(q.topic) && !undecided.some((u) => u.topic === q.topic));
  const n = found.length + undecided.length;
  return {
    title: "", kind: "", details: [],
    reply: `Read ${n} tapped ${n === 1 ? "answer" : "answers"} from the review page. Nothing you saved changes until you approve it.`,
    found, undecided,
    gaps: [
      ...p.facts.filter((f) => f.status === "missing").map(({ topic, category, text: t, importance, why }) => ({ topic, category, text: t, importance, why })),
      ...undecided.filter((u) => !p.facts.some((f) => f.topic === u.topic)).map((u) => ({ topic: u.topic, category: "scope" as const, text: u.text, importance: "important" as const, why: "The client will decide this later." })),
    ],
    mismatches: p.mismatches.filter((m) => m.status === "open").map(({ kind, topic, freelancerQuote, clientQuote, otherClientQuote, explanation, consequence, severity }) => ({ kind, topic, freelancerQuote, clientQuote, otherClientQuote, explanation, consequence, severity })),
    matches: p.agent.matches,
    questions: openQs.map(({ topic, question, why, risk, importance, options }) => ({ topic, question, why, risk, importance, options })),
    suggestions: p.suggestions.filter((s) => s.status === "open").map(({ topic, text: t, reason }) => ({ topic, text: t, reason })),
    next: left ? { action: "ask_client", reason: "Some decisions still need the client's answer." } : { action: "write_brief", reason: "The client answered what you asked." },
  };
}
