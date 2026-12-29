// Turns a project into text the freelancer can send. Nothing here is generated: it only prints project state.
import { canAskClient, clientApproval } from "@/lib/agent/clientApproval";
import { briefKey } from "@/lib/agent/interaction";
import { linesToCheck } from "@/lib/agent/lines";
import { readiness } from "@/lib/agent/readiness";
import { CATEGORIES, CATEGORY_LABELS, clientMessages, fromNotes, isRequirement, pendingProposals, type BriefItem, type Decision, type Fact, type Mismatch, type Project, type Question } from "@/lib/state/project";

const RANK = { blocker: 0, important: 1, nice: 2 };
export const byImportance = <T extends { importance: keyof typeof RANK }>(items: T[]) =>
  items.toSorted((a, b) => RANK[a.importance] - RANK[b.importance]);

/** Requirements only. What the client does not want, and how they work today, are listed apart. */
export const factsWith = (p: Project, ...statuses: Fact["status"][]) => p.facts.filter((f) => isRequirement(f) && statuses.includes(f.status));
export const exclusions = (p: Project) => p.facts.filter((f) => f.nature === "exclusion" && f.status === "confirmed");
export const background = (p: Project) => p.facts.filter((f) => f.nature === "practice" || f.nature === "reference");
export const practices = (p: Project) => p.facts.filter((f) => f.nature === "practice");
const decidedTopics = (p: Project) => new Set(p.decisions.filter((d) => d.state !== "objected").map((d) => d.topic));
export const openQuestions = (p: Project): Question[] => {
  const closed = new Set([...decidedTopics(p), ...pendingProposals(p).map((x) => x.fact.topic)]); // answered, and waiting for approval
  return p.questions.filter((q) => q.status === "open" && !closed.has(q.topic));
};
/** The few questions worth asking first, the costliest wrong guess on top. */
export const firstQuestions = (p: Project) => byImportance(openQuestions(p)).slice(0, Math.min(3, p.agent.questionBudget));
/** Still "To be confirmed": not settled by the client and not decided by the freelancer. */
export const openFacts = (p: Project): Fact[] => {
  const decided = decidedTopics(p);
  const unsettled = p.facts.filter((f) => f.nature === "exclusion" && f.status === "unclear");
  return [...factsWith(p, "unclear", "missing"), ...unsettled].filter((f) => !decided.has(f.topic));
};
export const DECISION_STATE: Record<Decision["state"], string> = {
  own: "Your decision, the client has not been told",
  told: "Client told, no reply yet",
  no_objection: "Client told, no objection. Not confirmed",
  objected: "Client objected",
};
/** The same, in a document the client may read. */
export const DECISION_IN_BRIEF: Record<Decision["state"], string> = {
  own: "Decided by the freelancer. Not confirmed by the client",
  told: "Decided by the freelancer. The client has been told and has not replied",
  no_objection: "Decided by the freelancer. The client was told and did not object",
  objected: "The client objected, so this is not settled",
};
/** The question a short answer such as "yes" or "2" belongs to. */
export const askedWith = (p: Project, f: Fact) => p.messages.find((m) => m.id === f.messageId)?.context;
export const openMismatches = (p: Project): Mismatch[] => p.mismatches.filter((m) => m.status === "open");
/** The freelancer's own beliefs that the client has not confirmed. One the client contradicts is a mistake, not an assumption, unless the freelancer chose to keep it. */
export const assumptions = (p: Project) =>
  p.mismatches.filter((m) => m.freelancerQuote && !decidedTopics(p).has(m.topic) && (m.status === "dismissed" || (m.status === "open" && m.kind !== "contradiction")));
export const groupByCategory = (facts: Fact[]) =>
  CATEGORIES.map((c) => ({ label: CATEGORY_LABELS[c], facts: facts.filter((f) => f.category === c) })).filter((g) => g.facts.length > 0);

