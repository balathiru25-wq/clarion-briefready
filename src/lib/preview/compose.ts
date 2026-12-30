// Checks a layout that Gemini composed. What breaks a rule is left out. If too little is left, the built-in version is shown instead.
import { evidenceMessages, topicKey } from "@/lib/agent/check";
import { redactPii } from "@/lib/ai/redact";
import type { Project } from "@/lib/state/project";
import { clashes } from "@/lib/validation/money";
import { z } from "zod";
import { TRADES } from "./trade";
import { ACCENTS, BLOCKS, CORNERS, FIELDS, KINDS, Layout, NAVS, PHOTOS, PICTURES, ROOM, SIZES, SPACES, STYLES, TONES, TYPES, type LayoutItem, type Section } from "./layout";

/** Shortens at a word break, so a long line never ends mid-word. */
export const clipped = (s: string, max: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length <= max ? t : t.slice(0, max + 1).replace(/\s+\S*$/, "").slice(0, max);
};
const words = (max: number) => z.string().catch("").transform((s) => clipped(redactPii(s), max));
const some = <T extends z.ZodType>(item: T, max: number) => z.array(z.unknown()).catch([]).transform((all) => all.flatMap((x) => { const r = item.safeParse(x); return r.success ? [r.data as z.output<T>] : []; }).slice(0, max));

const RawItem = z.object({ name: words(ROOM.name), note: words(ROOM.note), tag: words(ROOM.tag), price: words(ROOM.tag), choices: some(words(ROOM.choice), ROOM.choices) });
const RawSwap = z.object({ topic: z.string(), option: z.string(), hide: z.boolean().catch(false), text: words(ROOM.text), button: words(ROOM.button), choices: some(words(ROOM.choice), ROOM.choices), items: some(RawItem, ROOM.items) });
const maybe = <T extends readonly [string, ...string[]]>(all: T) => z.enum(all).optional().catch(undefined);
const RawLook = z.object({ topic: z.string(), option: z.string(), tone: maybe(TONES), accent: maybe(ACCENTS), type: maybe(TYPES), style: maybe(STYLES), photo: maybe(PHOTOS) });
const RawSection = z.object({
  kind: z.enum(KINDS), variant: z.string().catch(""), size: z.enum(SIZES).catch("full"),
  title: words(ROOM.title), text: words(ROOM.text), button: words(ROOM.button), goto: words(ROOM.tag),
  search: z.boolean().catch(false), choices: some(words(ROOM.choice), ROOM.choices), items: some(RawItem, ROOM.items),
  topics: some(z.string(), 8), asked: z.string().catch(""), swaps: some(RawSwap, 12),
});
const RawLayout = z.object({
  tone: z.enum(TONES).catch("light"), accent: z.enum(ACCENTS).catch("blue"), type: z.enum(TYPES).catch("sans"),
  corners: z.enum(CORNERS).catch("soft"), space: z.enum(SPACES).catch("normal"), nav: z.enum(NAVS).catch("top"),
  style: maybe(STYLES), picture: maybe(PICTURES), trade: maybe(TRADES), photo: z.enum(PHOTOS).catch("natural"), heading: words(ROOM.heading),
  looks: some(RawLook, 12), depends: some(z.object({ topic: z.string(), on: z.string() }), 8),
  screens: some(z.object({ name: words(ROOM.tag), sections: some(RawSection, ROOM.sections) }), ROOM.screens),
});

