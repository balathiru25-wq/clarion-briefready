"use client";
// The building blocks of a composed preview. Each one is general: what it is about comes from the layout, and everything works on this device only.
import { useRef, useState, type ReactNode } from "react";
import type { LayoutItem, Section } from "@/lib/preview/layout";
import { Art } from "./Art";
import { hasPhotos, Shot, SiteHero, SiteItems, SiteSteps, SiteWords } from "./site";
import { useLook } from "./skins";

export interface Pick { label: string; value: string }
export interface Flow {
  picks: Record<string, Pick>;
  choose: (key: string, pick: Pick | null) => void;
  item: LayoutItem | null; // the last thing chosen from a list
  open: (item: LayoutItem) => void;
  go: (from: string, to?: number) => void; // to a screen, or on to the next part
  restart: () => void;
  source: { screen: number; items: LayoutItem[] } | null; // where things are chosen
  here: number;
  today: Date;
}
export interface BlockProps { s: Section; id: string; flow: Flow }

const round = "rounded-[var(--r)]";
const plain = `min-h-11 ${round} border border-[var(--line)] px-4 text-[15px] font-medium transition-colors hover:border-[var(--fg)] disabled:opacity-40 disabled:hover:border-[var(--line)]`;
const field = `min-h-11 w-full ${round} border border-[var(--mut)]/60 bg-[var(--bg)] px-3 text-base text-[var(--fg)] focus:border-[var(--fg)]`;
const muted = "text-[var(--mut)]";
/** The classes of the chosen design direction. */
const useSkin = () => {
  const look = useLook();
  const { skin } = look;
  return {
    ...look,
    card: `${skin.card} ${skin.card.includes("bg-") ? round : ""}`,
    btn: `min-h-12 text-[15px] font-semibold ${round} ${skin.btn}`,
    chip: (on: boolean) => `min-h-11 text-[15px] transition-colors duration-150 disabled:line-through disabled:opacity-45 ${skin.chip.includes("border-b") ? "" : round} ${skin.chip} ${on ? skin.chipOn : skin.chipOff}`,
  };
};
function Photo({ n, all = [], className = "" }: { n: number; all?: LayoutItem[]; className?: string }) {
  const { picture, site } = useLook();
  return site && hasPhotos(site) ? <Shot site={site} place="item" n={Math.max(0, n)} names={all.map((i) => i.name)} className={className} /> : <Art picture={picture} n={n} name={all[n]?.name} className={className} />;
}

export function Title({ s, big = false }: { s: Section; big?: boolean }) {
  const { skin } = useLook();
  return (
    <>
      {s.title && <h3 className={`[font-family:var(--head)] text-balance ${big ? skin.big : skin.title}`}>{s.title}</h3>}
      {s.text && <p className={`max-w-[56ch] leading-relaxed ${big ? "mt-4 text-[17px]" : "mt-2"} ${muted}`}>{s.text}</p>}
    </>
  );
}
/** Goes on only when what it needs has been chosen, and says so otherwise. */
function Next({ s, id, flow, needs = "" }: BlockProps & { needs?: string }) {
  const [told, setTold] = useState(false);
  const { btn } = useSkin();
  if (!s.button && s.goto === undefined) return null;
  return (
    <div className="mt-5 flex flex-wrap items-center gap-3">
      <button type="button" className={btn} onClick={() => (needs ? setTold(true) : flow.go(id, s.goto))}>{s.button || "Continue"}</button>
      {told && needs && <p role="status" className="text-[15px] font-medium">{needs}</p>}
    </div>
  );
}

function Hero({ s, id, flow }: BlockProps) {
  const { style, picture, site } = useSkin();
  if (site) return <SiteHero site={site} s={s} go={() => flow.go(id, s.goto)} />;
  const words = <div className="min-w-0"><Title s={s} big /><Next s={s} id={id} flow={flow} /></div>;
  if (picture === "none" || s.variant === "plain") return <div className="max-w-3xl py-4 @2xl:py-8">{words}</div>;
  if (s.variant === "cover" || style === "luxury") return <div className="space-y-6 @2xl:space-y-8"><Photo n={0} className={`h-56 @2xl:h-80 ${round}`} />{words}</div>;
  return <div className="grid items-end gap-6 @2xl:grid-cols-[5fr_4fr] @2xl:gap-10">{words}<Photo n={0} className={`h-60 @2xl:h-96 ${round}`} /></div>;
}

