"use client";
// How a website sketch is put together: header, opening, lists, words and ending. One small set of parts, seven different compositions.
// Every word comes from the layout. Photos are our own licensed examples.
import type { ReactNode } from "react";
import type { LayoutItem, Section } from "@/lib/preview/layout";
import type { Pattern, Trade } from "@/lib/preview/trade";
import { photoAt, photosFor, SETS, type Place } from "./photos";

/** What the parts need to know about the whole site. */
export interface Site {
  trade: Trade;
  pattern: Pattern;
  brand: string;
  things: LayoutItem[]; // what the project lists, for the picture of a product
  fields: string[]; // the first fields of its form
  pages: string[];
}

const head = "[font-family:var(--head)] text-balance";
const focus = "outline-offset-4";
const pad = "px-5 @2xl:px-10 @5xl:px-16";

export function Shot({ site, place, n = 0, names = [], className = "", eager = false }: { site: Site; place: Place; n?: number; names?: string[]; className?: string; eager?: boolean }) {
  const file = place === "item" ? photosFor(site.trade, names)[n] : photoAt(site.trade, place, names.join(" "));
  if (!file) return null;
  // eslint-disable-next-line @next/next/no-img-element -- small local files that are already in the right format and in two sizes
  return <img src={`/preview/${file}.webp`} srcSet={`/preview/${file}-s.webp 640w, /preview/${file}.webp 1500w`} sizes={place === "item" ? "(min-width: 900px) 520px, 90vw" : "(min-width: 900px) 1100px, 100vw"} alt="" loading={eager ? "eager" : "lazy"} decoding="async" className={`art block w-full bg-[var(--card)] object-cover ${className}`} />;
}
export const hasPhotos = (site: Site) => Boolean(SETS[site.trade]?.items.length);

export interface Link { label: string; on: boolean; go: () => void }
const BAR: Record<Pattern, { bar: string; brand: string; link: string; on: string; cta: string }> = {
  journal: { bar: `${pad} pt-6 pb-5 @2xl:grid @2xl:grid-cols-[1fr_auto_1fr] @2xl:items-center`, brand: "order-first text-[1.7rem] leading-none @2xl:order-none @2xl:text-[2rem]", link: "text-[var(--mut)] hover:text-[var(--fg)]", on: "!text-[var(--fg)]", cta: "justify-self-end bg-[var(--ac)] px-5 text-[var(--on)] hover:opacity-90 @max-2xl:hidden" },
  table: { bar: `${pad} py-5`, brand: "mr-auto text-[1.7rem] leading-none font-bold", link: "opacity-80 hover:opacity-100", on: "!opacity-100 underline underline-offset-8 decoration-2", cta: "bg-[var(--ac)] px-6 text-[var(--on)] hover:opacity-90 @max-2xl:hidden" },
  maison: { bar: `${pad} flex-col !gap-y-1 pt-8 pb-5`, brand: "text-[2.1rem] leading-none @2xl:text-[2.6rem]", link: "text-[var(--mut)] hover:text-[var(--fg)]", on: "!text-[var(--fg)] shadow-[inset_0_-1px_0_currentColor]", cta: "" },
  product: { bar: `${pad} py-4`, brand: "text-lg font-semibold tracking-[-0.02em]", link: "text-[var(--mut)] hover:text-[var(--fg)]", on: "!text-[var(--fg)] font-medium", cta: "ml-auto rounded-full bg-[var(--fg)] px-5 text-[var(--bg)] hover:opacity-85 @max-2xl:hidden" },
  corporate: { bar: "bg-[var(--deep)] pl-5 text-white @2xl:pl-10 @5xl:pl-16 @max-2xl:py-2", brand: "py-3 text-xl font-bold tracking-[-0.02em]", link: "text-white/80 hover:text-white", on: "!text-white font-semibold", cta: "ml-auto self-stretch !min-h-14 bg-[var(--ac)] px-7 text-[var(--on)] hover:brightness-110 @max-2xl:hidden" },
  index: { bar: `${pad} py-5`, brand: "mr-auto text-xl font-bold", link: "font-semibold hover:underline underline-offset-4 decoration-2", on: "underline", cta: "" },
  calm: { bar: `${pad} py-5`, brand: "mr-auto text-xl font-medium tracking-[-0.02em]", link: "text-[var(--mut)] hover:text-[var(--fg)]", on: "!text-[var(--fg)]", cta: "rounded-full bg-[var(--ac)] px-6 text-[var(--on)] hover:opacity-90 @max-2xl:hidden" },
};

