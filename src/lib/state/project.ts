// The working project model. Builds on the team's shared Requirement in ./schema without changing it.
//
// Three kinds of information are kept in separate lists and must never be merged:
//   facts        what the client said (every one carries the client's exact words) or has not said yet
//   mismatches   where the freelancer's reading goes further than, or against, the client's words
//   suggestions  ideas from the AI
// A change to a saved requirement waits in agent.proposals until the freelancer approves it.
import { z } from "zod";
import { Layout } from "@/lib/preview/layout";
import { Activity, Alternatives, DEFAULT_QUESTION_BUDGET, Inference, Match, Mode, Nature, Risk, Stage, Tracked, Triage } from "./agent";
import { Requirement } from "./schema";

export const MAX_MESSAGE_LENGTH = 8000;
export const MAX_MESSAGES = 60;

export const CATEGORIES = [
  "goal",
  "audience",
  "scope",
  "feature",
  "content",
  "design",
  "technical",
  "operations",
  "timeline",
  "budget",
] as const;
export const Category = z.enum(CATEGORIES);
export type Category = z.infer<typeof Category>;

export const CATEGORY_LABELS: Record<Category, string> = {
  goal: "Goal",
  audience: "Audience",
  scope: "Scope",
  feature: "Features",
  content: "Content",
  design: "Design",
  technical: "Technical",
  operations: "Operations",
  timeline: "Timeline",
  budget: "Budget",
};

export const Importance = z.enum(["blocker", "important", "nice"]);
export type Importance = z.infer<typeof Importance>;

/** Who settles an open topic. */
export const Route = z.enum(["decide", "show", "ask", "leave"]);
export type Route = z.infer<typeof Route>;
export const AnswerType = z.enum(["yes_no", "choice", "open"]);

const SentQuestion = z.object({ topic: z.string(), question: z.string(), answer: AnswerType, options: z.array(z.string()), covers: z.array(z.string()).default([]) });

export const Message = z.object({
  id: z.string(),
  // "answer" is a reply to one tracked question, so `context` keeps the question that was asked.
  // "sent" is the freelancer's own message to the client, so it is never evidence of what the client wants.
  kind: z.enum(["request", "reply", "answer", "assistant", "sent"]),
  text: z.string().max(MAX_MESSAGE_LENGTH),
  context: z.string().optional(),
  // A pasted chat with both sides. `text` then holds only the client's lines, so nobody else's words count as evidence.
  thread: z.string().max(MAX_MESSAGE_LENGTH).optional(),
  // Written down by the freelancer after a call or meeting. It counts as evidence, but never as the client's own words.
  notes: z.boolean().optional(),
  sent: z.object({ decisions: z.array(z.string()), questions: z.array(SentQuestion) }).optional(), // what a reply may be answering
  at: z.string(),
});
export type Message = z.infer<typeof Message>;

export const Fact = Requirement.extend({
  category: Category,
  importance: Importance.default("important"),
  why: z.string().default(""), // why it is unclear, or why the missing decision matters
  messageId: z.string().optional(), // the client message that holds the quote
  nature: Nature.default("requirement"),
  meaning: z.string().optional(), // how the AI reads words it could not match. It proves nothing, so the client's words stay the requirement
});
export type Fact = z.infer<typeof Fact>;

export const MismatchKind = z.enum([
  "contradiction", // the reading goes against the client's words
  "unsupported_assumption", // the client never said it
  "narrow_reading", // one of several fair readings of vague words
  "client_conflict", // the client said two things that cannot both hold
  "omission", // the client asked for it and the reading leaves it out
]);
export type MismatchKind = z.infer<typeof MismatchKind>;

export const Mismatch = z.object({
  id: z.string(),
  kind: MismatchKind,
  topic: z.string(),
  freelancerQuote: z.string(),
  clientQuote: z.string(),
  otherClientQuote: z.string(),
  explanation: z.string(),
  consequence: z.string().default(""),
  severity: Importance,
  status: z.enum(["open", "resolved", "dismissed"]).default("open"),
  choice: z.enum(["first", "second", "both"]).nullish(), // which of the client's two statements holds, as they told the freelancer
});
export type Mismatch = z.infer<typeof Mismatch>;

export const Question = z.object({
  id: z.string(),
  topic: z.string(),
  question: z.string(),
  why: z.string(),
  risk: z.string(),
  importance: Importance,
  options: z.array(z.object({ label: z.string(), consequence: z.string() })),
  status: z.enum(["open", "answered", "skipped"]).default("open"),
  answer: z.string().optional(),
});
export type Question = z.infer<typeof Question>;

export const Suggestion = z.object({
  id: z.string(),
  topic: z.string(),
  text: z.string(),
  reason: z.string(),
  status: z.enum(["open", "dismissed"]).default("open"),
});
export type Suggestion = z.infer<typeof Suggestion>;

