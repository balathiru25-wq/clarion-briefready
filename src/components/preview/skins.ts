// How each design direction builds the same parts. Colours, letters and corners come from the layout.
import { createContext, useContext } from "react";
import type { Picture, Style } from "@/lib/preview/layout";
import type { Site } from "./site";

export interface Skin {
  big: string; // the opening line
  title: string;
  card: string; // a surface around a group
  item: string; // one thing in a grid
  itemOn: string;
  btn: string;
  chip: string;
  chipOn: string;
  chipOff: string;
  grid: string; // a list of things to choose
  over: boolean; // names stand on the picture
  tall: string; // height of a picture in a list
  bar: string; // the navigation
  tab: string;
  tabOn: string;
  heading: string;
  gap: string; // between parts
}

const press = "transition-[translate,opacity,background-color,color,box-shadow] duration-150 active:translate-y-px";
export const SKINS: Record<Style, Skin> = {
  editorial: {
    big: "text-[clamp(2.4rem,9cqi,5rem)] leading-[1] tracking-[-0.03em] font-normal", title: "text-[clamp(1.6rem,4cqi,2.4rem)] leading-[1.08] tracking-[-0.015em] font-normal",
    card: "border-t-2 border-[var(--fg)] pt-4", item: "", itemOn: "underline decoration-2 underline-offset-4",
    btn: `bg-[var(--fg)] px-6 text-[var(--bg)] hover:opacity-85 ${press}`, chip: "px-1 mr-3 border-b-2", chipOn: "border-[var(--ac)] font-semibold", chipOff: "border-transparent text-[var(--mut)] hover:text-[var(--fg)]",
    grid: "grid gap-x-6 gap-y-9 @md:grid-cols-2 @3xl:[&>li:nth-child(3n+1)]:col-span-2 @3xl:grid-cols-3", over: false, tall: "h-52 @3xl:h-72",
    bar: "border-b border-[var(--fg)]", tab: "text-[var(--mut)]", tabOn: "text-[var(--fg)] font-semibold", heading: "text-xl", gap: "gap-14",
  },
  minimal: {
    big: "text-[clamp(2rem,6.5cqi,3.4rem)] leading-[1.08] tracking-[-0.03em] font-medium", title: "text-2xl leading-tight tracking-[-0.02em] font-medium",
    card: "", item: "", itemOn: "outline-2 outline-offset-6 outline-[var(--fg)]",
    btn: `bg-[var(--ac)] px-6 text-[var(--on)] hover:opacity-85 ${press}`, chip: "px-4", chipOn: "bg-[var(--fg)] text-[var(--bg)]", chipOff: "bg-[var(--card)] hover:bg-[var(--line)]",
    grid: "grid gap-x-8 gap-y-10 @md:grid-cols-2", over: false, tall: "h-56",
    bar: "", tab: "text-[var(--mut)]", tabOn: "text-[var(--fg)]", heading: "text-[17px] font-medium", gap: "gap-16",
  },
  corporate: {
    big: "text-[clamp(1.9rem,6cqi,3.2rem)] leading-[1.1] tracking-[-0.02em] font-bold", title: "text-[1.4rem] leading-tight tracking-[-0.01em] font-bold",
    card: "bg-[var(--card)] p-5", item: "bg-[var(--card)]", itemOn: "shadow-[inset_0_-4px_0_var(--ac)]",
    btn: `bg-[var(--ac)] px-6 text-[var(--on)] hover:opacity-90 ${press}`, chip: "border px-4", chipOn: "border-[var(--ac)] bg-[var(--ac)] text-[var(--on)]", chipOff: "border-[var(--line)] bg-[var(--bg)] hover:border-[var(--ac)]",
    grid: "grid gap-4 @md:grid-cols-2", over: false, tall: "h-36",
    bar: "bg-[var(--ac)] text-[var(--on)]", tab: "opacity-85", tabOn: "font-semibold shadow-[inset_0_-3px_0_currentColor]", heading: "text-lg font-bold", gap: "gap-9",
  },
  luxury: {
    big: "text-[clamp(2.6rem,10cqi,5.6rem)] leading-[0.98] tracking-[-0.02em] font-normal", title: "text-[clamp(1.7rem,5cqi,2.8rem)] leading-[1.05] font-normal",
    card: "border-y border-[var(--line)] py-5", item: "", itemOn: "outline-2 -outline-offset-2 outline-[var(--ac)]",
    btn: `border border-[var(--ac)] px-8 text-[var(--fg)] hover:bg-[var(--ac)] hover:text-[var(--on)] ${press}`, chip: "border-b px-1 mr-5", chipOn: "border-[var(--ac)] text-[var(--fg)]", chipOff: "border-transparent text-[var(--mut)] hover:text-[var(--fg)]",
    grid: "grid gap-3 @2xl:grid-cols-6 @2xl:[&>li]:col-span-3 @2xl:[&>li:first-child]:col-span-6", over: true, tall: "h-64 @2xl:h-80",
    bar: "", tab: "text-[var(--mut)]", tabOn: "text-[var(--fg)] shadow-[inset_0_-1px_0_var(--ac)]", heading: "text-2xl", gap: "gap-14",
  },
  playful: {
    big: "text-[clamp(2.5rem,10cqi,5rem)] leading-[0.95] tracking-[-0.01em] font-bold", title: "text-[clamp(1.7rem,5cqi,2.5rem)] leading-none font-bold",
    card: "bg-[var(--card)] p-5", item: "bg-[var(--card)]", itemOn: "outline-4 -outline-offset-4 outline-[var(--fg)]",
    btn: "bg-[var(--ac)] px-7 text-[var(--on)] shadow-[0_4px_0_var(--fg)] transition-[translate,box-shadow] duration-100 active:translate-y-1 active:shadow-none", chip: "px-4 font-semibold", chipOn: "bg-[var(--fg)] text-[var(--bg)]", chipOff: "bg-[var(--card)] hover:bg-[var(--line)]",
    grid: "grid gap-4 @md:grid-cols-2", over: false, tall: "h-44",
    bar: "", tab: "font-semibold opacity-70", tabOn: "opacity-100 bg-[var(--fg)] text-[var(--bg)]", heading: "text-2xl font-bold", gap: "gap-9",
  },
  functional: {
    big: "text-[1.7rem] leading-tight tracking-[-0.02em] font-semibold", title: "text-lg leading-snug font-semibold",
    card: "border border-[var(--line)] bg-[var(--card)] p-4", item: "border border-[var(--line)] bg-[var(--card)]", itemOn: "border-[var(--ac)] shadow-[inset_4px_0_0_var(--ac)]",
    btn: `bg-[var(--ac)] px-4 text-[var(--on)] hover:opacity-90 ${press}`, chip: "border px-3", chipOn: "border-[var(--ac)] bg-[var(--ac)] text-[var(--on)]", chipOff: "border-[var(--line)] bg-[var(--card)] hover:border-[var(--fg)]",
    grid: "grid gap-2 @md:grid-cols-2 @3xl:grid-cols-3", over: false, tall: "h-24",
    bar: "border-[var(--line)] bg-[var(--card)]", tab: "text-[var(--mut)]", tabOn: "font-semibold text-[var(--fg)]", heading: "text-[15px] font-semibold", gap: "gap-6",
  },
};
export const Look = createContext<{ skin: Skin; style: Style; picture: Picture; site?: Site }>({ skin: SKINS.minimal, style: "minimal", picture: "none" });
export const useLook = () => useContext(Look);
