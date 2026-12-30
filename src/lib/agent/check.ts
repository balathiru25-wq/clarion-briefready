// Rules the AI's answer must pass before it can change a project. Plain code only, no AI.
import { bareReply, optionText } from "@/lib/plan/reply";
import { dropsLimit, explained, inventedInTitle, keyWords, separateThings, unsupported } from "@/lib/validation/claims";
import { clauseWith, correctedBy, doubtAbout, isNegative, plainParts, isNotSet, openParts, plainRefusal, rulesOut, isAsked, vagueParts, type Doubt, type Vague } from "@/lib/validation/meaning";
import { isPreviewReply, wantedText } from "@/lib/share/reply";
import { clientMessages, putOff, type Fact, type Message, type Project } from "@/lib/state/project";
import { findSource, isEvidence, quotesOverlap } from "@/lib/validation/evidence";
import { canonical, currency, figuresHold, isUnsure, putsOff } from "@/lib/validation/values";
import type { BriefOutput, TurnOutput } from "./contract";
import { alreadyAnswered, sameQuestion } from "./priority";
import { confirmedRequirements, wasRejected } from "./propose";

/** In the freelancer's notes, their own view is not something the client said. */
const OWN_VIEW = /\b(?:i think|i guess|i assume|i suggest|i suppose|i(?:[’']ll| will| would|[’']d| plan to| want to| am going to|[’']m going to)|my (?:idea|guess|assumption|plan|suggestion|advice))\b/i;
const isOwnView = (m: Message, quote: string) => Boolean(m.notes) && m.text.split(/[.!?;\n]+/).some((s) => isEvidence(s, quote) && OWN_VIEW.test(s));

const HURRY = /^(?:soon|asap|urgent|quick|fast|earl|possib|immediat|seek+iram|jaldi|sikram|hurr)/;

const HELD: Record<NonNullable<Doubt>, string> = {
  "someone else": "The client was talking about someone else, so ask whether they want this too.",
  negated: "The client's sentence has a “no” or “not” in it, so check what they meant.",
  uncertain: "The client did not sound certain about this.",
  conditional: "The client put a condition on this, so check when it applies.",
  comparison: "The client compared it with something else, so ask what exactly they like about it.",
  asked: "The client asked about this. That is not yet a request for it.",
};

/** Everything a claim about this message may rest on: its quote, and what the client says plainly elsewhere in it. */
export const support = (m: Message, quote: string) =>
  [quote, plainParts(m.notes ? m.text.split(/(?<=[.!?;\n])/).filter((s) => !OWN_VIEW.test(s)).join("") : m.text), m.context ?? ""].join(". ");

export const topicKey = (s: string) =>
  s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");

const uniqueBy = <T>(items: T[], key: (item: T) => string) => {
  const seen = new Set<string>();
  return items.filter((item) => !seen.has(key(item)) && Boolean(seen.add(key(item))));
};
const withTopic = <T extends { topic: string }>(items: T[]) =>
  items.map((i) => ({ ...i, topic: topicKey(i.topic) })).filter((i) => i.topic);

const PEOPLE = /(?:s|people|men|women|children|parents|families|youth)$/i;
/** "North Star Badminton" is who asks, not who it is for. Every word of a name starts with a capital in the client's own text. */
const isNameOnly = (words: string) => {
  const list = words.replace(/^\s*(?:it is |this is )?for\s+/i, "").split(/\s+/).filter((w) => /\p{L}/u.test(w) && !/^(?:in|at|of|the|and|&|near|from)$/i.test(w));
  return (list.length > 1 || /^\s*(?:in|at|near|from)\s/i.test(words)) && list.length > 0 && list.every((w) => /^\p{Lu}/u.test(w)) && !list.some((w) => PEOPLE.test(w));
};
const AUDIENCE = /audience|customer|visitor|users?\b/i;

const FILLER = /\b(?:maybe|may be|perhaps|might|possibly|probably|we|i|our|my|us|the|an?|some|to|it|is|are|be|not|no|dont|have|has|want|need|like|would|could|can|add|include|do|see|think|thinking|about|later|on|in|future|yet|now|soon|fixed|set|final|exact|firm|clear|sure|if|possible)\b/gi;
/** What the client left open in their first message and the AI did not mention. Losing it here would lose it for good. */
function forgotten(project: Project, messages: Message[], seen: string[], raw: TurnOutput): TurnOutput["found"] {
  if (project.revision > 0) return [];
  const quotes = messages.filter((m) => !m.notes).flatMap((m) => openParts(m.text)).filter((q) => !seen.some((s) => quotesOverlap(s, q)));
  return uniqueBy(quotes, (q) => q).flatMap((quote) => {
    const words = topicKey(quote.replace(/['’]/g, "").replace(FILLER, " ")).split("-").filter((w) => w.length > 2);
    if (words.length === 0 || words.length > 6 || quote.length > 200) return [];
    const category = words.includes("budget") || words.includes("price") ? ("budget" as const) : words.some((w) => /^(?:deadline|date|timeline)$/.test(w)) ? ("timeline" as const) : ("feature" as const);
    // The AI may have listed the same point as missing. Then it keeps that name.
    const listed = raw.gaps.find((g) => (category !== "feature" && g.category === category) || topicKey(g.topic).split("-").some((w) => words.includes(w)));
    return [{ topic: topicKey(listed?.topic ?? words.slice(0, 4).join("-")), category, text: quote, status: "unclear" as const, quote, why: category === "feature" ? HELD.uncertain : "The client has not settled this yet.", nature: "requirement" as const, relation: "answers" as const, impact: "", sameWords: [] }];
  }).slice(0, 4);
}

const VAGUE_WORD = /^(?:modern|simpl|clean|sleek|premium|profession|attract|nice|fanc|quick|soon|brand|afford|cheap)/;
const VAGUE: Record<Vague["kind"], { about: RegExp; topic: string; category: Fact["category"]; why: string; ask: (quote: string) => string; risk: string }> = {
  style: { about: /\b(?:style|look|design|feel)\b/i, topic: "look-and-feel", category: "design", why: "Two people would picture this differently.", ask: (q) => `You wrote “${q}”. What should it look or feel like, and is there an example you like?`, risk: "The design may have to be done again." },
  reference: { about: /\b(?:example|reference|like about|similar)\b/i, topic: "example-to-follow", category: "design", why: "They named an example, but not what they like about it.", ask: (q) => `You wrote “${q}”. What exactly do you like about it?`, risk: "You may copy the wrong part of the example." },
  hurry: { about: /\b(?:deadline|date|when|timeline|how soon)\b/i, topic: "how-soon", category: "timeline", why: "The client is in a hurry but gave no date.", ask: (q) => `You wrote “${q}”. Which date do you need it by?`, risk: "You and the client may have different dates in mind." },
  price: { about: /\b(?:budget|price|cost|spend)\b/i, topic: "budget-range", category: "budget", why: "They care about the price but gave no amount.", ask: (q) => `You wrote “${q}”. What amount do you have in mind, even roughly?`, risk: "You could plan far more, or far less, than they can pay for." },
  scope: { about: /\bwhat (?:kind|sort|type)\b/i, topic: "what-kind", category: "scope", why: "They did not say which kind.", ask: (q) => `You wrote “${q}”. What should it do, in one or two sentences?`, risk: "You may build something they did not mean." },
};
type Question = TurnOutput["questions"][number];
/** Vague words in the first message that the AI read past. Each one stays open and gets a question the client can answer. */
function readPast(project: Project, messages: Message[], found: { quote: string; status: string; category: string }[], raw: TurnOutput): { found: TurnOutput["found"]; questions: Question[] } {
  if (project.revision > 0) return { found: [], questions: [] };
  const open = found.filter((f) => f.status === "unclear").map((f) => f.quote);
  const missed = uniqueBy(messages.filter((m) => !m.notes).flatMap((m) => vagueParts(m.text)), (v) => v.kind)
    .filter((v) => !open.some((q) => quotesOverlap(q, v.quote)) && !(v.kind === "hurry" && found.some((f) => f.category === "timeline")) && !(v.kind === "price" && found.some((f) => f.category === "budget")));
  // The AI may already ask about it under a name of its own. Then the point takes that name.
  const asked = ({ kind, quote }: Vague) => raw.questions.find((q) => VAGUE[kind].about.test(`${q.topic.replaceAll("-", " ")} ${q.question}`) || keyWords(q.question).some((w) => VAGUE_WORD.test(w) && keyWords(quote).includes(w)));
  const topicOf = (v: Vague) => topicKey(asked(v)?.topic ?? "") || VAGUE[v.kind].topic;
  return {
    found: missed.map(({ kind, quote }) => ({ topic: topicOf({ kind, quote }), category: VAGUE[kind].category, text: quote, status: "unclear" as const, quote, why: VAGUE[kind].why, nature: "requirement" as const, relation: "answers" as const, impact: "", sameWords: [] })),
    questions: missed.filter((v) => !asked(v)).map(({ kind, quote }) => ({ topic: VAGUE[kind].topic, question: VAGUE[kind].ask(quote), why: VAGUE[kind].why, risk: VAGUE[kind].risk, importance: "important" as const, options: [] })),
  };
}

/** What counts as confirmed is decided by quotes and approvals. The AI's own note may not announce that the client confirmed or agreed to something. */
export const withoutClaims = (note: string) =>
  (note.match(/[^.!?]+[.!?]*\s*/g) ?? [])
    .filter((s) => !/\b(?:confirm(?:s|ed)|approve[sd]|agree[sd]|accept(?:s|ed))\b/i.test(s) || /\b(?:not|never|nobody|nothing|no one|yet to|without)\b|n[’']t\b/i.test(s))
    .join("")
    .trim();

/** Client messages as evidence. In a "Not That!" reply only what the client wants counts, never the text they rejected. */
export const evidenceMessages = (p: Project): Message[] =>
  clientMessages(p).map((m) => (isPreviewReply(m.text) ? { ...m, text: wantedText(m.text) } : m));

export function checkTurn(project: Project, answer: TurnOutput): { output: TurnOutput; problems: string[] } {
  const problems: string[] = [];
  const raw: TurnOutput = {
    ...answer,
    found: answer.found.map((f) => (f.category === "audience" && isNameOnly(f.quote) ? { ...f, category: "scope" as const, topic: AUDIENCE.test(f.topic) ? "client-business" : f.topic } : f)),
    details: answer.details.filter((d) => !(AUDIENCE.test(d.label) && isNameOnly(d.quote))),
  };
  const messages = evidenceMessages(project);
  const inClientWords = (quote: string) => Boolean(findSource(messages, quote));

  // "We will decide later" is not a wish and not new work. It only says not to ask again for now.
  const newest = messages.at(-1);
  const wasOpen = (topic: string) => project.questions.some((q) => q.topic === topic) || project.facts.some((x) => x.topic === topic && x.status !== "confirmed");
  const isPutOff = (topic: string, quote: string) => putsOff(quote) || (project.revision > 0 && wasOpen(topic) && isUnsure(quote) && findSource(messages, quote)?.id === newest?.id);
  const undecided = uniqueBy(withTopic([...raw.undecided, ...raw.found.filter((f) => f.nature === "requirement" || f.nature === "exclusion")]), (u) => u.topic)
    .filter((u) => inClientWords(u.quote) && isPutOff(u.topic, u.quote) && !project.facts.some((x) => x.topic === u.topic && x.status === "confirmed"))
    .map(({ topic, text, quote }) => ({ topic, text, quote }));

  const again: string[] = [];
  const found = uniqueBy(withTopic(raw.found), (f) => f.topic).filter((f) => !undecided.some((u) => u.topic === f.topic || u.quote === f.quote)).map((f) => {
    // A point that is already agreed keeps its own name, so it is not proposed a second time.
    const agreed = project.facts.find((x) => x.status === "confirmed" && x.nature === f.nature && x.topic !== f.topic && canonical(x.text) === canonical(f.text));
    if (agreed && !project.facts.some((x) => x.topic === f.topic)) f = { ...f, topic: agreed.topic };
    // "2" means nothing on its own, so the option it stood for is written out.
    const asked = findSource(messages, f.quote)?.context;
    const bare = bareReply(f.text);
    return asked && bare !== null ? { ...f, text: optionText(asked, bare) } : f;
  }).flatMap((f) => {
    // "A logo, a menu and two banners" is three points, each proved by its own words.
    const things = f.nature === "requirement" && !["audience", "timeline", "budget", "goal"].includes(f.category) && !project.facts.some((x) => x.topic === f.topic) && findSource(messages, f.quote) ? separateThings(f.quote) : [];
    return things.length ? things.map((quote, i) => ({ ...f, topic: i ? `${f.topic}-${i + 1}` : f.topic, quote, text: quote.replace(/^\p{Ll}/u, (c) => c.toUpperCase()) })) : [f];
  }).filter((f) => {
    const source = findSource(messages, f.quote);
    if (source && (source.kind === "answer" || bareReply(f.quote) === null)) return true;
    if (source) {
      problems.push(`found "${f.topic}": "${f.quote}" alone does not say what the client agreed to. Quote the words that name the choice, or leave it out.`);
      return false;
    }
    problems.push(`found "${f.topic}": the quote is not in any client message.`);
    return false;
  }).filter((f) => {
    // Words from an older message never undo what the client confirmed later.
    const saved = project.facts.find((x) => x.topic === f.topic && x.status === "confirmed" && x.nature === f.nature);
    const at = (id: string | undefined) => messages.findIndex((m) => m.id === id);
    const older = Boolean(saved && saved.quote !== f.quote && at(findSource(messages, f.quote)?.id) < at(saved.messageId));
    if (older) problems.push(`found "${f.topic}": the quote is older than what the client confirmed since. If the newest message goes back to it, quote the newest message. Otherwise leave it out.`);
    return !older;
  }).filter((f) => !wasRejected(project, f, findSource(messages, f.quote)?.id)).filter((f) => {
    // The client said an agreed point again in other words. That changes nothing, so nobody has to approve it a second time.
    const saved = f.relation === "repeats" ? project.facts.find((x) => x.topic === f.topic && x.status === "confirmed" && x.nature === f.nature && x.quote) : undefined;
    if (!saved) return true;
    const before = `${saved.text}. ${saved.quote}`;
    const source = findSource(messages, f.quote)!;
    // A new figure, a new limit, a "no" or a "maybe" is more than a repetition, whatever the AI calls it.
    const nothingNew = figuresHold(f.quote, before) && (!currency(f.quote) || currency(f.quote) === currency(before)) && !dropsLimit(before, f.quote) && isNegative(clauseWith(source.text, f.quote)) === isNegative(saved.quote!) && !doubtAbout(source.text, f.quote, f.quote) && !correctedBy(source.text, f.quote, f.quote);
    if (nothingNew && unsupported(f.quote, before).length) again.push(`I read “${f.quote}” as the same point as “${saved.text}”, so nothing changed.`);
    return !nothingNew;
  }).map((f) => ({ ...f, sameWords: f.sameWords ?? [], meaning: undefined as string | undefined })).map((f) => {
    const from = findSource(messages, f.quote)!;
    const claimed = f.text;
    const bare = from.kind === "answer" ? bareReply(f.quote) : null;
    // A "no" to "Do you need delivery?" is not a wish for delivery, whatever the AI made of it.
    if (from.context && (bare === "ok" || bare === "no") && (f.nature === "requirement" || f.nature === "exclusion")) {
      const refused = (bare === "no") !== (isNegative(from.context) || /\b(?:skip|leave out|without|drop|remove|cancel)\b/i.test(from.context));
      if (refused !== (f.nature === "exclusion") && !(refused && isNegative(f.text))) f = { ...f, nature: refused ? "exclusion" : "requirement", text: optionText(from.context, bare) };
    }
    // Whatever the claim adds to the client's words is not theirs, so their own words are shown instead.
    const earlier = f.nature === "exclusion" || f.relation === "corrects" ? messages.map((m) => m.text).join(". ") : confirmedRequirements(project).map((x) => x.text).join(". ");
    if (unsupported(f.text, `${support(from, f.quote)}. ${earlier}`).length) f = { ...f, ...(explained(claimed, f.quote, f.sameWords) && isNegative(claimed) === isNegative(f.quote) ? { meaning: claimed } : {}), text: (from.context && bare !== null ? optionText(from.context, bare) : f.quote).slice(0, 400) };
    if (f.category === "budget" && bare === null && dropsLimit(f.text, clauseWith(from.text, f.quote))) f = { ...f, text: clauseWith(from.text, f.quote).slice(0, 400) };
    if (f.nature !== "reference" && bare === null && isNotSet(f.quote)) return { ...f, topic: f.topic.replace(/^background-/, ""), nature: "requirement" as const, status: "unclear" as const, text: f.quote, why: "The client has not settled this yet." };
    // How the business works today never settles what it wants next, so it gets a topic of its own.
    if (f.nature === "practice" || f.nature === "reference") return { ...f, topic: f.topic.startsWith("background-") ? f.topic : `background-${f.topic}` };
    const source = findSource(messages, f.quote)!;
    const claim = f.text;
    // Only a correction may replace a confirmed point. Anything else about it is a further detail.
    const saved = project.facts.find((x) => x.topic === f.topic && x.status === "confirmed");
    if (saved && f.relation !== "corrects" && saved.quote !== f.quote && source.id === messages.at(-1)?.id && f.nature === saved.nature) f = { ...f, topic: `${f.topic}-detail` };
    if (f.nature === "exclusion" && f.status === "confirmed" && bare === null && !rulesOut(source.text, f.quote)) return { ...f, status: "unclear" as const, why: "The client's words do not say that they do not want this." };
    if (f.nature === "exclusion" && f.status === "confirmed" && bare === null) {
      const held = doubtAbout(source.text, f.quote, `no ${claim}`);
      if (held === "uncertain" || held === "asked" || held === "conditional") return { ...f, status: "unclear" as const, why: HELD[held] };
    }
    const settles = f.nature === "requirement" && f.status === "confirmed" && bare === null;
    const newer = settles ? correctedBy(source.text, f.quote, claim) : null;
    if (newer) {
      problems.push(`found "${f.topic}": the client corrected this later in the same message with "${newer}". Quote the correction instead.`);
      return { ...f, status: "unclear" as const, why: `The client changed this later in the same message: “${newer}”.` };
    }
    const open = project.facts.find((x) => x.topic === f.topic && x.status === "unclear");
    // Words that were too vague before are still too vague, unless the client has just settled a clash between two of them.
    if (settles && open?.quote && project.revision > 0 && source.id !== messages.at(-1)?.id && quotesOverlap(open.quote, f.quote) && (bareReply(messages.at(-1)!.text) !== null || !project.mismatches.some((m) => m.kind === "client_conflict" && m.status === "open" && (quotesOverlap(m.clientQuote, f.quote) || quotesOverlap(m.otherClientQuote, f.quote))))) return { ...f, status: "unclear" as const, why: open.why };
    if (settles && (f.category === "timeline" || f.category === "budget") && isAsked(source.text, f.quote)) return { ...f, status: "unclear" as const, why: `The client asked whether this ${f.category === "budget" ? "price" : "date"} is possible. Nothing is agreed yet.` };
    const doubt = settles ? (doubtAbout(source.text, f.quote, claimed) ?? doubtAbout(source.text, f.quote, claim)) : null;
    const refusal = doubt === "negated" ? plainRefusal(source.text, f.quote) : null;
    if (refusal) return { ...f, nature: "exclusion" as const, text: refusal, quote: refusal };
    // "Soon" is a wish for speed, not a date anyone could be held to.
    if (settles && f.category === "timeline" && keyWords(f.quote).length > 0 && keyWords(f.quote).every((w) => HURRY.test(w))) return { ...f, status: "unclear" as const, why: "The client is in a hurry but gave no date." };
    if (isOwnView(source, f.quote) && f.status === "confirmed") return { ...f, status: "unclear" as const, why: "This reads as your own view in your notes, so check it with the client." };
    return doubt ? { ...f, status: "unclear" as const, why: HELD[doubt] } : f;
  });

  // "No online booking or payments" rules out two things, even when the AI names only one.
  if (project.revision === 0) for (const f of found.filter((x) => x.nature === "exclusion" && x.status === "confirmed")) {
    const clause = clauseWith(findSource(messages, f.quote)!.text, f.quote).replace(/[.!;]+$/, "").trim();
    const things = /^(?:and |also |please )?no\s+(.+)$/i.exec(clause)?.[1].split(/\s*,\s*|\s+(?:or|and)\s+/) ?? [];
    if (things.length < 2 || things.some((t) => t.split(/\s+/).length > 4)) continue;
    for (const thing of things) {
      const topic = topicKey(thing);
      const named = found.some((x) => x.nature === "exclusion" && keyWords(thing).every((w) => keyWords(x.text).includes(w)));
      if (topic && !named && !found.some((x) => x.topic === topic)) found.push({ ...f, topic, text: `No ${thing}`, quote: clause, meaning: undefined });
    }
  }
  const past = readPast(project, messages, found, raw);
  for (const f of past.found) if (!found.some((x) => x.topic === f.topic)) found.push({ ...f, sameWords: [], meaning: undefined });
  const covered = [...found.map((f) => f.quote), ...undecided.map((u) => u.quote)];
  for (const f of forgotten(project, messages, covered, raw)) if (!found.some((x) => x.topic === f.topic) && !undecided.some((u) => u.topic === f.topic)) found.push({ ...f, sameWords: [], meaning: undefined });

  const mismatches = withTopic(raw.mismatches).flatMap((m) => {
    if (m.kind === "client_conflict") {
      const real =
        inClientWords(m.clientQuote) && inClientWords(m.otherClientQuote) && m.clientQuote !== m.otherClientQuote;
      if (!real) problems.push(`mismatch "${m.topic}": a client conflict needs two exact client quotes.`);
      // Once settled, the same two statements are not reported again.
      const pair = (x: { clientQuote: string; otherClientQuote: string }, y: typeof x) => quotesOverlap(x.clientQuote, y.clientQuote) && quotesOverlap(x.otherClientQuote, y.otherClientQuote);
      const over = project.mismatches.some((x) => (x.choice || (x.status === "dismissed" && x.kind === "client_conflict")) && (pair(x, m) || pair(x, { clientQuote: m.otherClientQuote, otherClientQuote: m.clientQuote })));
      return real && !over ? [{ ...m, freelancerQuote: "" }] : [];
    }
    if (!project.interpretation) return [];
    if (m.kind === "omission") {
      const real = inClientWords(m.clientQuote);
      if (!real) problems.push(`mismatch "${m.topic}": an omission needs an exact client quote.`);
      return real ? [{ ...m, freelancerQuote: "", otherClientQuote: "" }] : [];
    }
    if (!isEvidence(project.interpretation, m.freelancerQuote)) {
      problems.push(`mismatch "${m.topic}": freelancerQuote is not in the freelancer's reading.`);
      return [];
    }
    if (inClientWords(m.clientQuote)) return [{ ...m, otherClientQuote: "" }];
    if (m.kind !== "unsupported_assumption") {
      problems.push(`mismatch "${m.topic}": clientQuote is not in any client message.`);
      return [];
    }
    return [{ ...m, clientQuote: "", otherClientQuote: "" }];
  });

  // A match that cannot be proved is left out quietly. It is reassurance, not a finding.
  const real = withTopic(raw.matches).filter((m) => project.interpretation && isEvidence(project.interpretation, m.freelancerQuote) && inClientWords(m.clientQuote));
  // Different figures, or a "no" on one side only, are the opposite of a match.
  const clashes = real.filter((m) => {
    const theirs = findSource(messages, m.clientQuote)!;
    const says = clauseWith(theirs.text, m.clientQuote);
    return isNegative(says) !== isNegative(clauseWith(project.interpretation, m.freelancerQuote)) || unsupported(m.freelancerQuote, m.clientQuote).some((w) => /\d/.test(w) && /\d/.test(m.clientQuote));
  });
  for (const m of clashes.filter((c) => !mismatches.some((x) => x.freelancerQuote && quotesOverlap(x.freelancerQuote, c.freelancerQuote)))) {
    mismatches.push({ kind: "contradiction", topic: m.topic, freelancerQuote: m.freelancerQuote, clientQuote: m.clientQuote, otherClientQuote: "", explanation: "Your reading does not say the same as the client's words here.", consequence: "", severity: "important" });
  }
  const matches = real.filter((m) => !clashes.includes(m) && !doubtAbout(findSource(messages, m.clientQuote)!.text, m.clientQuote, m.freelancerQuote) && !mismatches.some((x) => x.freelancerQuote && quotesOverlap(x.freelancerQuote, m.freelancerQuote)));

  // Two statements that cannot both hold are not confirmed until the client picks one.
  const conflicts = mismatches.filter((m) => m.kind === "client_conflict");
  // When a clash is over, both statements need a new status, or one of them stays open for ever.
  for (const c of project.mismatches.filter((m) => m.kind === "client_conflict" && m.status === "open" && !conflicts.some((x) => x.topic === m.topic))) {
    const left = project.facts.filter((f) => f.status === "unclear" && f.quote && (quotesOverlap(f.quote, c.clientQuote) || quotesOverlap(f.quote, c.otherClientQuote)) && !found.some((n) => n.topic === f.topic));
    if (left.length) problems.push(`The clash "${c.clientQuote}" against "${c.otherClientQuote}" is no longer reported. If it is settled, also return ${left.map((f) => `"${f.topic}"`).join(" and ")} in "found": the statement that holds as a confirmed requirement, and the one that was dropped as an exclusion quoting the client's newest words.`);
    // Silence settles nothing. The clash stays open until one of the statements is settled.
    const touched = found.some((n) => quotesOverlap(n.quote, c.clientQuote) || quotesOverlap(n.quote, c.otherClientQuote) || project.facts.some((f) => f.topic === n.topic && f.quote && (quotesOverlap(f.quote, c.clientQuote) || quotesOverlap(f.quote, c.otherClientQuote))));
    if (left.length && !touched) {
      const { kind, topic, freelancerQuote, clientQuote, otherClientQuote, explanation, consequence, severity } = c;
      const same = { kind, topic, freelancerQuote, clientQuote, otherClientQuote, explanation, consequence, severity };
      mismatches.push(same);
      conflicts.push(same);
    }
  }
  const disputed = (quote: string) =>
    conflicts.some((c) => quotesOverlap(quote, c.clientQuote) || quotesOverlap(quote, c.otherClientQuote));
  const known = project.facts
    .filter((f) => f.status === "confirmed" && f.quote && !found.some((n) => n.topic === f.topic))
    .map(({ topic, category, text, nature, quote = "" }) => ({ topic, category, text, quote, nature, status: "confirmed" as const, why: "", relation: "answers" as const, impact: "" }));
  const settledFound = [...found, ...known.filter((f) => disputed(f.quote))].map((f) =>
    f.status === "confirmed" && disputed(f.quote)
      ? { ...f, status: "unclear" as const, why: "The client also said something that does not fit with this." }
      : f,
  );
  const confirmed = new Set([...known.filter((f) => !disputed(f.quote)), ...settledFound.filter((f) => f.status === "confirmed")].map((f) => f.topic));

  // Decided by the freelancer, unless this turn shows the client has something to say about it.
  const decided = project.decisions.filter((d) => d.state !== "objected" && !found.some((f) => f.topic === d.topic)).map((d) => d.topic);
  const closed = new Set([...decided, ...putOff(project), ...undecided.map((u) => u.topic)]);
  const gaps = uniqueBy(withTopic([...undecided.filter((u) => !project.facts.some((x) => x.topic === u.topic)).map((u) => ({ ...u, category: "scope" as const, importance: "important" as const, why: "The client will decide this later." })), ...raw.gaps]), (g) => g.topic).filter((g) => !confirmed.has(g.topic)).slice(0, 8);

  // What the client contradicted comes first, then what would mean doing the work again.
  const weight = (q: { topic: string; importance: "blocker" | "important" | "nice" }) => (conflicts.some((c) => c.topic === q.topic) ? 0 : { blocker: 1, important: 2, nice: 3 }[q.importance]);
  const questions = uniqueBy(withTopic([...raw.questions, ...past.questions]), (q) => q.topic)
    .filter((q) => q.question && !closed.has(q.topic) && !alreadyAnswered(project, q.question))
    // Two wordings of one question are one question.
    .filter((q, i, all) => !all.slice(0, i).some((x) => sameQuestion(x.question, q.question)))
    .toSorted((a, b) => weight(a) - weight(b))
    // A confirmed topic is only worth asking about again when something disagrees with it.
    .filter((q) => !confirmed.has(q.topic) || mismatches.some((m) => m.topic === q.topic))
    .slice(0, 6)
    .map((q) => ({ ...q, options: q.options.filter((o) => o.label).slice(0, 4) }));

  // The cover sheet is a summary, so a line without proof is left out quietly.
  const details = raw.details.filter((d) => {
    const source = findSource(messages, d.quote);
    if (source && /date|deadline|when|time|budget|price|cost/i.test(d.label) && isAsked(source.text, d.quote)) return false;
    return d.label && d.value && source && !messages.some((m) => isOwnView(m, d.quote)) && !doubtAbout(source.text, d.quote, d.value) && !correctedBy(source.text, d.quote, d.value);
  }).map((d) => (unsupported(d.value, support(findSource(messages, d.quote)!, d.quote)).length ? { ...d, value: d.quote.slice(0, 200) } : d)).slice(0, 8);

  const suggestions = uniqueBy(withTopic(raw.suggestions), (s) => s.topic)
    .filter((s) => s.text && !confirmed.has(s.topic))
    .slice(0, 3);

  return {
    output: { ...raw, title: checkedTitle(messages, raw), reply: [withoutClaims(raw.reply), ...again].filter(Boolean).join(" "), found: settledFound, gaps, undecided, mismatches, matches, questions, suggestions, details, next: settleNext(project, raw.next, { questions, mismatches, confirmed: confirmed.size }) },
    problems,
  };
}

/** A title may not name something the client never asked for or has ruled out. Without a good one, the project keeps the title it has. */
const checkedTitle = (messages: Message[], raw: TurnOutput) =>
  isNegative(raw.title) || inventedInTitle(raw.title, messages.map((m) => support(m, "")).join(". "), raw.kind).length ? "" : raw.title;

/** Keeps the AI's choice of next step unless the project makes that step impossible. */
function settleNext(
  project: Project,
  next: TurnOutput["next"],
  now: { questions: unknown[]; mismatches: unknown[]; confirmed: number },
): TurnOutput["next"] {
  const possible = {
    ask_client: now.questions.length > 0,
    review_mismatches: now.mismatches.length > 0,
    collect_interpretation: !project.interpretation,
    write_brief: now.confirmed > 0,
  };
  if (possible[next.action]) return next;
  if (possible.review_mismatches) return { action: "review_mismatches", reason: "Your reading and the client's words still differ." };
  if (possible.ask_client) return { action: "ask_client", reason: "Some decisions still need the client's answer." };
  if (possible.collect_interpretation) return { action: "collect_interpretation", reason: "Write down how you understand the project so it can be compared with the client's words." };
  return { action: "write_brief", reason: "There are no open questions left to ask." };
}

/** Keeps only what the confirmed facts say. A line that adds something is replaced by the facts it was based on. */
export function reviewBrief(project: Project, raw: BriefOutput): { output: BriefOutput; problems: string[] } {
  const facts = new Map(confirmedRequirements(project).map((f) => [f.topic, f]));
  const says = (f: Fact) => `${f.text}. ${f.quote ?? ""}. ${project.messages.find((m) => m.id === f.messageId)?.context ?? ""}`;
  const ruledOut = project.facts.filter((f) => f.nature === "exclusion" && f.status === "confirmed").map(says).join(". ");
  const added = (text: string, basis: Fact[]) => unsupported(text, `${basis.map(says).join(". ")}${isNegative(text) ? `. ${ruledOut}` : ""}`);
  const rejected: string[] = [];
  const refuse = (text: string, extra: string[]) => rejected.push(`"${text}": the confirmed facts do not say ${extra.map((w) => `"${w}"`).join(", ")}. Say it with the words of the facts.`);

  const backed = (items: BriefOutput["deliverables"]) => {
    const lines = items.map((i) => ({ text: i.text, topics: [...new Set(i.topics.map(topicKey))].filter((t) => facts.has(t)) })).filter((i) => i.text && i.topics.length > 0);
    const kept = lines.map((i) => {
      const extra = added(i.text, i.topics.map((t) => facts.get(t)!));
      if (extra.length) refuse(i.text, extra);
      return extra.length === 0;
    });
    const covered = new Set(lines.filter((_, i) => kept[i]).flatMap((i) => i.topics));
    const own = (topic: string) => (covered.has(topic) ? [] : (covered.add(topic), [{ text: facts.get(topic)!.text, topics: [topic] }]));
    return lines.flatMap((line, i) => (kept[i] ? [line] : line.topics.flatMap(own))).slice(0, 16);
  };
  const deliverables = backed(raw.deliverables);
  const acceptance = backed(raw.acceptance);

  const lines = raw.deliverables.length + raw.acceptance.length;
  const mostlyInvented = rejected.length * 2 > lines;
  const sentences = raw.overview.match(/.+?(?:[.!?।](?=\s|$)|$)\s*/g) ?? [];
  const true_ = sentences.filter((s) => {
    const extra = added(s, [...facts.values()]);
    if (extra.length) refuse(s.trim(), extra);
    return extra.length === 0;
  });
  const overview = true_.join("").trim() || (raw.overview && facts.size ? `The client asked for: ${[...facts.values()].map((f) => f.text.replace(/[.\s]+$/, "")).join("; ")}.`.slice(0, 1600) : "");
  // A second request is only worth it when little of the first answer could be used.
  return { output: { overview, deliverables, acceptance }, problems: mostlyInvented || (sentences.length > 0 && true_.length === 0) ? rejected : [] };
}
export const checkBrief = (project: Project, raw: BriefOutput): BriefOutput => reviewBrief(project, raw).output;
