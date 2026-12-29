"use client";
import { Component, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { adapt, toCheckAgain } from "@/lib/preview/adapt";
import { pictureOf, styleOf, type Layout, type LayoutItem, type Section, type Style } from "@/lib/preview/layout";
import { isChange, NOT_THIS, type Answers } from "@/lib/share/reply";
import type { Flaw } from "@/lib/state/project";
import { Block, type Flow, type Pick as Choice } from "./blocks";
import { sketchFonts } from "./fonts";
import { Look, SKINS } from "./skins";

type Shown = Pick<Flaw, "id" | "label" | "bad" | "quote" | "part" | "options">;
interface Props { layout: Layout; flaws: Shown[]; answers?: Answers; order?: string[]; activeId?: string | null; onPick?: (id: string) => void }

// Background, text, quiet text, surface, line, and two colours for picture stand-ins.
const TONE: Record<Layout["tone"], string[]> = {
  light: ["#ffffff", "#1b1f24", "#565e68", "#f4f5f7", "#cfd4da", "#a9b6c5", "#dce3ea"],
  soft: ["#eef4f1", "#17302c", "#48605b", "#ffffff", "#c3d3cd", "#a9c4ba", "#d5e4de"],
  warm: ["#f3e4da", "#35211b", "#6f5248", "#fbf3ee", "#d9bdae", "#b98873", "#e2c1af"],
  vivid: ["#ffd84a", "#171a12", "#4f4712", "#fff1b5", "#d3a90f", "#1c7a50", "#8fd0a4"],
  dark: ["#141518", "#f3f2ee", "#b4b7bd", "#202227", "#454952", "#3b3f48", "#6b6f79"],
  ink: ["#0f1d33", "#eef3fb", "#aebdd4", "#182b49", "#3a5076", "#24406b", "#4b6b9c"],
};
const ACCENT: Record<Layout["accent"], [string, string]> = {
  blue: ["#2456d6", "#fff"], green: ["#17754a", "#fff"], teal: ["#0b6b75", "#fff"], red: ["#b3261e", "#fff"], orange: ["#a84300", "#fff"],
  gold: ["#d9b65a", "#1b1508"], violet: ["#6b3fc4", "#fff"], pink: ["#b0266e", "#fff"], plain: ["var(--fg)", "var(--bg)"],
};
const HEAD: Record<Layout["type"], string> = {
  sans: "inherit", serif: "var(--font-source-serif), Georgia, serif", wide: "Verdana, 'Trebuchet MS', sans-serif",
  narrow: "var(--font-narrow), 'Arial Narrow', sans-serif", mono: "var(--font-geist-mono), Consolas, monospace",
};
const RADIUS = { sharp: "0px", soft: "8px", round: "20px" };
const GAP = { tight: "12px", normal: "18px", airy: "28px" };
const SPAN = { full: "@2xl:col-span-3", wide: "@2xl:col-span-2", narrow: "@2xl:col-span-1" };
const PHOTO = { natural: "", gray: "[&_.art]:grayscale", warm: "[&_.art]:sepia-[.45] [&_.art]:saturate-150" };

function colours(l: Layout, style: Style): CSSProperties {
  const [bg, fg, mut, card, line, a1, a2] = TONE[l.tone];
  const [ac, on] = ACCENT[l.tone === "vivid" && l.accent === "gold" ? "plain" : l.accent];
  const head = style === "luxury" && l.type === "serif" ? "var(--font-luxury), Georgia, serif" : style === "playful" && l.type === "sans" ? "var(--font-playful), sans-serif" : HEAD[l.type];
  return { "--bg": bg, "--fg": fg, "--mut": mut, "--card": card, "--line": line, "--a1": a1, "--a2": a2, "--ac": ac, "--on": on, "--car": l.tone === "dark" ? "#050607" : ac, "--head": head, "--r": RADIUS[l.corners], "--g": GAP[l.space], background: bg, color: fg } as CSSProperties;
}

/** The same blue mark in every sketch, so a guess is never taken for content. */
export const Badge = ({ children }: { children: ReactNode }) => <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-[#315efb] font-sans text-sm leading-none font-bold text-white ring-2 ring-white">{children}</span>;

/** One guess, written where it takes effect. Tapping it asks whether it is right. */
function Guess({ f, answer, active, seen, again, onPick }: { f: Shown; answer: string | null | undefined; active: boolean; seen: boolean; again?: string; onPick?: (id: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [active]);
  const changed = isChange(answer, f.bad);
  const refused = answer === NOT_THIS;
  const state = again || answer === undefined ? "" : answer === null ? "Not sure yet" : refused ? "Not that" : changed ? "Changed" : "Right";
  const words = (
    <span className="min-w-0 [overflow-wrap:anywhere]">
      <span className="block text-sm opacity-75">{f.label}{state && `. ${state}`}</span>
      {changed && <span key={answer} className="enter block leading-snug font-semibold">{answer}</span>}
      <span className={`block leading-snug ${changed || refused ? "text-sm line-through opacity-70" : "font-semibold"} ${onPick && !state ? "underline decoration-[#315efb] decoration-dotted decoration-2 underline-offset-4" : ""}`}>{f.bad}</span>
      {again && <span className="mt-1 block text-sm font-semibold">You changed “{again}”. Is this still right?</span>}
      {changed && !seen && <span className="mt-1 block text-sm opacity-75">Noted. The preview can’t show this one.</span>}
    </span>
  );
  const shape = `flex min-h-11 w-fit max-w-full items-start gap-3 py-1 text-left`;
  return (
    <div ref={ref} className="scroll-my-32">
      {onPick
        ? <button type="button" data-guess={f.id} aria-label={`${f.label}: ${changed ? answer : f.bad}. ${state || "Is this right?"}`} onClick={() => onPick(f.id)} className={`${shape} rounded-md transition-shadow duration-300 hover:shadow-[0_0_0_6px_rgb(49_94_251/0.14)] ${active ? "shadow-[0_0_0_6px_rgb(49_94_251/0.3)]" : ""}`}><Badge>{again || answer === undefined ? "?" : answer === null ? "…" : refused ? "×" : "✓"}</Badge>{words}</button>
        : <div className={shape}>{words}</div>}
    </div>
  );
}

/** A choice made in a part that has changed since no longer counts. */
function stillThere(l: Layout, gone: Set<string>, key: string, pick: Choice): boolean {
  const [screen, part, field] = key.split("-");
  const s = l.screens[Number(screen)]?.sections[Number(part)];
  if (!s || gone.has(`${screen}-${part}`)) return false;
  if (field !== undefined) return s.items[Number(field)]?.name === pick.label;
  if (s.kind === "catalogue" || s.kind === "pricing" || s.kind === "gallery") return s.items.some((i) => i.name === pick.value);
  return s.kind !== "detail" || pick.value.split(", ").every((c) => s.choices.includes(c));
}
const SOURCES: Section["kind"][] = ["catalogue", "pricing", "gallery"];

/** What the client chose while trying it, and where they are. Going back loses nothing, because every screen stays loaded. */
export function Composed(p: Props) {
  const [run, setRun] = useState(0);
  return <Sketch key={run} {...p} restart={() => setRun(run + 1)} />;
}

function Sketch({ layout: made, flaws, answers = {}, order, activeId, onPick, restart }: Props & { restart: () => void }) {
  const [today] = useState(() => new Date());
  const [at, setAt] = useState({ screen: 0, followed: null as string | null | undefined });
  const [past, setPast] = useState<number[]>([]);
  const [chosen, setChosen] = useState<Record<string, Choice>>({});
  const [last, setLast] = useState<LayoutItem | null>(null);
  const [ended, setEnded] = useState("");
  const frame = useRef<HTMLDivElement>(null);
  const { layout, gone, shown } = adapt(made, flaws, answers);
  const again = new Map(toCheckAgain(made, flaws, answers, order).map((d) => [d.flaw, flaws.find((f) => f.id === d.on)!.label]));
  const { screens, nav } = layout;
  const style = styleOf(layout);
  const skin = SKINS[style];
  const kinds = screens.flatMap((x) => x.sections);
  const drawn = pictureOf(made);
  const picture = drawn === "none" && kinds.some((s) => s.kind === "gallery") ? "place" : drawn;
  const picks = Object.fromEntries(Object.entries(chosen).filter(([k, p]) => stillThere(layout, gone, k, p)));

  // Picking a guess somewhere else opens the screen it is on.
  if (activeId !== at.followed) {
    const i = screens.findIndex((x) => x.sections.some((s) => activeId && s.flaws.includes(activeId)));
    setAt({ screen: i < 0 ? at.screen : i, followed: activeId });
  }
  const open = (n: number, back = false) => {
    if (n === at.screen) return;
    setPast(back ? past.slice(0, -1) : [...past, at.screen]);
    setAt({ ...at, screen: n });
    setEnded("");
    requestAnimationFrame(() => frame.current?.scrollIntoView({ block: "start" }));
  };
  const go = (from: string, to?: number) => {
    const [screen, part] = from.split("-").map(Number);
    if (to !== undefined && to !== at.screen) return open(to);
    const next = frame.current?.querySelector<HTMLElement>(`[data-part="${screen}-${part + 1}"]`);
    if (next) {
      next.scrollIntoView({ block: "start", behavior: "smooth" });
      return next.focus({ preventScroll: true });
    }
    if (to === undefined && screen < screens.length - 1) return open(screen + 1);
    setEnded(from);
  };
  const choose = (key: string, pick: Choice | null) =>
    setChosen((old) => {
      const rest = Object.entries(old).filter(([k]) => k !== key);
      return Object.fromEntries((pick ? [...rest, [key, pick] as const] : rest).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })));
    });
  const from = screens.findIndex((x, i) => x.sections.some((s, n) => SOURCES.includes(s.kind) && !gone.has(`${i}-${n}`)));
  const source = from < 0 ? null : { screen: from, items: screens[from].sections.find((s) => SOURCES.includes(s.kind))!.items };
  const item = (last && source?.items.find((i) => i.name === last.name)) ?? null;
  const flow: Flow = { picks, choose, item, open: setLast, go, restart, source, here: at.screen, today };

  const links = screens.length > 1 && (
    <nav aria-label="Screens of the sketch" className={`flex [scrollbar-width:none] ${nav === "side" ? "overflow-x-auto @2xl:flex-col" : nav === "tabs" ? `justify-around border-t border-[var(--line)] p-2 ${skin.bar}` : "-mx-3 overflow-x-auto"}`}>
      {screens.map((x, i) => {
        const on = i === at.screen;
        return <button key={i} type="button" aria-current={on ? (nav === "steps" ? "step" : "page") : undefined} className={`min-h-11 shrink-0 px-3 text-left text-[15px] transition-colors ${style === "playful" ? "rounded-[var(--r)]" : ""} ${skin.tab} ${on ? skin.tabOn : ""}`} onClick={() => open(i)}>{nav === "steps" ? `${i + 1}. ` : ""}{x.name}</button>;
      })}
    </nav>
  );
  const heading = layout.heading && <p className={`[font-family:var(--head)] py-2 leading-tight ${skin.heading}`}>{layout.heading}</p>;
  const side = nav === "side";
  const part = (s: Section, id: string) => (
    <section key={id} data-part={id} tabIndex={-1} className={`min-w-0 scroll-mt-4 space-y-5 outline-none ${SPAN[s.size]}`}>
      {gone.has(id) ? <p className="text-[var(--mut)]">Left out, as you chose.</p> : <Block key={s.items.map((i) => i.name).join("|")} s={s} id={id} flow={flow} />}
      {s.asked && !gone.has(id) && <p className="text-sm text-[var(--mut)]">You asked for this: “{s.asked}”</p>}
      {flaws.filter((f) => s.flaws.includes(f.id)).map((f) => <Guess key={f.id} f={f} answer={answers[f.id]} active={activeId === f.id} seen={shown.has(f.id)} again={again.get(f.id)} onPick={onPick} />)}
      {ended === id && <p role="status" className="font-medium">That is where this sketch ends.</p>}
    </section>
  );
  return (
    <Look.Provider value={{ skin, style, picture }}>
      <div ref={frame} data-style={style} style={colours(layout, style)} className={`@container scroll-mt-16 leading-snug transition-colors duration-500 ${sketchFonts} ${PHOTO[layout.photo]}`}>
        <div className={side ? "@2xl:flex" : ""}>
          {(heading || (nav !== "tabs" && links)) && (
            <div className={`px-4 py-2 @2xl:px-8 ${side ? `${skin.bar} border-b @2xl:w-48 @2xl:shrink-0 @2xl:border-r @2xl:border-b-0 @2xl:px-4 @2xl:py-5` : `flex flex-wrap items-center justify-between gap-x-8 @2xl:py-3 ${skin.bar}`}`}>
              {heading}
              {nav !== "tabs" && links}
            </div>
          )}
          <div className="min-w-0 flex-1">
            {past.length > 0 && <button type="button" className="min-h-11 px-4 text-[15px] underline underline-offset-4 @2xl:px-8" onClick={() => open(past.at(-1)!, true)}>Back</button>}
            {screens.map((x, i) => <div key={i} hidden={i !== at.screen} className="enter"><div className={`grid items-start px-4 pt-5 pb-9 @2xl:grid-cols-3 @2xl:px-8 @2xl:pt-8 @2xl:pb-12 ${skin.gap}`}>{x.sections.map((s, n) => part(s, `${i}-${n}`))}</div></div>)}
          </div>
        </div>
        {nav === "tabs" && links}
      </div>
    </Look.Provider>
  );
}

/** If a composed sketch cannot be drawn, the built-in version is shown in its place. */
export class Fallback extends Component<{ instead: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render() {
    return this.state.failed ? this.props.instead : this.props.children;
  }
}