const groupsOf = (items: LayoutItem[]) => [...new Set(items.map((i) => i.tag).filter(Boolean))];
function Groups({ groups, value, onChange }: { groups: string[]; value: string; onChange: (g: string) => void }) {
  const { chip } = useSkin();
  if (groups.length < 2) return null;
  return <div role="group" aria-label="Filter" className="flex flex-wrap gap-2">{["", ...groups].map((g) => <button key={g} type="button" aria-pressed={value === g} className={chip(value === g)} onClick={() => onChange(g)}>{g || "All"}</button>)}</div>;
}

function Catalogue({ s, id, flow }: BlockProps) {
  const { skin, picture, site } = useSkin();
  const [find, setFind] = useState("");
  const [group, setGroup] = useState("");
  const shown = s.items.filter((i) => (!group || i.tag === group) && `${i.name} ${i.note} ${i.tag}`.toLowerCase().includes(find.trim().toLowerCase()));
  const chosen = flow.picks[id]?.value;
  const take = (i: LayoutItem) => {
    flow.open(i);
    flow.choose(id, { label: s.title || "Chosen", value: i.name });
    if (s.goto !== undefined && !s.button) flow.go(id, s.goto);
  };
  // Without pictures, or in a narrow place, a list reads better than a grid of boxes.
  const rows = s.variant === "rows" || (picture === "none" && s.variant !== "feature");
  const word = (i: LayoutItem, on: boolean) => (
    <>
      <span className="flex items-baseline justify-between gap-3"><span className={`leading-snug font-semibold ${rows ? "text-[17px]" : "text-lg"}`}>{i.name}</span>{i.price && <span className="shrink-0 text-[15px] tabular-nums">{i.price}</span>}</span>
      {i.note && <span className="mt-0.5 block text-[15px] opacity-80">{i.note}</span>}
      {on && <span className="mt-1 block text-sm font-semibold">Chosen</span>}
    </>
  );
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0"><Title s={s} /></div>
        {s.search && <label className="w-full @2xl:w-64"><span className="sr-only">Search</span><input type="search" value={find} placeholder="Search" autoComplete="off" onChange={(e) => setFind(e.target.value)} className={field} /></label>}
      </div>
      <Groups groups={groupsOf(s.items)} value={group} onChange={setGroup} />
      <p role="status" className={shown.length ? "sr-only" : muted}>{shown.length ? `${shown.length} shown` : "Nothing matches. Try another word or group."}</p>
      {site ? <SiteItems site={site} items={shown} all={s.items} chosen={chosen} take={take} /> : <ul className={rows ? "divide-y divide-[var(--line)] border-y border-[var(--line)]" : skin.grid}>
        {shown.map((i) => {
          const on = chosen === i.name;
          const n = s.items.indexOf(i);
          if (rows) return <li key={i.name}><button type="button" aria-pressed={on} onClick={() => take(i)} className={`flex min-h-16 w-full items-center gap-4 px-2 py-3 text-left transition-colors hover:bg-[var(--card)] ${on ? "bg-[var(--card)] shadow-[inset_4px_0_0_var(--ac)]" : ""}`}>{picture !== "none" && <Photo n={n} all={s.items} className={`h-14 !w-20 shrink-0 ${round}`} />}<span className="min-w-0 flex-1">{word(i, on)}</span></button></li>;
          return (
            <li key={i.name}>
              <button type="button" aria-pressed={on} onClick={() => take(i)} className={`group relative block h-full w-full overflow-hidden text-left ${round} ${skin.item} ${on ? skin.itemOn : ""}`}>
                {picture !== "none" && <span className={`block overflow-hidden ${skin.item ? "" : round}`}><Photo n={n} all={s.items} className={`${skin.tall} transition-transform duration-500 ease-out group-hover:scale-[1.03]`} /></span>}
                <span className={`block ${skin.over && picture !== "none" ? "py-3" : skin.item ? "p-4" : "pt-3"}`}>{word(i, on)}</span>
              </button>
            </li>
          );
        })}
      </ul>}
      {s.button && <Next s={s} id={id} flow={flow} needs={chosen ? "" : "Choose one first."} />}
    </div>
  );
}

