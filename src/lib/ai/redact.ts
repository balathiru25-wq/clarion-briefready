// Removes emails and phone numbers before text leaves the server. Prices and dates are kept.
// Carried over from the Google AI Studio prototype.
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

const NOT_TEXT = /^(?:id|at|revision|createdAt|updatedAt|.*Id|.*At)$/;
/** The same rule for everything in a request, so private details never leave the browser. */
export function redactBody<T>(value: T, key = ''): T {
  if (typeof value === 'string') return (NOT_TEXT.test(key) ? value : redactPii(value)) as T;
  if (Array.isArray(value)) return value.map((v) => redactBody(v, key)) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redactBody(v, k)])) as T;
  return value;
}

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

