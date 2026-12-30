"use client";
import { useSyncExternalStore } from "react";
import Link from "next/link";
import { DemoLink } from "@/components/demo/DemoLink";
import { Brand } from "@/components/ui/Brand";
import { buttonClass } from "@/components/ui/Button";
import { returning } from "@/lib/store/returning";

const STEPS = [
  { title: "Paste the request.", text: "Drop in the message as your client wrote it. You see what they confirmed, what is vague and what they never mentioned." },
  { title: "Resolve misunderstandings.", text: "Send the few questions that matter, or show an early version and let the client point at what is wrong." },
  { title: "Agree on the brief.", text: "Get a brief where every requirement points back to the client's own words. Nothing counts until you approve it." },
];
const link = "inline-flex min-h-11 items-center rounded-md px-2 text-[15px] font-medium text-muted transition-colors hover:text-ink sm:px-3";
const big = "min-h-13! px-6! text-base! sm:min-h-13!";
const nothing = () => () => undefined;

/** The public front page. It never needs an account, and only looks at this browser to offer the way back to earlier work. */
export function Landing() {
  const visitor = useSyncExternalStore(nothing, returning, () => "new" as const);
  const back = visitor === "member" ? "Open workspace" : "Continue working";
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only z-50 rounded-lg bg-accent px-4 py-2 text-on-accent focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to the page</a>
      <header className="mx-auto flex w-full max-w-[1120px] items-center gap-1 px-4 py-3 sm:px-8 sm:py-5">
        <Link href="/" aria-label="Brief Ready, home" className="mr-auto rounded-md py-2"><Brand /></Link>
        <nav aria-label="Main" className="flex items-center">
          <a href="#how-it-works" className={`${link} max-sm:hidden`}>How it works</a>
          {visitor !== "member" && <Link href="/sign-in" className={link}>Sign in</Link>}
          <Link href={visitor === "new" ? "/sign-up" : "/workspace"} className={`${buttonClass()} ml-1 sm:min-h-11 ${visitor === "new" ? "max-[350px]:hidden" : "max-sm:hidden"}`}>{visitor === "new" ? "Get started" : back}</Link>
        </nav>
      </header>
      <main id="main" tabIndex={-1} className="flex flex-1 flex-col outline-none">
        <section className="flex flex-col items-center px-5 pt-[clamp(3rem,13vh,9rem)] pb-[clamp(4rem,15vh,10rem)] text-center">
          <h1 className="max-w-[12ch] font-serif text-[clamp(2.9rem,10.5vw,7.25rem)] leading-[1.1] font-semibold tracking-[-0.035em]">
            <span className="swept">“That’s not what I meant.”</span>
          </h1>
          <p className="mt-8 max-w-[34ch] text-[19px] leading-snug font-medium text-balance sm:mt-10 sm:max-w-[46ch] sm:text-[23px]">Every freelancer hates hearing it. BriefReady helps you catch misunderstandings before you build.</p>
          <p className="mt-4 max-w-[58ch] text-base leading-relaxed text-balance text-muted sm:text-[17px]">Turn messy client messages into clear questions, agreed requirements and a project brief backed by the client&apos;s own words.</p>
          <div className="mt-9 flex w-full flex-col justify-center gap-3 max-sm:max-w-[320px] sm:w-auto sm:flex-row">
            <Link href="/workspace" className={`${buttonClass("primary")} ${big}`}>{visitor === "new" ? "Try as Guest" : back}</Link>
            <DemoLink className={big} />
          </div>
          <p className="mt-4 text-sm text-muted">{visitor === "guest" ? "Your projects are saved in this browser." : visitor === "member" ? "You are signed in on this browser." : "No account required."}</p>
        </section>
        <section id="how-it-works" aria-labelledby="how" className="border-t border-line bg-raised px-5 py-16 sm:px-8 sm:py-24">
          <div className="mx-auto max-w-[1056px]">
            <h2 id="how" className="font-serif text-[28px] leading-tight font-semibold tracking-[-0.02em] sm:text-[36px]">How it works</h2>
            <ol className="mt-10 grid gap-x-12 gap-y-10 md:grid-cols-3">
              {STEPS.map((s, i) => (
                <li key={s.title}>
                  <h3 className="text-lg font-semibold tracking-[-0.01em]"><span className="mr-2 text-accent-ink tabular-nums">{i + 1}.</span>{s.title}</h3>
                  <p className="mt-2 max-w-[42ch] text-base leading-relaxed text-muted">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>
      <footer className="border-t border-line px-5 py-6 sm:px-8">
        <div className="mx-auto flex max-w-[1056px] flex-wrap items-center justify-between gap-x-6 text-sm text-muted">
          <p>By Team Clarion</p>
          <Link href="/privacy" className="inline-flex min-h-11 items-center hover:text-ink">What happens to client messages</Link>
        </div>
      </footer>
    </div>
  );
}