export function SiteHeader({ site, links, cta }: { site: Site; links: Link[]; cta?: { label: string; go: () => void } }) {
  const look = BAR[site.pattern];
  return (
    <div className={`flex flex-wrap items-center gap-x-6 gap-y-1 ${look.bar}`}>
      {site.pattern === "journal" ? null : <p className={`${head} ${look.brand}`}>{site.brand}</p>}
      <nav aria-label="Screens of the sketch" className="-mx-2 flex max-w-full overflow-x-auto [scrollbar-width:none]">
        {links.map((l) => <button key={l.label} type="button" aria-current={l.on ? "page" : undefined} onClick={l.go} className={`min-h-11 shrink-0 px-2.5 text-[15px] transition-colors ${look.link} ${l.on ? look.on : ""}`}>{l.label}</button>)}
      </nav>
      {site.pattern === "journal" && <p className={`${head} ${look.brand} @max-2xl:w-full`}>{site.brand}</p>}
      {cta && look.cta && <button type="button" onClick={cta.go} className={`min-h-11 text-[15px] font-semibold transition-[opacity,filter] ${look.cta}`}>{cta.label}</button>}
    </div>
  );
}

interface HeroProps { site: Site; s: Section; go: () => void }
const Action = ({ s, go, className }: { s: Section; go: () => void; className: string }) => s.button ? <button type="button" onClick={go} className={`min-h-12 w-fit text-[16px] font-semibold transition-[opacity,background-color,color,filter] ${focus} ${className}`}>{s.button}</button> : null;
const Lead = ({ s, className = "" }: { s: Section; className?: string }) => s.text ? <p className={`max-w-[44ch] text-[17px] leading-relaxed ${className}`}>{s.text}</p> : null;

