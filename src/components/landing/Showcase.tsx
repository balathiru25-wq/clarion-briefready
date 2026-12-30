"use client";
import { useRef, useState, type KeyboardEvent } from "react";
import Image from "next/image";
import { Tilt } from "@/components/art/Tilt";

// Pictures of the app itself, taken by e2e/shots.mjs with sample data.
const VIEWS = [
  { id: "analyse", name: "Read the request", text: "See what is confirmed, unclear, missing and ruled out, with the one step to take next.", alt: "The project overview: counts of confirmed, unclear and missing points, and the next step" },
  { id: "source", name: "Check the source", text: "Press a point and the client’s own words light up in their message.", alt: "The request page: the client’s message on one side, the points found in it on the other, with one quote highlighted" },
  { id: "clarify", name: "Ask what matters", text: "Send a short message with the few questions that change the work, on the channel you use.", alt: "The questions page: open questions and a message ready to copy" },
  { id: "correct", name: "Let them correct it", text: "The client presses a wrong guess on an early version and says what it should be.", alt: "The review page: an early version of a bakery website with a wrong guess selected" },
  { id: "approve", name: "Approve each change", text: "A reply becomes a proposal. It enters the project only when you say yes.", alt: "The approval list: points from a client’s reply, each with approve and reject" },
  { id: "brief", name: "Edit and hand over", text: "Edit every line, copy it, download it, or print it as a PDF.", alt: "The finished brief with buttons to copy, download and print" },
];

export function Showcase() {
  const [at, setAt] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const keys = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = (at + step + VIEWS.length) % VIEWS.length;
    setAt(next);
    tabs.current[next]?.focus();
  };
  const now = VIEWS[at];
  return (
    <section data-tone="day" aria-labelledby="showcase" className="day relative z-10 overflow-hidden py-24 sm:py-36">
      <div className="mx-auto max-w-[1500px] px-5 sm:px-8 lg:px-12">
        <h2 id="showcase" className="display max-w-[14ch] text-[clamp(2.6rem,7vw,6.2rem)] leading-[0.92]!">The desk where it happens</h2>
        <div className="mt-12 grid items-center gap-x-14 gap-y-8 lg:grid-cols-[320px_minmax(0,1fr)]">
          <div role="tablist" aria-label="Screens of the app" aria-orientation="vertical" onKeyDown={keys} className="max-lg:order-2">
            {VIEWS.map((v, i) => (
              <button key={v.id} ref={(el) => void (tabs.current[i] = el)} type="button" role="tab" id={`tab-${v.id}`} aria-selected={i === at} aria-controls="showcase-panel" tabIndex={i === at ? 0 : -1} onClick={() => setAt(i)} className={`block min-h-12 w-full border-t py-3 text-left transition-colors ${i === at ? "border-ink" : "border-line text-muted hover:text-ink"}`}>
                <span className="display block text-xl tracking-[-0.02em]!">{v.name}</span>
                {i === at && <span className="enter mt-1.5 block text-base leading-relaxed text-muted">{v.text}</span>}
              </button>
            ))}
          </div>
          <div id="showcase-panel" role="tabpanel" aria-labelledby={`tab-${now.id}`} className="perspective-(--depth) lg:-mr-[14vw]">
            <Tilt degrees={5} className="transform-3d">
              <div key={now.id} className="screen">
                <Image src={`/shots/${now.id}.webp`} alt={now.alt} width={1440} height={900} sizes="(max-width: 1023px) 95vw, 1000px" className="block h-auto w-full" />
              </div>
            </Tilt>
            <p className="mt-6 text-sm text-muted">Real screens of the app, with sample data.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
