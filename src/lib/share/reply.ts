// The message a client sends back from the review page. Plain text, so both sides can read and edit it.
import { redactPii } from "@/lib/ai/redact";
import type { Flaw } from "@/lib/state/project";

const HEADER = "My feedback on the preview:";
const ASKED_HEADER = "My answers to your questions:";
// The first wording was used until 29 December 2026. Replies written with it are still read.
const HEADERS = /my (?:answers to (?:the bad version|your questions)|feedback on the preview):/i;
const NOT_SURE = "Not sure yet";
const NO_IDEA = "I'm not sure what I'd prefer.";
export const MAX_ANSWER = 200;
/** "Yes" says nothing on its own, so the question goes with it. */
export const spelledOut = (question: string | undefined, choice: string) => (question && /^(?:yes|no)\b/i.test(choice) ? `${question} ${choice}` : choice);
/** The client turned this down without knowing what they would like instead. */
export const NOT_THIS = "\u0000not-this";

/** What the client did with each item: their choice, NOT_THIS, null for "not sure", or nothing when untouched. */
export type Answers = Record<string, string | null | undefined>;
export interface AskedItem { id: string; question: string; options: string[] }
/** True when the client chose something other than what was shown. */
export const isChange = (answer: string | null | undefined, bad: string): boolean => Boolean(answer) && answer !== bad && answer !== NOT_THIS;

export function buildReply(flaws: (Pick<Flaw, "id" | "label" | "bad"> & { ask?: string })[], answers: Answers, { questions = [], ref = "", also = "" }: { questions?: AskedItem[]; ref?: string; also?: string } = {}): string {
  const clean = (id: string) => answers[id]?.replace(/\s+/g, " ").trim().slice(0, MAX_ANSWER);
  const lines = [
    ...questions.filter((q) => answers[q.id] !== undefined).map((q) => (clean(q.id) ? `${q.question} Answer: ${clean(q.id)}` : `${q.question} ${NOT_SURE}.`)),
    ...flaws.filter((f) => answers[f.id] !== undefined).map((f) => {
      if (answers[f.id] === NOT_THIS) return `${f.label}. Not that: "${f.bad}". ${NO_IDEA}`;
      const choice = clean(f.id);
      if (choice === f.bad) return `${f.label}. I'm happy with: ${f.bad}`;
      return `${f.label}. ${choice ? `Not that: "${f.bad}". I want: ${spelledOut(f.ask, choice)}` : `${NOT_SURE}.`}`;
    }),
  ];
  const untouched = [...questions.map((q) => ({ id: q.id, label: q.question })), ...flaws].filter((x) => answers[x.id] === undefined).map((x) => x.label);
  return [questions.length ? ASKED_HEADER : HEADER, ...lines.map((l, i) => `${i + 1}. ${l}`), ...(also ? [`Also: ${also.replace(/\s+/g, " ").trim().slice(0, MAX_ANSWER)}`] : []), ...(untouched.length ? [`Not answered: ${untouched.join(", ")}`] : []), ...(ref ? [`Ref: ${ref}`] : [])].join("\n");
}

// Chat apps often put a time and a name in front of a pasted message.
export const isPreviewReply = (text: string) => HEADERS.test(text.trimStart().slice(0, 160));

/** Names the project and the preview a link was made for. */
export const replyRef = (text: string): { project: string; preview: string } | null => {
  const m = isPreviewReply(text) ? text.match(/\bRef:\s*([0-9A-Z]{4})-([0-9A-Z]{4})\b/) : null;
  return m && { project: m[1], preview: m[2] };
};

export const plain = (s: string) => redactPii(s).replace(/[’]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();
/** True when the reply answers a statement that the current preview does not show, so it came from an older link. */
export function answersOlderPreview(text: string, flaws: Pick<Flaw, "bad">[]): boolean {
  if (!isPreviewReply(text)) return false;
  const shown = new Set(flaws.map((f) => plain(f.bad)));
  const answered = [...text.matchAll(/Not that:\s*"([\s\S]+?)"\.\s+I(?: want:| don|[’']m not sure)|I[’']?m happy with:[^\S\n]*(.+?)(?=\s+\d+\.\s|\s+Also:|\s+Not answered:|\s+Ref:|\n|$)/gi)].map((m) => plain(m[1] ?? m[2]));
  return answered.some((bad) => !shown.has(bad));
}

/** The reply without its heading, one answer per line, also when a chat app joined the lines. */
export const replyLines = (text: string): string[] => {
  const start = text.search(HEADERS);
  return text.slice(start).replace(HEADERS, "").split(/\n|\s(?=\d+\.\s)|\s(?=Also:\s)|\s(?=Not answered:)|\s(?=Ref:\s)/).map((l) => l.trim()).filter(Boolean);
};

/** Only the parts of the reply that say what the client wants, one per line. */
export function wantedText(text: string): string {
  return replyLines(text)
    .flatMap((line) => {
      const want = line.match(/(?:I want|I[’']?m happy with|Answer):\s*(.+)$/i);
      if (want) return [want[1].trim()];
      if (/^Also:/i.test(line)) return [line.slice(5).trim()];
      return /Not that:|Not answered:|Not sure yet|^Ref:/i.test(line) ? [] : [line];
    })
    .join("\n");
}
