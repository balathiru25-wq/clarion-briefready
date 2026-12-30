"use client";
import { useEffect, useState, type ReactNode } from "react";
import { Check, CircleHelp, Eye, MessageSquareText, UserRound, X } from "lucide-react";
import { BadVersion } from "@/components/preview/MockPage";
import { Layout } from "@/lib/preview/layout";
import type { SharedFlaw } from "@/lib/share/link";
import sample from "./sample.json";

/** How long each moment of a scene stays, in milliseconds. */
export const STEPS = [
  [7200, 1200, 2000],
  [1800, 2200, 2200, 4200],
  [3800, 5000],
  [1800, 1800, 1800, 3800],
  [4200, 3600, 2200, 5000],
  [3200, 1000, 3800],
  [2600, 2600, 5000],
  [2200, 1900, 1000, 2400],
];

const REQUEST = "I run a badminton academy. People should book a court online. We have three courts. Fees are collected offline.";
const layout = Layout.parse(sample.layout);
const flaws = sample.flaws as SharedFlaw[];
const length = flaws.find((f) => f.label === "Booking length")!;

interface Props { step: number; still: boolean }

function Typed({ text, still, on = true, speed = 55 }: { text: string; still: boolean; on?: boolean; speed?: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (still || !on) return;
    const timer = setInterval(() => setN((x) => Math.min(text.length, x + 1)), speed);
    return () => clearInterval(timer);
  }, [text, still, on, speed]);
  const shown = still ? text : text.slice(0, n);
  return <>{shown}{on && shown.length < text.length && <span className="ml-px inline-block h-[1.1em] w-px translate-y-[0.2em] bg-ink" />}</>;
}
/** A button that shows when it is being pressed. */
const Press = ({ on, children, plain }: { on?: boolean; children: ReactNode; plain?: boolean }) => (
  <span className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition-all duration-300 ${plain ? "border border-line bg-raised" : "bg-accent text-on-accent"} ${on ? "scale-95 ring-4 ring-accent/30" : ""}`}>{children}</span>
);
const Appear = ({ on, children, className = "" }: { on: boolean; children: ReactNode; className?: string }) => (
  <div className={`transition-all duration-500 ${on ? "" : "translate-y-2 opacity-0"} ${className}`}>{children}</div>
);
const Box = ({ label, children }: { label: string; children: ReactNode }) => (
  <div><p className="mb-1.5 text-sm font-medium">{label}</p><div className="flex min-h-11 items-center rounded-lg border border-line bg-raised px-3">{children}</div></div>
);
const card = "rounded-lg border border-line bg-raised p-4 sm:p-5";
const Q = ({ children }: { children: ReactNode }) => <span className="mt-1 block font-serif text-[15px] leading-relaxed"><span className="marked">“{children}”</span></span>;

function SignIn({ step, still }: Props) {
  return (
    <div className="mx-auto max-w-[380px] space-y-4 py-4">
      {step < 3 ? (
        <>
          <p className="text-2xl font-semibold tracking-tight">Sign in</p>
          <Box label="Email"><Typed text="you@example.com" still={still} speed={110} /></Box>
          <Box label="Password"><Typed text="••••••••••" still={still} on={step > 0} speed={130} /></Box>
          <div className="grid"><Press on={step === 2}>{step === 2 ? "Signing in" : "Sign in"}</Press></div>
          <p className="text-center text-sm text-muted">or</p>
          <div className="grid"><Press plain>Continue with Google</Press></div>
        </>
      ) : (
        <div className="enter pt-24 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-good text-page"><Check className="size-7" /></span>
          <p className="mt-4 text-2xl font-semibold tracking-tight">You are in</p>
          <p className="mt-1 text-muted">Your projects are ready.</p>
        </div>
      )}
    </div>
  );
}

const Paste = ({ step, still }: Props) => (
  <div className="py-4">
    <p className="text-[26px] font-semibold tracking-tight">What did your client ask for?</p>
    <div className={`${card} mt-5`}>
      <p className="min-h-32 text-[17px] leading-relaxed"><Typed text={REQUEST} still={still} speed={55} /></p>
      <div className="mt-3 flex justify-end"><Press on={step === 1}>Analyse request</Press></div>
    </div>
    <Appear on={step === 2} className="mt-5"><p className="text-[15px] text-muted">Reading the message and checking each quote</p><div className="mt-2 h-1 overflow-hidden rounded bg-panel"><div className={`h-1 bg-accent transition-[width] duration-[1800ms] ${step === 2 ? "w-full" : "w-0"}`} /></div></Appear>
  </div>
);

function Understand({ step }: Props) {
  const mark = (on: boolean, tone: string) => `rounded px-0.5 transition-colors duration-700 ${on ? tone : ""}`;
  return (
    <div className="space-y-4">
      <p className={`${card} font-serif text-[17px] leading-relaxed`}>
        I run a badminton academy. <span className={mark(step > 0, "bg-accent-tint")}>People should book a court online.</span> <span className={mark(step > 0, "bg-accent-tint")}>We have three courts.</span> <span className={mark(step > 1, "bg-warn-tint")}>Fees are collected offline.</span>
      </p>
      <div className="grid gap-4 sm:grid-cols-3">
        <Appear on={step > 0} className={card}><p className="mb-2 flex items-center gap-2 font-semibold"><Check className="size-4 text-good" /> Confirmed</p><p className="text-[15px]">Online court booking</p><Q>book a court online</Q><p className="mt-2 text-[15px]">Three courts</p><Q>We have three courts</Q></Appear>
        <Appear on={step > 1} className={card}><p className="mb-2 flex items-center gap-2 font-semibold"><X className="size-4 text-bad" /> Not included</p><p className="text-[15px]">Online payment</p><Q>Fees are collected offline</Q></Appear>
        <Appear on={step > 2} className={card}><p className="mb-2 flex items-center gap-2 font-semibold"><CircleHelp className="size-4 text-warn" /> Still open</p><p className="text-[15px]">How long is a booking?</p><p className="mt-2 text-[15px]">Can people cancel?</p><p className="mt-2 text-sm text-muted">The client never said</p></Appear>
      </div>
    </div>
  );
}

const Compare = ({ step, still }: Props) => (
  <div className="space-y-4 py-4">
    <div className={card}><p className="mb-1.5 text-sm text-muted">Your reading</p><p className="min-h-14 text-[17px] leading-relaxed"><Typed text="A booking site where players pay online." still={still} speed={65} /></p></div>
    <Appear on={step > 0} className="rounded-lg bg-warn-tint p-5">
      <p className="font-semibold text-warn">This goes against what the client said</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div><p className="text-sm text-muted">You wrote</p><p className="text-[17px]">players pay online</p></div>
        <div><p className="text-sm text-muted">The client wrote</p><p className="font-serif text-[17px] italic">“Fees are collected offline”</p></div>
      </div>
      <p className="mt-3 text-[15px]">If you miss this, you build a payment page nobody asked for.</p>
    </Appear>
  </div>
);

const Plan = ({ step }: Props) => (
  <div className="space-y-3">
    {([[UserRound, "You decide", "Colours and layout", "This is your professional choice."], [Eye, "Show the client", "Booking length", "Easier to react to than to explain."], [MessageSquareText, "Ask the client", "Cancelling a booking", "Only they know their rules."]] as const).map(([Icon, who, what, why], i) => (
      <Appear key={who} on={step >= i} className={`${card} flex items-center gap-4`}>
        <Icon className="size-5 shrink-0 text-accent-ink" /><div><p className="text-sm text-muted">{who}</p><p className="text-[17px] font-medium">{what}</p><p className="text-[15px] text-muted">{why}</p></div>
      </Appear>
    ))}
    <Appear on={step > 2} className="ml-auto max-w-[460px] rounded-2xl rounded-br-sm bg-accent-tint p-4 text-[15px] leading-relaxed">
      Hi! I made a rough version from your message. Tap what isn&apos;t right for you: <span className="text-accent-ink underline">briefready/client</span>
    </Appear>
  </div>
);

const NotThat = ({ step }: Props) => (
  <div className="relative mx-auto max-w-[460px]">
    <BadVersion surface="app" layout={layout} flaws={flaws} answers={step > 2 ? { [length.id]: "One hour" } : {}} activeId={step < 3 ? length.id : null} />
    {(step === 1 || step === 2) && (
      <div className="enter absolute inset-x-3 bottom-3 rounded-2xl bg-page p-4 text-ink shadow-xl">
        {step === 1 ? (
          <><p className="text-sm text-muted">{length.label}</p><p className="mb-3 text-lg font-semibold">{length.bad}</p><div className="grid grid-cols-2 gap-2"><Press plain>That&apos;s right</Press><Press on>Not that!</Press></div></>
        ) : (
          <><p className="mb-3 text-lg font-semibold">{length.ask}</p><div className="grid gap-2">{length.options.map((o, i) => <Press key={o} plain on={i === 0}>{o}</Press>)}</div></>
        )}
      </div>
    )}
    <Appear on={step > 2}><p className="mt-3 flex items-center justify-center gap-2 font-medium text-good"><Check className="size-4" /> The rough version changes to one-hour slots</p></Appear>
  </div>
);

const Approve = ({ step }: Props) => (
  <div className="space-y-4 py-4">
    <div className="max-w-[440px] rounded-2xl rounded-bl-sm bg-panel p-4 text-[15px] leading-relaxed"><p className="mb-1 text-sm text-muted">Client&apos;s reply</p>Booking length. Not that: “Every booking is two hours”. I want: One hour</div>
    <div className={card}>
      <p className="text-sm text-muted">{step < 2 ? "Waiting for your approval" : "Approved by you"}</p>
      <p className="mt-1 text-xl font-semibold">Booking length: One hour</p><Q>One hour</Q>
      <div className="mt-4 flex gap-2">{step < 2 ? <><Press on={step === 1}>Approve</Press><Press plain>Turn down</Press></> : <p className="enter flex min-h-11 items-center gap-2 font-medium text-good"><Check className="size-5" /> Added to the brief</p>}</div>
    </div>
  </div>
);

const Brief = ({ step }: Props) => (
  <article className="rounded-lg border border-line bg-raised p-5 font-serif text-[17px] leading-relaxed sm:p-8">
    <p className="text-[28px] leading-tight font-semibold">Badminton court booking</p>
    <p className={`mt-3 w-fit rounded-md px-3 py-1.5 font-sans text-sm font-semibold transition-colors ${step > 1 ? "bg-good text-page" : "bg-panel"}`}>{step > 1 ? "Approved by you and the client" : "Draft, not approved"}</p>
    <div className="mt-5 grid gap-6 sm:grid-cols-2">
      <div><p className="mb-1 text-lg font-semibold">Confirmed by the client</p><p>People book a court online</p><Q>book a court online</Q><p className="mt-2">One booking lasts one hour</p><Q>One hour</Q></div>
      <Appear on={step > 0}><p className="mb-1 text-lg font-semibold">Not included</p><p>Online payment</p><Q>Fees are collected offline</Q><p className="mt-4 mb-1 text-lg font-semibold">To be confirmed</p><p>Cancelling a booking</p></Appear>
    </div>
    <Appear on={step > 1} className="mt-6 flex flex-wrap gap-2 font-sans"><Press>Copy brief</Press><Press plain>Download</Press><Press plain>Print or save as PDF</Press></Appear>
  </article>
);

const SCENES = [Paste, Understand, Compare, Plan, NotThat, Approve, Brief, SignIn];
export function Scene({ n, ...props }: Props & { n: number }) {
  const Now = SCENES[n];
  return <Now {...props} />;
}
