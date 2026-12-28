// The one project shape used by every screen, the server and the AI step.
import { z } from 'zod';

export const MAX_TEXT = 8000;
export const MAX_SOURCES = 40;

const id = z.string().min(1).max(80);
const quote = z.string().max(600).nullable();
export const statusSchema = z.enum(['confirmed', 'unclear', 'missing', 'suggested']);
export const prioritySchema = z.enum(['high', 'medium', 'low']);
export const actionSchema = z.enum(['review_evidence', 'ask_freelancer', 'ask_client', 'recommend_demo', 'reassess', 'leave_open', 'update_brief']);

/** Something a person actually wrote. Never changed by the AI. */
export const sourceSchema = z.object({
  id,
  from: z.enum(['client', 'freelancer']),
  kind: z.enum(['request', 'reply', 'understanding', 'answer']),
  text: z.string().min(1).max(MAX_TEXT),
  at: z.string(),
});

export const requirementSchema = z.object({
  id,
  title: z.string().max(160),
  detail: z.string().max(600),
  /** confirmed needs the client's words. suggested comes from the freelancer. */
  status: statusSchema,
  quote,
  sourceId: id.nullable(),
  /** Why it is unclear or missing, and what could go wrong. */
  note: z.string().max(600),
  priority: prioritySchema,
  addedLater: z.boolean(),
  editedByYou: z.boolean(),
  checked: z.boolean(),
  parked: z.boolean(),
});

export const alignmentSchema = z.object({
  id,
  topic: z.string().max(160),
  kind: z.enum(['match', 'mismatch', 'assumption', 'unresolved']),
  clientQuote: quote,
  freelancerQuote: quote,
  explanation: z.string().max(600),
  consequence: z.string().max(600),
  requirementIds: z.array(id).max(20),
});

export const contradictionSchema = z.object({
  id,
  topic: z.string().max(160),
  earlierQuote: z.string().max(600),
  laterQuote: z.string().max(600),
  explanation: z.string().max(600),
});

export const questionSchema = z.object({
  id,
  audience: z.enum(['client', 'freelancer']),
  text: z.string().max(500),
  why: z.string().max(500),
  priority: prioritySchema,
  requirementId: id.nullable(),
  status: z.enum(['open', 'sent', 'answered', 'parked']),
  answer: z.string().max(MAX_TEXT).nullable(),
  by: z.enum(['agent', 'you']),
});

export const lineSchema = z.object({
  id,
  text: z.string().max(400),
  requirementIds: z.array(id).max(20),
  by: z.enum(['agent', 'you']),
  done: z.boolean(),
});

export const exclusionSchema = z.object({
  id,
  text: z.string().max(400),
  by: z.enum(['client', 'freelancer', 'you']),
  quote,
});

export const nextSchema = z.object({
  action: actionSchema,
  headline: z.string().max(240),
  reason: z.string().max(600),
  requirementIds: z.array(id).max(20),
  demo: z.object({ show: z.string().max(500), decision: z.string().max(300) }).nullable(),
});

export const activitySchema = z.object({
  id,
  at: z.string(),
  kind: z.enum(['you', 'agent', 'blocked', 'error']),
  text: z.string().max(800),
});

export const approvalSchema = z.object({ version: z.number(), by: z.string().max(120), at: z.string(), text: z.string().max(60000) });

export const eventSchema = z.object({
  type: z.enum(['request', 'understanding', 'reply', 'answer', 'reassess']),
  sourceId: id.nullable(),
  questionId: id.nullable(),
});

export const projectSchema = z.object({
  id,
  version: z.literal(2),
  title: z.string().max(160),
  kind: z.string().max(120),
  summary: z.string().max(1200),
  summaryEdited: z.boolean(),
  sources: z.array(sourceSchema).max(MAX_SOURCES),
  requirements: z.array(requirementSchema).max(80),
  alignment: z.array(alignmentSchema).max(40),
  contradictions: z.array(contradictionSchema).max(20),
  questions: z.array(questionSchema).max(120),
  deliverables: z.array(lineSchema).max(60),
  checklist: z.array(lineSchema).max(60),
  exclusions: z.array(exclusionSchema).max(40),
  next: nextSchema.nullable(),
  /** Titles you removed, so the AI does not bring them back. */
  removed: z.array(z.string().max(400)).max(100),
  activity: z.array(activitySchema).max(200),
  approvals: z.array(approvalSchema).max(30),
  changedSinceApproval: z.boolean(),
  /** An AI step that has not finished yet. Kept so nothing is lost on an error or reload. */
  pending: eventSchema.nullable(),
  model: z.string().max(80).nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type Source = z.infer<typeof sourceSchema>;
export type Requirement = z.infer<typeof requirementSchema>;
export type Alignment = z.infer<typeof alignmentSchema>;
export type Contradiction = z.infer<typeof contradictionSchema>;
export type Question = z.infer<typeof questionSchema>;
export type Line = z.infer<typeof lineSchema>;
export type Exclusion = z.infer<typeof exclusionSchema>;
export type Next = z.infer<typeof nextSchema>;
export type AgentEvent = z.infer<typeof eventSchema>;
export type Project = z.infer<typeof projectSchema>;

let counter = 0;
export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function createProject(): Project {
  const now = new Date().toISOString();
  return {
    id: newId('project'), version: 2, title: 'New project', kind: '', summary: '', summaryEdited: false,
    sources: [], requirements: [], alignment: [], contradictions: [], questions: [], deliverables: [], checklist: [], exclusions: [],
    next: null, removed: [], activity: [], approvals: [], changedSinceApproval: false, pending: null, model: null, createdAt: now, updatedAt: now,
  };
}

export const clientSources = (p: Project) => p.sources.filter((s) => s.from === 'client');
export const freelancerSources = (p: Project) => p.sources.filter((s) => s.from === 'freelancer');