/** A message to the client. It never mentions the freelancer's private reading. */
export function questionsMessage(p: Project): string {
  const asked = firstQuestions(p);
  // Options are numbered only when there is one question, so a reply of "2" has one meaning.
  if (asked.length === 1 && asked[0].options.length > 1) return `Before I start, could you help me with one question?\n\n${asked[0].question}\n${asked[0].options.map((o, i) => `${i + 1}) ${o.label}`).join("\n")}\n\nNot sure is fine too.`;
  const list = asked.map((q, i) => {
    const options = q.options.map((o) => `   - ${o.label}`).join("\n");
    return `${i + 1}. ${q.question}${options ? `\n${options}` : ""}`;
  });
  return `Before I start, could you help me with ${list.length === 1 ? "one question" : "a few questions"}?\n\n${list.join("\n\n")}\n\nA short reply is enough, and “not sure” is fine too.`;
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
/** Line breaks inside a value would break the list it stands in. */
const line = (s = "") => s.replace(/\s+/g, " ").trim();

/** Says who approved this exact brief. The freelancer's approval is never written as the client's. */
export const approvalLine = (p: Project) => {
  const client = clientApproval(p);
  const { readiness } = p.agent;
  if (!readiness || !canAskClient(p)) return "";
  const open = openFacts(p).length;
  return `Approved by the freelancer on ${day(readiness.at)}${open ? `, with ${open} ${open === 1 ? "point" : "points"} still to be confirmed` : ""}. ${client?.current ? `Approved by the client on ${day(client.at)}: "${line(client.quote)}".` : "The client's approval is not recorded here."} Brief ${briefKey(p)}.`;
};

export interface BriefStatus {
  kind: "draft" | "outdated" | "approved";
  title: string;
  text: string;
}
/** What this brief may be relied on for. Shown on the page and in every copy, download and print. */
export function briefStatus(p: Project): BriefStatus {
  const waiting = pendingProposals(p).length;
  const approved = canAskClient(p);
  const outdated = (text: string): BriefStatus => ({ kind: "outdated", title: "Outdated draft, not a current agreement", text });
  if (p.revision > 0 && (p.pending || waiting)) return outdated("There are newer answers or changes that are not in this brief yet.");
  if (readiness(p).outdated) return outdated("This brief was changed after it was approved, so that approval no longer covers it.");
  if (p.brief && p.brief.revision < p.revision && !approved) return outdated("The project changed after this brief was written.");
  if (approved) return { kind: "approved", title: "Approved brief", text: approvalLine(p) };
  const open = openFacts(p).length;
  const check = linesToCheck(p);
  return {
    kind: "draft",
    title: "Draft, not approved",
    text: [
      open ? `${open} ${open === 1 ? "point is" : "points are"} still to be confirmed.` : "",
      check ? `${check} ${check === 1 ? "line" : "lines"} written by the freelancer may no longer fit the confirmed points.` : "",
      p.agent.clientApproval ? "The client approved an earlier version." : "",
    ].filter(Boolean).join(" "),
  };
}

/** The points a deliverable or a check comes from. */
export const sourceOf = (p: Project, i: BriefItem) =>
  i.origin === "freelancer"
    ? "Written by the freelancer"
    : `From: ${[...new Set(p.facts.filter((f) => i.topics.includes(f.topic)).map((f) => CATEGORY_LABELS[f.category]))].join(", ") || "a point that has since changed"}`;
/** The client's words putting a decision off, if they did. */
export const leftForLater = (p: Project, f: Fact) => p.agent.later.find((x) => x.topic === f.topic)?.quote;

/** What the client wrote, apart from what the freelancer noted down after talking to them. */
export const bySource = (p: Project, facts: Fact[]) => ({ written: facts.filter((f) => !fromNotes(p, f)), noted: facts.filter((f) => fromNotes(p, f)) });

