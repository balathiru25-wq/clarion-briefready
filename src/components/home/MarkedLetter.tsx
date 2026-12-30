import { Fragment } from "react";

type Mark = { words: string; line: string; state: "confirmed" | "unclear" };
const PARTS: (string | Mark)[] = [
  "Hi! I need ",
  { words: "a modern website", line: "What should modern look like?", state: "unclear" },
  " for my bakery. It should ",
  { words: "show our menu", line: "A menu page", state: "confirmed" },
  " and people should be able to ",
  { words: "order cakes for pickup", line: "Cake orders for pickup", state: "confirmed" },
  ". Can you do it ",
  { words: "before Pongal?", line: "Is Pongal a fixed date?", state: "unclear" },
];
const marks = PARTS.filter((p) => typeof p !== "string");
const look = { confirmed: "marked", unclear: "wavy" };

/** What the product does, shown on an example: each marked piece of the letter has its line in the brief. */
export function MarkedLetter() {
  return (
    <figure className="w-full max-w-[440px]">
      <figcaption className="mb-3 text-sm text-muted">An example: the client&apos;s message, and what you get from it</figcaption>
      <blockquote className="border-l-2 border-line pl-5 font-serif text-[19px] leading-[1.75] sm:text-[21px]">
        {PARTS.map((p, i) => (typeof p === "string" ? <Fragment key={i}>{p}</Fragment> : <span key={i} className={look[p.state]}>{p.words}<sup className="ml-0.5 font-sans text-[11px] font-semibold">{marks.indexOf(p) + 1}</sup></span>))}
      </blockquote>
      <ol className="mt-6 divide-y divide-line border-y border-line">
        {marks.map((m, i) => (
          <li key={m.words} className="flex items-baseline gap-3 py-2.5 text-[15px]">
            <span className={`w-5 shrink-0 text-center font-serif text-sm font-semibold ${look[m.state]}`}>{i + 1}</span>
            <span className="min-w-0 flex-1 font-medium">{m.line}</span>
            <span className={`text-[13px] font-medium ${m.state === "confirmed" ? "text-good" : "text-warn"}`}>{m.state === "confirmed" ? "Confirmed" : "Ask"}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}
