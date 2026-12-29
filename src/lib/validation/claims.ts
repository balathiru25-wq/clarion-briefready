// Compares what a sentence claims with the words it is based on, so nothing can be added to a real quote. Plain code only, no AI.
// It compares words, not ideas. When it cannot tell, the client's own words are shown instead of the claim.
import { canonical, currency } from "./values";

/** Words that promise nothing by themselves, so a summary may add them. Anything a client could be billed for or disappointed by stays out of this list. */
const GLUE = new Set(
  (
    "a an the this that these those it its they them their there here he she his her we us our ours i me my mine you your yours who whom whose which what when where why how " +
    "is are was were be been being am do does did done has have had having can could will would shall should may must might " +
    "and or but nor so as if than then of to in on at by for from with within into onto over under between through during before after until about around near up down out off per via re " +
    "no not only just also too both all any each every other another same such more most very as well etc " +
    "client clients customer customers freelancer project work job request requested piece item items thing things part parts " +
    "want wants wanted need needs needed require requires required ask asks asked like prefer prefers preferred please would looking look looks " +
    "make makes made making create creates created creating build builds built building get gets give gives given provide provides provided include includes included including contain contains use uses used using set " +
    "deliver delivers delivered hand hands handed over supply supplied receive receives " +
    "check checks checked confirm confirms confirmed count counts compare open opens opened see sees seen show shows shown view read reads find finds match matches agree agrees agreed everything launch launched live list lists listed present visible clear clearly complete completed finish finished ready final new " +
    "due deadline date time number total amount budget cost price limit called named titled based related existing kind type way main whole entire one ones none without exactly correct correctly together separate available according stated"
  ).split(" "),
);

/** Different words for one thing. */
const SAME: string[][] = [["login", "signin", "logon"], ["booking", "reservation"], ["delivery", "shipping", "doorstep"], ["payment", "pay"], ["invoice", "bill"], ["leaflet", "flyer", "handbill"], ["video", "clip", "footage"], ["buy", "purchase"], ["children", "kids", "child", "kid"], ["cheap", "affordable", "inexpensive"], ["fast", "quick", "quickly", "rapid"], ["big", "large"], ["small", "little", "tiny"], ["begin", "start", "commence"], ["teacher", "instructor"], ["doctor", "physician"], ["chat", "messaging"], ["colour", "color"], ["home", "house", "veedu", "ghar", "வீடு"], ["food", "meal", "sapadu", "saapadu", "khana", "உணவு", "சாப்பாடு"], ["website", "site", "webpage", "webpages", "websites", "sites"], ["photo", "photos", "photograph", "photographs", "picture", "pictures", "புகைப்படம்"], ["phone", "phones", "mobile", "mobiles", "smartphone"], ["shop", "store", "shops", "stores", "kadai", "dukaan", "dukan", "கடை"], ["repair", "repairs", "fix", "fixes", "mend"], ["wedding", "marriage", "kalyanam", "shaadi", "shadi", "கல்யாணம்", "திருமணம்"], ["film", "movie"]];
const root = (w: string) => w.replace(/(?:ments?|ings?|ed|es|s|ers?|ly)$/, (end, at: number) => (at >= 3 ? "" : end)).replace(/(.)\1$/, "$1").replace(/[ey]$/, "").replace(/i$/, "");
const GROUP = new Map(SAME.flatMap((g) => g.flatMap((w) => [[w, g[0]], [root(w), g[0]]] as const)));

