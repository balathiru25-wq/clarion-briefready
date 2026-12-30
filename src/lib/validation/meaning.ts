// A real quote can still prove the opposite: "online payment" is in "we don't need online payment".
// These rules look at the words around a quote. They never confirm anything, they only hold a claim back.
import { keyWords } from "./claims";
import { isEvidence } from "./evidence";
import { canonical, isNotSure } from "./values";

const NEGATIVE = new Set("no not never without dont doesnt didnt wont cannot cant isnt arent wouldnt shouldnt neednt neither nor avoid skip forget except nahi nahin vendam vendaam venda venam venaam illa illai thevaiillai thevaiyillai नहीं नही मत வேண்டாம் வேணாம் இல்லை தேவையில்லை".split(" "));
const NOT_REALLY_NEGATIVE = /\b(?:not only|not just|no problem|no issues?|why not|no hurry|no rush|no doubt|without fail|(?:no|not) (?:later|more|less|fewer|earlier) than|dont (?:forget|miss|hesitate|worry))\b/gi;
const UNCERTAIN = /\b(?:maybe|may be|perhaps|might|possibly|probably|not (?:really |yet )?(?:sure|certain)|unsure|no idea|dont know|thinking|can wait|on hold|hold off|postpone\w*|i guess|if possible|if (?:the |our |my )?budget|if we can|would be nice|some ?day|in (?:the )?future|later on|(?:add|include|have|do|see|think) .*\blater|havent decided|not decided|oru ?vela|pa+(?:k|r)k?alam|theriy?(?:ala|ale|athu|adhu|avillai)|yosi\w+|(?:aprom|apram|apparam|appuram|pinnadi) (?:sol|pa|yosi|decide|mudivu|add)\w*|shay?ad|dekhte|dekhenge|pata nahi|baad (?:me|mein))\b/i;
const UNCERTAIN_WORD = /ஒருவேளை|பார்க்கலாம்|பார்ப்போம்|யோசி|தெரியல|தெரியாது|தெரியவில்லை|பிறகு|அப்புறம்|शायद|देखते|देखेंगे|पता नहीं|बाद में/;
const CONDITION = /\b(?:if|unless|provided|as long as|depend(?:s|ing) on|subject to|only when)\b/i;
const COMPARES = /\b(?:similar to|same as|inspired by|copy of|(?<!(?:would|d|i|we|you|they|look|looks|feel|feels|also|really|clients|customers) )like(?! (?:i|we|you) (?:said|told|mentioned|wrote)| \d)|mathiri|maathiri|madhiri|maari|jaisa|jaise)\b|மாதிரி|போல|जैस/i;
const QUESTION = /^(?:(?:hi|hello|hey|ok|so|and|also)\W+)*(?:how|what|which|when|where|why|who|should|does|do (?:we|you)|is there|are there)\b/i;

/** In "by 12 March, not 28 March" the "not" only drops the old value. "Payment, not now" is a real no. */
const INSTEAD_OF = /,\s*not\s+(?!(?:now|yet|sure|needed|required|necessary|really|at all|today|this|interested|for|important|possible)\b)[^.,;!?\n]+/gi;

