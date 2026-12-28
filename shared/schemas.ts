import { z } from 'zod';

export const siteTypeSchema = z.enum([
  'ecommerce',
  'restaurant',
  'healthcare',
  'education',
  'portfolio',
  'realestate',
  'fitness',
  'travel',
  'business',
  'events',
  'other',
]);

export const categorySchema = z.enum([
  'goal',
  'pages',
  'feature',
  'content',
  'design',
  'payment',
  'operations',
  'timeline',
  'budget',
  'technical',
]);

export const statusSchema = z.enum([
  'confirmed',
  'unclear',
  'missing',
  'suggested',
  'deferred',
  'rejected',
]);

export const importanceSchema = z.enum(['blocker', 'important', 'nice']);

export const sourceKindSchema = z.enum([
  'client_quote',
  'client_choice',
  'client_text',
  'ai_accepted',
  'none',
]);

export const scopeSchema = z.enum(['original', 'added']);
export const cardKindSchema = z.enum(['question', 'suggestion', 'conflict']);
export const cardSelectSchema = z.enum(['one', 'many']);
export const cardStatusSchema = z.enum(['open', 'answered', 'superseded']);
export const conflictStatusSchema = z.enum(['open', 'resolved']);
export const messageRoleSchema = z.enum(['client', 'agent', 'system']);

export const logDecisionSchema = z.enum([
  'ask',
  'suggest',
  'resolve_conflict',
  'finish',
  'blocked',
  'fallback',
]);

export const approvalRoleSchema = z.enum(['client', 'freelancer']);
export const projectPhaseSchema = z.enum(['gathering', 'review', 'approved']);
export const projectModeSchema = z.enum(['ai', 'basic']);
export const proposalMoveSchema = z.enum([
  'ask',
  'suggest',
  'resolve_conflict',
  'finish',
]);

export const agentEventTypeSchema = z.enum([
  'request.submitted',
  'question.answered',
  'message.sent',
  'answer.edited',
  'suggestion.decided',
  'conflict.resolved',
]);

export const requirementSourceSchema = z.object({
  kind: sourceKindSchema,
  quote: z.string().nullable(),
  messageId: z.string().nullable(),
});

export const requirementSchema = z.object({
  id: z.string().min(1),
  topic: z.string().min(1),
  title: z.string().min(1),
  value: z.string().nullable(),
  category: categorySchema,
  status: statusSchema,
  importance: importanceSchema,
  source: requirementSourceSchema,
  dependsOn: z.array(z.string()),
  scope: scopeSchema,
  turn: z.number().int().min(0),
});

export const cardOptionSchema = z.object({
  label: z.string(),
  explain: z.string(),
  consequence: z.string(),
});

export const cardAnswerSchema = z.object({
  selected: z.array(z.string()),
  customText: z.string().nullable(),
  deferred: z.boolean(),
  decision: z
    .enum(['accept', 'change', 'reject', 'keep_a', 'keep_b', 'explain'])
    .optional(),
  summary: z.string(),
  at: z.string(),
});

export const cardSchema = z.object({
  id: z.string().min(1),
  kind: cardKindSchema,
  topic: z.string().min(1),
  title: z.string().min(1),
  category: categorySchema,
  prompt: z.string(),
  why: z.string(),
  risk: z.string(),
  select: cardSelectSchema,
  options: z.array(cardOptionSchema),
  dependsOn: z.array(z.string()),
  status: cardStatusSchema,
  answer: cardAnswerSchema.nullable(),
});

export const conflictSchema = z.object({
  id: z.string().min(1),
  topicA: z.string().min(1),
  topicB: z.string().nullable(),
  valueA: z.string(),
  valueB: z.string(),
  explanation: z.string(),
  status: conflictStatusSchema,
});

export const messageSchema = z.object({
  id: z.string().min(1),
  role: messageRoleSchema,
  text: z.string().max(12000),
  cardId: z.string().nullable(),
  at: z.string(),
});

export const logEntrySchema = z.object({
  id: z.string().min(1),
  turn: z.number().int().min(0),
  event: z.string(),
  observed: z.string(),
  decision: logDecisionSchema,
  reason: z.string(),
  at: z.string(),
});

export const briefSynthesisItemSchema = z.object({
  text: z.string().min(1),
  topics: z.array(z.string()),
});

export const briefSynthesisSchema = z.object({
  overview: z.string().min(1),
  deliverables: z.array(briefSynthesisItemSchema),
  acceptance: z.array(briefSynthesisItemSchema),
});

export const projectSnapshotSchema = z.object({
  title: z.string(),
  siteType: siteTypeSchema,
  requirements: z.array(requirementSchema),
  conflicts: z.array(conflictSchema),
  synthesis: briefSynthesisSchema.nullable(),
});

export const approvalSchema = z.object({
  version: z.number().int().min(1),
  approvedBy: z.string().min(1),
  role: approvalRoleSchema,
  at: z.string(),
  snapshot: projectSnapshotSchema,
});

export const agentEventSchema = z.object({
  type: agentEventTypeSchema,
  messageId: z.string().optional(),
  cardId: z.string().optional(),
  topic: z.string().optional(),
  detail: z.string().optional(),
  at: z.string(),
});

