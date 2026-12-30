"use client";
import { useRef, useState, type ReactNode } from "react";
import { motion, useMotionValueEvent, useScroll, useTransform, type MotionValue } from "motion/react";
import { Check, X } from "lucide-react";

const line = (w: string, className = "bg-night/25") => <span className={`block h-1.5 rounded-full sm:h-2 ${className}`} style={{ width: w }} />;
const lines = (...w: string[]) => w.map((x, i) => <span key={i}>{line(x)}</span>);
// Each layer is a step the app really takes. The drawings only stand for them.
const LAYERS: { name: string; text: string; tone: string; face: ReactNode }[] = [
  { name: "The message", text: "Your client’s words, kept exactly as they wrote them. Phone numbers and email addresses we recognise are taken out before the AI reads it.", tone: "bg-[#fffdf8]", face: lines("92%", "78%", "86%", "40%", "88%", "64%") },
  { name: "The reading", text: "Gemini sorts the message into requests, limits, vague words and gaps. Each point has to bring the words it rests on.", tone: "bg-lavender", face: <>{line("70%", "bg-night")}{line("44%", "bg-night/30")}{line("82%", "bg-night")}{line("30%", "bg-night/30")}{line("58%", "bg-night")}</> },
  { name: "The source check", text: "Plain code looks for every quote in the message. A point whose quote is not there is dropped, however likely it sounds.", tone: "bg-[#fffdf8]", face: [true, true, false, true].map((ok, i) => <span key={i} className="flex items-center gap-2">{ok ? <Check className="size-4 text-[#2c6432]" strokeWidth={3.5} /> : <X className="size-4 text-[#a3163e]" strokeWidth={3.5} />}{line(["70%", "54%", "76%", "48%"][i], ok ? "bg-night/40" : "bg-[#a3163e]/35")}</span>) },
  { name: "What stays open", text: "“Modern”, “soon” and everything nobody mentioned stay open. A gap is shown as a gap and never filled with a guess.", tone: "bg-[#f0bd63]", face: <span className="grid h-full grid-cols-2 gap-2">{[0, 1, 2, 3].map((i) => <span key={i} className="rounded-md border-2 border-dashed border-night/60" />)}</span> },
  { name: "The questions", text: "The points that change the work most become a short message in plain words. It never holds more than three questions.", tone: "bg-coral", face: ["72%", "60%", "80%"].map((w, i) => <span key={i} className="flex items-center gap-2 rounded-md bg-night/15 p-1.5 sm:p-2"><b className="display text-sm">?</b>{line(w, "bg-night/70")}</span>) },
  { name: "Your approval", text: "What the client answers waits for your yes. Only approved points enter the brief, each with its quote beside it.", tone: "bg-[#fffdf8]", face: <>{line("56%", "bg-night")}{lines("90%", "76%", "84%")}<span className="mt-auto flex w-fit items-center gap-1.5 rounded-md bg-[#2c6432] px-2 py-1 text-xs font-bold text-white"><Check className="size-3.5" strokeWidth={3} /> Approved</span></> },
];
const N = LAYERS.length;
const OPEN = 0.16, CLOSE = 0.88;

/** The second long scene: the document comes apart into the steps behind it, and closes again. */
export function Engine() {
  const ref = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const spread = useTransform(p, [0, OPEN, CLOSE, 1], [0.12, 1, 1, 0.12]);
  const turn = useTransform(p, [0, 1], [-12, 14]);
  useMotionValueEvent(p, "change", (v) => setActive(Math.min(N - 1, Math.max(0, Math.floor(((v - OPEN * 0.6) / (CLOSE - OPEN * 0.6)) * N)))));
  const jump = (i: number) => {
    const el = ref.current!;
    const at = OPEN * 0.6 + ((i + 0.5) / N) * (CLOSE - OPEN * 0.6);
    window.scrollTo({ top: el.offsetTop + at * (el.offsetHeight - window.innerHeight), behavior: "smooth" });
    setActive(i);
  };
  return (
    <section ref={ref} id="intelligence" data-tone="night" aria-labelledby="engine" className="pin night relative z-10 h-[380svh]">
      <div className="pin-stage sticky top-0 mx-auto grid h-svh min-h-[620px] max-w-[1420px] content-center items-center gap-x-10 overflow-hidden px-5 pt-14 pb-24 max-lg:grid-rows-[auto_minmax(0,1fr)_auto] sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:px-12">
        <div className="contents lg:block">
          <h2 id="engine" className="display text-[clamp(2.2rem,5vw,4.6rem)] leading-[0.92]!">Six steps between a guess and a brief</h2>
          <ol className="grid max-lg:order-3 lg:mt-9">
            {LAYERS.map((l, i) => (
              <li key={l.name} className={`engine-step border-line max-lg:col-start-1 max-lg:row-start-1 lg:border-t ${i === active ? "is-active" : ""}`}>
                <button type="button" aria-current={i === active ? "step" : undefined} onClick={() => jump(i)} className={`display flex min-h-11 w-full items-center gap-3 text-left text-xl tracking-[-0.02em]! transition-colors sm:text-2xl ${i === active ? "text-ink" : "text-muted hover:text-ink"}`}>
                  <span className={`size-3 shrink-0 rounded-[3px] transition-transform duration-300 ${l.tone} ${i === active ? "scale-125 rotate-45" : ""}`} aria-hidden /> {l.name}
                </button>
                <div className="engine-text"><p className="max-w-[52ch] pb-4 text-[17px] leading-relaxed text-ink/85">{l.text}</p></div>
              </li>
            ))}
          </ol>
        </div>
        <div aria-hidden className="engine-stage relative grid h-full min-h-0 place-items-center perspective-[1600px] max-lg:order-2">
          <motion.div style={{ rotateY: turn }} className="transform-3d">
            <div className="iso relative h-[clamp(130px,23svh,300px)] w-[clamp(170px,30svh,390px)]">
              {LAYERS.map((l, i) => <Layer key={l.name} i={i} spread={spread} active={i === active} tone={l.tone}>{l.face}</Layer>)}
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

function Layer({ i, spread, active, tone, children }: { i: number; spread: MotionValue<number>; active: boolean; tone: string; children: ReactNode }) {
  // The message is on top. The brief lies at the bottom, where everything ends up.
  const transform = useTransform(spread, (s) => `translateZ(calc(var(--gap) * ${(((N - 1) / 2 - i) * s).toFixed(3)}))`);
  return (
    <motion.div style={{ transform }} className="absolute inset-0">
      <div className={`layer ${tone} ${active ? "is-out" : ""}`}>
        <div className="flex h-full flex-col gap-2.5 p-4 text-night sm:gap-3.5 sm:p-6">{children}</div>
      </div>
    </motion.div>
  );
}
