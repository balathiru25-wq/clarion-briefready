// What Gemini returns for a "Not That!" preview: decisions in words, and a layout that names our own components.
import { z } from "zod";
import { list, obj, oneOf, str, type Json } from "@/lib/agent/contract";
import { Part, PARTS, Theme, THEMES } from "@/lib/state/project";
import { TRADES } from "./trade";
import { ACCENTS, CORNERS, KINDS, NAVS, PHOTOS, PICTURES, SIZES, SPACES, STYLES, TONES, TYPES, VARIANTS } from "./layout";

export const LIMITS = { label: 40, quote: 80, bad: 60, why: 120, ask: 120, option: 40, screen: 40, flaws: 8 } as const;

/** Shortens at a word break, so a long line never ends mid-word. */
const clip = (max: number) =>
  z.string().transform((s) => {
    const t = s.replace(/\s+/g, " ").trim();
    return t.length <= max ? t : t.slice(0, max + 1).replace(/\s+\S*$/, "").slice(0, max);
  });

export const PreviewOutput = z.object({
  surface: z.enum(["page", "app", "cards"]),
  flaws: z.array(
    z.object({
      topic: z.string(),
      label: clip(LIMITS.label),
      part: Part.catch("card"),
      quote: z.string().trim(),
      bad: clip(LIMITS.bad),
      why: clip(LIMITS.why),
      ask: clip(LIMITS.ask),
      options: z.array(clip(LIMITS.option)),
      theme: Theme.catch("bare"),
      screen: clip(LIMITS.screen).optional().catch(""),
    }),
  ),
  layout: z.unknown().optional(), // checked on its own in compose.ts, so a bad layout never costs the decisions
});
export type PreviewOutput = z.infer<typeof PreviewOutput>;

export const PREVIEW_SCHEMA: Json = obj({
  surface: oneOf(["page", "app", "cards"], "page: a website for visitors. app: software people log in to or work with, such as a platform, a booking or attendance system or a dashboard. cards: anything that is not on a screen"),
  flaws: list(
    obj({
      topic: str("the exact key of one open topic"),
      label: str("the decision in 1 to 4 plain words"),
      part: oneOf(PARTS, "where it shows; on a page each part except card at most once"),
      quote: str("2 to 10 exact words copied from one client message, about this decision; always empty for a topic with status missing"),
      bad: str("the text shown on the page, under 60 characters"),
      why: str("how the client's words allow this, under 120 characters"),
      ask: str("one question to the client, under 120 characters"),
      options: list({ type: "string" }, "2 or 3 real, different choices, under 40 characters each"),
      theme: oneOf(THEMES, "part look only: the colours that match bad. loud = clashing brights, dark = black and gold, bare = plain grey and empty, sugary = pastel pink, corporate = navy and stiff. Otherwise bare"),
      screen: str("app: the screen it is on, 1 to 4 words, such as who uses it and what for. cards: the stage of the work it belongs to, 1 to 4 words. page: empty"),
    }),
    "3 to 6 flaws, topics in showFirst first; fewer when little is open",
  ),
  layout: obj({
    heading: str("what this is in 1 to 3 plain words, such as Court booking. Never a business name"),
    style: oneOf(STYLES, "design direction. editorial = large type and pictures, few boxes. minimal = quiet and spacious. corporate = structured and trustworthy. luxury = few things shown large. playful = bold colour and round shapes. functional = dense, for daily work"),
    trade: oneOf(TRADES, "the client's line of work; it decides the photos and how the page is put together. cafe also for bakeries, dining = restaurants, freight = logistics, studio = portfolios and creative work, care = health and beauty, stay = rooms and property, drive = vehicles, work = anything else"),
    picture: oneOf(PICTURES, "subject of the drawings that stand in for photos; none when pictures do not help"),
    photo: oneOf(PHOTOS, "natural, gray (black and white) or warm; match the bad text of a flaw about photos"),
    tone: oneOf(TONES, "background: light, soft (pale green grey), warm (blush sand), vivid (strong yellow), dark (near black), ink (deep navy), stone (light warm grey), forest (deep green)"),
    accent: oneOf(ACCENTS, "button colour"),
    type: oneOf(TYPES, "lettering"),
    corners: oneOf(CORNERS, "corners"),
    space: oneOf(SPACES, "tight for busy work tools, airy for looking and choosing"),
    nav: oneOf(NAVS, "top = links, side = work tool with many screens, tabs = bottom bar of a phone app, steps = one task from start to end, none = one long page"),
    screens: list(
      obj({
        name: str("1 to 3 words"),
        sections: list(
          obj({
            kind: oneOf(KINDS, "building block"),
            variant: oneOf(VARIANTS, "one that belongs to this kind"),
            size: oneOf(SIZES, "wide and narrow next to each other share a row"),
            title: str("heading, under 70 characters"),
            text: str("one line, or empty"),
            button: str("button words, or empty"),
            goto: str("exact name of the screen that the button or a tap opens, or empty"),
            search: { type: "boolean", description: "catalogue only: show a search box" },
            choices: list({ type: "string" }, "schedule: times. dashboard: 2 to 4 statuses. detail: extras to tick. Otherwise empty"),
            items: list(
              obj({
                name: str("what it is; for a form, the field's label"),
                note: str("one short line, or empty"),
                tag: str("group to filter by; for a dashboard, its status; for a form one of text, long, number, tick, choice"),
                price: str("only an amount the client wrote, otherwise empty"),
                choices: list({ type: "string" }, "form: answers of a choice field. pricing: what is included. Otherwise empty"),
              }),
              "3 to 8 examples, or empty",
            ),
            topics: list({ type: "string" }, "topic keys of the flaws this part shows, or empty"),
            asked: str("topic key in confirmed that this part fulfils, or empty"),
            swaps: list(
              obj({
                topic: str("topic key of a flaw"),
                option: str("one of that flaw's options, word for word"),
                hide: { type: "boolean", description: "true when this part disappears with that option" },
                text: str("new line of text, or empty"),
                button: str("new button words, or empty"),
                items: list(obj({ name: str("name or field label"), note: str("short line or empty"), tag: str("group, status or field type") }), "the whole new list, or empty to keep it"),
                choices: list({ type: "string" }, "the whole new choices, or empty to keep them"),
              }),
              "one for each option that changes this part",
            ),
          }),
          "1 to 5 parts",
        ),
      }),
      "1 to 5 screens",
    ),
    looks: list(
      obj({ topic: str("topic key of a flaw with part look, fonts or photos"), option: str("one of its options, word for word"), tone: oneOf(TONES, "background"), accent: oneOf(ACCENTS, "button colour"), type: oneOf(TYPES, "lettering"), style: oneOf(STYLES, "direction"), photo: oneOf(PHOTOS, "photos") }),
      "the look for each option of those flaws, or empty",
    ),
    depends: list(obj({ topic: str("topic key of a flaw"), on: str("topic key of the flaw whose answer can change this one") }), "or empty"),
  }),
});
