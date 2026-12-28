// What the AI must return on every step. Kept flat, with every field required, because that is what models follow best.
// Limits here are generous on purpose. checkAnalysis.ts does the real checking.
import { z } from 'zod';
import { actionSchema, prioritySchema, statusSchema } from './project';

const ids = z.array(z.string()).describe('ids of requirements in this answer');

export const analysisSchema = z.object({
  title: z.string().describe('Project name, 2 to 6 words'),
  kind: z.string().describe('What is being built, in the client\'s own field, such as "Clinic booking website" or "Warehouse stock app"'),
  summary: z.string().describe('2 or 3 plain sentences on what the client asked for. Only facts from client messages.'),
  requirements: z.array(z.object({
    id: z.string().describe('Reuse the existing id when it is the same decision, else a short kebab-case id'),
    title: z.string().describe('The decision, 2 to 6 words'),
    detail: z.string().describe('What is known, one sentence. For missing: what has to be decided.'),
    status: statusSchema,
    quote: z.string().describe('Exact words copied from ONE message. Empty only for missing.'),
    note: z.string().describe('unclear or missing: why it matters for THIS project. confirmed: empty.'),
    priority: prioritySchema.describe('How much rework a wrong guess would cause'),
  })),
  alignment: z.array(z.object({
    topic: z.string(),
    kind: z.enum(['match', 'mismatch', 'assumption', 'unresolved']),
    clientQuote: z.string().describe('Exact client words, or empty'),
    freelancerQuote: z.string().describe('Exact freelancer words, or empty'),
    explanation: z.string().describe('The difference or agreement, one or two sentences'),
    consequence: z.string().describe('What happens if nobody notices. Empty for match.'),
    requirementIds: ids,
  })),
  contradictions: z.array(z.object({
    topic: z.string(),
    earlierQuote: z.string().describe('Exact client words'),
    laterQuote: z.string().describe('Exact client words that disagree'),
    explanation: z.string(),
  })),
  questions: z.array(z.object({
    audience: z.enum(['client', 'freelancer']),
    text: z.string().describe('One question, one decision, no jargon'),
    why: z.string().describe('One sentence for the person answering: what their answer changes'),
    priority: prioritySchema,
    requirementId: z.string(),
  })),
  answered: z.array(z.object({
    questionId: z.string().describe('id of an earlier question the newest message answers'),
    quote: z.string().describe('Exact words of the answer'),
  })),
  deliverables: z.array(z.object({ text: z.string().describe('Something concrete to hand over'), requirementIds: ids })),
  checklist: z.array(z.object({ text: z.string().describe('A check both sides can do to agree it is finished'), requirementIds: ids })),
  exclusions: z.array(z.object({ text: z.string().describe('Something a person said is NOT included'), quote: z.string().describe('Exact words that exclude it') })),
  next: z.object({
    action: actionSchema,
    headline: z.string().describe('The next step as a short instruction to the freelancer'),
    reason: z.string().describe('Why this is the most useful step now, one or two sentences'),
    requirementIds: ids,
    demoShow: z.string().describe('recommend_demo only: what to show. Else empty.'),
    demoDecision: z.string().describe('recommend_demo only: the decision it settles. Else empty.'),
  }),
});

export type Analysis = z.infer<typeof analysisSchema>;
