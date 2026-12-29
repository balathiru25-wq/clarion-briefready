// Packs a preview into the part of a link after "#", which browsers never send to a server.
import { z } from "zod";
import { redactPii } from "@/lib/ai/redact";
import { LIMITS } from "@/lib/preview/contract";
import { Layout, relink, slim } from "@/lib/preview/layout";
import { MAX_QUESTIONS } from "@/lib/agent/priority";
import { isClientMessage, Part, Theme, type Flaw, type Preview, type Project } from "@/lib/state/project";
import type { AskedItem } from "./reply";

const MAX_CODE = 20_000;
const MAX_UNPACKED = 64_000;

// Anyone can edit a link, so its content is checked again when it is opened. Removing a phone number can add a few characters.
const short = (max: number) => z.string().max(max + 20);
const Old = z.tuple([
  z.literal(2),
  z.enum(["page", "cards"]),
  z.array(z.tuple([short(LIMITS.label), Part, short(LIMITS.quote), short(LIMITS.bad), short(LIMITS.ask), z.array(short(LIMITS.option)).min(2).max(3), Theme])).min(1).max(LIMITS.flaws),
]);
const surface = z.enum(["page", "app", "cards"]);
const flawList = z.array(z.tuple([short(LIMITS.label), Part, short(LIMITS.quote), short(LIMITS.bad), short(LIMITS.ask), z.array(short(LIMITS.option)).min(2).max(3), Theme, short(LIMITS.screen)])).max(LIMITS.flaws);
const askedList = z.array(z.tuple([short(400), z.array(short(100)).max(4)])).max(MAX_QUESTIONS);
const reference = z.string().regex(/^(?:[0-9A-Z]{4}-[0-9A-Z]{4})?$/);
const Shared = z.tuple([z.literal(3), surface, flawList, askedList, reference]);
// 4 is 3 with a composed layout at the end.
const Composed = z.tuple([z.literal(4), surface, flawList, askedList, reference, Layout]);
const Any = z.union([Composed, Shared, Old]);
/** Chat apps cut or mangle very long links. A longer layout is left out, and the built-in version is shown. */
export const MAX_COMPOSED = 7_000;

export interface Review { surface: Preview["surface"]; flaws: Flaw[]; questions?: { question: string; options: string[] }[]; ref?: string; layout?: Layout }

const pack = async (data: unknown) => {
  const packed = new Blob([JSON.stringify(data)]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  const bytes = new Uint8Array(await new Response(packed).arrayBuffer());
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
};

/** Words from the freelancer's own notes are not the client's, so they are never quoted back to them. */
export const withoutNotes = (p: Pick<Project, "messages">, flaws: Flaw[]): Flaw[] => {
  const same = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
  const written = p.messages.filter((m) => isClientMessage(m) && !m.notes).map((m) => same(m.text));
  return flaws.map((f) => (f.quote && !written.some((t) => t.includes(same(f.quote))) ? { ...f, quote: "" } : f));
};

/** Leaves out topic keys, "why", risks and everything else that is a note for the freelancer. */
export async function packPreview({ surface, flaws, questions = [], ref = "", layout }: Review): Promise<string> {
  const data: z.infer<typeof Shared> = [
    3,
    surface,
    flaws.map((f) => [redactPii(f.label), f.part, redactPii(f.quote), redactPii(f.bad), redactPii(f.ask), f.options.map(redactPii), f.theme, redactPii(f.screen ?? "")]),
    questions.slice(0, MAX_QUESTIONS).map((q) => [redactPii(q.question).replace(/\s+/g, " ").trim(), q.options.slice(0, 4).map(redactPii)]),
    ref,
  ];
  if (layout && flaws.length) {
    // In a link a decision is known by its place in the list.
    const linked = slim(relink(layout, (id) => { const i = flaws.findIndex((f) => f.id === id); return i < 0 ? undefined : String(i); }));
    const code = await pack([4, ...data.slice(1), linked]);
    if (code.length <= MAX_COMPOSED) return code;
  }
  return pack(data);
}

export interface SharedFlaw {
  id: string;
  label: string;
  part: Part;
  quote: string;
  bad: string;
  ask: string;
  options: string[];
  theme: Theme;
  screen: string;
}
export interface SharedPreview {
  surface: Preview["surface"];
  flaws: SharedFlaw[];
  questions: AskedItem[];
  ref: string;
  layout?: Layout;
}

/** Returns null for anything that is not a complete, valid preview link. */
export async function unpackPreview(code: string): Promise<SharedPreview | null> {
  if (!code || code.length > MAX_CODE) return null;
  try {
    const bytes = Uint8Array.from(atob(code.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_UNPACKED) {
        void reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(value);
    }
    const [, surface, flaws, questions = [], ref = "", layout] = Any.parse(JSON.parse(await new Blob(chunks).text()));
    if (flaws.length + questions.length === 0) return null;
    return {
      surface,
      flaws: flaws.map(([label, part, quote, bad, ask, options, theme, screen = ""], i) => ({ id: String(i), label, part, quote, bad, ask, options, theme, screen })),
      questions: questions.map(([question, options], i) => ({ id: `q${i}`, question, options })),
      ref,
      ...(layout ? { layout: relink(layout, (id) => (flaws[Number(id)] ? id : undefined)) } : {}),
    };
  } catch {
    return null;
  }
}
