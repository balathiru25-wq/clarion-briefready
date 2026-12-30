// The shape of a preview that Gemini composes itself: which screens, which building blocks, in which order and look.
// It only names our own components. Nothing in it is ever run as code.
import { z } from "zod";
import { TRADES } from "./trade";

export const TONES = ["light", "soft", "warm", "vivid", "dark", "ink", "stone", "forest"] as const;
export const ACCENTS = ["blue", "green", "teal", "red", "orange", "gold", "violet", "pink", "plain"] as const;
export const TYPES = ["sans", "serif", "wide", "narrow", "mono"] as const;
export const CORNERS = ["sharp", "soft", "round"] as const;
export const SPACES = ["tight", "normal", "airy"] as const;
export const NAVS = ["top", "side", "tabs", "steps", "none"] as const;
/** The overall design direction. It changes how every part is built, not only its colours. */
export const STYLES = ["editorial", "minimal", "corporate", "luxury", "playful", "functional"] as const;
export type Style = (typeof STYLES)[number];
/** Subjects we have our own drawings for. "none" shows no pictures at all. */
export const PICTURES = ["people", "vehicle", "court", "place", "room", "food", "goods", "nature", "none"] as const;
export type Picture = (typeof PICTURES)[number];
export const PHOTOS = ["natural", "gray", "warm"] as const;
export const SIZES = ["full", "wide", "narrow"] as const;

/** Every building block with the ways it can be shown. The first one is used when Gemini names one that does not fit. */
export const BLOCKS = {
  hero: ["split", "cover", "plain"],
  catalogue: ["grid", "rows", "feature"],
  schedule: ["slots", "month", "board", "range"],
  gallery: ["masonry", "strip", "grid"],
  form: ["plain", "steps"],
  summary: ["panel", "bar"],
  detail: ["split", "plain"],
  confirm: ["ticket", "plain"],
  pricing: ["columns", "rows"],
  tracker: ["line", "list"],
  dashboard: ["table", "columns"],
  text: ["plain", "questions"],
} as const;
export type Kind = keyof typeof BLOCKS;
export const KINDS = Object.keys(BLOCKS) as Kind[];
export const VARIANTS = [...new Set(Object.values(BLOCKS).flat())];
export const FIELDS = ["text", "long", "number", "tick", "choice"] as const;

export const ROOM = { screens: 5, sections: 5, all: 12, items: 8, choices: 8, name: 50, title: 70, text: 160, note: 90, tag: 24, choice: 28, button: 28, quote: 160, heading: 28, swaps: 4, looks: 6 } as const;

const line = (max: number) => z.string().max(max + 20);
export const LayoutItem = z.object({ name: line(ROOM.name), note: line(ROOM.note).default(""), tag: line(ROOM.tag).default(""), price: line(ROOM.tag).default(""), choices: z.array(line(ROOM.choice)).max(ROOM.choices).default([]) });
export type LayoutItem = z.infer<typeof LayoutItem>;

/** What a part becomes once the client picks one of the other options. This is how a sketch follows a correction without the AI. */
export const Swap = z.object({
  flaw: z.string().max(100),
  option: z.number().int().min(0).max(2),
  hide: z.boolean().default(false),
  text: line(ROOM.text).default(""),
  button: line(ROOM.button).default(""),
  choices: z.array(line(ROOM.choice)).max(ROOM.choices).default([]),
  items: z.array(LayoutItem).max(ROOM.items).default([]),
});
export type Swap = z.infer<typeof Swap>;
const Look = z.object({ flaw: z.string().max(100), option: z.number().int().min(0).max(2), tone: z.enum(TONES).optional(), accent: z.enum(ACCENTS).optional(), type: z.enum(TYPES).optional(), style: z.enum(STYLES).optional(), photo: z.enum(PHOTOS).optional() });

export const Section = z.object({
  kind: z.enum(KINDS),
  variant: z.string().max(20),
  size: z.enum(SIZES).default("full"),
  title: line(ROOM.title).default(""),
  text: line(ROOM.text).default(""),
  button: line(ROOM.button).default(""),
  goto: z.number().int().min(0).max(ROOM.screens - 1).optional(), // the screen its button or a tap opens
  search: z.boolean().default(false),
  choices: z.array(line(ROOM.choice)).max(ROOM.choices).default([]),
  items: z.array(LayoutItem).max(ROOM.items).default([]),
  flaws: z.array(z.string().max(100)).max(8).default([]), // the decisions shown here, by flaw id
  asked: line(ROOM.quote).default(""), // the client's own words this part rests on
  swaps: z.array(Swap).max(ROOM.swaps).default([]),
});
export type Section = z.infer<typeof Section>;