/** A choice the freelancer made as the professional. It is never shown as confirmed by the client. */
export const Decision = z.object({
  id: z.string(),
  topic: z.string(),
  text: z.string(),
  state: z.enum([
    "own", // the client has not been told yet
    "told",
    "no_objection",
    "objected",
  ]),
  messageId: z.string(), // the message that told the client
});
export type Decision = z.infer<typeof Decision>;

export const PlanItem = SentQuestion.extend({ label: z.string(), route: Route, say: z.string(), reason: z.string() });
export type PlanItem = z.infer<typeof PlanItem>;

/** The next message to the client, before and after it is sent. */
export const Plan = z.object({
  opening: z.string(),
  showLine: z.string(),
  nudge: z.string(),
  whichPart: z.string(),
  items: z.array(PlanItem),
  stage: z.enum(["first", "nudge", "which", "stalled"]),
  draft: z.boolean(), // true until the freelancer sends it
  revision: z.number().int(),
  at: z.string(),
});
export type Plan = z.infer<typeof Plan>;

export const NextAction = z.object({
  action: z.enum(["ask_client", "collect_interpretation", "review_mismatches", "write_brief"]),
  reason: z.string(),
});
export type NextAction = z.infer<typeof NextAction>;

export const BriefItem = z.object({
  id: z.string(),
  text: z.string(),
  topics: z.array(z.string()),
  origin: z.enum(["evidence", "freelancer"]), // "freelancer" = written or edited by hand
  done: z.boolean().default(false),
  about: z.string().optional(), // a code for the points it rested on when the freelancer wrote it. See lib/agent/lines
});
export type BriefItem = z.infer<typeof BriefItem>;

export const Brief = z.object({
  overview: z.string(),
  overviewEdited: z.boolean().default(false),
  overviewAbout: z.string().optional(), // the same code for an overview the freelancer wrote
  deliverables: z.array(BriefItem),
  acceptance: z.array(BriefItem),
  revision: z.number().int(), // project revision it was written from
  at: z.string(),
  by: z.enum(["ai", "evidence"]).optional(), // evidence = put together in code from the confirmed points
  reason: z.string().optional(), // why the AI did not write it
});
export type Brief = z.infer<typeof Brief>;

/** Where a flaw shows on the deliberately bad page. "card" is for anything a page cannot show, such as a deadline. */
export const PARTS = ["look", "fonts", "logo", "navigation", "action", "payment", "list", "prices", "photos", "copy", "hours", "contact", "access", "form", "notice", "card"] as const;
export const Part = z.enum(PARTS);
export type Part = z.infer<typeof Part>;

/** Colours of the page when its look is the flaw. */
export const THEMES = ["loud", "dark", "bare", "sugary", "corporate"] as const;
export const Theme = z.enum(THEMES);
export type Theme = z.infer<typeof Theme>;

export const Flaw = z.object({
  id: z.string(),
  topic: z.string(), // the open decision it settles
  label: z.string(),
  part: Part,
  quote: z.string(), // the client's exact words, or empty when they never mentioned it
  bad: z.string(),
  why: z.string(),
  ask: z.string(),
  options: z.array(z.string()),
  theme: Theme.default("loud"),
  screen: z.string().optional(), // app: the screen it is on. cards: the stage of the work
  on: z.boolean(),
});
export type Flaw = z.infer<typeof Flaw>;

export const Preview = z.object({
  surface: z.enum(["page", "app", "cards"]), // app = software people work in, shown as a sketch of its screens
  flaws: z.array(Flaw),
  revision: z.number().int(), // project revision it was made from
  at: z.string(),
  layout: Layout.optional().catch(undefined), // composed by the AI. Without it the built-in version is drawn
});
export type Preview = z.infer<typeof Preview>;

/** A change to the saved requirements that the freelancer has not agreed to yet. */
export const Proposal = z.object({
  id: z.string(),
  kind: z.enum([
    "answer", // settles or narrows something open
    "change", // replaces something already confirmed
    "scope", // work nobody mentioned before
    "doubt", // the quote may not support what was saved
  ]),
  origin: z.enum(["client", "evidence"]), // evidence = found in words the client had already sent
  fact: Fact,
  before: Fact.nullable(),
  impact: z.string(),
  status: z.enum(["pending", "approved", "rejected"]),
  later: z.boolean().default(false), // put aside for now. It still counts as waiting
  at: z.string(),
});
export type Proposal = z.infer<typeof Proposal>;