export const projectSchema = z.object({
  id: z.string().min(1),
  schemaVersion: z.literal(1),
  title: z.string(),
  siteType: siteTypeSchema,
  messages: z.array(messageSchema),
  requirements: z.array(requirementSchema),
  cards: z.array(cardSchema),
  conflicts: z.array(conflictSchema),
  rejectedTopics: z.array(z.string()),
  log: z.array(logEntrySchema),
  approvals: z.array(approvalSchema),
  phase: projectPhaseSchema,
  revision: z.number().int().min(0),
  mode: projectModeSchema,
  pendingEvent: agentEventSchema.nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const agentProposalSchema = z.object({
  projectTitle: z.string(),
  siteType: siteTypeSchema,
  reply: z.string(),
  found: z.array(
    z.object({
      topic: z.string(),
      title: z.string(),
      value: z.string(),
      category: categorySchema,
      status: z.enum(['confirmed', 'unclear']),
      quote: z.string(),
      dependsOn: z.array(z.string()),
    })
  ),
  gaps: z.array(
    z.object({
      topic: z.string(),
      title: z.string(),
      category: categorySchema,
      importance: importanceSchema,
      dependsOn: z.array(z.string()),
    })
  ),
  conflicts: z.array(
    z.object({
      topicA: z.string(),
      topicB: z.string(),
      explanation: z.string(),
    })
  ),
  move: proposalMoveSchema,
  moveReason: z.string(),
  card: z.object({
    topic: z.string(),
    title: z.string(),
    category: categorySchema,
    prompt: z.string(),
    why: z.string(),
    risk: z.string(),
    select: cardSelectSchema,
    options: z.array(cardOptionSchema),
    dependsOn: z.array(z.string()),
  }),
});

export const turnRequestSchema = z.object({
  projectId: z.string().min(1).max(120),
  revision: z.number().int().min(0),
  event: agentEventSchema,
  state: projectSchema,
});

export const briefRequestSchema = z.object({
  state: projectSchema,
});

export const storedProjectsEnvelopeSchema = z.object({
  schemaVersion: z.literal(1),
  projects: z.array(projectSchema),
});

export const agentProposalJsonSchema: Record<string, unknown> = {
  type: 'object',
  properties: {
    projectTitle: { type: 'string', description: 'Short 3-6 word title for the website project.' },
    siteType: {
      type: 'string',
      enum: [
        'ecommerce',
        'restaurant',
        'healthcare',
        'education',
        'portfolio',
        'realestate',
        'fitness',
        'travel',
        'business',
        'events',
        'other',
      ],
    },
    reply: { type: 'string', description: 'Concise plain-language response to the client.' },
    found: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          topic: { type: 'string', description: 'Stable kebab-case topic key.' },
          title: { type: 'string' },
          value: { type: 'string' },
          category: {
            type: 'string',
            enum: ['goal', 'pages', 'feature', 'content', 'design', 'payment', 'operations', 'timeline', 'budget', 'technical'],
          },
          status: { type: 'string', enum: ['confirmed', 'unclear'] },
          quote: { type: 'string', description: 'Verbatim substring copied from a client message.' },
          dependsOn: { type: 'array', items: { type: 'string' } },
        },
        required: ['topic', 'title', 'value', 'category', 'status', 'quote', 'dependsOn'],
      },
    },
    gaps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          topic: { type: 'string', description: 'Stable kebab-case topic key.' },
          title: { type: 'string' },
          category: {
            type: 'string',
            enum: ['goal', 'pages', 'feature', 'content', 'design', 'payment', 'operations', 'timeline', 'budget', 'technical'],
          },
          importance: { type: 'string', enum: ['blocker', 'important', 'nice'] },
          dependsOn: { type: 'array', items: { type: 'string' } },
        },
        required: ['topic', 'title', 'category', 'importance', 'dependsOn'],
      },
    },
    conflicts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          topicA: { type: 'string' },
          topicB: { type: 'string' },
          explanation: { type: 'string' },
        },
        required: ['topicA', 'topicB', 'explanation'],
      },
    },
    move: { type: 'string', enum: ['ask', 'suggest', 'resolve_conflict', 'finish'] },
    moveReason: { type: 'string' },
    card: {
      type: 'object',
      properties: {
        topic: { type: 'string' },
        title: { type: 'string' },
        category: {
          type: 'string',
          enum: ['goal', 'pages', 'feature', 'content', 'design', 'payment', 'operations', 'timeline', 'budget', 'technical'],
        },
        prompt: { type: 'string' },
        why: { type: 'string' },
        risk: { type: 'string' },
        select: { type: 'string', enum: ['one', 'many'] },
        options: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              label: { type: 'string' },
              explain: { type: 'string' },
              consequence: { type: 'string' },
            },
            required: ['label', 'explain', 'consequence'],
          },
        },
        dependsOn: { type: 'array', items: { type: 'string' } },
      },
      required: ['topic', 'title', 'category', 'prompt', 'why', 'risk', 'select', 'options', 'dependsOn'],
    },
  },
  required: [
    'projectTitle',
    'siteType',
    'reply',
    'found',
    'gaps',
    'conflicts',
    'move',
    'moveReason',
    'card',
  ],
};

export const briefSynthesisJsonSchema: Record<string, unknown> = {
  type: 'object',
  properties: {
    overview: { type: 'string' },
    deliverables: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          topics: { type: 'array', items: { type: 'string' } },
        },
        required: ['text', 'topics'],
      },
    },
    acceptance: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          topics: { type: 'array', items: { type: 'string' } },
        },
        required: ['text', 'topics'],
      },
    },
  },
  required: ['overview', 'deliverables', 'acceptance'],
};
