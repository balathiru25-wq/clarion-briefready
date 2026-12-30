// Lets a composed sketch follow the client's choices at once. Plain code only: what each option changes came with the layout.
import { isChange, NOT_THIS, plain, spelledOut, type Answers } from "@/lib/share/reply";
import type { Flaw, Project } from "@/lib/state/project";
import { isSettled } from "./apply";
import { sketch, tradeIn } from "./sketch";
import { styleOf, type Layout, type Section } from "./layout";

type Decided = Pick<Flaw, "id" | "bad" | "options" | "part">;
export interface Adapted {
  layout: Layout;
  gone: Set<string>; // parts that a choice leaves out, as "screen-part"
  shown: Set<string>; // decisions whose new answer can be seen in the sketch
}

/** The sketch with every choice applied. Positions stay the same, so what the client did elsewhere is kept. */
export function adapt(layout: Layout, flaws: Decided[], answers: Answers): Adapted {
  const chosen = new Map(flaws.filter((f) => isChange(answers[f.id], f.bad)).map((f) => [f.id, f.options.indexOf(answers[f.id]!)]));
  const refused = flaws.filter((f) => chosen.has(f.id) || answers[f.id] === NOT_THIS);
  const gone = new Set<string>();
  const shown = new Set<string>();

  const change = (s: Section, key: string): Section =>
    s.swaps.filter((x) => chosen.get(x.flaw) === x.option).reduce((old, x) => {
      shown.add(x.flaw);
      if (x.hide) gone.add(key);
      return { ...old, text: x.text || old.text, button: x.button || old.button, choices: x.choices.length ? x.choices : old.choices, items: x.items.length ? x.items : old.items };
    }, s);

  let next: Layout = { ...layout, style: styleOf(layout), screens: layout.screens.map((x, i) => ({ ...x, sections: x.sections.map((s, n) => change(s, `${i}-${n}`)) })) };
  for (const f of refused) {
    const look = layout.looks.find((x) => x.flaw === f.id && x.option === chosen.get(f.id));
    if (look) {
      next = { ...next, tone: look.tone ?? next.tone, accent: look.accent ?? next.accent, type: look.type ?? next.type, style: look.style ?? next.style, photo: look.photo ?? next.photo };
      shown.add(f.id);
    } else if (f.part === "look") {
      // Without a look for this answer, the one they turned down at least goes away.
      next = { ...next, tone: "light", accent: "plain" };
      shown.add(f.id);
    } else if (f.part === "photos" && layout.photo !== "natural") {
      next = { ...next, photo: "natural" };
      shown.add(f.id);
    }
  }
  return { layout: next, gone, shown };
}

/** Decisions the client already answered that rest on another one they have changed since. `order` is what they answered, latest last: answering again settles it. */
export const toCheckAgain = (layout: Layout, flaws: Decided[], answers: Answers, order: string[] = []): { flaw: string; on: string }[] =>
  layout.depends.filter((d) => {
    const on = flaws.find((f) => f.id === d.on);
    return Boolean(on && typeof answers[d.flaw] === "string" && order.indexOf(d.flaw) <= order.indexOf(d.on) && (isChange(answers[d.on], on.bad) || answers[d.on] === NOT_THIS));
  });

/** What the client confirmed for a settled decision: one of the options, or their own words. */
function settledAnswer(p: Project, f: Flaw): string {
  const fact = p.facts.find((x) => x.topic === f.topic && x.status === "confirmed")!;
  const said = plain(fact.quote ?? fact.text);
  const same = (o: string) => [o, spelledOut(f.ask, o)].some((x) => plain(x) === said) || said.endsWith(`answer: ${plain(o)}`);
  return [f.bad, ...f.options].find(same) ?? fact.quote ?? fact.text;
}

/** What Gemini composed, or our own version when it sent none. */
export function layoutOf(p: Project): Layout | undefined {
  const layout = p.preview?.layout ?? sketch(p);
  return layout && { ...layout, trade: layout.trade ?? tradeIn(p) };
}

/** The layout to show now. Settled decisions are built in for good, so the sketch never goes against what the client confirmed. */
export function currentLayout(p: Project): Layout | undefined {
  const layout = layoutOf(p);
  const settled = p.preview?.flaws.filter((f) => isSettled(p, f)) ?? [];
  if (!layout || settled.length === 0) return layout;
  const { layout: next, gone } = adapt(layout, settled, Object.fromEntries(settled.map((f) => [f.id, settledAnswer(p, f)])));
  const open = (x: { flaw: string }) => !settled.some((f) => f.id === x.flaw);
  const kept = next.screens.map((x, i) => ({ ...x, i, sections: x.sections.filter((_, n) => !gone.has(`${i}-${n}`)) })).filter((x) => x.sections.length > 0);
  if (kept.length === 0) return undefined;
  const at = (goto: number | undefined) => { const n = kept.findIndex((x) => x.i === goto); return n < 0 ? undefined : n; };
  return {
    ...next,
    looks: next.looks.filter(open),
    depends: next.depends.filter((d) => open(d) && open({ flaw: d.on })),
    screens: kept.map(({ name, sections }) => ({ name, sections: sections.map(({ goto, ...s }) => ({ ...s, swaps: s.swaps.filter(open), flaws: s.flaws.filter((id) => open({ flaw: id })), ...(at(goto) === undefined ? {} : { goto: at(goto) }) })) })),
  };
}
