"use client";
import { useRef } from "react";
import Link from "next/link";
import { motion, useScroll, useTransform } from "motion/react";
import { PaperStack } from "@/components/art/PaperStack";
import { Tilt } from "@/components/art/Tilt";
import { Brand } from "@/components/ui/Brand";

export function Finale({ start, member }: { start: { href: string; label: string }; member: boolean }) {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end end"] });
  const transform = useTransform(scrollYProgress, [0.1, 0.95], ["rotateX(48deg) rotateZ(24deg) translateY(90px)", "rotateX(8deg) rotateZ(0deg) translateY(0px)"]);
  const link = "inline-flex min-h-11 items-center text-muted underline-offset-4 hover:text-ink hover:underline";
  return (
    <section ref={ref} data-tone="night" aria-labelledby="finale" className="night relative z-10 overflow-hidden px-5 pt-28 pb-32 sm:px-8 sm:pt-40 lg:px-12">
      <div className="mx-auto grid max-w-[1320px] items-center gap-x-10 gap-y-20 lg:grid-cols-[1.7fr_1fr]">
        <div>
          <h2 id="finale" className="display text-[clamp(2.7rem,7.4vw,6.6rem)] leading-[0.92]!"><span className="block">Stop building assumptions.</span> <span className="mt-[0.18em] block">Start building with clarity.</span></h2>
          <div className="mt-11 flex flex-wrap gap-2.5">
            <Link href={start.href} className="cta cta-coral">{start.label === "Try as Guest" ? "Continue as guest" : start.label}</Link>
            {!member && <Link href="/sign-up" className="cta cta-line">Create an account</Link>}
            <a href="/demo" className="cta cta-line">Explore the demo</a>
          </div>
          {!member && <p className="mt-4 text-muted">Already have an account? <Link href="/sign-in" className="inline-flex min-h-11 items-center font-medium text-ink underline underline-offset-4">Sign in</Link></p>}
        </div>
        <div className="grid justify-center perspective-(--depth)">
          <motion.div style={{ transform }} className="fly transform-3d"><Tilt degrees={10} far className="transform-3d"><PaperStack /></Tilt></motion.div>
        </div>
      </div>
      <footer className="mx-auto mt-24 flex max-w-[1320px] flex-wrap items-center gap-x-8 gap-y-1 border-t border-line pt-6 text-sm">
        <Brand /> <Link href="/privacy" className={link}>What happens to client messages</Link> <span className="text-muted sm:ml-auto">Built by Team Clarion for HackTheFuture</span>
      </footer>
    </section>
  );
}
