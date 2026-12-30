"use client";
import { useMemo, useState } from "react";
import { MessageCircleQuestion, ShieldX } from "lucide-react";
import { Status } from "@/components/ui/Status";
import type { Lab as LabData, LabPoint, LabState } from "@/lib/demo/landing";

const GROUPS: { state: LabState; title: string }[] = [
  { state: "confirmed", title: "Confirmed" },
  { state: "unclear", title: "Said, but unclear" },
  { state: "excluded", title: "Not wanted" },
  { state: "missing", title: "Never mentioned" },
];

/** Cuts the message at the quotes, so each one can be pressed where it stands. */
function parts(text: string, points: LabPoint[]) {
  const cuts = points.filter((p) => p.quote).map((p) => ({ p, at: text.indexOf(p.quote) })).filter((c) => c.at >= 0).sort((a, b) => a.at - b.at);
  const out: { text: string; point?: LabPoint }[] = [];
  let end = 0;
  for (const { p, at } of cuts) {
    if (at < end) continue;
    if (at > end) out.push({ text: text.slice(end, at) });
    out.push({ text: p.quote, point: p });
    end = at + p.quote.length;
  }
  if (end < text.length) out.push({ text: text.slice(end) });
  return out;
}

export function Lab({ data }: { data: LabData }) {
  const first = data.points.find((p) => p.state === "unclear") ?? data.points[0];
  const [topic, setTopic] = useState(first.topic);
  const now = data.points.find((p) => p.topic === topic)!;
  const message = useMemo(() => parts(data.request, data.points), [data]);
  return (
    <section id="laboratory" data-tone="day" aria-labelledby="lab" className="day relative z-10 px-5 py-24 sm:px-8 sm:py-36 lg:px-12">
      <div className="mx-auto max-w-[1320px]">
        <h2 id="lab" className="display max-w-[13ch] text-[clamp(2.6rem,7vw,6.2rem)] leading-[0.92]!">Take a request apart yourself</h2>
        <p className="mt-6 max-w-[58ch] text-[17px] leading-relaxed text-muted">Press any marked words, or any point. This is a sample with prepared answers, sorted by the same rules the app uses. No AI runs on this page.</p>

        <blockquote aria-label="Sample client request" className="mt-12 font-serif text-[clamp(1.7rem,4.3vw,3.7rem)] leading-[1.32] tracking-[-0.015em]">
          {message.map((m, i) =>
            m.point ? (
              // A span, because a button cannot break across lines the way a sentence does.
              <span key={i} role="button" tabIndex={0} aria-pressed={m.point.topic === topic} onClick={() => setTopic(m.point!.topic)} onKeyDown={(e) => { if (e.key !== "Enter" && e.key !== " ") return; e.preventDefault(); setTopic(m.point!.topic); }} className={`lab-word ${m.point.topic === topic ? "is-on" : ""} ${m.point.state === "unclear" ? "wavy" : ""}`}>{m.text}</span>
            ) : (
              <span key={i}>{m.text}</span>
            ),
          )}
        </blockquote>

        <div className="mt-14 grid items-start gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
            {GROUPS.map((g) => (
              <div key={g.state}>
                <h3><Status is={g.state}>{g.title}</Status></h3>
                <ul className="mt-1.5">
                  {data.points.filter((p) => p.state === g.state).map((p) => (
                    <li key={p.topic}>
                      <button type="button" aria-pressed={p.topic === topic} onClick={() => setTopic(p.topic)} className={`min-h-11 w-full border-t py-2.5 text-left text-lg leading-snug font-medium transition-[padding,color,border-color] duration-(--quick) ${p.topic === topic ? "border-ink pl-3 text-ink" : "border-line text-muted hover:pl-1.5 hover:text-ink"}`}>{p.text}</button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="sheet-paper p-6 sm:p-9 lg:sticky lg:top-10" aria-live="polite">
            <div key={now.topic} className="enter">
              <Status is={now.state} />
              <p className="display mt-3 text-[clamp(1.6rem,3vw,2.4rem)] tracking-[-0.025em]!">{now.text}</p>
              <p className="mt-4 text-[17px] leading-relaxed">{now.quote ? <>Source: <q className="marked font-serif">{now.quote}</q></> : "Source: none. The client never wrote about this, so it is shown as missing."}</p>
              <p className="mt-2 text-[17px] leading-relaxed text-muted">{now.why}</p>
              {now.question && (
                <p className="mt-6 flex gap-3 border-t border-line pt-5 text-[17px] leading-snug font-medium"><MessageCircleQuestion className="size-6 shrink-0 text-accent-ink" aria-hidden /><span><span className="block text-sm font-normal text-muted">The question to send</span>{now.question}</span></p>
              )}
            </div>
          </div>
        </div>

        {data.refused && (
          <div className="mt-16 flex max-w-[900px] gap-4 border-t-2 border-ink pt-6 sm:gap-6">
            <ShieldX className="size-9 shrink-0 text-bad sm:size-12" strokeWidth={1.6} aria-hidden />
            <div>
              <h3 className="display text-2xl sm:text-3xl">One point did not get in</h3>
              <p className="mt-2 text-[17px] leading-relaxed">We planted a false claim in the prepared answers: <span className="line-through decoration-bad decoration-2">{data.refused.text}</span>. Its quote, “{data.refused.quote}”, is not in the message. The source check dropped it, as it would drop the same mistake from the AI.</p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
