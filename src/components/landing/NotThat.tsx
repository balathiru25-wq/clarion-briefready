"use client";
import { useEffect, useRef, useState } from "react";
import { Check, RotateCcw } from "lucide-react";
import { Tilt } from "@/components/art/Tilt";
import { BadVersion } from "@/components/preview/MockPage";
import { Status } from "@/components/ui/Status";
import type { NotThatStory } from "@/lib/demo/landing";

type Step = "look" | "correct" | "waiting" | "done";
const TITLES: Record<Step, string> = {
  look: "You are the client now",
  correct: "What should it be instead?",
  waiting: "Now you are the freelancer",
  done: "The page changed, and so did the brief",
};

/** The real review screen of the app, with one wrong guess to correct. Each step shows what the app's own rules made of the answer. */
export function NotThat({ story }: { story: NotThatStory }) {
  const [step, setStep] = useState<Step>("look");
  const [option, setOption] = useState(story.flaw.options[0]);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const outcome = story.outcomes.find((o) => o.option === option)!;
  const view = step === "done" ? outcome.after : story.before;
  const go = (next: Step) => {
    moved.current = true;
    setStep(next);
  };
  useEffect(() => {
    if (moved.current) heading.current?.focus({ preventScroll: true });
  }, [step]);
  const row = "min-h-13 w-full border-t border-night/25 py-3 text-left text-lg font-semibold transition-[padding] duration-(--quick) hover:pl-3";

  return (
    <div className="mt-12 grid items-start gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <div className="order-2 perspective-(--depth) lg:order-1">
            <Tilt degrees={4} className="day overflow-hidden rounded-xl p-2 shadow-[0_50px_80px_-40px_rgb(21_22_26/0.7)] sm:p-3">
              <BadVersion surface={story.surface} layout={view.layout} flaws={step === "done" ? [] : view.flaws.filter((f) => f.id === story.flaw.id)} answers={step === "waiting" ? { [story.flaw.id]: option } : {}} activeId={step === "correct" ? story.flaw.id : null} onPick={step === "look" || step === "correct" ? () => go("correct") : undefined} />
            </Tilt>
          </div>
          <div className="order-1 lg:sticky lg:top-12 lg:order-2" aria-live="polite">
            <div key={step} className="enter">
              <h3 ref={heading} tabIndex={-1} className="display text-3xl outline-none sm:text-[2.6rem]">{TITLES[step]}</h3>
              {step === "look" && (
                <>
                  <p className="mt-4 text-[17px] leading-relaxed">You asked for a bakery website where people can order custom cakes. This version has a card checkout. You never mentioned one.</p>
                  <button type="button" onClick={() => go("correct")} className="cta mt-6 bg-night text-paper">That’s not what I meant</button>
                </>
              )}
              {step === "correct" && (
                <div className="mt-5 border-b border-night/25">
                  {story.outcomes.map((o) => <button key={o.option} type="button" onClick={() => { setOption(o.option); go("waiting"); }} className={row}>{o.option}</button>)}
                  <button type="button" onClick={() => go("look")} className={`${row} font-normal!`}>Go back</button>
                </div>
              )}
              {step === "waiting" && (
                <>
                  <p className="mt-4 text-[17px] leading-relaxed">Your client answered. The checkout is still there, because an answer changes nothing until you approve it.</p>
                  <div className="day sheet-paper mt-6 p-5">
                    <Status is="unapproved">Waiting for your approval</Status>
                    {outcome.waiting.map((w) => <p key={w} className="mt-1.5 text-xl font-semibold">{w}</p>)}
                    <button type="button" onClick={() => go("done")} className="cta cta-coral mt-5"><Check className="mr-2 size-5" aria-hidden /> Approve</button>
                  </div>
                </>
              )}
              {step === "done" && (
                <>
                  <p className="mt-4 text-[17px] leading-relaxed">Look at the form again. The sketch follows the approved answer, and the brief now holds this line:</p>
                  <div className="day sheet-paper mt-6 p-5"><Status is={outcome.settled.excluded ? "excluded" : "confirmed"}>{outcome.settled.excluded ? "Not included" : "Confirmed"}</Status><p className="mt-1.5 text-xl font-semibold">{outcome.settled.text}</p></div>
                  <button type="button" onClick={() => go("look")} className="mt-5 inline-flex min-h-11 items-center gap-2 font-semibold underline-offset-4 hover:underline"><RotateCcw className="size-4" aria-hidden /> Start over</button>
                </>
              )}
              <p className="mt-6 text-sm">Sample with prepared answers. Nothing is sent or saved.</p>
            </div>
          </div>
        </div>
  );
}
