import {
  MAX_QUESTIONS,
  type AgentEvent,
  type AgentProposal,
  type Card,
  type Category,
  type Conflict,
  type Importance,
  type LogEntry,
  type Message,
  type Project,
  type ProjectCheckResult,
  type ProposalMove,
  type Requirement,
  type RuleViolation,
  type SiteType,
  type ValidationResult,
} from '@/shared/types';
import { hasCycle, sanitizeDependsOn, toKebabTopic } from './impact';
import {
  canFinish,
  canSuggest,
  computeProgress,
  getFinishBlockers,
  getPrioritySnapshot,
  PRIORITY_RANK,
} from './progress';

const VALID_SITE_TYPES = new Set<SiteType>([
  'ecommerce', 'restaurant', 'healthcare', 'education', 'portfolio',
  'realestate', 'fitness', 'travel', 'business', 'events', 'other',
]);

const VALID_CATEGORIES = new Set<Category>([
  'goal', 'pages', 'feature', 'content', 'design',
  'payment', 'operations', 'timeline', 'budget', 'technical',
]);

const VALID_IMPORTANCES = new Set<Importance>(['blocker', 'important', 'nice']);
const VALID_MOVES = new Set<ProposalMove>([
  'ask', 'suggest', 'resolve_conflict', 'finish',
]);

const MIN_QUOTE_LENGTH = 3;

