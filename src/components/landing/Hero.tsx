"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { motion, useMotionValueEvent, useScroll, useTransform } from "motion/react";
import { Artwork, type Place } from "@/components/art/Artwork";
import { Tilt } from "@/components/art/Tilt";

/** The sheet waits on the right on a wide screen, and below the headline on a phone. */
const place: Place = (w, h) =>
  w < 768
    ? { sheet: { x: w * 0.62, y: h * 0.56, w: w * 0.62, h: h * 0.3, tilt: -0.1 }, calm: { x: 0, y: 0, w, h: h * 0.44 } }
    : { sheet: { x: w * 0.79, y: h * 0.45, w: Math.min(w * 0.31, h * 0.62), h: h * 0.66, tilt: -0.11 }, calm: { x: 0, y: h * 0.05, w: w * 0.6, h: h * 0.9 } };

export function Hero({ start, again }: { start: { href: string; label: string }; again: boolean }) {
  const ref = useRef<HTMLElement>(null);
  // The page's own scroll: a section that sticks to the top never moves past itself.
  const { scrollY } = useScroll();
  const left = useTransform(scrollY, (v) => Math.min(1, v / (ref.current?.offsetHeight || 900)));
  // The opening stays behind the page, so once it is covered its drawing has to be put away to stop.
  const [covered, setCovered] = useState(false);
  useMotionValueEvent(left, "change", (v) => setCovered(v >= 1));
  const y = useTransform(left, [0, 1], ["0%", "-16%"]);
  const scale = useTransform(left, [0, 1], [1, 0.9]);
  const fade = useTransform(left, [0.35, 0.85], [1, 0]);
  return (
    <section ref={ref} id="top" data-tone="night" aria-label="Brief Ready" className="night sticky top-0 h-svh min-h-[600px] overflow-hidden">
      <div className={`absolute inset-0 ${covered ? "hidden" : ""}`}><Artwork place={place} leaves /></div>
      {/* On a phone the words lie over the drawing, so the ground gets quieter there. */}
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-3/5 bg-linear-to-t from-page from-55% to-transparent md:hidden" />
      <motion.div style={{ y, scale, opacity: fade }} className="fly relative flex h-full origin-top flex-col justify-between px-5 pt-20 pb-28 sm:px-8 sm:pt-22 sm:pb-30 lg:px-12">
        <div className="perspective-(--depth)">
          <Tilt degrees={2.4} far><h1 aria-label="“That’s not what I meant.”" className="display hero-title">
            <span className="hero-line hero-wide" aria-hidden>“That’s</span>{" "}
            <span className="hero-line hero-tight" aria-hidden>not what</span>{" "}
            <span className="hero-line hero-plain" aria-hidden>I meant.”</span>
          </h1></Tilt>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-5">
          <p className="max-w-[44ch] text-base leading-snug sm:text-xl">
            <strong className="display mb-1.5 block text-[1.25em] tracking-[-0.02em]!">Great work starts with clarity.</strong>
            Brief Ready reads your client’s message, shows what they really confirmed, and asks about the rest before you build.
          </p>
          <div>
            <div className="flex flex-wrap gap-2.5">
              <a href="#not-that" className="cta bg-lavender text-night max-[359px]:hidden">Try Not That!</a>
              {/* A plain link: the example starts on a page of its own. */}
              <a href="/demo" className="cta cta-coral">Try the demo</a>
              <Link href={start.href} className="cta cta-line">{start.label}</Link>
            </div>
            {!again && <p className="mt-2 text-sm text-muted">No account required.</p>}
          </div>
        </div>
      </motion.div>
    </section>
  );
}