const DAY = 86_400_000;
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const plus = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const name = (d: Date) => d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

function Month({ from, to, today, onDay }: { from: Date | null; to?: Date | null; today: Date; onDay: (d: Date) => void }) {
  const [ahead, setAhead] = useState(0);
  const { style } = useSkin();
  const first = new Date(today.getFullYear(), today.getMonth() + ahead, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const inside = (d: Date) => Boolean(from && (+d === +from || (to && d >= from && d <= to)));
  return (
    <div className={`max-w-md ${style === "functional" || style === "corporate" ? `border border-[var(--line)] bg-[var(--bg)] p-3 ${round}` : ""}`}>
      <div className="mb-2 flex items-center justify-between">
        <button type="button" aria-label="Earlier month" disabled={ahead === 0} className={plain} onClick={() => setAhead(ahead - 1)}>‹</button>
        <p aria-live="polite" className="font-semibold">{first.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</p>
        <button type="button" aria-label="Later month" disabled={ahead === 11} className={plain} onClick={() => setAhead(ahead + 1)}>›</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {Array.from({ length: 7 }, (_, i) => <span key={i} aria-hidden="true" className={`text-xs ${muted}`}>{new Date(2024, 0, i + 1).toLocaleDateString(undefined, { weekday: "narrow" })}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const d = new Date(first.getFullYear(), first.getMonth(), i + 1);
          return <button key={i} type="button" aria-label={name(d)} aria-pressed={inside(d)} disabled={d < today} onClick={() => onDay(d)} className={`min-h-11 rounded-[var(--r)] text-[15px] tabular-nums transition-colors disabled:opacity-35 ${inside(d) ? "bg-[var(--ac)] font-semibold text-[var(--on)]" : "enabled:hover:bg-[var(--card)]"}`}>{i + 1}</button>;
        })}
      </div>
    </div>
  );
}

const TIMES = ["09:00", "11:00", "14:00", "16:00"];
function Schedule({ s, id, flow }: BlockProps) {
  const today = midnight(flow.today);
  const { chip } = useSkin();
  const [day, setDay] = useState<Date | null>(null);
  const [end, setEnd] = useState<Date | null>(null);
  const [time, setTime] = useState("");
  const label = s.title || "When";
  const times = s.choices.length ? s.choices : s.variant === "month" ? [] : TIMES;
  /** Some places are shown as gone, so the client sees what that looks like. */
  const gone = (row: number, col: number) => day !== null && (day.getDate() + row * 3 + col * 2) % 5 === 0;
  const say = (d: Date | null, t: string) => flow.choose(id, d && (t || !times.length) ? { label, value: t ? `${name(d)}, ${t}` : name(d) } : null);
  const setDate = (d: Date) => { setDay(d); setTime(""); say(d, ""); };
  const setSlot = (t: string) => { setTime(t); say(day, t); };
  const ready = Boolean(flow.picks[id]);
  const strip = (
    <div role="group" aria-label="Day" className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
      {Array.from({ length: 10 }, (_, i) => plus(today, i + 1)).map((d) => <button key={+d} type="button" aria-pressed={+d === +(day ?? 0)} aria-label={name(d)} className={`${chip(+d === +(day ?? 0))} min-w-14 shrink-0 py-2 text-center`} onClick={() => setDate(d)}><span className="block text-xs opacity-80">{d.toLocaleDateString(undefined, { weekday: "short" })}</span><span className="block text-lg leading-tight font-semibold tabular-nums">{d.getDate()}</span></button>)}
    </div>
  );
  const range = (d: Date) => {
    if (!day || end || d <= day) { setDay(d); setEnd(null); return flow.choose(id, null); }
    setEnd(d);
    const n = Math.round((+d - +day) / DAY);
    flow.choose(id, { label, value: `${name(day)} to ${name(d)} (${n} ${n === 1 ? "day" : "days"})` });
  };
  const rows = s.items.length ? s.items : (flow.source?.items ?? []);
  const board = s.variant === "board" && rows.length > 0;
  return (
    <div className="space-y-4">
      <Title s={s} />
      {s.variant === "range" ? <><Month from={day} to={end} today={today} onDay={range} /><p role="status" className="text-[15px] font-medium">{end ? flow.picks[id]?.value : day ? `From ${name(day)}. Now tap the last day.` : "Tap the first day, then the last."}</p></>
        : s.variant === "month" ? <Month from={day} today={today} onDay={setDate} /> : strip}
      {s.variant !== "range" && times.length > 0 && (!day ? <p className={muted}>Pick a day to see the times.</p> : board ? (
        <div className="overflow-x-auto [scrollbar-width:thin]">
          <table className="w-full border-separate border-spacing-1 text-[15px]">
            <thead><tr><td />{times.map((t) => <th key={t} scope="col" className={`px-1 font-medium tabular-nums ${muted}`}>{t}</th>)}</tr></thead>
            <tbody>
              {rows.map((r, y) => (
                <tr key={r.name}>
                  <th scope="row" className="pr-2 text-left font-semibold whitespace-nowrap">{r.name}</th>
                  {times.map((t, x) => {
                    const value = `${r.name}, ${t}`;
                    return <td key={t}><button type="button" aria-label={`${value}${gone(y, x) ? ", taken" : ""}`} aria-pressed={time === value} disabled={gone(y, x)} className={`${chip(time === value)} w-full min-w-14 !px-1 !mr-0`} onClick={() => setSlot(value)}>{gone(y, x) ? "Taken" : time === value ? "Yours" : "Free"}</button></td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <div role="group" aria-label="Time" className="flex flex-wrap gap-2">{times.map((t, x) => <button key={t} type="button" aria-pressed={time === t} disabled={gone(0, x)} className={chip(time === t)} onClick={() => setSlot(t)}>{t}</button>)}</div>)}
      <Next s={s} id={id} flow={flow} needs={ready ? "" : s.variant === "range" ? "Choose the first and last day first." : times.length ? "Choose a day and a time first." : "Choose a day first."} />
    </div>
  );
}

function Gallery({ s, id, flow }: BlockProps) {
  const [group, setGroup] = useState("");
  const [large, setLarge] = useState<number | null>(null);
  const { btn } = useSkin();
  const shown = s.items.filter((i) => !group || i.tag === group);
  const at = large === null ? null : shown[large];
  const step = (n: number) => setLarge((large! + n + shown.length) % shown.length);
  const layout = { masonry: "columns-2 gap-3 @2xl:columns-3", strip: "flex snap-x gap-3 overflow-x-auto pb-2", grid: "grid grid-cols-2 gap-3 @2xl:grid-cols-4" }[s.variant] ?? "";
  return (
    <div className="space-y-4">
      <Title s={s} />
      <Groups groups={groupsOf(s.items)} value={group} onChange={(g) => { setGroup(g); setLarge(null); }} />
      {at && (
        <figure className="enter" key={at.name}>
          <Photo n={s.items.indexOf(at)} all={s.items} className={`h-72 @2xl:h-[30rem] ${round}`} />
          <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <span><span className="block font-semibold">{at.name}</span>{at.note && <span className={`block text-[15px] ${muted}`}>{at.note}</span>}</span>
            <span className="flex flex-wrap gap-2">
              <button type="button" className={plain} onClick={() => step(-1)}>Previous</button><button type="button" className={plain} onClick={() => step(1)}>Next</button><button type="button" className={plain} onClick={() => setLarge(null)}>Close</button>
              {s.goto !== undefined && <button type="button" className={btn} onClick={() => { flow.open(at); flow.choose(id, { label: s.title || "Chosen", value: at.name }); flow.go(id, s.goto); }}>{s.button || "Choose this"}</button>}
            </span>
          </figcaption>
        </figure>
      )}
      <ul className={layout}>
        {shown.map((i, n) => (
          <li key={i.name} className={s.variant === "masonry" ? "mb-3 break-inside-avoid" : s.variant === "strip" ? "w-64 shrink-0 snap-start @2xl:w-80" : ""}>
            <button type="button" aria-label={`Open ${i.name}`} aria-pressed={large === n} onClick={() => setLarge(n)} className="group block w-full text-left">
              <Photo n={s.items.indexOf(i)} all={s.items} className={`${round} transition-opacity group-hover:opacity-85 ${s.variant === "masonry" ? ["h-72", "h-44", "h-56", "h-80"][s.items.indexOf(i) % 4] : s.variant === "strip" ? "h-72" : "aspect-square"}`} />
              <span className={`mt-1.5 block text-sm group-hover:underline ${muted}`}>{i.name}</span>
            </button>
          </li>
        ))}
      </ul>
      {!at && s.button && s.goto !== undefined && <Next s={s} id={id} flow={flow} />}
    </div>
  );
}

function Form({ s, id, flow }: BlockProps) {
  const { btn, chip } = useSkin();
  const [values, setValues] = useState<Record<number, string>>({});
  const [missing, setMissing] = useState(false);
  const [at, setAt] = useState(0);
  const steps = s.variant === "steps";
  const newest = useRef<Record<number, string>>({}); // two taps can come before the page is drawn again
  const step = (n: number, by: number) => { const v = Number(newest.current[n] ?? 0) + by; set(n, v > 0 ? String(v) : ""); };
  const set = (n: number, v: string) => { newest.current = { ...newest.current, [n]: v }; setValues((old) => ({ ...old, [n]: v })); setMissing(false); flow.choose(`${id}-${n}`, v ? { label: s.items[n].name, value: v } : null); };
  const empty = (n: number) => s.items[n].tag !== "tick" && !values[n]?.trim();
  const last = !steps || at === s.items.length - 1;
  const send = () => {
    if (steps ? empty(at) : s.items.some((_, n) => empty(n))) return setMissing(true);
    if (last) flow.go(id, s.goto);
    else setAt(at + 1);
  };
  const input = (i: LayoutItem, n: number) => {
    const key = `${id}-in-${n}`;
    const v = values[n] ?? "";
    if (i.tag === "tick") return <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={v === "Yes"} onChange={(e) => set(n, e.target.checked ? "Yes" : "")} className="size-5 accent-[var(--ac)]" />{i.name}</label>;
    if (i.tag === "choice") return <fieldset><legend className="mb-1.5 font-medium">{i.name}</legend><div className="flex flex-wrap gap-2">{i.choices.map((c) => <button key={c} type="button" aria-pressed={v === c} className={chip(v === c)} onClick={() => set(n, c)}>{c}</button>)}</div></fieldset>;
    if (i.tag === "number") return <div role="group" aria-label={i.name}><p className="mb-1.5 font-medium">{i.name}</p><div className="flex items-center gap-3"><button type="button" aria-label="One less" disabled={!Number(v)} className={plain} onClick={() => step(n, -1)}>−</button><output className="min-w-8 text-center text-lg font-semibold">{v || 0}</output><button type="button" aria-label="One more" className={plain} onClick={() => step(n, 1)}>+</button></div></div>;
    const props = { id: key, value: v, maxLength: 120, autoComplete: "off", className: field };
    return <div><label htmlFor={key} className="mb-1.5 block font-medium">{i.name}</label>{i.tag === "long" ? <textarea {...props} rows={3} onChange={(e) => set(n, e.target.value)} className={`${field} py-2`} /> : <input {...props} onChange={(e) => set(n, e.target.value)} />}</div>;
  };
  return (
    <form noValidate className="max-w-xl space-y-4" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <Title s={s} />
      {steps && <div><p className={`text-sm ${muted}`}>{at + 1} of {s.items.length}</p><div aria-hidden="true" className="mt-2 h-1 bg-[var(--line)]"><div className="h-1 bg-[var(--ac)] transition-[width] duration-300" style={{ width: `${((at + 1) / s.items.length) * 100}%` }} /></div></div>}
      {s.items.map((i, n) => (!steps || n === at) && <div key={i.name} className={steps ? "enter" : ""}>{input(i, n)}{i.note && <p className={`mt-1 text-sm ${muted}`}>{i.note}</p>}</div>)}
      <div className="flex flex-wrap items-center gap-3">
        {steps && at > 0 && <button type="button" className={plain} onClick={() => setAt(at - 1)}>Back</button>}
        <button type="submit" className={btn}>{last ? s.button || "Continue" : "Next"}</button>
        <p role="status" className="text-[15px] font-medium">{missing ? "Fill in what is still empty. Anything will do." : ""}</p>
      </div>
      <p className={`text-sm ${muted}`}>What you type here is not saved or sent.</p>
    </form>
  );
}

const Chosen = ({ flow, change }: { flow: Flow; change: boolean }) => {
  const all = Object.entries(flow.picks);
  if (!all.length) return <p className={muted}>Nothing chosen yet.</p>;
  return (
    <dl className="divide-y divide-[var(--line)]">
      {all.map(([key, p]) => {
        const screen = Number(key.split("-")[0]);
        return (
          <div key={key} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0"><dt className={`text-sm ${muted}`}>{p.label}</dt><dd className="font-medium [overflow-wrap:anywhere]">{p.value}</dd></div>
            {change && screen !== flow.here && <dd><button type="button" aria-label={`Change ${p.label}`} className="min-h-11 px-2 text-[15px] underline" onClick={() => flow.go(key, screen)}>Change</button></dd>}
          </div>
        );
      })}
    </dl>
  );
};

function Summary({ s, id, flow }: BlockProps) {
  const { card } = useSkin();
  return <div className={card}><Title s={s.title ? s : { ...s, title: "Your choices" }} /><div className="mt-2" aria-live="polite"><Chosen flow={flow} change /></div><Next s={s} id={id} flow={flow} needs={Object.keys(flow.picks).length ? "" : "Choose something first."} /></div>;
}

function Detail({ s, id, flow }: BlockProps) {
  const { item, source } = flow;
  const { btn, chip, card, skin, picture } = useSkin();
  const extras = flow.picks[id]?.value.split(", ") ?? [];
  if (!item) return <div className={card}><Title s={s} /><p className="mt-2">Choose something first, and it opens here.</p>{source && source.screen !== flow.here && <button type="button" className={`${btn} mt-3`} onClick={() => flow.go(id, source.screen)}>Choose one</button>}</div>;
  const toggle = (c: string) => {
    const next = extras.includes(c) ? extras.filter((x) => x !== c) : [...extras, c];
    flow.choose(id, next.length ? { label: "Extras", value: next.join(", ") } : null);
  };
  return (
    <div className={s.variant === "split" && picture !== "none" ? "grid items-center gap-6 @2xl:grid-cols-[3fr_2fr] @2xl:gap-10" : "space-y-6"}>
      <Photo n={source?.items.findIndex((i) => i.name === item.name) ?? 0} all={source?.items} className={`h-60 @2xl:h-96 ${round}`} />
      <div>
        {s.title && <p className={`text-[15px] ${muted}`}>{s.title}</p>}
        <h3 className={`[font-family:var(--head)] ${skin.title}`}>{item.name}</h3>
        {[item.tag, item.note, item.price, s.text].filter(Boolean).map((t) => <p key={t} className="mt-1">{t}</p>)}
        {s.choices.length > 0 && <div role="group" aria-label="Extras" className="mt-4 flex flex-wrap gap-2">{s.choices.map((c) => <button key={c} type="button" aria-pressed={extras.includes(c)} className={chip(extras.includes(c))} onClick={() => toggle(c)}>{c}</button>)}</div>}
        <Next s={s} id={id} flow={flow} />
      </div>
    </div>
  );
}

function Confirm({ s, flow }: BlockProps) {
  const { skin } = useSkin();
  return (
    <div className={`max-w-xl ${s.variant === "ticket" ? `border-l-8 border-[var(--ac)] bg-[var(--card)] p-6 ${skin.item ? round : ""}` : ""}`}>
      <Title s={s.title ? s : { ...s, title: "All done" }} />
      <div className="mt-3"><Chosen flow={flow} change={false} /></div>
      <p className={`mt-3 text-sm ${muted}`}>This is a sketch. Nothing was sent or booked.</p>
      <button type="button" className={`${plain} mt-3`} onClick={flow.restart}>Start again</button>
    </div>
  );
}

function Pricing({ s, id, flow }: BlockProps) {
  const chosen = flow.picks[id]?.value;
  const { card, chip, skin } = useSkin();
  return (
    <div className="space-y-4">
      <Title s={s} />
      <ul className={s.variant === "columns" ? "grid gap-[var(--g)] @2xl:grid-cols-3" : "space-y-3"}>
        {s.items.map((i) => (
          <li key={i.name} className={`${card} flex flex-col gap-3 ${chosen === i.name ? skin.itemOn : ""} ${s.variant === "rows" ? "@2xl:flex-row @2xl:items-center" : ""}`}>
            <div className="flex-1"><p className="text-lg font-semibold">{i.name}</p>{i.price && <p className="font-medium">{i.price}</p>}{i.note && <p className={muted}>{i.note}</p>}{i.choices.length > 0 && <ul className="mt-2 list-disc pl-5 text-[15px]">{i.choices.map((c) => <li key={c}>{c}</li>)}</ul>}</div>
            <button type="button" aria-pressed={chosen === i.name} aria-label={`Choose ${i.name}`} className={chip(chosen === i.name)} onClick={() => { flow.open(i); flow.choose(id, { label: s.title || "Package", value: i.name }); if (s.goto !== undefined && !s.button) flow.go(id, s.goto); }}>{chosen === i.name ? "Chosen" : "Choose"}</button>
          </li>
        ))}
      </ul>
      {s.button && <Next s={s} id={id} flow={flow} needs={chosen ? "" : "Choose one first."} />}
    </div>
  );
}

function Tracker({ s, id, flow }: BlockProps) {
  const [at, setAt] = useState(0);
  const { site } = useLook();
  if (site) return <div className="space-y-6"><Title s={s} /><SiteSteps site={site} items={s.items} /><Next s={s} id={id} flow={flow} /></div>;
  return (
    <div className="space-y-4">
      <Title s={s} />
      <ol className={s.variant === "line" ? "grid gap-3 @2xl:auto-cols-fr @2xl:grid-flow-col" : "space-y-2"}>
        {s.items.map((i, n) => (
          <li key={i.name} aria-current={n === at ? "step" : undefined} className={`border-[var(--line)] py-1 pl-3 @2xl:pr-2 ${s.variant === "line" ? "border-l-4 @2xl:border-t-4 @2xl:border-l-0 @2xl:pt-3 @2xl:pl-0" : "border-l-4"} ${n <= at ? "!border-[var(--ac)]" : ""}`}>
            <p className={n === at ? "font-semibold" : ""}>{i.name}</p>
            <p className={`text-sm ${muted}`}>{n < at ? "Done" : n === at ? "Now" : "Later"}{i.note && `. ${i.note}`}</p>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2"><button type="button" className={plain} disabled={at === 0} onClick={() => setAt(at - 1)}>One step back</button><button type="button" className={plain} disabled={at === s.items.length - 1} onClick={() => setAt(at + 1)}>Move on a step</button></div>
      <Next s={s} id={id} flow={flow} />
    </div>
  );
}

function Dashboard({ s, id, flow }: BlockProps) {
  const states = (s.choices.length > 1 ? s.choices : [...new Set([...groupsOf(s.items), "Open", "Done"])]).slice(0, 4);
  const { card, chip } = useSkin();
  const [now, setNow] = useState<Record<string, string>>({});
  const [only, setOnly] = useState("");
  const of = (i: LayoutItem) => now[i.name] ?? (states.includes(i.tag) ? i.tag : states[0]);
  const row = (i: LayoutItem) => (
    <li key={i.name} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
      <span className="min-w-0"><span className="block font-medium">{i.name}</span>{i.note && <span className={`block text-sm ${muted}`}>{i.note}</span>}</span>
      <select aria-label={`Status of ${i.name}`} value={of(i)} onChange={(e) => setNow({ ...now, [i.name]: e.target.value })} className="min-h-11 rounded-[var(--r)] border border-[var(--line)] bg-[var(--bg)] px-2 text-[15px] text-[var(--fg)]">{states.map((x) => <option key={x}>{x}</option>)}</select>
    </li>
  );
  const count = (x: string) => s.items.filter((i) => of(i) === x).length;
  return (
    <div className="space-y-4">
      <Title s={s} />
      {s.variant === "columns" ? (
        <div className="grid gap-3 @2xl:auto-cols-fr @2xl:grid-flow-col">{states.map((x) => <section key={x} aria-label={x} className={card}><p className="font-semibold">{x} <span className={muted}>{count(x)}</span></p><ul className="divide-y divide-[var(--line)]">{s.items.filter((i) => of(i) === x).map(row)}</ul></section>)}</div>
      ) : (
        <>
          <div role="group" aria-label="Show" className="grid grid-cols-2 gap-2 @2xl:grid-cols-4">{states.map((x) => <button key={x} type="button" aria-pressed={only === x} onClick={() => setOnly(only === x ? "" : x)} className={`${chip(only === x)} !mr-0 py-2 text-left`}><span className="block text-2xl font-semibold">{count(x)}</span>{x}</button>)}</div>
          <ul className="divide-y divide-[var(--line)] border-y border-[var(--line)]">{s.items.filter((i) => !only || of(i) === only).map(row)}</ul>
        </>
      )}
      <Next s={s} id={id} flow={flow} />
    </div>
  );
}

function Words({ s, id, flow }: BlockProps) {
  const { site } = useLook();
  if (site && s.variant !== "questions" && s.items.length > 0) return <div className="grid gap-6 @3xl:grid-cols-[1fr_2fr] @3xl:gap-12"><div><Title s={s} /></div><div><SiteWords site={site} items={s.items} /><Next s={s} id={id} flow={flow} /></div></div>;
  return (
    <div className="space-y-3">
      <Title s={s} />
      {s.items.length > 0 && (s.variant === "questions"
        ? <div className="divide-y divide-[var(--line)] border-y border-[var(--line)]">{s.items.map((i) => <details key={i.name}><summary className="flex min-h-11 cursor-pointer items-center font-medium">{i.name}</summary><p className={`pb-3 ${muted}`}>{i.note || "Your answer."}</p></details>)}</div>
        : <ul className="grid gap-3 @2xl:grid-cols-2">{s.items.map((i) => <li key={i.name}><p className="font-semibold">{i.name}</p>{i.note && <p className={muted}>{i.note}</p>}</li>)}</ul>)}
      <Next s={s} id={id} flow={flow} />
    </div>
  );
}

const ALL: Record<Section["kind"], (p: BlockProps) => ReactNode> = { hero: Hero, catalogue: Catalogue, schedule: Schedule, gallery: Gallery, form: Form, summary: Summary, detail: Detail, confirm: Confirm, pricing: Pricing, tracker: Tracker, dashboard: Dashboard, text: Words };
export function Block(p: BlockProps) {
  const Kind = ALL[p.s.kind];
  return <Kind {...p} />;
}
