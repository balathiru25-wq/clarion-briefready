/**
 * PII redaction (emails & phone numbers, including Indian formats) while
 * preserving prices ("Rs 1,50,000"), dates, years, and quantities.
 * Also provides safe operational logging and prompt-injection delimiters.
 */

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

// Indian mobile numbers (+91 / 0 / bare 10-digit starting 6-9), Indian landlines (STD 0XX-XXXXXXX),
// and international phone formats with explicit + or parentheses or hyphen groups.
// Explicitly uses negative lookbehind/lookahead to avoid matching currency/prices like
// "Rs 1,50,000", "₹1,50,000", "$1,250,000", or ISO/slash dates like "2026-12-28".
const PHONE_PATTERNS: RegExp[] = [
  // +91 or +country code formatted numbers: e.g. +91 98765 43210, +91-9876543210, +1 (555) 123-4567
  /(?<![A-Za-z0-9])\+\d{1,3}[\s.-]?(?:\(\d{2,5}\)[\s.-]?)?\d{2,5}[\s.-]?\d{3,5}(?:[\s.-]?\d{1,5})?(?![0-9]|,\d)/g,
  // Parenthesized area code numbers: e.g. (555) 123-4567, (022) 2645 1234
  /(?<![A-Za-z0-9])\(\d{2,5}\)[\s.-]?\d{3,5}[\s.-]?\d{3,5}(?![0-9]|,\d)/g,
  // Indian landline with STD code starting with 0: e.g. 022-26451234, 080 4123 4567, 011-2345-6789
  /(?<![A-Za-z0-9/$₹€£])0\d{2,4}[\s-]\d{3,4}[\s-]?\d{3,4}(?![0-9]|,\d)/g,
  // Indian 10-digit mobile with optional leading 0 or 91: e.g. 9876543210, 98765 43210, 98765-43210, 09876543210, 919876543210
  /(?<![A-Za-z0-9/$₹€£])(?:91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?![0-9]|,\d)/g,
  // Standard hyphenated US/intl 10-digit: 555-123-4567 or 555.123.4567
  /(?<![A-Za-z0-9/-])\d{3}[-.]\d{3}[-.]\d{4}(?![0-9/-]|,\d)/g,
];

// Matches currency strings or comma-grouped prices so we protect them first
const PROTECTED_CURRENCY_OR_DATE =
  /(?:(?:Rs\.?|INR|USD|EUR|GBP|₹|\$|€|£)\s*\d[\d,]*(?:\.\d+)?|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b|\b\d{1,3}(?:,\d{2,3})+\b)/gi;

export function redactPii(text: string): string {
  if (!text) return '';

  // Step 1: Temporarily shield prices, comma-grouped numbers, and dates
  const shielded: string[] = [];
  let working = text.replace(PROTECTED_CURRENCY_OR_DATE, (match) => {
    const token = `__BR_KEEP_${shielded.length}__`;
    shielded.push(match);
    return token;
  });

  // Step 2: Replace emails
  working = working.replace(EMAIL_REGEX, '[email]');

  // Step 3: Replace phone numbers (skipping shielded tokens)
  for (const pattern of PHONE_PATTERNS) {
    working = working.replace(pattern, (match) => {
      // Extra guard: require at least 8 digits total to be a phone number
      const digits = match.replace(/\D/g, '');
      if (digits.length < 8 || digits.length > 15) return match;
      // Guard: skip year ranges like 2024-2026
      if (/^\d{4}-\d{4}$/.test(match.trim())) return match;
      return '[phone]';
    });
  }

  // Step 4: Restore shielded prices and dates
  working = working.replace(/__BR_KEEP_(\d+)__/g, (_m, idx) => {
    return shielded[Number(idx)] ?? '';
  });

  return working;
}

/**
 * Wraps untrusted client text inside unambiguous XML-style data delimiters
 * and neutralizes any attempt to close the delimiter from within client input.
 */
export function wrapClientData(text: string): string {
  const safe = text.replace(/<\/?\s*client_data\s*>/gi, '[delimiter]');
  return `<client_data>${safe}</client_data>`;
}

/**
 * Extracts rule identifiers (e.g. R1, R3, R4, R5, R8) from validator violations
 * so logs record ONLY violated rule names — never message text or quotes.
 */
export function extractRuleNames(messages: string[]): string[] {
  const names = new Set<string>();
  for (const msg of messages) {
    const match = msg.match(/\b(R[1-9]|R10)\b/);
    if (match) {
      names.add(match[1]);
    } else if (/conflict/i.test(msg)) {
      names.add('CONFLICT_RULE');
    } else if (/schema|zod|json/i.test(msg)) {
      names.add('SCHEMA');
    } else {
      names.add('VALIDATION');
    }
  }
  return Array.from(names);
}

/**
 * Redacts potential secrets from diagnostic strings.
 */
export function sanitizeErrorCode(err: unknown): string {
  if (!err) return 'unknown';
  const raw = err instanceof Error ? err.message : String(err);
  if (/timed?\s*out/i.test(raw)) return 'timeout';
  if (/429|RESOURCE_EXHAUSTED|quota|rate/i.test(raw)) return 'rate_limit_429';
  if (/503|UNAVAILABLE|overloaded/i.test(raw)) return 'unavailable_503';
  if (/400|INVALID_ARGUMENT/i.test(raw)) return 'bad_request_400';
  if (/401|UNAUTHENTICATED|API_KEY_INVALID/i.test(raw)) return 'auth_401';
  if (/403|PERMISSION_DENIED/i.test(raw)) return 'forbidden_403';
  if (/circuit/i.test(raw)) return 'circuit_open';
  if (/not configured/i.test(raw)) return 'missing_key';
  if (/JSON|Unexpected token|ZodError/i.test(raw)) return 'invalid_output';
  return 'upstream_error';
}

export interface TurnLogMeta {
  turn: number;
  durationMs: number;
  model: string;
  mode: 'ai' | 'basic';
  inputTokens?: number | null;
  outputTokens?: number | null;
  violatedRules?: string[];
  errorCode?: string;
}

/**
 * Strict safe logger: logs ONLY turn number, duration, model, mode,
 * token counts, violated rule names, and coarse error code.
 * NEVER logs client text, prompts, replies, or API keys.
 */
export function logSafeTurn(meta: TurnLogMeta): void {
  const payload: Record<string, unknown> = {
    turn: meta.turn,
    durationMs: meta.durationMs,
    model: meta.model,
    mode: meta.mode,
    inputTokens: meta.inputTokens ?? null,
    outputTokens: meta.outputTokens ?? null,
    violatedRules: meta.violatedRules ?? [],
  };
  if (meta.errorCode) {
    payload.errorCode = meta.errorCode;
  }
  console.info('[briefready.turn]', JSON.stringify(payload));
}
