export type SiteType =
  | 'ecommerce'
  | 'restaurant'
  | 'healthcare'
  | 'education'
  | 'portfolio'
  | 'realestate'
  | 'fitness'
  | 'travel'
  | 'business'
  | 'events'
  | 'other';

export type Category =
  | 'goal'
  | 'pages'
  | 'feature'
  | 'content'
  | 'design'
  | 'payment'
  | 'operations'
  | 'timeline'
  | 'budget'
  | 'technical';

export type Status =
  | 'confirmed'
  | 'unclear'
  | 'missing'
  | 'suggested'
  | 'deferred'
  | 'rejected';

export type Importance = 'blocker' | 'important' | 'nice';

export type SourceKind =
  | 'client_quote'
  | 'client_choice'
  | 'client_text'
  | 'ai_accepted'
  | 'none';

export type Scope = 'original' | 'added';

export type CardKind = 'question' | 'suggestion' | 'conflict';
export type CardSelect = 'one' | 'many';
export type CardStatus = 'open' | 'answered' | 'superseded';

export type ConflictStatus = 'open' | 'resolved';
export type MessageRole = 'client' | 'agent' | 'system';

export type LogDecision =
  | 'ask'
  | 'suggest'
  | 'resolve_conflict'
  | 'finish'
  | 'blocked'
  | 'fallback';

export type ApprovalRole = 'client' | 'freelancer';
export type ProjectPhase = 'gathering' | 'review' | 'approved';
export type ProjectMode = 'ai' | 'basic';
export type ProposalMove = 'ask' | 'suggest' | 'resolve_conflict' | 'finish';

export type AgentEventType =
  | 'request.submitted'
  | 'question.answered'
  | 'message.sent'
  | 'answer.edited'
  | 'suggestion.decided'
  | 'conflict.resolved';

export interface RequirementSource {
  kind: SourceKind;
  quote: string | null;
  messageId: string | null;
}

export interface Requirement {
  id: string;
  topic: string;
  title: string;
  value: string | null;
  category: Category;
  status: Status;
  importance: Importance;
  source: RequirementSource;
  dependsOn: string[];
  scope: Scope;
  turn: number;
}

export interface CardOption {
  label: string;
  explain: string;
  consequence: string;
}

export interface CardAnswer {
  selected: string[];
  customText: string | null;
  deferred: boolean;
  decision?: 'accept' | 'change' | 'reject' | 'keep_a' | 'keep_b' | 'explain';
  summary: string;
  at: string;
}

export interface Card {
  id: string;
  kind: CardKind;
  topic: string;
  title: string;
  category: Category;
  prompt: string;
  why: string;
  risk: string;
  select: CardSelect;
  options: CardOption[];
  dependsOn: string[];
  status: CardStatus;
  answer: CardAnswer | null;
}

export interface Conflict {
  id: string;
  topicA: string;
  topicB: string | null;
  valueA: string;
  valueB: string;
  explanation: string;
  status: ConflictStatus;
}

export interface Message {
  id: string;
  role: MessageRole;
  text: string;
  cardId: string | null;
  at: string;
}

export interface LogEntry {
  id: string;
  turn: number;
  event: string;
  observed: string;
  decision: LogDecision;
  reason: string;
  at: string;
}

export interface BriefSynthesisItem {
  text: string;
  topics: string[];
}

export interface BriefSynthesis {
  overview: string;
  deliverables: BriefSynthesisItem[];
  acceptance: BriefSynthesisItem[];
}

export interface ProjectSnapshot {
  title: string;
  siteType: SiteType;
  requirements: Requirement[];
  conflicts: Conflict[];
  synthesis: BriefSynthesis | null;
}

export interface Approval {
  version: number;
  approvedBy: string;
  role: ApprovalRole;
  at: string;
  snapshot: ProjectSnapshot;
}

export interface AgentEvent {
  type: AgentEventType;
  messageId?: string;
  cardId?: string;
  topic?: string;
  detail?: string;
  at: string;
}