/** The brief as text. It may be sent to the client, so the freelancer's private reading, the words of their notes and the AI's ideas stay out. */
export function briefMarkdown(p: Project): string {
  const confirmed = bySource(p, factsWith(p, "confirmed"));
  const status = briefStatus(p);
  const proof = (f: Fact) => (fromNotes(p, f) ? " (noted by the freelancer)" : f.quote ? ` (client: "${line(f.quote)}")` : "");
  const details = p.details.filter((d) => d.value);
  const section = (title: string, lines: string[]) => (lines.length ? `## ${title}\n\n${lines.join("\n")}\n` : "");
  const checklist = (items: BriefItem[] = []) => items.filter((i) => i.text.trim()).map((i) => `- [${i.done ? "x" : " "}] ${line(i.text)} (${sourceOf(p, i).replace(/^./, (c) => c.toLowerCase())})`);
  return [
    `# ${p.title}\n`,
    `> **${status.title}.**${status.text ? ` ${status.text}` : ""}\n`,
    p.brief?.overview.trim() ? `## Overview\n\n${p.brief.overview.trim()}\n` : "",
    p.revision === 0 ? section("The client's request, not analysed yet", clientMessages(p).filter((m) => !m.notes).map((m) => `> ${m.text.replace(/\n/g, "\n> ")}`)) : "",
    section("At a glance", [...(p.kind ? [`- **Kind of project:** ${p.kind}`] : []), ...details.map((d) => `- **${line(d.label)}:** ${line(d.value)}${d.by === "you" ? " (entered by the freelancer)" : ""}`)]),
    section(
      "Confirmed by the client",
      groupByCategory(confirmed.written).flatMap((g) => g.facts.map((f) => `- **${g.label}:** ${line(f.text)} (${askedWith(p, f) ? `asked: "${line(askedWith(p, f))}", ` : ""}client: "${line(f.quote)}")`)),
    ),
    section("From the freelancer's notes, not in the client's own words", groupByCategory(confirmed.noted).flatMap((g) => g.facts.map((f) => `- **${g.label}:** ${line(f.text)}`))),
    section("Not included, at the client's request", exclusions(p).map((f) => `- ${line(f.text)}${proof(f)}`)),
    section("How the client works today", practices(p).map((f) => `- ${line(f.text)}${proof(f)}`)),
    section("Deliverables", checklist(p.brief?.deliverables)),
    section("Acceptance checks", checklist(p.brief?.acceptance)),
    section(
      "To be confirmed",
      openFacts(p).toSorted((a, b) => Number(b.status === "unclear") - Number(a.status === "unclear")).map((f) => `- **${f.status === "unclear" ? "Unclear wording" : "Missing decision"}:** ${line(f.text)}${leftForLater(p, f) ? ` (the client will decide later: "${line(leftForLater(p, f))}")` : proof(f)}`),
    ),
    section("Questions for the client", firstQuestions(p).map((q, i) => `${i + 1}. ${line(q.question)}`)),
    section("Freelancer's decisions, not confirmed by the client", p.decisions.map((d) => `- ${line(d.text)} (${DECISION_IN_BRIEF[d.state]})`)),
    "Prepared with Brief Ready by Team Clarion\n",
  ]
    .filter(Boolean)
    .join("\n");
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return copyByHand(text);
  }
}

/** The older way to copy, for browsers and pages where the newer one is blocked. */
function copyByHand(text: string): boolean {
  if (typeof document === "undefined") return false;
  const focused = document.activeElement as HTMLElement | null;
  const box = document.createElement("textarea");
  box.value = text;
  box.readOnly = true;
  box.style.cssText = "position:fixed;top:0;left:0;opacity:0";
  // Inside an open dialog, because nothing outside it can be selected.
  (focused?.closest("dialog") ?? document.body).append(box);
  try {
    box.select();
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    box.remove();
    focused?.focus();
  }
}

export function downloadMarkdown(p: Project) {
  const url = URL.createObjectURL(new Blob([briefMarkdown(p)], { type: "text/markdown;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${p.title.replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-|-$/g, "").toLowerCase() || "project"}-brief.md`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000); // some browsers read the file after the click
}
