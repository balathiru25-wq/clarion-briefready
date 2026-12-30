"use client";
// A guided walk through the app with one example project. Nothing here signs in, calls the AI or saves anything.
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, Pause, Play, RotateCcw } from "lucide-react";
import { Brand } from "@/components/ui/Brand";
import { Button, buttonClass } from "@/components/ui/Button";
import { Scene, STEPS } from "./scenes";

const TOUR: { name: string; title: string; text: string }[] = [
  { name: "Paste", title: "Paste what the client sent", text: "Clients write short, vague messages. Copy the message in as it is. No forms to fill." },
  { name: "Understand", title: "The AI sorts what they really said", text: "Every confirmed point is tied to the client's exact words. What they never mentioned is listed as open, not guessed." },
  { name: "Compare", title: "It catches your wrong assumptions", text: "Write how you understood the job. If your reading goes against the client's words, you see it before you build it." },
  { name: "Plan", title: "The agent plans one message", text: "It sorts each open point: decide it yourself, show it to the client, or ask. You check the message before you send it." },
  { name: "Not That!", title: "The client reacts to a rough version", text: "People find it hard to say what they want, but easy to say “not that!”. They open a link, tap what is wrong, and pick what they want instead." },
  { name: "Approve", title: "Nothing changes until you approve", text: "The client's answer comes back as a suggested change. You approve it or turn it down." },
  { name: "Brief", title: "You get a brief you can both trust", text: "Each line shows where it came from. If the client changes their mind later, the old approval no longer counts." },
  { name: "Keep it", title: "Keep it safe, if you want", text: "You can do all of this without an account. A free one saves your projects, opens them on other devices and lets you send clients a preview link." },
];

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const useStill = () => useSyncExternalStore(() => () => undefined, reduced, () => false);

export function Demo() {
  const still = useStill();
  const [at, setAt] = useState({ scene: 0, step: 0 });
  const [playing, setPlaying] = useState(true);
  const ended = at.scene === TOUR.length;
  const running = playing && !still && !ended;

  useEffect(() => {
    if (!running) return;
    const waits = STEPS[at.scene];
    const timer = setTimeout(() => setAt(at.step < waits.length - 1 ? { ...at, step: at.step + 1 } : { scene: at.scene + 1, step: 0 }), waits[at.step]);
    return () => clearTimeout(timer);
  }, [at, running]);

  const go = (scene: number) => setAt({ scene: Math.max(0, Math.min(TOUR.length, scene)), step: 0 });
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const by = e.key === "ArrowRight" ? 1 : -1;
      setAt((now) => ({ scene: Math.max(0, Math.min(TOUR.length, now.scene + by)), step: 0 }));
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, []);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-raised">
        <div className="mx-auto flex h-14 max-w-[1240px] items-center justify-between gap-3 px-4 sm:px-8">
          <Link href="/" aria-label="Brief Ready, home" className="rounded-md py-2"><Brand /></Link>
          <p className="ml-auto text-sm text-muted">Example data<span className="max-sm:hidden">, no real login</span></p>
          <Link href="/" className={buttonClass("ghost")}>Close demo</Link>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-[1240px] flex-1 content-start gap-6 px-4 pt-6 pb-32 sm:px-8 lg:grid-cols-[340px_minmax(0,1fr)] lg:content-center lg:gap-14 lg:pt-10">
        {ended ? (
          <div className="py-12 lg:col-span-2 lg:text-center">
            <h1 className="text-[30px] leading-tight font-semibold tracking-[-0.03em] sm:text-[42px]">From a vague message to a clear brief</h1>
            <p className="mx-auto mt-3 max-w-[54ch] text-[17px] leading-relaxed text-muted">That is Brief Ready. Paste a real message and try it.</p>
            <div className="mt-6 flex flex-wrap gap-3 lg:justify-center">
              <Link href="/" className={buttonClass("primary")}>Try it yourself</Link>
              <Button onClick={() => { go(0); setPlaying(true); }}><RotateCcw className="size-4" /> Watch again</Button>
            </div>
          </div>
        ) : (
          <>
            <div aria-live="polite">
              <p className="text-sm text-muted">Step {at.scene + 1} of {TOUR.length}</p>
              <h1 className="mt-1 text-[26px] leading-tight font-semibold tracking-[-0.025em] sm:text-[32px]">{TOUR[at.scene].title}</h1>
              <p className="mt-3 max-w-[54ch] text-base leading-relaxed text-muted sm:text-[17px]">{TOUR[at.scene].text}</p>
            </div>
            <Stage key={at.scene}><Scene n={at.scene} step={still ? STEPS[at.scene].length - 1 : at.step} still={still} /></Stage>
          </>
        )}
      </main>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-raised pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-[1240px] items-center gap-2 px-4 py-2.5 sm:px-8">
          <nav aria-label="Demo steps" className="mr-auto flex min-w-0 gap-1">
            {TOUR.map((s, i) => (
              <button key={s.name} type="button" aria-label={s.name} aria-current={i === at.scene ? "step" : undefined} onClick={() => go(i)} className={`flex min-h-11 items-center gap-1 rounded-lg px-1 text-sm sm:px-1.5 font-medium transition-colors lg:px-2.5 ${i === at.scene ? "bg-accent-tint text-accent-ink" : "text-muted hover:bg-panel hover:text-ink"}`}>
                <span className="hidden lg:inline">{s.name}</span>
                {i < at.scene ? <Check className="size-3.5 text-good" aria-hidden /> : <span className={`size-2 rounded-full lg:hidden ${i === at.scene ? "bg-accent" : "bg-muted/40"}`} />}
              </button>
            ))}
          </nav>
          <Button variant="ghost" className="max-sm:hidden" aria-label="Previous step" disabled={at.scene === 0} onClick={() => go(at.scene - 1)}><ArrowLeft className="size-4" /></Button>
          {!still && !ended && <Button aria-label={playing ? "Pause" : "Play"} onClick={() => setPlaying(!playing)}>{playing ? <Pause className="size-4" /> : <Play className="size-4" />}</Button>}
          <Button variant="primary" aria-label="Next step" disabled={ended} onClick={() => go(at.scene + 1)}><span className="max-sm:hidden">Next</span><ArrowRight className="size-4" /></Button>
        </div>
      </div>
    </div>
  );
}

/** Looks like the app, but cannot be used. The words beside it tell the same story to a screen reader. */
const Stage = ({ children }: { children: ReactNode }) => (
  <div inert aria-hidden="true" className="enter min-w-0 overflow-hidden rounded-xl border border-line bg-page p-4 shadow-sm sm:p-7 lg:min-h-[520px]">{children}</div>
);
