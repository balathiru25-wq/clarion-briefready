"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { isChange, NOT_THIS, type Answers } from "@/lib/share/reply";
import type { Flaw, Preview } from "@/lib/state/project";
import type { Layout } from "@/lib/preview/layout";
import { Badge, Composed, Fallback } from "./Composed";
import { MockApp } from "./MockApp";

type Shown = Pick<Flaw, "id" | "label" | "part" | "bad" | "theme" | "quote" | "screen" | "options">;
interface Props {
  flaws: Shown[];
  answers?: Answers;
  /** What the client answered, latest last. */
  order?: string[];
  activeId?: string | null;
  onPick?: (id: string) => void; // without it the page is a picture, not something to tap
}

const RING = "outline-3 outline-offset-2 outline-[#315efb]";

/** One flaw on the mock. Tapping it opens its question. The stamp stays readable over any background. */
function Spot({ flaw, answer, active, onPick, className = "", children }: { flaw: Shown; answer: string | null | undefined; active: boolean; onPick?: Props["onPick"]; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: "nearest" });
  }, [active]);
  const kept = answer === flaw.bad;
  const state = answer === NOT_THIS ? `Not that: ${flaw.bad}` : kept ? `This is fine: ${flaw.bad}` : answer ? `Changed to: ${answer}` : answer === null ? "Not sure yet" : flaw.bad;
  const inner = (
    <>
      {children}
      {answer !== undefined && (
        <span className={`stamp absolute -top-3 right-2 rounded-md px-2 py-0.5 text-xs font-bold shadow-sm ${answer ? "bg-[#17754a] text-white" : "bg-[#141519] text-white"}`}>
          {kept ? "Fine" : answer === NOT_THIS ? "Not that" : answer ? "Changed" : "Not sure"}
        </span>
      )}
    </>
  );
  const shared = `relative block text-left [overflow-wrap:anywhere] ${className}`;
  if (!onPick) return <span className={shared}>{inner}</span>;
  return (
    <button ref={ref} type="button" aria-label={`${flaw.label}. ${state}`} onClick={() => onPick(flaw.id)} className={`${shared} hover:outline-3 hover:outline-offset-2 hover:outline-[#315efb] ${active ? RING : ""}`}>
      {inner}
    </button>
  );
}

const Fixed = ({ label, choice }: { label: string; choice: string }) => (
  <span className="block rounded-lg border border-[#d9dcd8] bg-white px-3 py-2 text-[#1d211f]">
    <span className="block text-xs text-[#5c655f]">{label}</span>
    <span className="block text-[15px] font-medium">{choice}</span>
  </span>
);

const MESSY = ["'Comic Sans MS', cursive", "'Times New Roman', serif", "Impact, sans-serif", "'Courier New', monospace", "Papyrus, fantasy"];

// Page, header, button-free bands, and the sample behind the label when the look is the flaw.
const THEME: Record<Flaw["theme"], { page: string; head: string; list: string; foot: string; sample: string }> = {
  loud: { page: "bg-[#fff000] text-[#0a12b8]", head: "bg-[#00e5ff]", list: "bg-[#ff9ad5]", foot: "bg-[#00c853]", sample: "bg-[repeating-linear-gradient(45deg,#ff00a8_0_14px,#00e5ff_14px_28px)]" },
  dark: { page: "bg-[#0d0c0b] text-[#d9b65a]", head: "bg-black", list: "bg-[#171512]", foot: "bg-black", sample: "bg-[linear-gradient(90deg,#000,#3a2d0c)]" },
  bare: { page: "bg-[#ececec] text-[#4a4a4a]", head: "bg-[#dedede]", list: "bg-[#e4e4e4]", foot: "bg-[#dedede]", sample: "bg-[#cfcfcf]" },
  sugary: { page: "bg-[#ffe3ef] text-[#a3235f]", head: "bg-[#ffc7de]", list: "bg-[#e9dcff]", foot: "bg-[#ffc7de]", sample: "bg-[radial-gradient(#ff8fbc_18%,#ffd3e4_20%)] bg-[length:22px_22px]" },
  corporate: { page: "bg-[#eef1f5] text-[#14264a]", head: "bg-[#14264a] text-white", list: "bg-[#dfe5ee]", foot: "bg-[#cfd8e5]", sample: "bg-[#14264a]" },
};

