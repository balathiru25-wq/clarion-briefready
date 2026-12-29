"use client";
import { useState } from "react";
import type { Answers } from "@/lib/share/reply";
import { isChange, NOT_THIS } from "@/lib/share/reply";
import type { Flaw } from "@/lib/state/project";

type Shown = Pick<Flaw, "id" | "label" | "part" | "bad" | "quote" | "screen">;
interface Props { flaws: Shown[]; answers?: Answers; activeId?: string | null; onPick?: (id: string) => void }

const FIRST = "Main screen";
const field = "min-h-11 w-full rounded-md border border-[#c3c8c4] bg-white px-3 text-base text-[#1d211f]";
const button = "min-h-11 rounded-md bg-[#2b3a55] px-4 text-[15px] font-medium text-white";

/** A small working part, so the client can try the idea instead of reading about it. Its content is only an example. */
function Demo({ part, name }: { part: Flaw["part"]; name: string }) {
  const [done, setDone] = useState(false);
  const [ticked, setTicked] = useState<number[]>([]);
  const result = <p role="status" className="min-h-5 text-sm text-[#5c655f]">{done ? "Done. In this sketch nothing is saved." : ""}</p>;
  if (part === "list" || part === "prices") {
    return (
      <ul className="divide-y divide-[#e2e5e1] rounded-md border border-[#c3c8c4] bg-white">
        {[1, 2, 3].map((n) => (
          <li key={n}>
            <label className="flex min-h-11 items-center gap-3 px-3 text-[15px]">
              <input type="checkbox" className="size-5" checked={ticked.includes(n)} onChange={() => setTicked((t) => (t.includes(n) ? t.filter((x) => x !== n) : [...t, n]))} /> Example {n}
            </label>
          </li>
        ))}
      </ul>
    );
  }
  if (part === "access" || part === "form" || part === "contact" || part === "hours") {
    return (
      <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); setDone(true); }}>
        <input aria-label={`Try it: ${name}`} placeholder="Type anything to try it" autoComplete="off" className={field} />
        <button type="submit" className={button}>{part === "access" ? "Continue" : "Save"}</button>
        {result}
      </form>
    );
  }
  if (part === "action" || part === "payment" || part === "notice") {
    return <div className="space-y-2"><button type="button" className={button} onClick={() => setDone(true)}>{part === "notice" ? "See the message" : "Try it"}</button>{result}</div>;
  }
  return null;
}

/** Software people work in, as a plain sketch with its screens. It shows what happens, not how it will look. */
export function MockApp({ flaws, answers = {}, activeId, onPick }: Props) {
  const screenOf = (f: Shown) => f.screen?.trim() || FIRST;
  const screens = [...new Set(flaws.map(screenOf))];
  const [open, setOpen] = useState({ screen: screens[0], followed: activeId });
  // Picking a point in the freelancer's list opens the screen it is on.
  if (activeId !== open.followed) {
    const at = flaws.find((f) => f.id === activeId);
    setOpen({ screen: at ? screenOf(at) : open.screen, followed: activeId });
  }
  const now = Math.max(0, screens.indexOf(open.screen));
  const show = (i: number) => setOpen({ screen: screens[i], followed: activeId });
  return (
    <div className="bg-[#f1f3f0] text-[#1d211f]">
      {screens.length > 1 && (
        <div role="group" aria-label="Screens" className="flex gap-1 overflow-x-auto border-b border-[#d5d9d4] bg-white px-2 pt-2">
          {screens.map((s, i) => (
            <button key={s} type="button" aria-pressed={i === now} onClick={() => show(i)} className={`min-h-11 shrink-0 border-b-3 px-3 text-[15px] font-medium ${i === now ? "border-[#315efb]" : "border-transparent text-[#5c655f]"}`}>{s}</button>
          ))}
        </div>
      )}
      <div className="space-y-4 p-4">
        {screens.length === 1 && screens[0] !== FIRST && <h3 className="text-lg font-semibold">{screens[0]}</h3>}
        {flaws.filter((f) => screenOf(f) === screens[now]).map((f) => {
          const answer = answers[f.id];
          const changed = isChange(answer, f.bad);
          return (
            <div key={f.id} className={`space-y-3 rounded-lg border bg-[#fafbf9] p-4 ${activeId === f.id ? "border-[#315efb]" : "border-[#d5d9d4]"}`}>
              <div>
                <p className="text-sm text-[#5c655f]">{f.label}{!f.quote && " (our assumption, your message does not say)"}</p>
                <p className={`text-lg leading-snug font-semibold [overflow-wrap:anywhere] ${changed || answer === NOT_THIS ? "line-through opacity-60" : ""}`}>{f.bad}</p>
                {changed && <p className="text-lg leading-snug font-semibold [overflow-wrap:anywhere]">{answer}</p>}
              </div>
              {!changed && answer !== NOT_THIS && <Demo part={f.part} name={f.label} />}
              {onPick && (
                <button type="button" aria-label={`${f.label}. Is this right?`} onClick={() => onPick(f.id)} className="min-h-11 w-full rounded-md border border-[#315efb] bg-white px-4 text-[15px] font-medium text-[#1f45c9]">
                  {answer === undefined ? "Is this right?" : answer === null ? "Not sure yet. Change" : answer === NOT_THIS ? "Not that. Change" : answer === f.bad ? "This is fine. Change" : "Changed. Change again"}
                </button>
              )}
            </div>
          );
        })}
        {now < screens.length - 1 && <button type="button" className="min-h-11 px-1 text-[15px] font-medium text-[#1f45c9] underline" onClick={() => show(now + 1)}>Next: {screens[now + 1]}</button>}
      </div>
    </div>
  );
}