/** "Leave the gallery out". The words in between stop at the end of a phrase. */
const OUT = "(?:leave|leaving|left)\\s+(?:[^\\s.,;!?]+\\s+){0,6}?out\\b";
/** "Leave the flyers out on the counter" says where something goes. "Out of the header" moves it and does not drop it. */
const PLACED = "(?!\\s+(?:on|at|near|beside|under|over|there|here|front|side|loud|for (?:guests|visitors|people|customers|delivery|collection|pickup)|in (?!(?:this|that|the first|the current|our first) )|of (?:the |your |our |its |my )?(?:header|footer|menu bar|sidebar|banner|hero|title|top|corner|background|way|sight|reach)))\\b";
const OMITS = new RegExp(`\\b${OUT}${PLACED}`, "gi");
/** "Don't leave the gallery out" and "please don't remove it" ask for the thing to stay. */
const KEEPS = new RegExp(`\\b(?:dont|do not|never|not|no need to|wont|cant|cannot|shouldnt|must not|should not)\\s+(?:(?:want|need)\\s+(?:you\\s+)?to\\s+)?(?:${OUT}|(?:remove|drop|skip|exclude|omit|cut|cancel)\\b)`, "gi");
/** The same sentence with a double "no" taken out, and "leave … out" written as a plain "without". */
const settled = (s: string) => s.replace(/['’]/g, "").replace(KEEPS, " ").replace(OMITS, (all) => `without ${all}`);

const plain = (s: string) => settled(s).replace(NOT_REALLY_NEGATIVE, " ").replace(INSTEAD_OF, " ");
const saysNo = (s: string) => (s.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []).some((w) => NEGATIVE.has(w));
export const isNegative = (s: string) => saysNo(plain(s));
const isUncertain = (s: string) => UNCERTAIN.test(plain(s)) || UNCERTAIN_WORD.test(s);

/** What happened to a neighbour or a competitor is a story, not something the client asked for. */
const SOMEONE_ELSE = /\b(?:(?:my|our|the|a|one of (?:my|our)) (?:\w+ )?(?:neighbou?rs?|friends?|competitors?|rivals?|brothers?|sisters?|cousins?|uncles?)|(?:next door|across the (?:street|road)))\b/i;
const ASKS = /\b(?:want|need|please|should|must|like|same|similar|prefer|looking for|can you|could you|would you|venum|chahiye)\b/i;
const THEIRS = /^\s*(?:it|they|their|theirs|he|she|his|her)\b/i;

export type Doubt = "negated" | "uncertain" | "someone else" | "conditional" | "comparison" | "asked" | null;
interface Clause { text: string; sentence: number; negative: boolean; uncertain: boolean; other: boolean; conditional: boolean; asked: boolean }

const wordCount = (s: string) => (s.match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).length;

/** The parts of a message, each with the "no", "maybe" or "if" that applies to it. A point or a comma inside a number separates nothing. */
function clausesOf(text: string): Clause[] {
  const sentences = text.split(/(?<=[!?;\n])|(?<=\.)(?!\d)|(?<=\D\.)(?=\d)/).filter((s) => wordCount(s) > 0);
  const all: Clause[] = [];
  let theirs = false; // the sentence before was about someone else
  sentences.forEach((s, sentence) => {
    const other = (SOMEONE_ELSE.test(s) || (theirs && THEIRS.test(s))) && !ASKS.test(s);
    theirs = other;
    const parts = s
      .split(/(?<!\d),|,(?!\d)|\s(?:but|however|although|instead)\s|(?<=\b(?:venum|venam|venaam|vendam|vendaam|venda|chahiye))\s|(?<=வேண்டும்|வேண்டாம்|வேணும்|வேணாம்)\s/i)
      .filter((c) => wordCount(c) > 0);
    // ", not 28 March" belongs to the words before it.
    const own = parts.map((c, i): Clause => ({
      text: c, sentence, other: SOMEONE_ELSE.test(c) ? !ASKS.test(c) : other, uncertain: isUncertain(c), conditional: CONDITION.test(c), asked: /\?\s*$/.test(s) && QUESTION.test(s.trim()),
      negative: saysNo(i > 0 && /^\s*not\s/i.test(c) ? plain(`,${c}`) : plain(c)),
    }));
    own.forEach((c, i) => {
      // "No login, payments or chat": one word covers the whole list.
      const end = own.findIndex((x, j) => j > i && /\s(?:or|nor|and)\s/i.test(` ${x.text}`));
      const list = own.slice(i + 1, end + 1);
      if ((c.negative || c.uncertain) && end > i && list.every((x) => wordCount(x.text) <= 5 && !ASKS.test(x.text) && !x.negative)) {
        for (const x of list) {
          x.negative ||= c.negative;
          x.uncertain ||= c.uncertain;
        }
      }
      const depends = i === 0 ? own[1] : own[i - 1];
      if (depends && c.conditional && /^\s*(?:if|unless|provided)\b/i.test(c.text)) depends.conditional = true;
    });
    // "Login, maybe." and "Online booking. Not sure yet." take back what came just before.
    own.forEach((c, i) => {
      const before = own[i - 1] ?? all.at(-1);
      if (!before || keyWords(c.text.replace(/\b(?:maybe|perhaps|possibly|probably|later|sure|yet|now|actually|sorry|idea|really|decided|possible)\b/gi, "")).length > 0) return;
      if (c.uncertain || isNotSure(c.text)) before.uncertain = true;
      else if (c.negative && (before.sentence === c.sentence || /\?\s*$/.test(sentences[before.sentence]))) before.negative = true;
    });
    all.push(...own);
  });
  return all;
}

const holding = (clauses: Clause[], quote: string) => clauses.filter((c) => isEvidence(c.text, quote));

/** Whether the client's own sentence works against a claim that they want this. */
export function doubtAbout(source: string, quote: string, claim: string): Doubt {
  const clauses = clausesOf(source);
  const around = holding(clauses, quote);
  // A longer quote carries its own "no" or "maybe". Only the parts the claim is about matter, and each of them has to hold.
  const inside = around.length ? [] : clauses.filter((c) => isEvidence(quote, c.text.trim().replace(/[.!?;]+$/, "")));
  const about = new Set(keyWords(claim));
  const relevant = inside.filter((c) => keyWords(c.text).some((w) => about.has(w)));
  const parts = around.length ? around : relevant.length ? relevant : inside.length ? inside : clausesOf(quote);
  const holds = (test: (c: Clause) => boolean) => parts.length > 0 && (around.length ? parts.every(test) : parts.some(test));
  if (holds((c) => c.uncertain)) return "uncertain";
  if (holds((c) => c.other)) return "someone else";
  if (!isNegative(claim) && holds((c) => c.negative)) return "negated";
  if (holds((c) => c.asked)) return "asked";
  if (!CONDITION.test(claim) && holds((c) => c.conditional)) return "conditional";
  if (COMPARES.test(quote.replace(/['’]/g, ""))) return "comparison";
  return null;
}

/** The parts of a message that state something plainly. Only these can support a claim beyond its quote. */
export const plainParts = (source: string) => clausesOf(source).filter((c) => !c.negative && !c.uncertain && !c.other && !c.conditional && !c.asked).map((c) => c.text.trim()).join(". ");

const NOT_SET = /\bno (?:fixed|set|final|exact|firm|clear|definite) (?:budget|price|deadline|date|timeline)\b|\bno (?:budget|deadline|date|timeline) (?:yet|so far|for now)\b|\b(?:budget|deadline|date|timeline) (?:is |has )?(?:not|isnt|hasnt)(?: been)? (?:fixed|set|decided|final|agreed)\b/i;
/** "We have no fixed budget yet" says that nothing is settled. It is neither an amount nor a refusal. */
export const isNotSet = (s: string) => NOT_SET.test(s.replace(/['’]/g, ""));

/** The parts of a message in which the client leaves something of their own open. */
export const openParts = (source: string): string[] =>
  clausesOf(source).filter((c) => !c.other && !c.asked && (c.uncertain || isNotSet(c.text))).map((c) => c.text.trim().replace(/[.!;]+$/, ""));

/** True when every sentence with these words is a question. "Can you do it before Pongal?" asks for a date, it does not set one. */
export const isAsked = (source: string, quote: string) => {
  const around = source.split(/(?<=[.!?;\n])\s+/).filter((s) => isEvidence(s, quote));
  return around.length > 0 && around.every((s) => /\?\s*$/.test(s));
};

const STYLE = /(?:\b(?:an?|the|some)\s+)?(?:\b(?:very|really|more|super|quite)\s+)?\b(?:modern|simple|clean|sleek|stylish|elegant|premium|professional|attractive|beautiful|nice|fancy|trendy|classy|catchy|minimal(?:ist)?|cool|user[- ]friendly|eye[- ]catching|good[- ]looking|high[- ]end|world[- ]class)\b(?:\s+(?!(?:and|or|but|for|with|in|on|to|so|if|that|which|as|because|please|by|from)\b)[\p{L}-]+)?/iu;
const LIKE = /\b(?:something|anything|some|it|one|app|site|website|page|design|logo|look|looks|feel|feels)\s+(?:just\s+|exactly\s+|a bit\s+)?(?:like|similar to)\s+(?!(?:i|we|you|to|this|that)\b)[^.!?;,\n]+/i;
const HURRIED = /\b(?:as soon as possible|asap|quickly|urgently|very soon|soon)\b(?:\s+(?:if possible|please|as possible))?/i;
const SOME_KIND = /\bsome (?:kind|sort|type) of [^.!?;,\n]{3,40}?(?=\s+(?:that|which|they|we|so|for|to|and)\b|[.!?;,\n]|$)/i;
const PRICED = /\b(?:affordable|inexpensive|cheap|low[- ]cost|budget[- ]friendly|reasonably priced|(?:good|reasonable|fair) (?:price|rate|cost)s?)\b/i;
export type Vague = { kind: "reference" | "style" | "hurry" | "scope" | "price"; quote: string };
/** Words two people would read differently, in the client's own words. At most one of each kind. */
export function vagueParts(source: string): Vague[] {
  const clauses = clausesOf(source);
  const all: Vague[] = [];
  let left = source;
  for (const [kind, pattern] of [["reference", LIKE], ["style", STYLE], ["hurry", HURRIED], ["scope", SOME_KIND], ["price", PRICED]] as const) {
    for (const s of left.split(/(?<=[.!?;\n])\s+/)) {
      const quote = pattern.exec(s)?.[0].trim();
      if (!quote || holding(clauses, quote).some((c) => c.negative || c.other)) continue;
      all.push({ kind, quote });
      left = left.replace(quote, " ");
      break;
    }
  }
  return all.toSorted((a, b) => source.indexOf(a.quote) - source.indexOf(b.quote));
}

/** The clause a quote was taken from. */
export const clauseWith = (source: string, quote: string) => holding(clausesOf(source), quote)[0]?.text.trim() ?? quote;

/** "No online payments", when the client says it in just those words. Otherwise null. */
export function plainRefusal(source: string, quote: string): string | null {
  const all = holding(clausesOf(source), quote);
  const text = all[0]?.text.trim().replace(/[.!;]+$/, "") ?? "";
  const rest = text.replace(/^(?:(?:and|also|please)\s+)?(?:(?:we|i)\s+(?:do not|don[’']?t)\s+(?:want|need)|no|without)\s+(?:any\s+|an?\s+)?/i, "");
  return all.length === 1 && !all[0].uncertain && !all[0].conditional && rest !== text && canonical(rest) === canonical(quote) ? text : null;
}

const DROPS = /\b(?:only|just|offline|remove|drop|cancel|leave out|stop|make (?:it|that)|no longer|exclud\w+|instead|rather|actually|changed?|replaced?|not)\b/i;
/** True when the client's words can stand for something they do not want. */
export const rulesOut = (source: string, quote: string) => {
  const parts = holding(clausesOf(source), quote);
  // The sentence around a quote decides, because "leave it out" can follow a "don't".
  return (parts.length ? parts.map((c) => c.text) : [quote]).map(settled).some((s) => saysNo(s) || DROPS.test(s)) || parts.some((c) => c.negative) || correctedBy(source, quote, quote) !== null;
};

const CORRECTS = /\b(?:actually|sorry|correction|scratch that|make (?:it|that)|no wait|wait|i mean|i meant|instead|change (?:it|that)|rather)\b/i;
const ADDS = /\b(?:also|another|extra|additional|as well|too|plus)\b/i;
const kindOf = (figure: string) => (figure.includes("/") ? "date" : figure.endsWith("days") ? "span" : "number");
const valuesIn = (s: string) => {
  const list = canonical(s).split(" ");
  return list.flatMap((t, i) => (/^\d/.test(t) ? [{ value: t, kind: kindOf(t), noun: keyWords(list.slice(i + 1, i + 2).join(" "))[0] ?? "" }] : []));
};

/** "20 March. Actually, make it 10 March." Returns the words that replaced this value later in the same message. */
export function correctedBy(source: string, quote: string, claim: string): string | null {
  const clauses = clausesOf(source);
  const claimed = valuesIn(claim).length ? valuesIn(claim) : valuesIn(quote);
  if (claimed.length === 0) return null;
  const from = clauses.findLastIndex((c) => valuesIn(c.text).some((v) => claimed.some((x) => x.value === v.value)));
  if (from < 0) return null;
  for (let i = from + 1; i < clauses.length; i++) {
    const near = `${clauses[i - 1].sentence === clauses[i].sentence || wordCount(clauses[i - 1].text) <= 2 ? (i - 1 > from ? clauses[i - 1].text : "") : ""} ${clauses[i].text}`;
    if (!CORRECTS.test(near) || ADDS.test(clauses[i].text)) continue;
    const replaced = valuesIn(clauses[i].text).some((v) => claimed.some((x) => x.kind === v.kind && x.value !== v.value && (v.kind !== "number" || !v.noun || !x.noun || v.noun === x.noun)));
    if (replaced) return clauses[i].text.trim().replace(/[.!;]+$/, "");
  }
  return null;
}