export function MockPage({ flaws, answers = {}, activeId, onPick }: Props) {
  const part = (id: Flaw["part"]) => flaws.find((f) => f.part === id);
  const isBad = (f?: Shown) => Boolean(f && !isChange(answers[f.id], f.bad));
  const spot = (f: Shown, bad: ReactNode, className?: string, fixed?: (choice: string) => ReactNode) => {
    const choice = answers[f.id];
    return (
      <Spot flaw={f} answer={choice} active={activeId === f.id} onPick={onPick} className={className}>
        {choice && isChange(choice, f.bad) ? (fixed ? fixed(choice) : <Fixed label={f.label} choice={choice} />) : bad}
      </Spot>
    );
  };

  const look = part("look");
  const fonts = part("fonts");
  const logo = part("logo");
  const nav = part("navigation");
  const copy = part("copy");
  const action = part("action");
  const payment = part("payment");
  const photos = part("photos");
  const list = part("list");
  const prices = part("prices");
  const hours = part("hours");
  const contact = part("contact");
  const theme = isBad(look) ? THEME[look!.theme] : null;
  const plate = "block border-2 border-[#141519] bg-white px-3 py-2 font-medium text-[#141519]";

  return (
    <div className={`@container text-[15px] leading-snug transition-colors duration-300 ${theme ? theme.page : "bg-[#f6f7f5] text-[#1d211f]"}`}>
      {look && (
        <div className="p-3">
          {spot(look, <span className={`block p-3 ${THEME[look.theme].sample}`}><span className={`${plate} w-fit`}>{look.bad}</span></span>, "w-full")}
        </div>
      )}
      <div className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-4 px-4 py-4 ${theme ? theme.head : "border-b border-[#dfe3de] bg-white"}`}>
        {logo ? spot(logo, <span className="block border-4 border-double border-[#141519] bg-white px-3 py-1.5 text-lg font-black text-[#141519]">{logo.bad}</span>) : <span className="text-lg font-semibold">Your business</span>}
        {nav ? spot(nav, <span className="block bg-white px-2 py-1 text-sm text-[#0000ee] underline">{nav.bad}</span>) : <span className="flex gap-4 text-sm"><span>Home</span><span>About</span><span>Contact</span></span>}
      </div>

      <div className="grid gap-6 px-4 py-7 @md:grid-cols-2">
        <div className="space-y-5">
          {fonts ? (
            spot(
              fonts,
              <span className="block text-2xl">
                {fonts.bad.split(" ").map((w, i) => <span key={i} style={{ fontFamily: MESSY[i % MESSY.length] }}>{w} </span>)}
              </span>,
            )
          ) : (
            <p className="text-2xl font-semibold tracking-tight">Welcome to your business</p>
          )}
          {copy ? spot(copy, <span className="block bg-white/80 p-2 text-[#141519]">{copy.bad}</span>) : (
            <span aria-hidden="true" className="block space-y-2 opacity-25"><span className="block h-2.5 w-full rounded bg-current" /><span className="block h-2.5 w-4/5 rounded bg-current" /></span>
          )}
          {action ? spot(action, <span className="block w-fit border-2 border-[#141519] bg-[#c9c9c9] px-4 py-3 text-lg font-bold text-[#141519]">{action.bad}</span>, "", (c) => <span className="block w-fit rounded-lg bg-[#1d4f3a] px-4 py-3 font-medium text-white">{c}</span>) : (
            <span className="block w-fit rounded-lg bg-[#1d4f3a] px-4 py-3 font-medium text-white">Get in touch</span>
          )}
          {payment && spot(payment, <span className={`${plate} border-dashed`}>{payment.bad}</span>)}
        </div>
        {photos ? spot(photos, <span className="grid min-h-44 place-items-center border-4 border-dashed border-[#777] bg-[#c9c9c9] p-4 text-center font-medium text-[#141519]">{photos.bad}</span>, "w-full self-start") : (
          <span aria-hidden="true" className="min-h-44 rounded-lg bg-[linear-gradient(160deg,#d5ddd6,#b9c7bd)]" />
        )}
      </div>

      {(list || prices) && (
        <div className={`grid gap-6 px-4 py-6 ${list && prices ? "@md:grid-cols-2" : ""} ${theme ? theme.list : "border-t border-[#dfe3de] bg-white"}`}>
          {list && spot(list, <span className="block border border-[#8d8778] bg-[#ded8c8] p-5 text-[#141519]"><span aria-hidden="true" className="mb-3 block h-16 rotate-1 bg-[repeating-linear-gradient(0deg,#8d8778_0_3px,transparent_3px_12px)] opacity-50 blur-[2px]" />{list.bad}</span>, "w-full")}
          {prices && spot(prices, <span className={`${plate} text-lg`}>{prices.bad}</span>, "w-full self-start")}
        </div>
      )}
      {(hours || contact) && (
        <div className={`grid gap-6 px-4 py-6 ${hours && contact ? "@md:grid-cols-2" : ""} ${theme ? theme.foot : "border-t border-[#dfe3de]"}`}>
          {hours && spot(hours, <span className={plate}>{hours.bad}</span>, "w-full self-start")}
          {contact && spot(contact, <span className="block border-2 border-[#141519] bg-white p-3 text-[#141519]"><span aria-hidden="true" className="mb-2 grid grid-cols-4 gap-1">{Array.from({ length: 12 }, (_, i) => <span key={i} className="h-4 border border-[#8a8a8a]" />)}</span>{contact.bad}</span>, "w-full")}
        </div>
      )}
    </div>
  );
}

/** For what a page cannot show, such as deadlines, and for projects that are not a page at all. */
export function MockCards({ flaws, answers = {}, activeId, onPick }: Props) {
  const stages = [...new Set(flaws.map((f) => f.screen?.trim() ?? ""))];
  if (stages.length > 1) {
    return (
      <ol className="space-y-6">
        {stages.map((s) => (
          <li key={s}>
            {s && <h3 className="mb-3 text-[15px] font-semibold">{s}</h3>}
            <MockCards flaws={flaws.filter((f) => (f.screen?.trim() ?? "") === s)} answers={answers} activeId={activeId} onPick={onPick} />
          </li>
        ))}
      </ol>
    );
  }
  return (
    <ul className="grid gap-4 @md:grid-cols-2">
      {flaws.map((f) => (
        <li key={f.id} className="flex">
          <Spot flaw={f} answer={answers[f.id]} active={activeId === f.id} onPick={onPick} className="w-full rounded-lg border border-[#cbb84a] bg-[#fff6b8] p-4 text-[#141519]">
            <span className="block text-sm text-[#5c5320]">{f.label}{!f.quote && " (our assumption, your message does not say)"}</span>
            <span className={`mt-1 block text-xl leading-snug font-semibold ${isChange(answers[f.id], f.bad) || answers[f.id] === NOT_THIS ? "text-base line-through opacity-60" : ""}`}>{f.bad}</span>
            {isChange(answers[f.id], f.bad) && <span className="mt-1 block text-xl leading-snug font-semibold">{answers[f.id]}</span>}
          </Spot>
        </li>
      ))}
    </ul>
  );
}

/** The whole version made of assumptions, always labelled as such. */
export function BadVersion({ layout, ...props }: Props & { surface: Preview["surface"]; layout?: Layout }) {
  if (!layout) return <BuiltIn {...props} />;
  const { flaws, answers, activeId, onPick } = props;
  const rest = { answers, activeId, onPick };
  const placed = new Set(layout.screens.flatMap((x) => x.sections.flatMap((s) => s.flaws)));
  // A decision without a place in the sketch is still shown, so it can still be corrected.
  const others = flaws.filter((f) => !placed.has(f.id));
  return (
    <Fallback instead={<BuiltIn {...props} />}>
      <div className="@container space-y-6">
        <div className="overflow-clip rounded-lg border border-line">
          <div className="flex items-start gap-3 bg-[#141519] px-4 py-2.5 text-sm leading-snug text-white"><Badge>?</Badge><p className="self-center"><span className="font-semibold">Tap to correct an assumption.</span> This is an early version, not the final design. Pictures, names and details are examples.</p></div>
          <Composed layout={layout} website={props.surface === "page"} flaws={flaws} order={props.order} {...rest} />
        </div>
        {others.length > 0 && (
          <section>
            <h2 className="mb-4 text-lg font-semibold">Points the preview can&apos;t show</h2>
            <MockCards flaws={others} {...rest} />
          </section>
        )}
      </div>
    </Fallback>
  );
}

/** Our own fixed version, for previews without a layout. */
function BuiltIn({ flaws, surface, ...rest }: Props & { surface: Preview["surface"] }) {
  const onPage = flaws.filter((f) => f.part !== "card");
  const cards = flaws.filter((f) => f.part === "card");
  return (
    <div className="@container space-y-6">
      {onPage.length > 0 && (
        <div className="overflow-hidden rounded-lg border border-line">
          <p className="bg-[#141519] px-4 py-2 text-sm font-medium text-white">{surface === "app" ? "An early version of how it could work, not the final design. Tap a point to correct it" : "An early version, not the final design. Tap a point to correct it"}</p>
          {surface === "app" ? <MockApp flaws={onPage} {...rest} /> : <MockPage flaws={onPage} {...rest} />}
        </div>
      )}
      {cards.length > 0 && (
        <section>
          <h2 className="mb-4 text-lg font-semibold">{onPage.length > 0 ? "Points a screen can't show" : "Our assumptions"}</h2>
          <MockCards flaws={cards} {...rest} />
        </section>
      )}
    </div>
  );
}
