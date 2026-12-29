// Reads amounts, lengths of time, dates and counts, so "25k" and "₹25,000" are one value. Plain code only, no AI.
// Adapted from the team's Python engine (engine/values.py).
import type { Category } from "@/lib/state/project";

const UNITS: Record<string, number> = { k: 1e3, hundred: 100, thousand: 1e3, lac: 1e5, lacs: 1e5, lakh: 1e5, lakhs: 1e5, crore: 1e7, crores: 1e7, million: 1e6 };
const WORDS = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(" ");
const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const SPAN: Record<string, number> = { day: 1, week: 7, month: 30 };
const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";

/** The same value written one way: "Rs. 25k" and "₹25,000" become "25000", "two weeks" becomes "14days", "March 14th" becomes "14/3". */
export function canonical(text: string): string {
  return text
    .toLowerCase()
    .replace(/(\d),(?=\d)/g, "$1")
    .replace(/₹|\brs\b\.?|\binr\b|\brupees?\b|\/-/g, " ")
    .replace(new RegExp(`\\b(${WORDS.join("|")})\\b`, "g"), (w) => String(WORDS.indexOf(w)))
    .replace(/(\d+(?:\.\d+)?)\s*(k|hundred|thousand|lacs?|lakhs?|crores?|million)\b/g, (_, n: string, unit: string) => String(Math.round(Number(n) * UNITS[unit])))
    .replace(/\ban? (?=(?:day|week|month)\b)/g, "1 ")
    .replace(/(\d+)[\s-]*(day|week|month)s?\b/g, (_, n: string, unit: string) => `${Number(n) * SPAN[unit]}days`)
    .replace(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ${MONTH}\\b`, "g"), (_, d: string, m: string) => `${Number(d)}/${MONTHS.indexOf(m.slice(0, 3)) + 1}`)
    .replace(new RegExp(`\\b${MONTH} (\\d{1,2})(?:st|nd|rd|th)?\\b`, "g"), (_, m: string, d: string) => `${Number(d)}/${MONTHS.indexOf(m.slice(0, 3)) + 1}`)
    .replace(/\b(?:within|in|by|on|the|a|an)\b/g, " ")
    .replace(/[^\p{L}\p{M}\p{N}/.$€£%]+/gu, " ")
    .replace(/\.(?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const figures = (text: string) => canonical(text).match(/\d+(?:\.\d+)?(?:days|\/\d+)?/g) ?? [];

/** Words that change what an amount or a date covers, so equal figures are not enough. */
const TERMS = /\b(?:excluding|including|excludes?|includes?|plus|except|without|only|per|each|every|advance|deposit|less|more|below|above|under|over|minimum|maximum|max|min|up ?to|at least|at most|after|before|from|not|no)\b/gi;
const terms = (s: string) => [...new Set(s.toLowerCase().match(TERMS) ?? [])].sort().join();
export const currency = (s: string) => (/₹|\brs\b|\binr\b|rupee/i.test(s) ? "₹" : (s.match(/[$€£]/)?.[0] ?? ""));

/** True when two statements about money or time give the same value under the same terms. */
export function sameValue(category: Category, a: string, b: string): boolean {
  if (canonical(a) === canonical(b) && currency(a) === currency(b)) return true;
  if (category !== "budget" && category !== "timeline") return false;
  if (currency(a) && currency(b) && currency(a) !== currency(b)) return false;
  // "in 14 days, not 28" drops the old value, so only a plain statement is compared.
  const [x, y] = [figures(a), figures(b)];
  return x.length > 0 && x.join() === y.join() && terms(a) === terms(b);
}

/** True when every figure in a sentence can be found in the words it is based on. */
export function figuresHold(claim: string, source: string): boolean {
  const known = new Set(figures(source));
  // "One" is mostly just a word, as in "one website".
  return figures(claim).every((f) => f === "1" || known.has(f));
}

/** True when two sentences share most of their words, so the same point is recognised under a new name. */
export function alike(a: string, b: string): boolean {
  const words = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []);
  const [x, y] = [words(a), words(b)];
  return x.size > 0 && y.size > 0 && [...x].filter((w) => y.has(w)).length >= 0.7 * Math.min(x.size, y.size);
}

const NOT_SURE = new Set(["idk", "dont know", "do not know", "not sure", "no idea", "later", "decide later", "will decide later", "tell later", "will tell later", "skip", "maybe later", "not decided", "havent decided", "will think", "let think", "will see", "theriyathu", "theriyala", "தெரியாது", "தெரியவில்லை", "பிறகு சொல்கிறேன்", "pata nahi", "पता नहीं"]);
const PADDING = new Set("i we well ill im am are you me us yet really right now still just honestly about that this it so ok hmm hm sorry sir madam bro please thanks thank".split(" "));

/** The whole reply says only that nothing has been decided. */
export function isNotSure(text: string): boolean {
  const words = text.toLowerCase().replace(/['’]/g, "").match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  return NOT_SURE.has(words.filter((w) => !PADDING.has(w)).join(" "));
}

/** The client puts a decision off, such as "the lining we will decide later". */
export const putsOff = (quote: string) =>
  /\b(?:decide|confirm|finali[sz]e|choose|let you know|tell you|think about (?:it|that|this))\b[^.!?]*\b(?:later|afterwards|next (?:week|month|time)|soon)\b|\blater\b[^.!?]*\b(?:decide|confirm|finali[sz]e|choose|tell you|let you know)\b/i.test(quote);
/** Weaker words that mean the same only as a reply to a question. */
export const isUnsure = (quote: string) => /\b(?:not (?:really )?sure|no idea|(?:don[’']?t|do not) know|haven[’']?t decided|not decided|(?:we(?:[’']ll| will)|will) see)\b/i.test(quote);