const NEGATION_WORD_PATTERN =
  /(?:^|[^\p{L}\p{N}])(no|not|don't|dont|doesn't|doesnt|didn't|didnt|without|never|avoid|won't|wont|can't|cant|cannot|no\s+longer)(?=[^\p{L}\p{N}]|$)/iu;

const STARTS_WITH_NEGATION_PATTERN =
  /^\s*(?:no|not|don't|dont|doesn't|doesnt|didn't|didnt|without|never|avoid|won't|wont|can't|cant|cannot)\b/i;

const NON_LATIN_LETTER_PATTERN =
  /[\p{Script=Cyrillic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Arabic}\p{Script=Devanagari}\p{Script=Hebrew}\p{Script=Thai}]/u;

/**
 * Normalizes Unicode (NFKC), case, curly/straight quotes, dashes, and whitespace
 * for R1 quote matching and meaning equality checks.
 */
export function normalizeForMatch(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u2018\u2019\u201A\u201B`´]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/[\u00A0\u200B-\u200D\uFEFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sameMeaningValue(
  a: string | null | undefined,
  b: string | null | undefined
): boolean {
  const normA = normalizeForMatch(a ?? '').replace(/[.,;!?]+$/g, '');
  const normB = normalizeForMatch(b ?? '').replace(/[.,;!?]+$/g, '');
  return Boolean(normA) && normA === normB;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findWholeWordQuoteIndex(
  normalizedHaystack: string,
  normalizedNeedle: string
): number {
  if (!normalizedNeedle || normalizedNeedle.length < MIN_QUOTE_LENGTH) {
    return -1;
  }
  const pattern = new RegExp(
    `(?:^|[^\\p{L}\\p{N}])(${escapeRegex(normalizedNeedle)})(?=[^\\p{L}\\p{N}]|$)`,
    'gu'
  );
  const match = pattern.exec(normalizedHaystack);
  if (!match) return -1;
  const leadingLen = match[0].length - match[1].length;
  return match.index + leadingLen;
}

export interface QuoteMatchResult {
  message: Message;
  matchIndex: number;
  precedingClause: string;
  negatedBeforeQuote: boolean;
}

/**
 * Checks whether a quote exists verbatim (normalized Unicode, case, quotes, whitespace)
 * as WHOLE WORDS (>= 3 chars) inside a SINGLE client message.
 * Agent and system messages are never accepted as evidence.
 */
export function findQuoteEvidence(
  quote: string,
  messages: Message[]
): QuoteMatchResult | null {
  const needle = normalizeForMatch(quote);
  if (!needle || needle.length < MIN_QUOTE_LENGTH) return null;

  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg.role !== 'client') continue;
    const haystack = normalizeForMatch(msg.text);
    const matchIndex = findWholeWordQuoteIndex(haystack, needle);
    if (matchIndex === -1) continue;

    // Inspect up to 5 words immediately before the quote within the same sentence/clause
    const rawPrefix = haystack.slice(Math.max(0, matchIndex - 60), matchIndex);
    const clauseParts = rawPrefix.split(/[.!?;]+/);
    const lastClause = (clauseParts[clauseParts.length - 1] ?? '').trim();
    const recentWords = lastClause.split(/\s+/).filter(Boolean).slice(-5).join(' ');
    const negatedBeforeQuote =
      recentWords.length > 0 && NEGATION_WORD_PATTERN.test(recentWords);

    return {
      message: msg,
      matchIndex,
      precedingClause: recentWords,
      negatedBeforeQuote,
    };
  }
  return null;
}

export function findMatchingClientMessage(
  quote: string,
  messages: Message[]
): Message | null {
  return findQuoteEvidence(quote, messages)?.message ?? null;
}

export function quoteExistsInClientMessages(
  quote: string,
  messages: Message[]
): boolean {
  return findQuoteEvidence(quote, messages) !== null;
}

/**
 * Helper to sanitize an empty card when move is finish or resolve_conflict.
 */
export function emptyProposalCard(
  fallbackCategory: AgentProposal['card']['category'] = 'goal'
): AgentProposal['card'] {
  return {
    topic: '',
    title: '',
    category: fallbackCategory,
    prompt: '',
    why: '',
    risk: '',
    select: 'one',
    options: [],
    dependsOn: [],
  };
}

/**
 * Deterministic builder for conflict resolution cards.
 * Quotes both sides explicitly so the client sees exact conflicting values.
 */
export function buildConflictCard(
  conflict: Conflict,
  requirements: Requirement[]
): Card {
  const reqA = requirements.find((r) => r.topic === conflict.topicA);
  const reqB = conflict.topicB
    ? requirements.find((r) => r.topic === conflict.topicB)
    : undefined;

  const titleA = reqA?.title ?? conflict.topicA.replace(/-/g, ' ');
  const titleB =
    reqB?.title ??
    (conflict.topicB ? conflict.topicB.replace(/-/g, ' ') : titleA);

  const valA = conflict.valueA || reqA?.value || 'first option';
  const valB = conflict.valueB || reqB?.value || 'second option';

  const sameTopic = !conflict.topicB || conflict.topicB === conflict.topicA;
  const prompt = sameTopic
    ? `You gave two conflicting values for ${titleA.toLowerCase()}: "${valA}" and "${valB}". Which one should we keep?`
    : `${conflict.explanation} ("${valA}" vs "${valB}")`;

  return {
    id: `card_conflict_${conflict.id}`,
    kind: 'conflict',
    topic: conflict.topicA,
    title: `Clarify conflict: ${titleA}`,
    category: reqA?.category ?? 'feature',
    prompt,
    why: 'Two statements in your project conflict with each other, so a developer would have to guess which one wins.',
    risk: `If left unresolved, the build could follow "${valA}" when you actually expected "${valB}".`,
    select: 'one',
    options: [
      {
        label: `Keep "${valA}"`,
        explain: `Use "${valA}" for ${titleA.toLowerCase()}.`,
        consequence: sameTopic
          ? `Discards "${valB}" and keeps "${valA}" as confirmed.`
          : `Keeps ${titleA.toLowerCase()} confirmed and updates ${titleB.toLowerCase()} and its dependents.`,
      },
      {
        label: `Keep "${valB}"`,
        explain: `Use "${valB}" for ${titleB.toLowerCase()}.`,
        consequence: sameTopic
          ? `Discards "${valA}" and keeps "${valB}" as confirmed.`
          : `Keeps ${titleB.toLowerCase()} confirmed and updates ${titleA.toLowerCase()} and its dependents.`,
      },
    ],
    dependsOn: conflict.topicB
      ? [conflict.topicA, conflict.topicB]
      : [conflict.topicA],
    status: 'open',
    answer: null,
  };
}

const PROMPT_STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'in', 'on', 'at', 'to', 'for',
  'of', 'with', 'by', 'from', 'as', 'is', 'are', 'was', 'were', 'be', 'been',
  'being', 'do', 'does', 'did', 'will', 'would', 'shall', 'should', 'can',
  'could', 'may', 'might', 'must', 'have', 'has', 'had', 'this', 'that',
  'these', 'those', 'it', 'its', 'they', 'them', 'their', 'you', 'your',
  'yours', 'we', 'our', 'ours', 'i', 'my', 'me', 'how', 'what', 'which',
  'who', 'whom', 'where', 'when', 'why', 'about', 'into', 'so', 'than', 'then',
]);

const RESERVED_OPTION_LABELS = new Set([
  'something else',
  "i'm not sure",
  'im not sure',
  'not sure',
  'unsure',
  'uncertain',
  "don't know",
  'dont know',
  'no idea',
  'tbd',
  'to be decided',
  'to be confirmed',
  'skip',
  'skip this',
  'other',
  'others',
  'other option',
  'other options',
  'another option',
  'all',
  'all of the above',
  'all of these',
  'all options',
  'both',
  'everything',
  'none',
  'none of the above',
  'none of these',
  'no preference',
  'nothing',
  'n/a',
  'na',
]);

const MAX_PROMPT_CHARS = 180;
const MAX_WHY_CHARS = 240;
const MAX_RISK_CHARS = 240;
const MAX_OPTION_LABEL_CHARS = 60;
const MAX_OPTION_EXPLAIN_CHARS = 140;
const MAX_OPTION_CONSEQUENCE_CHARS = 180;
const DUPLICATE_PROMPT_THRESHOLD = 0.7;

export function shortenDisplayText(value: string, maxChars: number): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  const slice = clean.slice(0, maxChars - 1);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace >= Math.floor(maxChars * 0.4) ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[,;:\s]+$/, '')}…`;
}

export function isDisallowedOptionLabel(rawLabel: string): boolean {
  const norm = normalizeForMatch(rawLabel).replace(/[.,;!?]+$/g, '').trim();
  if (!norm) return false;
  if (RESERVED_OPTION_LABELS.has(norm)) return true;
  if (/^other(\s*\(.*\)|\s*[:\-].*|\s+(?:option|options|choice|choices|specify))$/.test(norm)) {
    return true;
  }
  if (/^something\s+else\b/.test(norm)) return true;
  if (/^(?:i'?m\s+)?not\s+sure\b/.test(norm)) return true;
  if (/^all(?:\s+of\s+(?:the\s+above|these|them|options))?$/.test(norm)) return true;
  if (/^none(?:\s+of\s+(?:the\s+above|these|them|options)|\s+(?:needed|required))?$/.test(norm)) {
    return true;
  }
  return false;
}

export function contentWordSet(text: string): Set<string> {
  const cleaned = normalizeForMatch(text).replace(/[^\p{L}\p{N}'\s]/gu, ' ');
  const words = cleaned
    .split(/\s+/)
    .map((w) => w.replace(/^'+|'+$/g, ''))
    .filter((w) => w.length > 0 && !PROMPT_STOP_WORDS.has(w));
  return new Set(words);
}

export function promptSimilarity(a: string, b: string): number {
  const setA = contentWordSet(a);
  const setB = contentWordSet(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const w of setA) {
    if (setB.has(w)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function findNearDuplicatePrompt(prompt: string, cards: Card[]): Card | null {
  if (!prompt.trim()) return null;
  for (const card of cards) {
    if (card.kind !== 'question' && card.kind !== 'suggestion') continue;
    if (!card.prompt.trim()) continue;
    if (promptSimilarity(prompt, card.prompt) >= DUPLICATE_PROMPT_THRESHOLD) {
      return card;
    }
  }
  return null;
}

function inspectAndCleanOptions(options: AgentProposal['card']['options']): {
  cleaned: AgentProposal['card']['options'];
  duplicateLabels: string[];
  disallowedLabels: string[];
  incompleteCount: number;
} {
  const seen = new Set<string>();
  const cleaned: AgentProposal['card']['options'] = [];
  const duplicateLabels: string[] = [];
  const disallowedLabels: string[] = [];
  let incompleteCount = 0;

  for (const opt of options) {
    const rawLabel = typeof opt.label === 'string' ? opt.label.trim() : '';
    const rawExplain = typeof opt.explain === 'string' ? opt.explain.trim() : '';
    const rawConsequence =
      typeof opt.consequence === 'string' ? opt.consequence.trim() : '';

    if (!rawLabel || !rawExplain || !rawConsequence) {
      incompleteCount += 1;
      if (!rawLabel) continue;
    }

    if (isDisallowedOptionLabel(rawLabel)) {
      disallowedLabels.push(rawLabel);
      continue;
    }

    const norm = normalizeForMatch(rawLabel);
    if (seen.has(norm)) {
      duplicateLabels.push(rawLabel);
      continue;
    }
    seen.add(norm);

    cleaned.push({
      label: shortenDisplayText(rawLabel, MAX_OPTION_LABEL_CHARS),
      explain: rawExplain
        ? shortenDisplayText(rawExplain, MAX_OPTION_EXPLAIN_CHARS)
        : '',
      consequence: rawConsequence
        ? shortenDisplayText(rawConsequence, MAX_OPTION_CONSEQUENCE_CHARS)
        : '',
    });
  }

  return { cleaned, duplicateLabels, disallowedLabels, incompleteCount };
}

function asString(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function asStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is string => typeof x === 'string');
}

function asObject(v: unknown): Record<string, unknown> | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  return v as Record<string, unknown>;
}

function buildEmptyProposal(project: Project): AgentProposal {
  return {
    projectTitle: project.title || 'Website Project',
    siteType: project.siteType || 'other',
    reply: '',
    found: [],
    gaps: [],
    conflicts: [],
    move: 'ask',
    moveReason: '',
    card: emptyProposalCard(),
  };
}

/**
 * Safely coerces arbitrary untrusted input (including strings, malformed JSON,
 * null, undefined, or partial objects) into an AgentProposal shape without throwing.
 */
function coerceProposalInput(
  rawInput: unknown,
  project: Project
): { proposal: AgentProposal; fatalError: RuleViolation | null } {
  let obj: unknown = rawInput;
  if (typeof rawInput === 'string') {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      return {
        proposal: buildEmptyProposal(project),
        fatalError: {
          rule: 'SCHEMA',
          message: 'Proposal string was empty.',
          topic: null,
        },
      };
    }
    try {
      obj = JSON.parse(trimmed);
    } catch {
      return {
        proposal: buildEmptyProposal(project),
        fatalError: {
          rule: 'SCHEMA',
          message: 'Proposal was malformed JSON and could not be parsed.',
          topic: null,
        },
      };
    }
  }

  const record = asObject(obj);
  if (!record) {
    return {
      proposal: buildEmptyProposal(project),
      fatalError: {
        rule: 'SCHEMA',
        message: 'Proposal must be a JSON object.',
        topic: null,
      },
    };
  }

  if (Object.keys(record).length === 0) {
    return {
      proposal: buildEmptyProposal(project),
      fatalError: {
        rule: 'SCHEMA',
        message: 'Proposal was empty.',
        topic: null,
      },
    };
  }

  const rawMove = asString(record.move).trim();
  const moveValid = VALID_MOVES.has(rawMove as ProposalMove);
  const rawSiteType = asString(record.siteType).trim();
  const siteType: SiteType = VALID_SITE_TYPES.has(rawSiteType as SiteType)
    ? (rawSiteType as SiteType)
    : project.siteType || 'other';

  const found: AgentProposal['found'] = [];
  if (Array.isArray(record.found)) {
    for (const entry of record.found) {
      const f = asObject(entry);
      if (!f) continue;
      const cat = asString(f.category).trim();
      found.push({
        topic: asString(f.topic),
        title: asString(f.title),
        value: asString(f.value),
        category: VALID_CATEGORIES.has(cat as Category)
          ? (cat as Category)
          : 'feature',
        status: asString(f.status) === 'confirmed' ? 'confirmed' : 'unclear',
        quote: asString(f.quote),
        dependsOn: asStringArray(f.dependsOn),
      });
    }
  }

  const gaps: AgentProposal['gaps'] = [];
  if (Array.isArray(record.gaps)) {
    for (const entry of record.gaps) {
      const g = asObject(entry);
      if (!g) continue;
      const cat = asString(g.category).trim();
      const imp = asString(g.importance).trim();
      gaps.push({
        topic: asString(g.topic),
        title: asString(g.title),
        category: VALID_CATEGORIES.has(cat as Category)
          ? (cat as Category)
          : 'feature',
        importance: VALID_IMPORTANCES.has(imp as Importance)
          ? (imp as Importance)
          : 'important',
        dependsOn: asStringArray(g.dependsOn),
      });
    }
  }

  const conflicts: AgentProposal['conflicts'] = [];
  if (Array.isArray(record.conflicts)) {
    for (const entry of record.conflicts) {
      const c = asObject(entry);
      if (!c) continue;
      conflicts.push({
        topicA: asString(c.topicA),
        topicB: asString(c.topicB),
        explanation: asString(c.explanation),
      });
    }
  }

  const cardObj = asObject(record.card);
  const cardCat = asString(cardObj?.category).trim();
  const options: AgentProposal['card']['options'] = [];
  if (Array.isArray(cardObj?.options)) {
    for (const entry of cardObj.options) {
      const o = asObject(entry);
      if (!o) continue;
      options.push({
        label: asString(o.label),
        explain: asString(o.explain),
        consequence: asString(o.consequence),
      });
    }
  }

  const proposal: AgentProposal = {
    projectTitle: asString(record.projectTitle),
    siteType,
    reply: asString(record.reply),
    found,
    gaps,
    conflicts,
    move: moveValid ? (rawMove as ProposalMove) : 'ask',
    moveReason: asString(record.moveReason),
    card: {
      topic: asString(cardObj?.topic),
      title: asString(cardObj?.title),
      category: VALID_CATEGORIES.has(cardCat as Category)
        ? (cardCat as Category)
        : 'goal',
      prompt: asString(cardObj?.prompt),
      why: asString(cardObj?.why),
      risk: asString(cardObj?.risk),
      select: asString(cardObj?.select) === 'many' ? 'many' : 'one',
      options,
      dependsOn: asStringArray(cardObj?.dependsOn),
    },
  };

  if (!moveValid) {
    return {
      proposal,
      fatalError: {
        rule: 'SCHEMA',
        message: `Proposal move "${rawMove || '(missing)'}" is invalid.`,
        topic: null,
      },
    };
  }

  return { proposal, fatalError: null };
}

function hasScriptMismatch(text: string, clientMessages: Message[]): boolean {
  if (!text.trim() || !NON_LATIN_LETTER_PATTERN.test(text)) return false;
  const clientUsesNonLatin = clientMessages.some((m) =>
    NON_LATIN_LETTER_PATTERN.test(m.text)
  );
  return !clientUsesNonLatin;
}

/**
 * Determines importance of a found item in code:
 * matching gap's importance if present, else existing requirement's importance, else "important".
 */
export function resolveFoundImportance(
  topic: string,
  proposalGaps: AgentProposal['gaps'],
  existingReq?: Requirement
): Importance {
  const matchingGap = proposalGaps.find((g) => toKebabTopic(g.topic) === topic);
  if (matchingGap) return matchingGap.importance;
  if (existingReq) return existingReq.importance;
  return 'important';
}

/**
 * Single validation entry point for BOTH AI and fallback proposals.
 * Signature: validateProposal(project, event, proposal)
 * Returns: { ok, clean, violations: { rule, message, topic }[], blocked, valid, sanitized }
 *
 * - Never throws on bad model output (including null, {}, or malformed JSON strings).
 * - Drops bad items individually where the rest is usable.
 * - Marks `ok: false` ONLY when the proposal itself or the chosen move/card is unusable.
 */
export function validateProposal(
  project: Project,
  event: AgentEvent | null | undefined,
  rawProposal: unknown
): ValidationResult {
  void event; // Available for event-specific checks and uniform call signature
  const violations: RuleViolation[] = [];
  const blocked: string[] = [];
  let moveOrCardUnusable = false;

  const pushViolation = (
    rule: string,
    message: string,
    topic: string | null,
    opts?: { fatal?: boolean; blockedNote?: string }
  ) => {
    violations.push({ rule, message, topic });
    if (opts?.blockedNote) {
      blocked.push(opts.blockedNote);
    } else {
      blocked.push(`${rule}: ${message}`);
    }
    if (opts?.fatal) {
      moveOrCardUnusable = true;
    }
  };

  const { proposal, fatalError } = coerceProposalInput(rawProposal, project);
  if (fatalError) {
    pushViolation(fatalError.rule, fatalError.message, fatalError.topic, {
      fatal: true,
    });
    return {
      ok: false,
      clean: proposal,
      violations,
      blocked,
      valid: false,
      sanitized: proposal,
    };
  }

  const clientMessages = project.messages.filter((m) => m.role === 'client');
  const optionInspection = inspectAndCleanOptions(proposal.card.options);

  const sanitized: AgentProposal = {
    ...proposal,
    projectTitle:
      proposal.projectTitle.trim() || project.title || 'Website Project',
    reply: proposal.reply.trim(),
    found: [],
    gaps: [],
    conflicts: [],
    card: {
      ...proposal.card,
      prompt: shortenDisplayText(proposal.card.prompt, MAX_PROMPT_CHARS),
      why: shortenDisplayText(proposal.card.why, MAX_WHY_CHARS),
      risk: shortenDisplayText(proposal.card.risk, MAX_RISK_CHARS),
      options: optionInspection.cleaned,
      dependsOn: [],
    },
  };

  // Language/script guard: reject proposals written in a different non-Latin script
  if (
    hasScriptMismatch(sanitized.reply, clientMessages) ||
    hasScriptMismatch(sanitized.card.prompt, clientMessages)
  ) {
    pushViolation(
      'LANGUAGE',
      'Proposal must be written in the same language as the client messages.',
      toKebabTopic(sanitized.card.topic) || null,
      { fatal: true }
    );
  }

  const rejectedSet = new Set(project.rejectedTopics.map(toKebabTopic));

  // R1: Strict whole-word evidence check (>= 3 chars, single client message, negation guard)
  const validFoundRaw: AgentProposal['found'] = [];
  for (const item of proposal.found) {
    const topic = toKebabTopic(item.topic);
    if (!topic) {
      pushViolation(
        'R1',
        `Dropped found item with empty topic ("${item.title}").`,
        null
      );
      continue;
    }

    const quoteTrimmed = item.quote.trim();
    const normQuote = normalizeForMatch(quoteTrimmed);
    if (normQuote.length < MIN_QUOTE_LENGTH) {
      pushViolation(
        'R1',
        `Dropped "${topic}" because quote "${quoteTrimmed}" is shorter than ${MIN_QUOTE_LENGTH} characters.`,
        topic
      );
      continue;
    }

    const evidence = findQuoteEvidence(quoteTrimmed, project.messages);
    if (!evidence) {
      pushViolation(
        'R1',
        `Dropped "${topic}" because quote "${quoteTrimmed.slice(0, 60)}" was not found as whole words in any single client message.`,
        topic
      );
      continue;
    }

    if (rejectedSet.has(topic)) {
      pushViolation(
        'R5',
        `Ignored found item for rejected topic "${topic}".`,
        topic
      );
      continue;
    }

    // Negation guard: if negation appears just before the quote and neither the quote
    // nor the extracted value expresses negation, do NOT mark confirmed — flag & send to unclear.
    let status = item.status;
    if (
      evidence.negatedBeforeQuote &&
      !STARTS_WITH_NEGATION_PATTERN.test(quoteTrimmed) &&
      !STARTS_WITH_NEGATION_PATTERN.test(item.value)
    ) {
      if (status === 'confirmed') {
        pushViolation(
          'R1',
          `Negation ("${evidence.precedingClause}") appears before quote "${quoteTrimmed}" for "${topic}"; downgraded to unclear.`,
          topic
        );
      }
      status = 'unclear';
    }

    validFoundRaw.push({
      ...item,
      topic,
      title: item.title.trim() || topic.replace(/-/g, ' '),
      value: item.value.trim(),
      status,
      quote: quoteTrimmed,
      dependsOn: item.dependsOn.map(toKebabTopic).filter(Boolean),
    });
  }

  // Deduplicate gaps and ignore rejected topics (R5)
  const validGapsRaw: AgentProposal['gaps'] = [];
  const seenGapTopics = new Set<string>();
  for (const gap of proposal.gaps) {
    const topic = toKebabTopic(gap.topic);
    if (!topic || seenGapTopics.has(topic)) continue;
    if (rejectedSet.has(topic)) {
      pushViolation(
        'R5',
        `Ignored gap for rejected topic "${topic}".`,
        topic
      );
      continue;
    }
    seenGapTopics.add(topic);
    validGapsRaw.push({
      ...gap,
      topic,
      title: gap.title.trim() || topic.replace(/-/g, ' '),
      dependsOn: gap.dependsOn.map(toKebabTopic).filter(Boolean),
    });
  }

  // Build known-topic universe for dependency sanitization
  const knownTopics = new Set<string>();
  for (const r of project.requirements) knownTopics.add(toKebabTopic(r.topic));
  for (const f of validFoundRaw) knownTopics.add(f.topic);
  for (const g of validGapsRaw) knownTopics.add(g.topic);
  const rawCardTopic = toKebabTopic(proposal.card.topic);
  if (rawCardTopic) knownTopics.add(rawCardTopic);

  // Build current adjacency map from existing requirements
  const adj = new Map<string, string[]>();
  for (const r of project.requirements) {
    adj.set(
      toKebabTopic(r.topic),
      r.dependsOn
        .map(toKebabTopic)
        .filter((d) => knownTopics.has(d) && d !== r.topic)
    );
  }

  // Sanitize `found` dependencies (drop unknown topics and cycles individually)
  for (const item of validFoundRaw) {
    const { kept, dropped } = sanitizeDependsOn(
      item.topic,
      item.dependsOn,
      knownTopics,
      adj
    );
    if (dropped.length > 0) {
      pushViolation(
        'DEPS',
        `Dropped invalid or cyclic dependsOn [${dropped.join(', ')}] on "${item.topic}".`,
        item.topic
      );
    }
    sanitized.found.push({ ...item, dependsOn: kept });
  }

  // Sanitize `gaps` dependencies (drop unknown topics and cycles individually)
  for (const gap of validGapsRaw) {
    const { kept, dropped } = sanitizeDependsOn(
      gap.topic,
      gap.dependsOn,
      knownTopics,
      adj
    );
    if (dropped.length > 0) {
      pushViolation(
        'DEPS',
        `Dropped invalid or cyclic dependsOn [${dropped.join(', ')}] on "${gap.topic}".`,
        gap.topic
      );
    }
    sanitized.gaps.push({ ...gap, dependsOn: kept });
  }

  // Simulate merging `found` & `gaps` into reqMap to validate conflicts, priority & R8
  const reqMap = new Map<string, Requirement>();
  for (const r of project.requirements) {
    reqMap.set(r.topic, r);
  }

  const detectedSingleTopicConflicts: AgentProposal['conflicts'] = [];
  const seenFoundValues = new Map<string, string>();

  for (const f of sanitized.found) {
    const existing = reqMap.get(f.topic);
    if (existing?.status === 'rejected') continue;

    // Duplicate same-topic with different value within the SAME message -> conflict
    const priorInMsg = seenFoundValues.get(f.topic);
    if (priorInMsg && !sameMeaningValue(priorInMsg, f.value)) {
      detectedSingleTopicConflicts.push({
        topicA: f.topic,
        topicB: f.topic,
        explanation: `Two conflicting values were given for "${f.topic}": "${priorInMsg}" and "${f.value}".`,
      });
      continue;
    }
    seenFoundValues.set(f.topic, f.value);

    // Existing confirmed topic with a different value -> do NOT overwrite; create conflict
    if (
      existing &&
      existing.status === 'confirmed' &&
      !sameMeaningValue(existing.value, f.value)
    ) {
      detectedSingleTopicConflicts.push({
        topicA: f.topic,
        topicB: f.topic,
        explanation: `"${f.title}" was previously "${existing.value}" and is now stated as "${f.value}".`,
      });
      continue;
    }

    // Same meaning as existing -> keep original unchanged
    if (existing && sameMeaningValue(existing.value, f.value)) {
      continue;
    }

    reqMap.set(f.topic, {
      id: existing?.id ?? `sim_${f.topic}`,
      topic: f.topic,
      title: f.title,
      value: f.value,
      category: f.category,
      status: f.status,
      importance: resolveFoundImportance(f.topic, sanitized.gaps, existing),
      source: { kind: 'client_quote', quote: f.quote, messageId: 'sim' },
      dependsOn: f.dependsOn,
      scope: existing?.scope ?? 'original',
      turn: project.revision,
    });
  }

  // Merge gaps: preserve existing missing blockers so omitting them cannot bypass R5/R8
  const foundTopicSet = new Set(sanitized.found.map((f) => f.topic));
  const gapTopicSet = new Set(sanitized.gaps.map((g) => g.topic));
  for (const [topic, req] of Array.from(reqMap.entries())) {
    if (
      req.status === 'missing' &&
      req.importance !== 'blocker' &&
      !gapTopicSet.has(topic) &&
      !foundTopicSet.has(topic)
    ) {
      reqMap.delete(topic);
    }
  }
  for (const g of sanitized.gaps) {
    const existing = reqMap.get(g.topic);
    if (!existing) {
      reqMap.set(g.topic, {
        id: `sim_${g.topic}`,
        topic: g.topic,
        title: g.title,
        value: null,
        category: g.category,
        status: 'missing',
        importance: g.importance,
        source: { kind: 'none', quote: null, messageId: null },
        dependsOn: g.dependsOn,
        scope: 'original',
        turn: project.revision,
      });
    } else if (existing.status === 'missing') {
      reqMap.set(g.topic, {
        ...existing,
        importance: g.importance,
        dependsOn: g.dependsOn,
      });
    }
  }

  // Validate proposed conflicts: BOTH topics must exist and be confirmed or unclear
  const rawConflicts = [...proposal.conflicts, ...detectedSingleTopicConflicts];
  const seenConflictKeys = new Set<string>();
  for (const c of rawConflicts) {
    const topicA = toKebabTopic(c.topicA);
    const topicB = toKebabTopic(c.topicB) || topicA;
    const explanation = c.explanation.trim();
    if (!topicA || !explanation) continue;

    const reqA = reqMap.get(topicA);
    const reqB = reqMap.get(topicB);
    const eligibleA =
      reqA && (reqA.status === 'confirmed' || reqA.status === 'unclear');
    const eligibleB =
      reqB && (reqB.status === 'confirmed' || reqB.status === 'unclear');

    if (!eligibleA || !eligibleB) {
      pushViolation(
        'CONFLICT',
        `Ignored conflict (${topicA}, ${topicB}) because both topics must exist and be confirmed or unclear.`,
        topicA
      );
      continue;
    }

    const pairKey =
      topicA <= topicB ? `${topicA}::${topicB}` : `${topicB}::${topicA}`;
    if (seenConflictKeys.has(pairKey)) continue;
    seenConflictKeys.add(pairKey);

    sanitized.conflicts.push({ topicA, topicB, explanation });
  }

  const simulatedConflicts: Conflict[] = [
    ...project.conflicts,
    ...sanitized.conflicts
      .filter((c) => {
        const storedB = c.topicB === c.topicA ? null : c.topicB;
        return !project.conflicts.some(
          (existing) =>
            existing.status === 'open' &&
            ((existing.topicA === c.topicA && existing.topicB === storedB) ||
              (storedB !== null &&
                existing.topicA === storedB &&
                existing.topicB === c.topicA))
        );
      })
      .map((c, idx) => ({
        id: `sim_c_${idx}`,
        topicA: c.topicA,
        topicB: c.topicB === c.topicA ? null : c.topicB,
        valueA: '',
        valueB: '',
        explanation: c.explanation,
        status: 'open' as const,
      })),
  ];

  const simulatedProject: Project = {
    ...project,
    requirements: Array.from(reqMap.values()),
    conflicts: simulatedConflicts,
  };

  const progress = computeProgress(simulatedProject);
  const priority = getPrioritySnapshot(simulatedProject);
  const openConflictCount = simulatedConflicts.filter(
    (c) => c.status === 'open'
  ).length;

  // Sanitize card topic & dependsOn
  const cardTopic = toKebabTopic(sanitized.card.topic);
  if (cardTopic) {
    sanitized.card.topic = cardTopic;
    const { kept, dropped } = sanitizeDependsOn(
      cardTopic,
      proposal.card.dependsOn,
      knownTopics,
      new Map(adj)
    );
    if (dropped.length > 0) {
      pushViolation(
        'DEPS',
        `Dropped invalid or cyclic dependsOn [${dropped.join(', ')}] on card "${cardTopic}".`,
        cardTopic
      );
    }
    sanitized.card.dependsOn = kept;
  }

  // R8: Force finish after MAX_QUESTIONS (unless resolving an open conflict)
  if (progress.questionsAsked >= MAX_QUESTIONS && sanitized.move !== 'finish') {
    if (openConflictCount === 0) {
      blocked.push(
        `R8: Forced finish after ${MAX_QUESTIONS} questions were asked.`
      );
      sanitized.move = 'finish';
      sanitized.moveReason = `Reached the ${MAX_QUESTIONS}-question limit. Remaining open items are listed as To be confirmed.`;
      sanitized.card = emptyProposalCard(sanitized.card.category);
    }
  }

  // Auto-finish when canFinish is true and only "nice" gaps remain
  const onlyNiceOpen =
    openConflictCount === 0 &&
    priority.blockerTopics.length === 0 &&
    priority.unclearTopics.length === 0 &&
    priority.importantTopics.length === 0;

  if (
    sanitized.move === 'ask' &&
    canFinish(simulatedProject) &&
    onlyNiceOpen
  ) {
    blocked.push(
      'R8: Finished automatically because canFinish is true and only nice-to-have gaps remain.'
    );
    sanitized.move = 'finish';
    sanitized.moveReason =
      'All required and important decisions are settled or deferred; only nice-to-have items remain.';
    sanitized.card = emptyProposalCard(sanitized.card.category);
  }

  const existingTopicReq = cardTopic ? reqMap.get(cardTopic) : undefined;

  // R3 & R4 checks for `ask`
  if (sanitized.move === 'ask') {
    if (!cardTopic) {
      pushViolation(
        'R3',
        'Ask card requires a non-empty kebab-case topic.',
        null,
        { fatal: true }
      );
    }
    if (!sanitized.card.prompt) {
      pushViolation('R3', 'Ask card requires a non-empty prompt.', cardTopic || null, {
        fatal: true,
      });
    }
    if (!sanitized.card.why) {
      pushViolation('R3', 'Ask card requires a non-empty why line.', cardTopic || null, {
        fatal: true,
      });
    }
    if (!sanitized.card.risk) {
      pushViolation('R3', 'Ask card requires a one-sentence risk.', cardTopic || null, {
        fatal: true,
      });
    }
    const dupCard = findNearDuplicatePrompt(sanitized.card.prompt, project.cards);
    if (dupCard) {
      pushViolation(
        'R3',
        `Prompt is too similar to earlier question "${dupCard.prompt}".`,
        cardTopic || null,
        { fatal: true }
      );
    }
    if (optionInspection.disallowedLabels.length > 0) {
      pushViolation(
        'R3',
        `Omit disallowed option label(s) [${optionInspection.disallowedLabels.join(', ')}] (other, not sure, all, or none).`,
        cardTopic || null,
        { fatal: true }
      );
    }
    if (optionInspection.duplicateLabels.length > 0) {
      pushViolation(
        'R3',
        `Option labels must differ after lower-casing and trimming (duplicate: ${optionInspection.duplicateLabels.join(', ')}).`,
        cardTopic || null,
        { fatal: true }
      );
    }
    if (optionInspection.incompleteCount > 0) {
      pushViolation(
        'R3',
        `Every option must include non-empty label, explain, and consequence (${optionInspection.incompleteCount} incomplete).`,
        cardTopic || null,
        { fatal: true }
      );
    }
    if (
      sanitized.card.options.length < 3 ||
      sanitized.card.options.length > 5
    ) {
      pushViolation(
        'R3',
        `Question card must have 3 to 5 distinct options (got ${sanitized.card.options.length}).`,
        cardTopic || null,
        { fatal: true }
      );
    }
    if (
      existingTopicReq &&
      (existingTopicReq.status === 'confirmed' ||
        existingTopicReq.status === 'deferred' ||
        existingTopicReq.status === 'rejected')
    ) {
      pushViolation(
        existingTopicReq.status === 'rejected' ? 'R5' : 'R4',
        `Cannot ask about topic "${cardTopic}" because it is already ${existingTopicReq.status}.`,
        cardTopic || null,
        { fatal: true }
      );
    } else if (rejectedSet.has(cardTopic)) {
      pushViolation(
        'R5',
        `Cannot ask about rejected topic "${cardTopic}".`,
        cardTopic || null,
        { fatal: true }
      );
    }
  }

  // R4 & R5 checks for `suggest`
  if (sanitized.move === 'suggest') {
    const suggestGate = canSuggest(simulatedProject);
    if (!suggestGate.allowed) {
      pushViolation('R5', suggestGate.reason ?? 'Suggestion is not allowed right now.', cardTopic || null, { fatal: true });
    }
    if (!cardTopic) {
      pushViolation(
        'R5',
        'Suggestion card requires a non-empty topic.',
        null,
        { fatal: true }
      );
    }
    if (rejectedSet.has(cardTopic)) {
      pushViolation(
        'R5',
        `Cannot suggest rejected topic "${cardTopic}".`,
        cardTopic || null,
        { fatal: true }
      );
    } else if (
      existingTopicReq &&
      (existingTopicReq.status === 'confirmed' ||
        existingTopicReq.status === 'deferred' ||
        existingTopicReq.status === 'rejected')
    ) {
      pushViolation(
        existingTopicReq.status === 'rejected' ? 'R5' : 'R4',
        `Cannot suggest topic "${cardTopic}" because it is already ${existingTopicReq.status}.`,
        cardTopic || null,
        { fatal: true }
      );
    }
    if (!sanitized.card.prompt) {
      pushViolation(
        'R5',
        'Suggestion card requires a non-empty prompt.',
        cardTopic || null,
        { fatal: true }
      );
    }
    if (!sanitized.card.why) {
      pushViolation(
        'R5',
        'Suggestion card requires a non-empty why line.',
        cardTopic || null,
        { fatal: true }
      );
    }
    if (!sanitized.card.risk) {
      pushViolation(
        'R5',
        'Suggestion card requires a non-empty risk line.',
        cardTopic || null,
        { fatal: true }
      );
    }
    const dupCard = findNearDuplicatePrompt(sanitized.card.prompt, project.cards);
    if (dupCard) {
      pushViolation(
        'R3',
        `Suggestion prompt is too similar to earlier card "${dupCard.prompt}".`,
        cardTopic || null,
        { fatal: true }
      );
    }
    if (proposal.card.options.length > 0) {
      pushViolation(
        'R5',
        'Suggestion card must have no options.',
        cardTopic || null,
        { fatal: true }
      );
    }
    const hasConfirmedDep = sanitized.card.dependsOn.some(
      (dep) => reqMap.get(dep)?.status === 'confirmed'
    );
    if (!hasConfirmedDep) {
      pushViolation(
        'R5',
        'Suggestion card must name at least one confirmed topic in dependsOn.',
        cardTopic || null,
        { fatal: true }
      );
    }
    sanitized.card.options = [];
  }

  if (sanitized.move === 'resolve_conflict') {
    if (openConflictCount === 0) {
      pushViolation(
        'CONFLICT',
        'Move is resolve_conflict, but no open conflict exists.',
        null,
        { fatal: true }
      );
    }
    sanitized.card = emptyProposalCard(sanitized.card.category);
  }

  if (sanitized.move === 'finish') {
    if (!canFinish(simulatedProject)) {
      const openBlockers = getFinishBlockers(simulatedProject);
      pushViolation(
        'R8',
        `Cannot finish yet. Open items: ${openBlockers.join(', ')}.`,
        null,
        { fatal: true }
      );
    }
    sanitized.card = emptyProposalCard(sanitized.card.category);
  }

  // Strict Priority Order Enforcement
  if (!progress.forcedFinish) {
    let chosenRank = PRIORITY_RANK.finish;
    if (sanitized.move === 'resolve_conflict') {
      chosenRank = PRIORITY_RANK.open_conflict;
    } else if (sanitized.move === 'suggest') {
      chosenRank = PRIORITY_RANK.suggestion;
    } else if (sanitized.move === 'finish') {
      chosenRank = PRIORITY_RANK.finish;
    } else if (sanitized.move === 'ask') {
      if (priority.blockerTopics.includes(cardTopic)) {
        chosenRank = PRIORITY_RANK.blocker_gap;
      } else if (priority.unclearTopics.includes(cardTopic)) {
        chosenRank = PRIORITY_RANK.unclear_item;
      } else if (priority.importantTopics.includes(cardTopic)) {
        chosenRank = PRIORITY_RANK.important_gap;
      } else if (existingTopicReq?.status === 'unclear') {
        chosenRank = PRIORITY_RANK.unclear_item;
      } else if (
        existingTopicReq?.status === 'missing' &&
        existingTopicReq.importance === 'blocker'
      ) {
        chosenRank = PRIORITY_RANK.blocker_gap;
      } else if (
        existingTopicReq?.status === 'missing' &&
        existingTopicReq.importance === 'important'
      ) {
        chosenRank = PRIORITY_RANK.important_gap;
      } else if (
        existingTopicReq?.status === 'missing' &&
        existingTopicReq.importance === 'nice'
      ) {
        chosenRank = PRIORITY_RANK.finish;
      } else {
        chosenRank = PRIORITY_RANK.important_gap;
      }
    }

    const requiredPriorityOpen =
      priority.level !== 'suggestion' && priority.level !== 'finish';
    if (requiredPriorityOpen && chosenRank > priority.rank) {
      const expectedTarget = priority.topTopic
        ? `${priority.level} ("${priority.topTopic}")`
        : priority.level;
      pushViolation(
        'PRIORITY',
        `Must handle ${expectedTarget} before move "${sanitized.move}"${
          cardTopic ? ` on "${cardTopic}"` : ''
        }.`,
        cardTopic || priority.topTopic || null,
        { fatal: true }
      );
    }
  }

  const ok = !moveOrCardUnusable;
  return {
    ok,
    clean: sanitized,
    violations,
    blocked,
    valid: ok,
    sanitized,
  };
}

function isDevEnvironment(): boolean {
  try {
    if (typeof process !== 'undefined' && process.env?.NODE_ENV) {
      return process.env.NODE_ENV !== 'production';
    }
  } catch {
    // Browser environment without process global
  }
  return false;
}

/**
 * Whole-project invariant check run after every reducer change and before approval.
 * Checks:
 *  1. Unique requirement topics
 *  2. No confirmed item without a source
 *  3. No dependsOn cycles (or unknown/self dependencies)
 *  4. At most one open card
 *  5. No rejected topic active in the brief
 *  6. Every added item is labelled (scope: 'added' and non-empty title)
 *
 * In development: logs failures loudly via console.error.
 * In production (or when repair: true): repairs safely preserving client data and records it in the log.
 */
export function checkProject(
  project: Project,
  options?: { isDev?: boolean; repair?: boolean }
): ProjectCheckResult {
  const isDev = options?.isDev ?? isDevEnvironment();
  const shouldRepair = options?.repair ?? true;
  const issues: RuleViolation[] = [];
  const repairNotes: string[] = [];

  // 1. Unique requirement topics
  const byTopic = new Map<string, Requirement>();
  const duplicateTopics: string[] = [];
  for (const req of project.requirements) {
    const key = toKebabTopic(req.topic) || req.topic;
    if (!byTopic.has(key)) {
      byTopic.set(key, { ...req, topic: key });
      continue;
    }
    duplicateTopics.push(key);
    const prev = byTopic.get(key)!;
    // Prefer confirmed > unclear > deferred > missing > rejected, then later turn
    const rank = (s: Requirement['status']) =>
      s === 'confirmed' ? 5 : s === 'unclear' ? 4 : s === 'deferred' ? 3 : s === 'missing' ? 2 : s === 'suggested' ? 1 : 0;
    if (rank(req.status) > rank(prev.status) || (rank(req.status) === rank(prev.status) && req.turn >= prev.turn)) {
      byTopic.set(key, { ...req, topic: key });
    }
  }
  if (duplicateTopics.length > 0) {
    issues.push({
      rule: 'INV_UNIQUE_TOPIC',
      message: `Duplicate requirement topic(s): ${Array.from(new Set(duplicateTopics)).join(', ')}.`,
      topic: duplicateTopics[0],
    });
    repairNotes.push(`Deduplicated topic(s): ${Array.from(new Set(duplicateTopics)).join(', ')}.`);
  }

  let nextReqs = Array.from(byTopic.values());
  const rejectedSet = new Set(project.rejectedTopics.map(toKebabTopic));

  // 2. No confirmed item without a source
  nextReqs = nextReqs.map((r) => {
    const hasSource =
      r.source.kind !== 'none' &&
      Boolean(r.source.quote?.trim() || r.source.messageId?.trim());
    if (r.status === 'confirmed' && !hasSource) {
      issues.push({
        rule: 'INV_CONFIRMED_SOURCE',
        message: `Confirmed topic "${r.topic}" is missing a source.`,
        topic: r.topic,
      });
      repairNotes.push(`Downgraded sourceless confirmed topic "${r.topic}" to unclear.`);
      return shouldRepair ? { ...r, status: 'unclear' as const } : r;
    }
    return r;
  });

  // 5. No rejected topic active in the brief
  nextReqs = nextReqs.map((r) => {
    if (rejectedSet.has(toKebabTopic(r.topic)) && r.status !== 'rejected') {
      issues.push({
        rule: 'INV_REJECTED_IN_BRIEF',
        message: `Rejected topic "${r.topic}" appeared with active status "${r.status}".`,
        topic: r.topic,
      });
      repairNotes.push(`Restored rejected status on "${r.topic}".`);
      return shouldRepair ? { ...r, status: 'rejected' as const } : r;
    }
    return r;
  });

  // 6. Every added item labelled
  nextReqs = nextReqs.map((r) => {
    if (r.scope === 'added' && !r.title.trim()) {
      issues.push({
        rule: 'INV_ADDED_LABEL',
        message: `Added requirement "${r.topic}" is missing a label/title.`,
        topic: r.topic,
      });
      repairNotes.push(`Restored label on added topic "${r.topic}".`);
      return shouldRepair ? { ...r, title: r.topic.replace(/-/g, ' ') } : r;
    }
    return r;
  });

  // 3. No dependsOn cycles (or unknown/self dependencies)
  const knownTopics = new Set(nextReqs.map((r) => toKebabTopic(r.topic)));
  if (hasCycle(nextReqs)) {
    issues.push({
      rule: 'INV_DEP_CYCLE',
      message: 'Requirement dependsOn graph contains a cycle.',
      topic: null,
    });
  }
  const adj = new Map<string, string[]>();
  nextReqs = nextReqs.map((r) => {
    const { kept, dropped } = sanitizeDependsOn(r.topic, r.dependsOn, knownTopics, adj);
    if (dropped.length > 0) {
      issues.push({
        rule: 'INV_DEP_INVALID',
        message: `Topic "${r.topic}" had invalid/cyclic dependsOn: [${dropped.join(', ')}].`,
        topic: r.topic,
      });
      repairNotes.push(`Removed invalid/cyclic dependsOn [${dropped.join(', ')}] from "${r.topic}".`);
    }
    return shouldRepair ? { ...r, dependsOn: kept } : r;
  });

  // 4. At most one open card
  let nextCards = project.cards;
  const openCardIndexes: number[] = [];
  for (let i = 0; i < project.cards.length; i++) {
    if (project.cards[i].status === 'open') openCardIndexes.push(i);
  }
  if (openCardIndexes.length > 1) {
    issues.push({
      rule: 'INV_ONE_OPEN_CARD',
      message: `Project has ${openCardIndexes.length} open cards; at most 1 is allowed.`,
      topic: project.cards[openCardIndexes[openCardIndexes.length - 1]].topic,
    });
    const keepIndex = openCardIndexes[openCardIndexes.length - 1];
    repairNotes.push(`Superseded ${openCardIndexes.length - 1} extra open card(s).`);
    if (shouldRepair) {
      nextCards = project.cards.map((c, idx) =>
        c.status === 'open' && idx !== keepIndex
          ? { ...c, status: 'superseded' as const }
          : c
      );
    }
  }

  if (issues.length === 0) {
    return { ok: true, issues: [], project };
  }

  if (isDev) {
    console.error('[BriefReady checkProject]', issues);
  }

  if (!shouldRepair) {
    return { ok: false, issues, project };
  }

  const now = new Date().toISOString();
  const repairLog: LogEntry = {
    id: `log_check_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    turn: project.revision,
    event: 'project.check',
    observed: `checkProject detected ${issues.length} invariant issue(s).`,
    decision: 'blocked',
    reason: `Safe repair applied: ${repairNotes.join(' ')}`,
    at: now,
  };

  return {
    ok: false,
    issues,
    project: {
      ...project,
      requirements: nextReqs,
      cards: nextCards,
      log: [...project.log, repairLog],
    },
  };
}