export interface Project {
  id: string;
  schemaVersion: 1;
  title: string;
  siteType: SiteType;
  messages: Message[];
  requirements: Requirement[];
  cards: Card[];
  conflicts: Conflict[];
  rejectedTopics: string[];
  log: LogEntry[];
  approvals: Approval[];
  phase: ProjectPhase;
  revision: number;
  mode: ProjectMode;
  pendingEvent: AgentEvent | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProposalFoundItem {
  topic: string;
  title: string;
  value: string;
  category: Category;
  status: 'confirmed' | 'unclear';
  quote: string;
  dependsOn: string[];
}

export interface ProposalGapItem {
  topic: string;
  title: string;
  category: Category;
  importance: Importance;
  dependsOn: string[];
}

export interface ProposalConflictItem {
  topicA: string;
  topicB: string;
  explanation: string;
}

export interface ProposalCard {
  topic: string;
  title: string;
  category: Category;
  prompt: string;
  why: string;
  risk: string;
  select: CardSelect;
  options: CardOption[];
  dependsOn: string[];
}

export interface AgentProposal {
  projectTitle: string;
  siteType: SiteType;
  reply: string;
  found: ProposalFoundItem[];
  gaps: ProposalGapItem[];
  conflicts: ProposalConflictItem[];
  move: ProposalMove;
  moveReason: string;
  card: ProposalCard;
}

export interface TurnRequest {
  projectId: string;
  revision: number;
  event: AgentEvent;
  state: Project;
  preferBasic?: boolean;
}

export interface TurnResponse {
  projectId: string;
  revision: number;
  mode: ProjectMode;
  proposal: AgentProposal;
  blocked: string[];
  log: LogEntry[];
  errorNote?: string;
  errorCode?: 'ai_unavailable';
}

export interface HealthResponse {
  ok: boolean;
  aiConfigured: boolean;
}

export interface RuleViolation {
  rule: string;
  message: string;
  topic: string | null;
}

export interface ProjectCheckResult {
  ok: boolean;
  issues: RuleViolation[];
  project: Project;
}

export interface ValidationResult {
  ok: boolean;
  clean: AgentProposal;
  violations: RuleViolation[];
  blocked: string[];
  /** Backward-compatible aliases */
  valid: boolean;
  sanitized: AgentProposal;
}

export interface ProgressStats {
  settled: number;
  total: number;
  deferred: number;
  missingBlockers: number;
  openConflicts: number;
  questionsAsked: number;
  suggestionsMade: number;
  consecutiveRejections: number;
  requiredCategoriesMet: {
    goal: boolean;
    feature: boolean;
    content: boolean;
    timeline: boolean;
  };
  readyToFinish: boolean;
  forcedFinish: boolean;
}

export const SITE_TYPE_LABELS: Record<SiteType, string> = {
  ecommerce: 'E-commerce',
  restaurant: 'Restaurant & Food',
  healthcare: 'Healthcare',
  education: 'Education',
  portfolio: 'Portfolio',
  realestate: 'Real Estate',
  fitness: 'Fitness & Wellness',
  travel: 'Travel & Hospitality',
  business: 'Business',
  events: 'Events',
  other: 'Website',
};

export const CATEGORY_LABELS: Record<Category, string> = {
  goal: 'Goals',
  pages: 'Pages',
  feature: 'Features',
  content: 'Content',
  design: 'Design',
  payment: 'Payments',
  operations: 'Operations',
  timeline: 'Timeline',
  budget: 'Budget',
  technical: 'Technical',
};

export const CATEGORY_ORDER: Category[] = [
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
];

export const SPECIAL_OPTION_OTHER = 'Something else';
export const SPECIAL_OPTION_UNSURE = "I'm not sure";
export const MAX_MESSAGE_LENGTH = 4000;
export const MAX_QUESTIONS = 12;
export const MAX_SUGGESTIONS = 3;
export const MAX_CONSECUTIVE_REJECTIONS = 3;

/** What the landing page shows for one sample request. */
export interface SampleRead {
  label: string;
  text: string;
  found: { title: string; quote: string; status: 'confirmed' | 'unclear' }[];
  missing: string[];
  question: string;
  risk: string;
}