export const Layout = z.object({
  tone: z.enum(TONES),
  accent: z.enum(ACCENTS),
  type: z.enum(TYPES),
  corners: z.enum(CORNERS),
  space: z.enum(SPACES),
  nav: z.enum(NAVS),
  style: z.enum(STYLES).optional(), // missing in layouts made before there were directions
  picture: z.enum(PICTURES).optional(),
  trade: z.enum(TRADES).optional(), // the line of work, which decides the photos and how the page is put together
  photo: z.enum(PHOTOS).default("natural"),
  heading: line(ROOM.heading).default(""), // what this is, never a business name
  looks: z.array(Look).max(ROOM.looks).default([]),
  depends: z.array(z.object({ flaw: z.string().max(100), on: z.string().max(100) })).max(8).default([]), // look at this one again when the other changes
  screens: z.array(z.object({ name: line(ROOM.tag), sections: z.array(Section).min(1).max(ROOM.sections) })).min(1).max(ROOM.screens),
});
export type Layout = z.infer<typeof Layout>;

const sections = (l: Layout, change: (s: Section) => Section): Layout => ({ ...l, screens: l.screens.map((x) => ({ ...x, sections: x.sections.map(change) })) });

/** Renames the flaws a layout points at, and forgets the ones that are gone. */
export function relink(l: Layout, to: (id: string) => string | undefined): Layout {
  const renamed = <T extends { flaw: string }>(all: T[]) => all.flatMap((x) => { const flaw = to(x.flaw); return flaw === undefined ? [] : [{ ...x, flaw }]; });
  return {
    ...sections(l, (s) => ({ ...s, flaws: s.flaws.flatMap((id) => to(id) ?? []), swaps: renamed(s.swaps) })),
    looks: renamed(l.looks),
    depends: renamed(l.depends).flatMap((d) => { const on = to(d.on); return on === undefined ? [] : [{ ...d, on }]; }),
  };
}

export function styleOf(l: Layout): Style {
  if (l.style) return l.style;
  if (l.nav === "side" || l.type === "mono") return "functional";
  if (l.type === "serif") return l.tone === "dark" || l.tone === "ink" ? "luxury" : "editorial";
  if (l.tone === "vivid" || l.corners === "round") return "playful";
  return l.space === "airy" ? "minimal" : "corporate";
}

const SUBJECTS: [Picture, RegExp][] = [
  ["vehicle", /\b(?:cars?|vehicles?|saloon|sedan|convertible|suv|taxi|bikes?|vans?)\b/i],
  ["court", /\b(?:courts?|badminton|tennis|squash|pitch)\b/i],
  ["people", /\b(?:weddings?|portraits?|couples?|ceremony|bride)\b/i],
  ["food", /\b(?:menu|dish(?:es)?|cakes?|bread|coffee|meals?|restaurant|bakery)\b/i],
  ["room", /\b(?:rooms?|suites?|apartments?|furniture|sofas?|interiors?)\b/i],
  ["place", /\b(?:tours?|trips?|beach|venues?|villas?|hotels?)\b/i],
  ["nature", /\b(?:plants?|flowers?|gardens?|hives?|bees|farms?)\b/i],
  ["goods", /\b(?:products?|shop|bags?|jewell?ery|candles?|gifts?)\b/i],
];
export const subjectOf = (words: string): Picture | undefined => SUBJECTS.find(([, x]) => x.test(words))?.[0];
/** Which drawings fit. Guessed from the words only for layouts that do not say. */
export function pictureOf(l: Layout): Picture {
  if (l.picture) return l.picture;
  const said = l.screens.flatMap((x) => [x.name, ...x.sections.flatMap((s) => [s.title, s.asked, ...s.items.map((i) => i.name)])]).join(" ");
  return subjectOf(said) ?? "none";
}

/** Without empty fields, so a link stays short. Reading it back fills them in again. */
export const slim = (l: Layout): unknown => JSON.parse(JSON.stringify(l, (_, v: unknown) => (v === "" || v === false || (Array.isArray(v) && v.length === 0) ? undefined : v)));