const tokens = (s: string) => s.toLowerCase().replace(/\b(?:sign|log)(?:ging|ing)?[ -](?:in|on)\b/g, "login").replace(/['’]s?\b/g, "").match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
const stem = (w: string) => GROUP.get(w) ?? GROUP.get(root(w)) ?? root(w);
const sameWord = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 5 && (a.startsWith(b) || b.startsWith(a)));
const isWord = (w: string) => /\p{L}/u.test(w) && !GLUE.has(w);

/** The words of a sentence that say something. */
export const keyWords = (s: string) => tokens(s).filter(isWord).map(stem);

/** Words that only ask for something. They cannot stand for a thing. */
const ASKING = /^(?:v[ae]nd?um|v[ae]nd?a?m|chahiye|chahie|enak+u?|enoda|en+oda|engaluk+u?|hum|mujh|வேண்டும்|வேணும்|வேண்டாம்|எனக்கு|எங்களுக்கு|चाहि|हम|मुझ)/;

/** True when every word the AI changed is paired with a different client word that nothing else in the claim accounts for. Even then it only shows how the AI reads the quote. It proves nothing. */
export function explained(claim: string, quote: string, pairs: { mine: string; theirs: string }[]): boolean {
  const extra = unsupported(claim, quote);
  if (extra.length === 0 || extra.some((w) => /[\d₹$€£]/.test(w))) return false;
  const spare = new Set(keyWords(quote).filter((w) => !ASKING.test(w) && !keyWords(claim).some((c) => sameWord(c, w))));
  // Each of the client's words can explain one pair only.
  const good = pairs.filter((x) => {
    const used = keyWords(x.theirs).filter((w) => spare.has(w));
    used.forEach((w) => spare.delete(w));
    return used.length > 0;
  });
  return extra.every((word) => good.some((x) => keyWords(x.mine).some((w) => sameWord(w, stem(word)))));
}

const MEDIUM = /\b(?:web ?sites?|web ?pages?|apps?|software|platform|portal|e-?commerce|online store)\b/i;
const TITLE_WORDS = /^(?:order|orders|design|service|services|plan|planning|package|collection|production|event|setup|refresh)$/;
/** What a project title says that the client did not. Naming the trade is fine. Naming a product nobody asked for is not. */
export const inventedInTitle = (title: string, source: string, kind: string) => {
  const medium = title.match(MEDIUM)?.[0];
  if (medium && unsupported(medium, source).length) return [medium];
  return unsupported(title, `${source}. ${kind}`).filter((w) => !TITLE_WORDS.test(w));
};

/** Figures with the word each one counts, such as "24" and "robes". */
function counted(text: string) {
  const list = canonical(text).split(" ");
  return list.flatMap((t, i) => {
    const figure = t.match(/\d+(?:\.\d+)?(?:days|\/\d+)?/)?.[0];
    if (!figure) return [];
    const next = list.slice(i + 1, i + 3).find((w) => !/\d/.test(w) && isWord(w)) ?? "";
    return [{ figure, noun: next }];
  });
}
const nouns = (list: { figure: string; noun: string }[], noun: string) => list.filter((x) => x.noun && sameWord(stem(x.noun), stem(noun)));

/** Everything in the claim that its source does not say: words, figures, and figures moved to something else. */
export function unsupported(claim: string, source: string): string[] {
  const known = keyWords(source);
  const spans = /^(?:\d|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|days?|weeks?|months?|rs|inr|rupees?|lakhs?|lacs?|crores?|thousand|hundred|million|zero|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|twenty)/;
  // Dates, amounts and lengths of time are compared as values below, however they are written.
  const words = [...new Set(tokens(claim).filter((w) => isWord(w) && !(spans.test(w) && /\d/.test(canonical(claim))) && !known.some((k) => sameWord(k, stem(w)))))];
  const theirs = counted(source);
  const figures = counted(claim).flatMap(({ figure, noun }) => {
    const label = `${figure} ${noun}`.trim();
    if (!theirs.some((x) => x.figure === figure)) return figure === "1" ? [] : [label];
    const about = noun ? nouns(theirs, noun) : [];
    return about.length > 0 && !about.some((x) => x.figure === figure) ? [label] : [];
  });
  const money = currency(claim);
  return [...words, ...figures, ...(money && money !== currency(source) && !source.includes(money) ? [money] : [])];
}

const LIMITS = /\b(?:excluding|except|per|each|plus|advance|deposit|up ?to|at least|at most|minimum|maximum|min|max|less|more|under|over|below|above)\b/gi;
/** True when an amount is given without a limit the client put on it, such as "per person". */
export const dropsLimit = (claim: string, clause: string) => {
  const kept = new Set((claim.toLowerCase().match(LIMITS) ?? []));
  return (clause.toLowerCase().match(LIMITS) ?? []).some((w) => !kept.has(w));
};

const LEAD = /^(?:(?:hi|hello|hey|dear \w+)[,!.\s]+)?(?:(?:we|i)(?: also| just| really)? (?:need|want|require|would like|am looking for|are looking for)|(?:please |can you |could you )(?:make|design|build|create|add|include|supply)(?: us| me)?)\s+/i;
const NOT_A_THING = /\b(?:(?:mon|tues|wednes|thurs|fri|satur|sun)days?|weekends|weekdays|for|of|with|in|on|at|to|from|by|no|not|or|is|are|etc|always|sometimes|(?:maybe|perhaps)|all|both|this|\d+)\b/i;
const COUNTED = /^(?:an?|the|our|my|some|\d+|two|three|four|five|six|seven|eight|nine|ten)\s+\S/i;
/** "a logo, a menu and two banners" names three things. Anything less clear is left as it is. */
export function separateThings(quote: string): string[] {
  const parts = quote.replace(LEAD, "").split(/\s*,\s*(?:and\s+)?|\s+and\s+/i).map((s) => s.trim()).filter(Boolean);
  if (parts.length > 1 && parts.every((s) => COUNTED.test(s))) return parts;
  // "Cakes, cookies and bread" is three things too. "Modern, clean and simple cards" is one, so all but the last must be plural.
  const bare = parts.length > 2 && parts.every((s) => /^\S+(?: \S+)?$/.test(s) && !NOT_A_THING.test(s)) && parts.slice(0, -1).every((s) => /[^s]s$/i.test(s));
  return bare ? parts : [];
}