/** The project's own things, drawn as the product somebody would work in. */
function Screen({ site }: { site: Site }) {
  const rows = site.things.slice(0, 5);
  return (
    <div aria-hidden="true" className="overflow-hidden rounded-[14px] bg-[var(--bg)] text-left text-[var(--fg)] shadow-[0_30px_70px_-20px_rgb(10_20_50/0.45),0_0_0_1px_rgb(10_20_50/0.08)]">
      <div className="flex items-center gap-3 border-b border-[var(--line)] px-4 py-3"><span className="size-5 rounded-md bg-[var(--ac)]" /><span className="text-sm font-semibold">{site.brand}</span><span className="ml-auto h-7 w-32 rounded-md bg-[var(--card)] @2xl:w-52" /><span className="size-7 rounded-full bg-[var(--a1)]" /></div>
      <div className="grid @xl:grid-cols-[9.5rem_1fr]">
        <div className="hidden space-y-1 border-r border-[var(--line)] p-3 text-sm @xl:block">{site.pages.slice(0, 5).map((x, i) => <p key={x} className={`rounded-md px-3 py-2 ${i === 0 ? "bg-[var(--ac)]/10 font-semibold text-[var(--ac)]" : "text-[var(--mut)]"}`}>{x}</p>)}</div>
        <div className="p-4 @2xl:p-6">
          <div className="grid gap-2">
            {rows.map((r, i) => (
              <div key={r.name} className={`grid grid-cols-[auto_1fr_auto] items-center gap-3 rounded-lg px-3 py-3 ${i === 1 ? "bg-[var(--ac)]/8 shadow-[inset_0_0_0_1px_var(--ac)]" : "bg-[var(--card)]"}`}>
                <span className={`grid size-6 place-items-center rounded-full text-xs font-bold ${i === 0 ? "bg-[var(--ac)] text-[var(--on)]" : "border-2 border-[var(--line)]"}`}>{i === 0 ? "✓" : ""}</span>
                <span className="min-w-0"><span className="block truncate text-[15px] font-medium">{r.name}</span>{r.note && <span className="block truncate text-sm text-[var(--mut)]">{r.note}</span>}</span>
                <span className="h-1.5 w-14 overflow-hidden rounded-full bg-[var(--line)] @2xl:w-28"><span className="block h-full rounded-full bg-[var(--ac)]" style={{ width: `${[100, 62, 38, 20, 8][i]}%` }} /></span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function SiteHero({ site, s, go }: HeroProps) {
  const title = s.title || site.brand;
  if (site.pattern === "journal") return (
    <div className={`${pad} grid items-end gap-x-8 gap-y-6 pt-4 pb-2 @2xl:grid-cols-12`}>
      <Shot site={site} place="hero" names={[title, site.brand]} eager className="aspect-[4/3] @2xl:col-span-8 @2xl:col-start-5 @2xl:row-start-1 @2xl:aspect-[16/11]" />
      <div className="z-1 @2xl:col-span-8 @2xl:col-start-1 @2xl:row-start-1 @2xl:mb-10"><h3 className={`${head} w-fit bg-[var(--bg)] ${title.length > 22 ? "text-[clamp(2.7rem,8cqi,6.4rem)] @2xl:max-w-[7.6em]" : "text-[clamp(3rem,10.5cqi,8rem)] @2xl:max-w-[6.4em]"} leading-[0.95] tracking-[-0.035em] @2xl:pt-5 @2xl:pr-8`}>{title}</h3></div>
      <Shot site={site} place="item" n={4} names={["", "", "", "", ""]} className="hidden aspect-square @2xl:col-span-3 @2xl:col-start-1 @2xl:row-start-2 @2xl:block" />
      <div className="space-y-5 @2xl:col-span-6 @2xl:col-start-5 @2xl:row-start-2 @2xl:self-start"><Lead s={s} /><Action s={s} go={go} className="bg-[var(--ac)] px-7 text-[var(--on)] hover:opacity-90" /></div>
    </div>
  );
  if (site.pattern === "table") return (
    <div className="relative isolate grid min-h-[30rem] items-end overflow-hidden text-white @2xl:min-h-[40rem]">
      <Shot site={site} place="hero" names={[title, site.brand]} eager className="absolute inset-0 -z-1 h-full" />
      <div aria-hidden="true" className="absolute inset-0 -z-1 bg-[linear-gradient(to_top,rgb(8_8_9/0.92),rgb(8_8_9/0.35)_55%,rgb(8_8_9/0.15))]" />
      <div className={`${pad} grid items-end gap-6 pt-40 pb-14 @3xl:grid-cols-[1fr_auto] @3xl:gap-12`}>
        <h3 className={`${head} text-[clamp(4rem,16cqi,12.5rem)] leading-[0.82] font-bold tracking-[-0.02em]`}>{title}</h3>
        <div className="space-y-5 @3xl:max-w-72 @3xl:pb-3"><Lead s={s} /><Action s={s} go={go} className="bg-[var(--ac)] px-8 text-[var(--on)] hover:brightness-110" /></div>
      </div>
    </div>
  );
  if (site.pattern === "maison") return (
    <div>
      <Shot site={site} place="hero" names={[title, site.brand]} eager className="h-[26rem] @2xl:h-[42rem]" />
      <div className={`${pad} grid items-start gap-6 pt-8 pb-4 @2xl:grid-cols-[1fr_auto] @2xl:pt-12`}>
        <h3 className={`${head} max-w-[12em] text-[clamp(2.4rem,6.4cqi,5rem)] leading-[1.02] font-normal tracking-[-0.02em]`}>{title}</h3>
        <div className="space-y-4 @2xl:max-w-80 @2xl:pt-3"><Lead s={s} className="text-[var(--mut)]" /><Action s={s} go={go} className="border-b border-current px-0 !font-normal hover:opacity-60" /></div>
      </div>
    </div>
  );
  if (site.pattern === "product") return (
    <div className="relative isolate overflow-hidden pt-12 @2xl:pt-20">
      <div className={`${pad} mx-auto max-w-4xl text-center`}>
        <h3 className={`${head} text-[clamp(2.6rem,7.6cqi,5.6rem)] leading-[1] font-semibold tracking-[-0.045em]`}>{title}</h3>
        <Lead s={s} className="mx-auto mt-5 text-[var(--mut)]" />
        <div className="mt-8"><Action s={s} go={go} className="rounded-full bg-[var(--ac)] px-8 text-[var(--on)] hover:opacity-90" /></div>
      </div>
      <div className="relative mt-12 px-5 pb-12 @2xl:mt-16 @2xl:px-10 @2xl:pb-16">
        <div aria-hidden="true" className="absolute inset-x-0 top-24 bottom-0 -z-1 bg-[var(--ac)]" />
        <div className="mx-auto max-w-4xl"><Screen site={site} /></div>
      </div>
    </div>
  );
  if (site.pattern === "corporate") return (
    <div className="bg-[var(--deep)] text-white">
      <div className="relative isolate @3xl:grid @3xl:min-h-[33rem] @3xl:grid-cols-[1.05fr_1fr]">
        <div className="flex flex-col justify-center gap-6 px-5 py-12 @2xl:px-10 @3xl:pb-32 @5xl:px-16"><h3 className={`${head} text-[clamp(2.5rem,6.6cqi,5.2rem)] leading-[1.02] font-bold tracking-[-0.035em]`}>{title}</h3><Lead s={s} className="text-white/80" />{site.fields.length < 2 && <Action s={s} go={go} className="bg-[var(--ac)] px-8 text-[var(--on)] hover:brightness-110" />}</div>
        <Shot site={site} place="hero" names={[title, site.brand]} eager className="h-72 @3xl:h-full @3xl:[clip-path:polygon(14%_0,100%_0,100%_100%,0_100%)]" />
      </div>
      {site.fields.length > 1 && s.button && (
        <div className="px-5 pb-10 @2xl:px-10 @3xl:-mt-24 @5xl:px-16">
          <div className="relative grid gap-px bg-[var(--line)] text-[var(--fg)] shadow-[0_24px_50px_-18px_rgb(0_0_0/0.5)] @2xl:auto-cols-fr @2xl:grid-flow-col">
            {site.fields.slice(0, 3).map((f) => <div key={f} aria-hidden="true" className="bg-[var(--bg)] px-5 py-4"><p className="text-sm text-[var(--mut)]">{f}</p><p className="mt-2 h-6 border-b-2 border-[var(--line)]" /></div>)}
            <button type="button" onClick={go} className={`min-h-16 bg-[var(--ac)] px-6 text-[17px] font-bold text-[var(--on)] hover:brightness-110 ${focus}`}>{s.button}</button>
          </div>
        </div>
      )}
    </div>
  );
  if (site.pattern === "index") return (
    <div className="pt-6">
      <div className={pad}><h3 className={`${head} text-[clamp(3.2rem,15.5cqi,13rem)] leading-[0.88] font-bold tracking-[-0.035em]`}>{title}</h3></div>
      <div className={`${pad} mt-6 mb-8 flex flex-wrap items-end justify-between gap-6`}><Lead s={s} className="font-medium" /><Action s={s} go={go} className="bg-[var(--fg)] px-7 text-[var(--bg)] hover:opacity-85" /></div>
      <Shot site={site} place="hero" names={[title, site.brand]} eager className="h-72 @2xl:h-[34rem]" />
    </div>
  );
  return (
    <div className={`${pad} grid items-center gap-8 pt-4 pb-2 @2xl:grid-cols-[1fr_1.1fr] @2xl:gap-12`}>
      <div className="space-y-6"><h3 className={`${head} text-[clamp(2.5rem,6.8cqi,5rem)] leading-[1.02] font-medium tracking-[-0.035em]`}>{title}</h3><Lead s={s} className="text-[var(--mut)]" /><Action s={s} go={go} className="rounded-full bg-[var(--ac)] px-8 text-[var(--on)] hover:opacity-90" /></div>
      <Shot site={site} place="hero" names={[title, site.brand]} eager className="h-80 rounded-[2rem] @2xl:h-[34rem] @2xl:rounded-tl-[11rem]" />
    </div>
  );
}

/** Things to choose from. Each composition shows them its own way, and each is one button. */
export function SiteItems({ site, items, all, chosen, take }: { site: Site; items: LayoutItem[]; all: LayoutItem[]; chosen?: string; take: (i: LayoutItem) => void }) {
  const at = (i: LayoutItem) => all.indexOf(i);
  const names = all.map((i) => i.name);
  const pictures = hasPhotos(site);
  const shot = (i: LayoutItem, className: string) => pictures && <span className="block overflow-hidden"><Shot site={site} place="item" n={at(i)} names={names} className={`transition-transform duration-700 ease-out group-hover:scale-[1.03] ${className}`} /></span>;
  const extra = (i: LayoutItem) => <>{i.price && <span className="block tabular-nums">{i.price}</span>}{chosen === i.name && <span className="block font-semibold">Chosen</span>}</>;
  const button = (i: LayoutItem, className: string, children: ReactNode) => <button type="button" aria-pressed={chosen === i.name} onClick={() => take(i)} className={`group block w-full text-left ${focus} ${className}`}>{children}</button>;
  const row = "flex min-h-16 items-baseline justify-between gap-6 py-4";
  if (site.pattern === "table") {
    const lead = items.find((i) => i.name === chosen) ?? items[0];
    return (
      <div className="grid gap-8 @2xl:grid-cols-[5fr_6fr] @2xl:gap-14">
        {pictures && lead && <Shot key={lead.name} site={site} place="item" n={at(lead)} names={names} className="enter h-72 @2xl:sticky @2xl:top-6 @2xl:h-[34rem]" />}
        <ul className="self-center">{items.map((i) => <li key={i.name} className="border-b border-[var(--line)] first:border-t">{button(i, row + " hover:text-[var(--ac2)]", <><span><span className={`${head} block text-[clamp(1.9rem,4.6cqi,3.1rem)] leading-none font-bold`}>{i.name}</span>{i.note && <span className="mt-1.5 block text-[var(--mut)]">{i.note}</span>}</span><span className="shrink-0 text-right">{extra(i)}</span></>)}</li>)}</ul>
      </div>
    );
  }
  if (site.pattern === "maison") return (
    <ul className="grid gap-x-6 gap-y-12 @2xl:grid-cols-12 @2xl:gap-y-20">
      {items.map((i, n) => <li key={i.name} className={["@2xl:col-span-7", "@2xl:col-span-4 @2xl:col-start-9 @2xl:mt-32", "@2xl:col-span-4 @2xl:col-start-2", "@2xl:col-span-6 @2xl:col-start-7 @2xl:-mt-10"][n % 4]}>{button(i, "", <>{shot(i, ["h-96 @2xl:h-[36rem]", "h-80 @2xl:h-[27rem]", "h-80 @2xl:h-[27rem]", "h-96 @2xl:h-[33rem]"][n % 4])}<span className="mt-4 flex justify-between gap-4"><span><span className={`${head} block text-2xl`}>{i.name}</span>{i.note && <span className="text-[var(--mut)]">{i.note}</span>}</span><span>{extra(i)}</span></span></>)}</li>)}
    </ul>
  );
  if (site.pattern === "index") return (
    <ul className="grid gap-x-5 gap-y-10 @2xl:grid-cols-5">
      {items.map((i, n) => <li key={i.name} className={["@2xl:col-span-3", "@2xl:col-span-2 @2xl:self-end", "@2xl:col-span-2", "@2xl:col-span-3"][n % 4]}>{button(i, "", <>{shot(i, "h-72 @2xl:h-[26rem]")}<span className="mt-3 block"><span className={`${head} block text-[clamp(1.5rem,3.4cqi,2.4rem)] leading-tight font-bold tracking-[-0.025em] group-hover:underline decoration-4 underline-offset-4`}>{i.name}</span>{i.note}{extra(i)}</span></>)}</li>)}
    </ul>
  );
  if (site.pattern === "corporate") return (
    <ul className={pictures ? "grid gap-px bg-[var(--line)] @2xl:grid-cols-2" : "border-y border-[var(--line)] divide-y divide-[var(--line)]"}>
      {items.map((i, n) => <li key={i.name} className={`bg-[var(--bg)] ${pictures && n === 0 && items.length % 2 ? "@2xl:col-span-2" : ""}`}>{button(i, "h-full", <>{shot(i, n === 0 && items.length % 2 ? "h-56 @2xl:h-80" : "h-56")}<span className={`block border-l-4 py-4 pl-5 transition-colors ${chosen === i.name ? "border-[var(--ac)]" : "border-[var(--line)] group-hover:border-[var(--ac)]"}`}><span className="block text-xl font-bold tracking-[-0.02em]">{i.name}</span>{i.note && <span className="block text-[var(--mut)]">{i.note}</span>}{extra(i)}</span></>)}</li>)}
    </ul>
  );
  if (site.pattern === "product") return (
    <ol className="grid gap-x-10 gap-y-2 @2xl:grid-cols-2">
      {items.map((i, n) => <li key={i.name} className={n === 0 ? "@2xl:row-span-6" : ""}>{button(i, `h-full rounded-[22px] p-6 transition-colors @2xl:p-8 ${n === 0 ? "bg-[var(--ac)] text-[var(--on)]" : `bg-[var(--card)] hover:bg-[var(--line)]/60 ${chosen === i.name ? "shadow-[inset_0_0_0_2px_var(--ac)]" : ""}`}`, <span className={`flex h-full flex-col ${n === 0 ? "justify-end gap-3 @2xl:min-h-80" : "gap-1"}`}><span className={`${n === 0 ? "text-[clamp(2rem,4.8cqi,3.4rem)] leading-none tracking-[-0.045em]" : "text-xl tracking-[-0.02em]"} font-semibold`}>{i.name}</span>{i.note && <span className={n === 0 ? "text-lg" : "text-[var(--mut)]"}>{i.note}</span>}{extra(i)}</span>)}</li>)}
    </ol>
  );
  if (site.pattern === "calm") return (
    <ul className="grid gap-x-6 gap-y-8 @xl:grid-cols-2 @4xl:grid-cols-3">
      {items.map((i) => <li key={i.name}>{button(i, "", <><span className="block overflow-hidden rounded-[1.6rem]">{shot(i, "h-64 @2xl:h-72")}</span><span className="mt-4 block px-1"><span className="block text-xl font-medium tracking-[-0.02em]">{i.name}</span>{i.note && <span className="block text-[var(--mut)]">{i.note}</span>}{extra(i)}</span></>)}</li>)}
    </ul>
  );
  return (
    <ul className="grid gap-x-8 gap-y-12 @2xl:grid-cols-12">
      {items.map((i, n) => <li key={i.name} className={["@2xl:col-span-5", "@2xl:col-span-7 @2xl:mt-16", "@2xl:col-span-7", "@2xl:col-span-5 @2xl:mt-16"][n % 4]}>{button(i, "", <>{shot(i, ["h-80 @2xl:h-[30rem]", "h-64 @2xl:h-[23rem]", "h-64 @2xl:h-[23rem]", "h-80 @2xl:h-[30rem]"][n % 4])}<span className="mt-4 block"><span className={`${head} block text-[clamp(1.6rem,3.6cqi,2.4rem)] leading-tight tracking-[-0.02em] group-hover:underline decoration-1 underline-offset-4`}>{i.name}</span>{i.note && <span className="text-[var(--mut)]">{i.note}</span>}{extra(i)}</span></>)}</li>)}
    </ul>
  );
}

/** A plain list of points, set as large type instead of boxes. */
export function SiteWords({ site, items }: { site: Site; items: LayoutItem[] }) {
  const big = { journal: "text-[clamp(1.5rem,3.6cqi,2.5rem)] leading-snug tracking-[-0.02em]", table: "text-[clamp(1.7rem,4cqi,2.7rem)] leading-tight font-bold", maison: "text-[clamp(1.4rem,3cqi,2.1rem)] leading-snug", product: "text-xl font-semibold tracking-[-0.02em]", corporate: "text-xl font-bold tracking-[-0.02em]", index: "text-[clamp(1.6rem,4.4cqi,3.2rem)] leading-tight font-bold tracking-[-0.025em]", calm: "text-[clamp(1.3rem,2.6cqi,1.8rem)] leading-snug font-medium tracking-[-0.02em]" }[site.pattern];
  const two = site.pattern === "corporate" || site.pattern === "product" || site.pattern === "calm";
  return <ul className={two ? "grid gap-x-12 gap-y-6 @2xl:grid-cols-2" : "divide-y divide-[var(--line)]"}>{items.map((i) => <li key={i.name} className={two ? "border-t-2 border-[var(--fg)] pt-4" : "py-5"}><p className={`${two ? "" : head} ${big}`}>{i.name}</p>{i.note && <p className="mt-1 text-[var(--mut)]">{i.note}</p>}</li>)}</ul>;
}

/** What happens one after the other. A visitor reads it, so nothing here has to be operated. */
export function SiteSteps({ site, items }: { site: Site; items: LayoutItem[] }) {
  return (
    <ol className="grid gap-x-6 gap-y-8 @2xl:auto-cols-fr @2xl:grid-flow-col">
      {items.map((i, n) => <li key={i.name} className={site.pattern === "corporate" ? "border-t-4 border-[var(--ac)] pt-4" : "border-t border-[var(--fg)] pt-4"}><span className={`${head} block text-[2.6rem] leading-none tabular-nums text-[var(--ac)] ${site.pattern === "corporate" ? "font-bold" : ""}`}>{n + 1}</span><span className="mt-3 block text-lg leading-snug font-semibold">{i.name}</span>{i.note && <span className="block text-[var(--mut)]">{i.note}</span>}</li>)}
    </ol>
  );
}

/** A photo from side to side between two parts. */
export const SiteBand = ({ site }: { site: Site }) => (site.pattern === "product" || !photoAt(site.trade, "band") ? null : <Shot site={site} place="band" className={site.pattern === "calm" ? "h-72 @2xl:h-[30rem]" : "h-72 @2xl:h-[36rem]"} />);

type Act = { label: string; go: () => void };
/** The last invitation of the home page. */
function Closing({ site, cta }: { site: Site; cta: Act }) {
  const name = `${cta.label}, at the end of the page`;
  const line = `${head} text-[clamp(2.4rem,7cqi,5.4rem)] leading-[1] tracking-[-0.03em]`;
  if (site.pattern === "journal") return (
    <div className="grid bg-[var(--card)] @2xl:grid-cols-2">
      <div className="flex flex-col items-start justify-center gap-7 px-5 py-14 @2xl:px-10 @5xl:px-16"><p className={line}>{cta.label}</p><button type="button" onClick={cta.go} aria-label={name} className={`min-h-12 bg-[var(--ac)] px-7 font-semibold text-[var(--on)] hover:opacity-90 ${focus}`}>Start here</button></div>
      <Shot site={site} place="end" className="h-72 @2xl:h-[28rem]" />
    </div>
  );
  if (site.pattern === "maison") return (
    <div className={`${pad} grid justify-items-center gap-8 border-t border-[var(--line)] py-20 text-center @2xl:py-28`}><p className={`${line} max-w-[10em]`}>{cta.label}</p><button type="button" onClick={cta.go} aria-label={name} className={`min-h-12 border border-current px-12 hover:bg-[var(--fg)] hover:text-[var(--bg)] ${focus}`}>Start here</button></div>
  );
  if (site.pattern === "index") return (
    <button type="button" onClick={cta.go} aria-label={name} className={`${pad} group block w-full bg-[var(--fg)] pt-16 pb-14 text-left text-[var(--bg)] @2xl:pt-24`}><span className={`${head} block text-[clamp(3rem,14cqi,12rem)] leading-[0.9] font-bold tracking-[-0.035em] decoration-[0.05em] underline-offset-[0.1em] group-hover:underline`}>{cta.label}</span></button>
  );
  if (site.pattern === "calm") return (
    <div className="px-5 pb-4 @2xl:px-10 @5xl:px-16"><div className="grid items-center gap-6 rounded-[2rem] bg-[var(--card)] p-7 @2xl:grid-cols-[1fr_auto] @2xl:p-14"><p className={`${line} font-medium`}>{cta.label}</p><button type="button" onClick={cta.go} aria-label={name} className={`min-h-14 w-fit rounded-full bg-[var(--ac)] px-9 text-[17px] font-semibold text-[var(--on)] hover:opacity-90 ${focus}`}>Start here</button></div></div>
  );
  if (site.pattern === "product") return (
    <div className="px-5 pb-6 @2xl:px-10"><div className="grid justify-items-center gap-8 rounded-[28px] bg-[var(--fg)] px-6 py-20 text-center text-[var(--bg)] @2xl:py-28"><p className={`${line} font-semibold`}>{cta.label}</p><button type="button" onClick={cta.go} aria-label={name} className={`min-h-12 rounded-full bg-[var(--bg)] px-8 font-semibold text-[var(--fg)] hover:opacity-85 ${focus}`}>Start here</button></div></div>
  );
  return (
    <div className="relative isolate overflow-hidden text-white">
      <Shot site={site} place="end" className="absolute inset-0 -z-2 h-full" /><div aria-hidden="true" className="absolute inset-0 -z-1 bg-black/60" />
      <div className={`${pad} flex flex-wrap items-end justify-between gap-8 py-20 @2xl:py-32`}><p className={`${line} font-bold`}>{cta.label}</p><button type="button" onClick={cta.go} aria-label={name} className={`min-h-14 bg-[var(--ac)] px-9 text-[17px] font-bold text-[var(--on)] hover:brightness-110 ${focus}`}>Start here</button></div>
    </div>
  );
}

export function SiteEnd({ site, links, cta, home }: { site: Site; links: Link[]; cta?: Act; home: boolean }) {
  const dark = site.pattern === "corporate" ? "bg-[var(--deep)] text-white" : site.pattern === "index" ? "bg-[var(--fg)] text-[var(--bg)]" : "";
  return (
    <footer>
      {home && cta && <Closing site={site} cta={cta} />}
      <div className={`${pad} flex flex-wrap items-end justify-between gap-x-10 gap-y-6 py-10 ${dark}`}>
        <div><p className={`${head} text-2xl`}>{site.brand}</p><p className="mt-2 max-w-[44ch] text-sm opacity-75">Example name, words and photos. The real ones come from you.</p></div>
        <ul className="flex flex-wrap gap-x-5">{links.map((l) => <li key={l.label}><button type="button" onClick={l.go} aria-label={`${l.label}, in the footer`} className="min-h-11 text-[15px] opacity-85 hover:underline">{l.label}</button></li>)}</ul>
      </div>
    </footer>
  );
}
