"use client";
import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { Tilt } from "@/components/art/Tilt";
import { Quote } from "@/components/ui/Quote";

type Pick = "dark" | "warm";
const SAYS: Record<Pick, string> = {
  dark: "The dark one fits every word of the request. The client still says: that’s not what I meant.",
  warm: "The warm one is closer, and it was still a guess. Another client could have meant the dark one.",
};

/** One request, two honest readings. The visitor makes the same guess a freelancer would. */
export function Misread() {
  const [picked, setPicked] = useState<Pick | null>(null);
  return (
    <section id="how-it-works" data-tone="day" className="day relative z-10 px-5 pt-24 pb-28 sm:px-8 sm:pt-36 sm:pb-40 lg:px-12">
      <div className="mx-auto max-w-[1320px]">
        <div className="grid items-end gap-x-16 gap-y-6 lg:grid-cols-[1.25fr_1fr]">
          <h2 className="display text-[clamp(2.8rem,8.4vw,7.5rem)] leading-[0.9]!">Same sentence, two websites</h2>
          <div className="lg:pb-3">
            <p className="font-serif text-[clamp(1.4rem,2.3vw,2rem)] leading-snug"><span className="marked">I want a modern, premium website for my coffee shop.</span></p>
            <p className="mt-4 text-[17px] text-muted">A sample request. Which of these did the client mean? Press the one you would build.</p>
          </div>
        </div>

        <div className="mt-14 perspective-(--depth) sm:mt-20">
          <Tilt degrees={6} className="relative mx-auto grid max-w-[1120px] gap-6 transform-3d sm:grid-cols-2 sm:gap-0">
            {(["dark", "warm"] as const).map((kind) => (
              <button key={kind} type="button" aria-pressed={picked === kind} onClick={() => setPicked(kind)} className={`mock mock-${kind} ${picked ? (picked === kind ? "mock-picked" : "mock-left") : ""}`}>
                <CoffeeSite kind={kind} />
                <span className="mock-label">{kind === "dark" ? "Black, gold and dramatic" : "Cream, soft and welcoming"}</span>
              </button>
            ))}
          </Tilt>
        </div>

        <div aria-live="polite" className="mx-auto mt-10 max-w-[1120px]">
          {picked && (
            <div key={picked} className="unfold sheet-paper grid gap-x-12 gap-y-6 p-6 sm:p-9 lg:grid-cols-2">
              <div>
                <p className="text-lg leading-relaxed">{SAYS[picked]}</p>
                <p className="mt-5 text-sm text-muted">What this client had in mind</p>
                <p className="mt-1 text-xl"><Quote>Warm, like our shop. Premium means good photos and good paper, not gold.</Quote></p>
              </div>
              <div>
                <h3 className="display text-3xl">Neither was wrong. The request was ambiguous.</h3>
                <p className="mt-3 text-base leading-relaxed text-muted">Brief Ready stops at the words <Quote vague>modern</Quote> and <Quote vague>premium</Quote>, and gives you a question to send before anyone designs a page.</p>
                <button type="button" onClick={() => setPicked(null)} className="mt-4 inline-flex min-h-11 items-center gap-2 font-medium text-accent-ink hover:underline"><RotateCcw className="size-4" aria-hidden /> Guess again</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

const SITE = {
  dark: { page: "#0f0d0b", ink: "#e2c47a", soft: "#8c7440", cup: "#d4af5a", shade: "#7d6123", name: "NOIR", head: "Coffee, perfected", font: "Georgia, serif" },
  warm: { page: "#f7ead6", ink: "#5b3a24", soft: "#b18a68", cup: "#fffaf0", shade: "#d9906a", name: "Morning Cup", head: "Come in, sit down", font: "var(--font-schibsted)" },
};
/** A drawn sample page, not a real site. */
function CoffeeSite({ kind }: { kind: Pick }) {
  const c = SITE[kind];
  return (
    <svg viewBox="0 0 560 400" role="img" aria-label={kind === "dark" ? "Sample page: a black and gold coffee website" : "Sample page: a cream coloured, homely coffee website"} className="block h-auto w-full">
      <rect width="560" height="400" fill={c.page} />
      <g fontFamily={c.font} fill={c.ink}>
        <text x="32" y="46" fontSize="17" fontWeight="700" letterSpacing={kind === "dark" ? 5 : 0}>{c.name}</text>
        <g fontSize="12" fill={c.soft}><text x="392" y="45">Menu</text><text x="440" y="45">Visit</text><text x="486" y="45">Story</text></g>
        <text x="32" y="182" fontSize="42" fontWeight={kind === "dark" ? 400 : 700}>{c.head.split(", ")[0]},</text>
        <text x="32" y="228" fontSize="42" fontWeight={kind === "dark" ? 400 : 700}>{c.head.split(", ")[1]}</text>
      </g>
      <rect x="32" y="258" width="128" height="40" rx={kind === "dark" ? 0 : 20} fill={kind === "dark" ? "none" : c.shade} stroke={c.cup} strokeWidth={kind === "dark" ? 1.5 : 0} />
      <text x="96" y="283" textAnchor="middle" fontSize="14" fontWeight="600" fontFamily={c.font} fill={kind === "dark" ? c.cup : "#2b1a10"}>See the menu</text>
      <circle cx="424" cy="212" r="104" fill={kind === "dark" ? "#1d1812" : "#f1d3b0"} />
      <ellipse cx="424" cy="282" rx="84" ry="15" fill={c.shade} opacity=".55" />
      <path d="M362 178h124c0 60-22 96-62 96s-62-36-62-96Z" fill={c.cup} />
      <path d="M484 192c34-5 36 48-14 50" fill="none" stroke={c.cup} strokeWidth="11" />
      <ellipse cx="424" cy="178" rx="62" ry="15" fill={c.shade} />
      <ellipse cx="424" cy="179" rx="51" ry="10.500" fill="#3b2113" />
      <path d="M404 146c-10-14 10-20 0-36M430 146c-10-14 10-20 0-36" fill="none" stroke={c.soft} strokeWidth="4" strokeLinecap="round" />
      <g fill={c.soft} opacity=".5">{[32, 212, 392].map((x) => <rect key={x} x={x} y="346" width="136" height="54" rx={kind === "dark" ? 0 : 10} />)}</g>
    </svg>
  );
}
