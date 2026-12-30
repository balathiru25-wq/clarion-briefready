"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { motion, MotionConfig, useScroll, useTransform } from "motion/react";
import { Cpu, House, MessageSquareX, Play, SplitSquareHorizontal, LogIn } from "lucide-react";
import { Brand } from "@/components/ui/Brand";
import { Dock, DockIcon, dockItem } from "@/components/ui/Dock";
import type { Lab as LabData, NotThatStory } from "@/lib/demo/landing";
import { returning } from "@/lib/store/returning";
import { Assemble } from "./Assemble";
import { Engine } from "./Engine";
import { Finale } from "./Finale";
import { Hero } from "./Hero";
import { Lab } from "./Lab";
import { Misread } from "./Misread";
import { Showcase } from "./Showcase";
import "./landing.css";

// The sample shows a calendar for today, so it is drawn in the browser.
const NotThat = dynamic(() => import("./NotThat").then((m) => m.NotThat), { ssr: false, loading: () => <div className="h-[760px]" /> });
const nothing = () => () => undefined;

/** The public front page: one story from a misunderstanding to a brief. It never needs an account, asks no AI, and only looks at this browser to offer the way back to earlier work. */
export function Landing({ lab, story }: { lab: LabData; story: NotThatStory }) {
  const visitor = useSyncExternalStore(nothing, returning, () => "new" as const);
  const start = { href: "/workspace", label: visitor === "new" ? "Try as Guest" : visitor === "member" ? "Open workspace" : "Continue working" };
  const member = visitor === "member";
  return (
    <MotionConfig reducedMotion="user">
      <a href="#main" className="sr-only z-50 rounded-lg bg-accent px-4 py-2 text-on-accent focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to the page</a>
      <header className="night absolute inset-x-0 top-0 z-[5] flex items-center justify-between bg-transparent! px-5 py-3 sm:px-8 sm:py-4 lg:px-12">
        <Link href="/" aria-label="Brief Ready, home" className="rounded-md py-2"><Brand /></Link>
        <nav aria-label="Account" className="flex items-center gap-2">
          {member ? <Link href="/workspace" className="cta cta-pink cta-small">Open workspace</Link> : (
            <>
              <Link href="/sign-in" className="cta cta-pink cta-small">Log in</Link>
              <Link href="/sign-up" className="cta cta-line cta-small max-sm:hidden!">Create account</Link>
            </>
          )}
        </nav>
      </header>
      <main id="main" tabIndex={-1} className="relative overflow-x-clip outline-none">
        <Hero start={start} member={member} />
        <div className="relative">
          <Rise />
          <Misread />
        </div>
        <section id="not-that" data-tone="butter" aria-labelledby="not-that-title" className="relative z-10 overflow-hidden bg-butter px-5 py-24 text-night sm:px-8 sm:py-32 lg:px-12">
          <div className="mx-auto max-w-[1320px]">
            <h2 id="not-that-title" className="display text-[clamp(4rem,17.5vw,16rem)] leading-[0.8]! tracking-[-0.06em]!">Not That!</h2>
            <p className="mt-6 max-w-[54ch] text-lg leading-relaxed sm:text-xl">People often know what they want when they see what they don’t. So the client gets an early version of their website, and presses whatever is wrong.</p>
            <NotThat story={story} />
          </div>
        </section>
        <Assemble />
        <Engine />
        <Lab data={lab} />
        <Showcase />
        <Finale start={start} member={member} />
      </main>
      <LandingDock start={member ? { href: "/workspace", label: "Workspace" } : { href: "/sign-in", label: "Log in" }} />
    </MotionConfig>
  );
}

function Rise() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "start start"] });
  const transform = useTransform(scrollYProgress, [0, 0.9], ["translateY(50%) rotate(-7deg)", "translateY(100%) rotate(0deg)"]);
  return <motion.div ref={ref} aria-hidden style={{ transform }} className="rise" />;
}

const PLACES = [
  { id: "top", label: "Home", icon: House },
  { id: "how-it-works", label: "How it works", icon: SplitSquareHorizontal },
  { id: "not-that", label: "Not That!", icon: MessageSquareX },
  { id: "intelligence", label: "Intelligence", icon: Cpu },
];
/** Follows the page: which part is on screen, and whether the ground under the dock is dark. */
function LandingDock({ start }: { start: { href: string; label: string } }) {
  const [place, setPlace] = useState("top");
  const [tone, setTone] = useState("night");
  useEffect(() => {
    const sections = [...document.querySelectorAll<HTMLElement>("main section[data-tone]")];
    const under = new IntersectionObserver((seen) => seen.forEach((e) => e.isIntersecting && setTone((e.target as HTMLElement).dataset.tone!)), { rootMargin: "-94% 0px -5% 0px" });
    const middle = new IntersectionObserver((seen) => seen.forEach((e) => {
      if (!e.isIntersecting) return;
      // A part without a place of its own belongs to the last one passed.
      const passed = sections.slice(0, sections.indexOf(e.target as HTMLElement) + 1).findLast((s) => PLACES.some((p) => p.id === s.id));
      setPlace(passed?.id ?? "top");
    }), { rootMargin: "-50% 0px -49% 0px" });
    sections.forEach((s) => (under.observe(s), middle.observe(s)));
    return () => (under.disconnect(), middle.disconnect());
  }, []);
  return (
    <Dock label="Main" className={tone === "night" ? "day bg-raised!" : "night bg-raised!"}>
      {PLACES.map((p) => <a key={p.id} href={`#${p.id}`} aria-current={place === p.id ? "location" : undefined} className={`${dockItem(place === p.id)} ${p.id === "intelligence" ? "max-sm:hidden" : ""}`}><DockIcon icon={p.icon} /> {p.label}</a>)}
      <a href="/demo" className={dockItem(false)}><DockIcon icon={Play} /> Demo</a>
      <Link href={start.href} className={`${dockItem(false)} bg-accent! text-on-accent!`}><DockIcon icon={LogIn} /> {start.label}</Link>
    </Dock>
  );
}