const WEB = /https?:|www\.|[a-z0-9-]\.(?:com|net|org|in|co|io|ru|info|biz|site|shop|xyz|app|dev)\b/i;
/** Praise and track records that only the business itself could state. */
const CLAIM = /\baward|\btrusted by|\bcertified|\baccredited|years?[’']? (?:of )?experience|\bsince (?:19|20)\d\d|\d\s?\+|\d(?:\.\d)?\s?(?:stars?|\/\s?5|%)|\breviews?\b|\btestimonials?\b|#\s?1\b|\bno\.? ?1\b|\bbest in\b|\bguarantee/i;
const PERSON = /\b(?:Dr|Mr|Mrs|Ms|Prof|Coach)\.?\s+\p{Lu}\p{Ll}{2,}|\b\p{Lu}\.\s?\p{Lu}\p{Ll}{2,}/u;
const MONEY = /[₹$€£]|\b(?:rs|inr|usd|eur|gbp)\b\.?/i;
const digits = (s: string): string[] => s.match(/\d[\d,.]*\d|\d/g)?.map((d) => d.replace(/[,.]/g, "")) ?? [];

const HOLDS_ITEMS = new Set<Section["kind"]>(["catalogue", "gallery", "pricing", "tracker", "dashboard", "form"]);
const WORKS = new Set<Section["kind"]>(["catalogue", "schedule", "gallery", "form", "pricing", "tracker", "dashboard"]);

export function checkLayout(project: Project, raw: unknown, flaws: { topic: string; bad: string; options: string[] }[]): Layout | undefined {
  const topics = flaws.map((f) => f.topic);
  const bads = flaws.map((f) => f.bad);
  /** Which decision and which of its options is meant. A made-up option is dropped. */
  const pick = (x: { topic: string; option: string }) => {
    const flaw = topicKey(x.topic);
    const option = flaws.find((f) => f.topic === flaw)?.options.findIndex((o) => o.toLowerCase() === x.option.trim().toLowerCase()) ?? -1;
    return option < 0 ? null : { flaw, option };
  };
  const read = RawLayout.safeParse(raw);
  if (!read.success) return undefined;
  const said = evidenceMessages(project).map((m) => m.text).join("\n");
  const figures = new Set(digits(said));
  // A decision is shown on its own, so that a correction takes its words away.
  const decided = new Set(bads.map((b) => b.toLowerCase().replace(/[.!]$/, "")));
  const own = (s: string) => said.toLowerCase().includes(s.toLowerCase());
  const priced = (s: string) => MONEY.test(s) && !digits(s).every((d) => figures.has(d));
  /** Text a client could take for a fact about their business is left out. */
  const safe = (s: string) => (s && (decided.has(s.toLowerCase().replace(/[.!]$/, "")) || WEB.test(s) || (CLAIM.test(s) && !own(s)) || priced(s) || (PERSON.test(s) && !own(s.match(PERSON)![0])) || clashes(project, s)) ? "" : s);
  // A button or a field is by nature something done on a screen.
  const onScreen = (s: string) => (s && clashes(project, `${s} online`) ? "" : safe(s));
  const quotes = new Map(project.facts.filter((f) => f.status === "confirmed" && f.nature === "requirement" && f.quote).map((f) => [f.topic, f.quote!]));

  const item = (s: { kind: Section["kind"] }) => (i: z.output<typeof RawItem>, n: number): LayoutItem[] => {
    const field = s.kind === "form";
    if (!i.name || clashes(project, field ? `${i.name} online` : `${i.name} ${i.note}`)) return [];
    const type = (FIELDS as readonly string[]).includes(i.tag) ? i.tag : i.choices.length > 1 ? "choice" : "text";
    const choices = i.choices.map(safe).filter(Boolean);
    return [{
      name: safe(i.name) || `Example ${n + 1}`, note: safe(i.note), choices,
      tag: field ? (type === "choice" && choices.length < 2 ? "text" : type) : safe(i.tag),
      price: i.price && digits(i.price).every((d) => figures.has(d)) ? safe(i.price) : i.price ? "Your price" : "",
    }];
  };

  const placed = new Set<string>();
  let room = ROOM.all as number;
  const screens = read.data.screens.flatMap((x, n) => {
    const kept = x.sections.flatMap((s) => {
      const items = s.items.flatMap(item(s)).filter((i, k, list) => list.findIndex((y) => y.name === i.name) === k);
      const title = safe(s.title);
      if ((s.title && !title && clashes(project, s.title)) || (HOLDS_ITEMS.has(s.kind) && items.length < (s.kind === "form" ? 1 : 2)) || room <= 0) return [];
      if (s.kind === "text" && !safe(s.text) && !items.length) return [];
      room--;
      const flaws = s.topics.map(topicKey).filter((t) => topics.includes(t) && !placed.has(t) && Boolean(placed.add(t)));
      const swaps = s.swaps.flatMap((x) => {
        const to = pick(x);
        const swap = { hide: x.hide, text: safe(x.text), button: onScreen(x.button), choices: x.choices.map(safe).filter(Boolean), items: x.items.flatMap(item(s)).filter((i, k, list) => list.findIndex((y) => y.name === i.name) === k) };
        return to && (swap.hide || swap.text || swap.button || swap.choices.length || swap.items.length) ? [{ ...to, ...swap }] : [];
      }).slice(0, ROOM.swaps);
      const variants: readonly string[] = BLOCKS[s.kind];
      return [{ kind: s.kind, variant: variants.includes(s.variant) ? s.variant : variants[0], size: s.size, title, text: safe(s.text), button: onScreen(s.button), to: s.goto, search: s.search, choices: [...new Set(s.choices.map(safe).filter(Boolean))], items, flaws, asked: (quotes.get(topicKey(s.asked)) ?? "").slice(0, ROOM.quote), swaps }];
    });
    return kept.length ? [{ name: safe(x.name) || `Screen ${n + 1}`, was: x.name, sections: kept }] : [];
  });
  const all = screens.flatMap((x) => x.sections);
  if (all.length < 2 || !all.some((s) => WORKS.has(s.kind))) return undefined;

  const at = (name: string) => screens.findIndex((x) => name && x.was.toLowerCase() === name.toLowerCase());
  const { tone, accent, type, corners, space, nav, style, picture, trade, photo } = read.data;
  const layout = {
    tone, accent, type, corners, space, style, picture, trade, photo,
    heading: safe(read.data.heading),
    looks: read.data.looks.flatMap((x) => { const to = pick(x); return to ? [{ ...to, tone: x.tone, accent: x.accent, type: x.type, style: x.style, photo: x.photo }] : []; }).slice(0, ROOM.looks),
    depends: read.data.depends.map((d) => ({ flaw: topicKey(d.topic), on: topicKey(d.on) })).filter((d) => d.flaw !== d.on && topics.includes(d.flaw) && topics.includes(d.on)),
    // Every screen must stay reachable, because a decision may be on it.
    nav: screens.length > 1 && nav === "none" ? ("top" as const) : nav,
    screens: screens.map((x) => ({ name: x.name, sections: x.sections.map(({ to, ...s }) => ({ ...s, ...(at(to) >= 0 ? { goto: at(to) } : {}) })) })),
  };
  const done = Layout.safeParse(layout);
  return done.success ? done.data : undefined;
}
