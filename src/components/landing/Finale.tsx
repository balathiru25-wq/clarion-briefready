"use client";
import Link from "next/link";
import { Bubbles } from "@/components/art/Bubbles";
import { Brand } from "@/components/ui/Brand";

export function Finale({ start, member }: { start: { href: string; label: string }; member: boolean }) {
  const link = "inline-flex min-h-11 items-center text-muted underline-offset-4 hover:text-ink hover:underline";
  return (
    <section data-tone="night" aria-labelledby="finale" className="night relative z-10 overflow-hidden px-5 pt-28 pb-32 sm:px-8 sm:pt-40 lg:px-12">
      <div className="mx-auto grid max-w-[1320px] items-center gap-x-10 gap-y-20 lg:grid-cols-[1.7fr_1fr]">
        <div>
          <h2 id="finale" className="display text-[clamp(2.7rem,7.4vw,6.6rem)] leading-[0.92]!"><span className="block">Stop building assumptions.</span> <span className="mt-[0.18em] block">Start building with clarity.</span></h2>
          <div className="mt-11 flex flex-wrap gap-2.5">
            {member ? <Link href={start.href} className="cta cta-pink">{start.label}</Link> : (
              <>
                <Link href="/sign-in" className="cta cta-pink">Log in</Link>
                <Link href="/sign-up" className="cta bg-butter text-night">Create account</Link>
              </>
            )}
            <a href="/demo" className="cta cta-line">Explore the demo</a>
          </div>
          {!member && <p className="mt-4 text-muted">Not ready for an account? <Link href={start.href} className="inline-flex min-h-11 items-center font-medium text-ink underline underline-offset-4">{start.label === "Try as Guest" ? "Continue as guest" : start.label}</Link></p>}
        </div>
        <Bubbles cast="close" className="h-[460px]! sm:h-[600px]!" />
      </div>
      <footer className="mx-auto mt-24 flex max-w-[1320px] flex-wrap items-center gap-x-8 gap-y-1 border-t border-line pt-6 text-sm">
        <Brand /> <Link href="/privacy" className={link}>What happens to client messages</Link> <span className="text-muted sm:ml-auto">Built by Team Clarion for HackTheFuture</span>
      </footer>
    </section>
  );
}