export const AgentState = z.object({
  mode: Mode.default("assisted"),
  questionBudget: z.number().int().min(1).max(5).default(DEFAULT_QUESTION_BUDGET), // questions in one message
  proposals: z.array(Proposal).default([]),
  alternatives: z.array(Alternatives).default([]),
  triage: z.array(Triage).default([]),
  examined: z.array(z.string()).default([]), // points that were investigated, so only new or changed ones are looked at again
  investigated: z.number().int().nullable().default(null), // the revision the last investigation looked at
  inferences: z.array(Inference).default([]),
  matches: z.array(Match).default([]),
  risks: z.record(z.string(), Risk).default({}), // set by the freelancer, and stronger than the AI's triage
  // `key` is the content that was approved. See lib/agent/interaction
  readiness: z.object({ stage: Stage, revision: z.number().int(), reason: z.string(), at: z.string(), key: z.string().default("") }).nullable().default(null),
  // The client's own yes to the brief, in their words. Apart from the freelancer's approval above.
  clientApproval: z.object({ key: z.string(), quote: z.string(), coded: z.boolean(), at: z.string() }).nullable().default(null),
  later: z.array(z.object({ topic: z.string(), quote: z.string(), at: z.string() })).default([]), // what the client said they will decide later
  activity: z.array(Activity).default([]),
  tracked: z.object({ complete: z.boolean(), items: z.array(Tracked) }).nullable().default(null), // complete = counted from the first analysis
  reviewedAt: z.string().nullable().default(null),
});
export type AgentState = z.infer<typeof AgentState>;
export const newAgentState = (): AgentState => AgentState.parse({});

/** An empty project, before the client has said anything. */
export const blankProject = (id: string, now: string): Project => ({
  id, schemaVersion: 1, title: "New project", titleEdited: false, messages: [], interpretation: "", facts: [], mismatches: [], questions: [], suggestions: [], next: null, brief: null, plan: null,
  decisions: [], preview: null, agent: newAgentState(), kind: "", details: [], versions: [], shelf: { pinned: false, archivedAt: null, deletedAt: null }, revision: 0, pending: null, createdAt: now, updatedAt: now,
});

/** A short fact about the job, under a label that suits it. The AI finds them, and the freelancer can change any of them. */
export const Detail = z.object({
  id: z.string(),
  label: z.string(),
  value: z.string(),
  quote: z.string(), // the client's words, or empty when the freelancer wrote it
  by: z.enum(["client", "you"]),
  offer: z.object({ value: z.string(), quote: z.string() }).nullable().default(null), // a newer value waiting for approval
  refused: z.string().default(""), // so a value that was turned down is not offered again
});
export type Detail = z.infer<typeof Detail>;

/** What was agreed at one moment, kept so the freelancer can look back at it or return to it. */
export const Version = z.object({
  id: z.string(),
  n: z.number().int(),
  at: z.string(),
  kind: z.enum(["first", "approved", "brief", "saved", "restored"]),
  reason: z.string(),
  count: z.number().int().default(1), // approvals it covers
  messages: z.number().int(), // client messages read by then
  saved: z.object({
    interpretation: z.string(),
    facts: z.array(Fact),
    decisions: z.array(Decision),
    questions: z.array(Question),
    mismatches: z.array(Mismatch),
    details: z.array(Detail),
    brief: Brief.nullable(),
    revision: z.number().int(),
  }),
});
export type Version = z.infer<typeof Version>;

export const TurnEvent = z.enum(["request", "interpretation", "reply"]);
export type TurnEvent = z.infer<typeof TurnEvent>;

export const Project = z.object({
  id: z.string(),
  schemaVersion: z.literal(1),
  title: z.string(),
  titleEdited: z.boolean().default(false),
  messages: z.array(Message).max(MAX_MESSAGES),
  interpretation: z.string().max(MAX_MESSAGE_LENGTH).default(""),
  facts: z.array(Fact),
  mismatches: z.array(Mismatch),
  questions: z.array(Question),
  suggestions: z.array(Suggestion),
  next: NextAction.nullable(),
  brief: Brief.nullable(),
  plan: Plan.nullable().default(null),
  decisions: z.array(Decision).default([]),
  preview: Preview.nullable().default(null), // the default keeps projects saved before previews readable
  agent: AgentState.prefault({}),
  kind: z.string().max(40).default(""), // the sort of job in a few free words, never picked from a list
  details: z.array(Detail).default([]),
  versions: z.array(Version).default([]),
  shelf: z.object({ pinned: z.boolean().default(false), archivedAt: z.string().nullable().default(null), deletedAt: z.string().nullable().default(null) }).prefault({}),
  revision: z.number().int(), // goes up each time the AI's reading of the project changes
  pending: TurnEvent.nullable(), // input saved but not analysed yet
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Project = z.infer<typeof Project>;

/** Topics nobody is asked about for now: put aside by the freelancer, or left for later by the client. */
export const putOff = (p: Project) => new Set([...p.questions.filter((q) => q.status === "skipped").map((q) => q.topic), ...p.agent.later.map((x) => x.topic)]);
export const isClientMessage = (m: Message) => m.kind !== "assistant" && m.kind !== "sent";
export const clientMessages = (p: Project) => p.messages.filter(isClientMessage);
/** True when a point rests on the freelancer's notes and not on something the client wrote. */
export const fromNotes = (p: Pick<Project, "messages">, f: Pick<Fact, "messageId">) => p.messages.some((m) => m.id === f.messageId && m.notes);
export const isRequirement = (f: Fact) => f.nature === "requirement";
export const pendingProposals = (p: Project) => p.agent.proposals.filter((x) => x.status === "pending");
export const withAgent = (p: Project, patch: Partial<AgentState>): Project => ({ ...p, agent: { ...p.agent, ...patch } });
