"use client";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Check, Circle, Undo2 } from "lucide-react";
import { Badge } from "@/components/preview/Composed";
import { BadVersion, MockPage } from "@/components/preview/MockPage";
import { Button, IconButton } from "@/components/ui/Button";
import { copyText } from "@/lib/export/text";
import { unpackPreview, type SharedFlaw, type SharedPreview } from "@/lib/share/link";
import { buildReply, isChange, MAX_ANSWER, NOT_THIS, type Answers, type AskedItem } from "@/lib/share/reply";

const SAVED = "briefready.review";

const useCode = () =>
  useSyncExternalStore(
    (l) => {
      window.addEventListener("hashchange", l);
      return () => window.removeEventListener("hashchange", l);
    },
    () => window.location.hash.slice(1),
    () => null,
  );

/** Answers stay on this device, so a refresh does not lose them. */
function savedAnswers(code: string): Answers {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED) ?? "null") as { code: string; answers: Answers } | null;
    return saved?.code === code ? saved.answers : {};
  } catch {
    return {};
  }
}

const Centered = ({ children }: { children: ReactNode }) => <main className="mx-auto grid min-h-dvh max-w-lg content-center gap-5 px-5 py-10">{children}</main>;
/** Moves focus to the new screen's heading, so screen readers announce it. */
const Heading = ({ children }: { children: ReactNode }) => (
  <h1 tabIndex={-1} ref={(el) => el?.focus()} className="display text-[clamp(2rem,6vw,3.2rem)] outline-none">
    {children}
  </h1>
);

export function ClientReview() {
  const code = useCode();
  const [opened, setOpened] = useState<{ code: string; preview: SharedPreview | null } | null>(null);
  useEffect(() => {
    if (code === null) return;
    let current = true;
    void unpackPreview(code).then((preview) => current && setOpened({ code, preview }));
    return () => {
      current = false;
    };
  }, [code]);

  if (!opened || opened.code !== code) return <Centered><p role="status" className="text-muted">Opening</p></Centered>;
  if (!opened.preview) {
    return (
      <Centered>
        <Heading>This link is incomplete</Heading>
        <p className="leading-relaxed text-muted">Part of it was probably lost when it was sent. Ask your freelancer to send it again.</p>
      </Centered>
    );
  }
  return <Review key={code} code={opened.code} preview={opened.preview} />;
}

/** The first point nobody has answered, in the order the preview shows them. */
function firstOpen({ flaws, layout }: SharedPreview, answers: Answers): string | null {
  const shown = layout?.screens.flatMap((x) => x.sections.flatMap((s) => s.flaws)) ?? [];
  const ids = [...shown.filter((id) => flaws.some((f) => f.id === id)), ...flaws.map((f) => f.id)];
  return ids.find((id) => answers[id] === undefined) ?? null;
}

function Review({ code, preview }: { code: string; preview: SharedPreview }) {
  const [step, setStep] = useState<"welcome" | "ask" | "tap" | "compare" | "send">("welcome");
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<Answers>(() => savedAnswers(code));
  const [picked, setPicked] = useState<string | null>(null);
  const [spot, setSpot] = useState<string | null>(null); // the guess to look at next
  const [past, setPast] = useState<{ answers: Answers; order: string[] }[]>([]);
  const [order, setOrder] = useState<string[]>([]);
  const [before, setBefore] = useState(false);
  const [news, setNews] = useState("");
  const { flaws, questions, surface, layout } = preview;
  const done = flaws.filter((f) => answers[f.id] !== undefined).length;
  const flaw = flaws.find((f) => f.id === picked);
  const canCompare = !layout && surface === "page" && flaws.some((f) => f.part !== "card" && isChange(answers[f.id], f.bad));

  const move = (to: typeof step) => {
    setStep(to);
    window.scrollTo(0, 0);
  };
  const ask = (n: number) => {
    setAt(n);
    move(n < questions.length ? "ask" : flaws.length ? "tap" : "send");
  };
  const keep = (next: Answers) => {
    setAnswers(next);
    try {
      localStorage.setItem(SAVED, JSON.stringify({ code, answers: next }));
    } catch {
      // Storage is blocked. The answers still work until the page closes.
    }
  };
  const answer = (id: string, value: string | null | undefined) => keep({ ...answers, [id]: value });
  /** One visit to a guess is one step to undo, also when the client first turns it down and then says what they want. */
  const decide = (f: SharedFlaw, value: string | null | undefined, first: boolean) => {
    if (first) setPast([...past, { answers, order }]);
    setOrder([...order.filter((id) => id !== f.id), f.id]);
    setBefore(false);
    answer(f.id, value);
    setNews(value === undefined ? `${f.label}: answer removed` : value === null ? `${f.label}: not sure yet` : value === f.bad ? `${f.label}: right` : `${f.label}: changed`);
  };
  const undo = () => {
    // Only guesses go back. A note typed since then stays.
    keep({ ...past.at(-1)?.answers, also: answers.also });
    setOrder(past.at(-1)?.order ?? []);
    setPast(past.slice(0, -1));
    setBefore(false);
    setNews("Undone");
  };
  const open = flaws.filter((f) => answers[f.id] === undefined);
  // The first open point is marked from the start, so it is clear where to begin.
  const pointer = picked ?? spot ?? firstOpen(preview, answers);
  const next = open[(open.findIndex((f) => f.id === pointer) + 1) % open.length];
  const altered = flaws.some((f) => isChange(answers[f.id], f.bad) || answers[f.id] === NOT_THIS);

  if (step === "welcome") {
    return (
      <Centered>
        <Heading>{flaws.length ? "An early version of your project, made from your message" : questions.length === 1 ? "One quick question about your project" : `${questions.length} quick questions about your project`}</Heading>
        <p className="leading-relaxed text-muted">{questions.length > 0 && flaws.length > 0 && `First ${questions.length === 1 ? "one quick question" : `${questions.length} quick questions`}. `}{flaws.length > 0 ? (layout ? "Try it like the real thing. Where your message left something open, we made an assumption and marked it with a blue question mark. Tap one to confirm or correct it. " : "Where your message left something open, we made an assumption. Tap anything to confirm or correct it. ") : "Tap an answer, write your own, or skip what you don't know yet. "}Nothing is sent automatically.</p>
        <Button variant="primary" className="min-h-12 w-full text-base sm:min-h-12 sm:w-fit sm:px-6" onClick={() => ask(0)}>{questions.length ? "Start" : "Show me"}</Button>
      </Centered>
    );
  }
  if (step === "ask") {
    const q = questions[at];
    return <Ask key={q.id} item={q} number={at + 1} of={questions.length} current={answers[q.id]} onAnswer={(v) => { answer(q.id, v); ask(at + 1); }} onSkip={() => ask(at + 1)} onBack={() => (at ? ask(at - 1) : move("welcome"))} />;
  }
  if (step === "compare") return <Compare flaws={flaws.filter((f) => f.part !== "card")} answers={answers} onBack={() => move("tap")} onNext={() => move("send")} />;
  if (step === "send") {
    const back = () => (flaws.length ? move("tap") : ask(0));
    const any = Boolean(answers.also) || [...questions, ...flaws].some((x) => answers[x.id] !== undefined);
    const asked = [...questions, ...flaws];
    return any ? <Send answered={asked.filter((x) => answers[x.id] !== undefined).length} total={asked.length} text={buildReply(flaws, answers, { questions, ref: preview.ref, also: answers.also ?? "" })} note={answers.also ?? ""} onNote={(v) => answer("also", v || undefined)} onBack={back} /> : <Centered><Heading>Nothing answered yet</Heading><p className="leading-relaxed text-muted">That is fine, and it is not taken as a yes. You can go back and answer one, or just write what you think.</p><Note value="" onNote={(v) => answer("also", v || undefined)} /><Button className="w-fit" onClick={back}>Go back</Button></Centered>;
  }

  return (
    <main className={`mx-auto ${layout ? "max-w-7xl" : "max-w-3xl"} px-4 pt-6 pb-32`}>
      <Heading>{layout || surface === "app" ? "Try it, then correct what isn't right" : "Tap anything that isn't right"}</Heading>
      <div className="mt-2 mb-5 flex min-h-11 flex-wrap items-center justify-between gap-x-6 gap-y-2">
        {layout ? <p className="flex items-start gap-2 leading-relaxed"><Badge>?</Badge><span>Tap a blue question mark to confirm or correct an assumption. Anything you skip stays open.</span></p> : <p className="leading-relaxed">Tap a point to confirm or correct it. Anything you skip stays open.</p>}
        {layout && altered && (
          <div role="group" aria-label="Compare" className="flex gap-1 rounded-lg bg-panel p-1">
            {[true, false].map((b) => <button key={String(b)} type="button" aria-pressed={before === b} onClick={() => setBefore(b)} className={`min-h-9 rounded-md px-4 text-sm font-medium transition-colors ${before === b ? "bg-raised text-ink shadow-sm" : "text-muted hover:text-ink"}`}>{b ? "Before" : "After"}</button>)}
          </div>
        )}
      </div>
      <BadVersion surface={surface} layout={layout} flaws={flaws} answers={before ? {} : answers} order={order} activeId={pointer} onPick={before ? undefined : setPicked} />
      <div className="fixed inset-x-0 bottom-0 z-10 bg-raised shadow-[0_-1px_0_var(--line)]">
        <div aria-hidden="true" className="h-1 bg-panel"><div className="h-1 bg-accent transition-[width] duration-300" style={{ width: `${flaws.length ? (done / flaws.length) * 100 : 0}%` }} /></div>
        <div className={`mx-auto flex ${layout ? "max-w-7xl" : "max-w-3xl"} items-center gap-2 px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]`}>
          {done === 0 ? <p className="mr-auto flex items-center gap-2 text-[15px] leading-tight">{layout ? <><Badge>?</Badge>Tap a blue mark to correct it</> : "Tap a point to correct it"}</p> : <p className="mr-auto text-[15px]">{done} of {flaws.length} <span className="max-[380px]:hidden">answered</span></p>}
          <p role="status" className="sr-only">{news}</p>
          {past.length > 0 && <IconButton label="Undo" onClick={undo}><Undo2 className="size-5" aria-hidden /></IconButton>}
          {next && <Button className="sm:min-h-11" aria-label="Next question" onClick={() => { setBefore(false); setSpot(next.id); }}><span>Next<span className="max-sm:hidden"> question</span></span></Button>}
          <Button variant="primary" className="px-5 sm:min-h-11" onClick={() => move(canCompare ? "compare" : "send")}>Review answers</Button>
        </div>
      </div>
      {flaw && <Sheet key={flaw.id} flaw={flaw} current={answers[flaw.id]} onAnswer={(v, first) => decide(flaw, v, first)} onClose={() => { setSpot(flaw.id); setPicked(null); }} />}
    </main>
  );
}

/** One question on the screen at a time. */
function Ask({ item, number, of, current, onAnswer, onSkip, onBack }: { item: AskedItem; number: number; of: number; current: string | null | undefined; onAnswer: (value: string | null) => void; onSkip: () => void; onBack: () => void }) {
  const [own, setOwn] = useState(current && !item.options.includes(current) ? current : "");
  const [other, setOther] = useState(Boolean(own) || item.options.length === 0);
  const row = "block min-h-13 w-full border-b border-line px-4 py-3 text-left text-base font-medium transition-colors last:border-0 hover:bg-accent-tint";
  return (
    <Centered>
      {of > 1 && <p className="text-[15px] text-muted">Question {number} of {of}</p>}
      <Heading>{item.question}</Heading>
      <div className="overflow-hidden sheet-paper">
        {item.options.map((o) => <button key={o} type="button" aria-pressed={current === o} onClick={() => onAnswer(o)} className={`${row} ${current === o ? "bg-accent-tint" : ""}`}>{o}</button>)}
        {item.options.length > 0 && <button type="button" aria-expanded={other} onClick={() => setOther(true)} className={row}>Other</button>}
        <button type="button" aria-pressed={current === null} onClick={() => onAnswer(null)} className={`${row} text-muted ${current === null ? "bg-accent-tint" : ""}`}>Not sure</button>
      </div>
      {other && (
        <form onSubmit={(e) => { e.preventDefault(); if (own.trim()) onAnswer(own.trim()); }}>
          <label htmlFor="own-words" className="mb-1.5 block text-sm font-medium">A few words are enough</label>
          <div className="flex gap-2">
            <input id="own-words" value={own} maxLength={MAX_ANSWER} autoComplete="off" onChange={(e) => setOwn(e.target.value)} className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-raised px-3 text-base" />
            <Button type="submit" variant="primary" className="sm:min-h-11" disabled={!own.trim()}>Next</Button>
          </div>
        </form>
      )}
      <div className="flex justify-between gap-3">
        <Button variant="ghost" onClick={onBack}>Back</Button>
        <Button variant="ghost" onClick={onSkip}>{current === undefined ? "Skip" : "Keep and go on"}</Button>
      </div>
    </Centered>
  );
}

/** Why this kind of decision cannot be read from a message with certainty. Our own words, never the freelancer's notes. */
const UNSURE: Record<SharedFlaw["part"], string> = {
  look: "Words for a style mean something different to everyone.", fonts: "Lettering changes the whole mood, and it is hard to describe in words.", logo: "We do not know yet what your logo looks like or whether there is one.",
  navigation: "There are several ways to arrange the pages.", action: "This is the step most visitors will take, so it has to be the right one.", payment: "How money changes hands decides how much has to be built.",
  list: "The same things can be shown in very different ways.", prices: "Showing or hiding prices changes who gets in touch.", photos: "The pictures decide how the page feels, and somebody has to provide them.",
  copy: "Somebody has to write the words, and they can speak in many ways.", hours: "Visitors rely on this, so it must be exactly right.", contact: "What happens after somebody writes to you is yours to decide.",
  access: "Who gets in, and how, changes how the work is done.", form: "What people have to fill in changes how the work is done.", notice: "Who is told, and when, changes how the work is done.", card: "This changes the work, but no page can show it.",
};

/** Is this guess right? Turning it down counts at once. Saying what they want instead is optional. */
export function Sheet({ flaw, current, onAnswer, onClose }: { flaw: SharedFlaw; current: string | null | undefined; onAnswer: (value: string | null | undefined, first: boolean) => void; onClose: () => void }) {
  const mine = current && isChange(current, flaw.bad) && !flaw.options.includes(current) ? current : "";
  const [own, setOwn] = useState(mine);
  const [stage, setStage] = useState<"ask" | "instead" | "own">(mine ? "own" : isChange(current, flaw.bad) ? "instead" : "ask");
  const dialog = useRef<HTMLDialogElement>(null);
  const answered = useRef(false);
  useEffect(() => {
    dialog.current?.showModal();
    // Closing puts the focus back on the guess it was about.
    return () => document.querySelector<HTMLElement>(`[data-guess="${flaw.id}"]`)?.focus({ preventScroll: true });
  }, [flaw.id]);
  const say = (value: string | null | undefined, stay = false) => {
    onAnswer(value, !answered.current);
    answered.current = true;
    if (!stay) onClose();
  };
  const row = (on: boolean) => `block min-h-13 w-full border-b border-line px-4 py-3 text-left text-base font-medium transition-colors last:border-0 hover:bg-accent-tint ${on ? "bg-accent-tint" : ""}`;
  return (
    <dialog
      ref={dialog}
      aria-labelledby="sheet-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="sheet mx-0 mt-auto mb-0 max-h-[88dvh] w-full max-w-none overflow-y-auto rounded-t-2xl bg-page p-0 text-ink backdrop:bg-black/40 sm:m-auto sm:max-w-md sm:rounded-2xl"
    >
      <div className="p-5">
        {stage === "ask" ? (
          <>
            <p className="text-[15px] text-muted">Our guess about: {flaw.label}</p>
            <h2 id="sheet-title" className="mt-0.5 text-xl leading-snug font-semibold">{flaw.bad}</h2>
            <dl className="mt-4 space-y-3 border-t border-line pt-4 text-[15px] leading-relaxed">
              <div><dt className="font-semibold">What you wrote</dt><dd className="text-muted">{flaw.quote ? <q>{flaw.quote}</q> : "Nothing about this yet."}</dd></div>
              <div><dt className="font-semibold">Why we ask</dt><dd className="text-muted">{UNSURE[flaw.part]}{flaw.quote ? "" : " Your message did not mention it, so we made an assumption."}</dd></div>
              <div><dt className="font-semibold">If it is wrong</dt><dd className="text-muted">Choose “Not that!”{flaw.options.length > 0 && <> and pick what you want, such as “{flaw.options[0]}”</>}. Only this point changes.</dd></div>
            </dl>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <Button aria-pressed={current === flaw.bad} className="min-h-13 !text-base sm:min-h-13" onClick={() => say(flaw.bad)}>That&apos;s right</Button>
              <Button variant="primary" aria-pressed={current === NOT_THIS} className="min-h-13 !text-base sm:min-h-13" onClick={() => { say(NOT_THIS, true); setStage("instead"); }}>Not that!</Button>
              <Button variant="ghost" aria-pressed={current === null} className="sm:min-h-11" onClick={() => say(null)}>I&apos;m unsure</Button>
              <Button variant="ghost" className="sm:min-h-11" onClick={() => setStage("own")}>Suggest a change</Button>
            </div>
          </>
        ) : (
          <>
            <p className="stamp w-fit rounded-md bg-bad px-2.5 py-1 text-sm font-bold text-page">{stage === "own" ? "Your idea" : "Not that!"}</p>
            <h2 id="sheet-title" className="mt-3 text-xl leading-snug font-semibold">{flaw.ask}</h2>
            {stage === "instead" && (
              <div className="mt-4 overflow-hidden sheet-paper">
                {flaw.options.map((o) => <button key={o} type="button" aria-pressed={current === o} onClick={() => say(o)} className={row(current === o)}>{o}</button>)}
                <button type="button" onClick={() => setStage("own")} className={row(false)}>Something else</button>
                <button type="button" aria-pressed={current === NOT_THIS} onClick={() => (current === NOT_THIS ? onClose() : say(NOT_THIS))} className={`${row(false)} text-muted`}>I&apos;m not sure what I&apos;d prefer</button>
                <button type="button" onClick={() => say(flaw.bad)} className={`${row(false)} text-muted`}>It was right after all</button>
              </div>
            )}
            {stage === "own" && (
              <form className="mt-4" onSubmit={(e) => { e.preventDefault(); if (own.trim()) say(own.trim()); }}>
                <label htmlFor="own-answer" className="mb-1.5 block text-sm font-medium">A few words are enough</label>
                <div className="flex gap-2">
                  <input id="own-answer" autoFocus value={own} maxLength={MAX_ANSWER} autoComplete="off" onChange={(e) => setOwn(e.target.value)} className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-raised px-3 text-base" />
                  <Button type="submit" variant="primary" className="sm:min-h-11" disabled={!own.trim()}>Save</Button>
                </div>
              </form>
            )}
          </>
        )}
        <div className="mt-3 flex justify-between gap-2">
          <Button variant="ghost" onClick={() => onClose()}>Close</Button>
          {current !== undefined && <Button variant="ghost" onClick={() => say(undefined)}>Remove my answer</Button>}
        </div>
      </div>
    </dialog>
  );
}

function Compare({ flaws, answers, onBack, onNext }: { flaws: SharedFlaw[]; answers: Answers; onBack: () => void; onNext: () => void }) {
  const [split, setSplit] = useState(50);
  return (
    <main className="mx-auto max-w-3xl px-4 pt-6 pb-10">
      <Heading>Before and after</Heading>
      <p className="mt-2 mb-5 leading-relaxed text-muted">This shows your choices, not the finished design.</p>
      <label className="mb-4 block text-sm font-medium">
        Slide to compare
        <input type="range" min={0} max={100} value={split} onChange={(e) => setSplit(Number(e.target.value))} aria-valuetext={`${split}% of your version shown`} className="mt-1 block h-11 w-full accent-accent" />
      </label>
      <div className="mb-2 flex justify-between text-sm font-medium"><span className="text-good">Your choices</span><span className="text-bad">First version</span></div>
      <div className="relative grid overflow-hidden rounded-lg border border-line" aria-hidden="true">
        <div className="col-start-1 row-start-1 grid"><MockPage flaws={flaws} /></div>
        <div className="col-start-1 row-start-1 grid" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}><MockPage flaws={flaws} answers={answers} /></div>
        <div className="absolute inset-y-0 w-1 bg-accent" style={{ left: `calc(${split}% - 2px)` }} />
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button variant="primary" className="px-5" onClick={onNext}>Review answers</Button>
        <Button variant="ghost" onClick={onBack}>Change something</Button>
      </div>
    </main>
  );
}

/** One step of handing the answers over. The last one can never be ticked: this page does not know whether they were sent. */
const Stage = ({ done = false, title, children }: { done?: boolean; title: string; children: ReactNode }) => (
  <li className="flex items-start gap-3 py-3">
    {done ? <Check className="mt-0.5 size-5 shrink-0 text-good" aria-hidden /> : <Circle className="mt-0.5 size-5 shrink-0 text-warn" aria-hidden />}
    <div><p className="font-medium">{title}</p>{children && <p className="text-[15px] leading-relaxed text-muted">{children}</p>}</div>
  </li>
);

const Note = ({ value, onNote }: { value: string; onNote: (value: string) => void }) => (
  <div>
    <label htmlFor="also" className="mb-1.5 block font-medium">Anything else? <span className="font-normal text-muted">(optional)</span></label>
    <input id="also" defaultValue={value} maxLength={MAX_ANSWER} autoComplete="off" onChange={(e) => onNote(e.target.value.trim())} className="min-h-11 w-full rounded-lg border border-line bg-raised px-3 text-base" />
  </div>
);

function Send({ text, answered, total, note, onNote, onBack }: { text: string; answered: number; total: number; note: string; onNote: (value: string) => void; onBack: () => void }) {
  const [copied, setCopied] = useState<{ text: string; ok: boolean } | null>(null);
  const share = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const [opened, setOpened] = useState<{ text: string; where: string } | null>(null);
  const now = copied?.text === text ? copied : null;
  const handed = opened?.text === text ? opened.where : null;
  return (
    <Centered>
      <Heading>Your answers are ready. Now send them</Heading>
      <ol role="status" className="divide-y divide-line sheet-paper px-4">
        <Stage done={answered === total} title={`${answered} of ${total} answered`}>{answered < total && "You can send it like this. The rest stays open."}</Stage>
        <Stage done={Boolean(now?.ok)} title={now?.ok ? "Copied" : "Not copied yet"}>{now && !now.ok && "This browser blocked copying. Select the text below and copy it."}</Stage>
        <Stage title="Not sent by this page">{handed ? `${handed} was opened. Press send there, or your freelancer will not get it.` : now?.ok ? "Paste it into your chat or email with your freelancer, then press send." : "Your freelancer sees nothing until you send it to them yourself."}</Stage>
      </ol>
      <pre className="max-h-[38dvh] overflow-y-auto rounded-lg border border-line bg-panel p-4 font-sans text-[15px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{text}</pre>
      <Note value={note} onNote={onNote} />
      <div className="flex flex-wrap gap-3">
        <Button variant="primary" className="min-h-12 px-5 !text-base max-sm:w-full sm:min-h-11" onClick={async () => setCopied({ text, ok: await copyText(text) })}>Copy my answers</Button>
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" onClick={() => setOpened({ text, where: "WhatsApp" })} className="inline-flex min-h-11 items-center rounded-lg border border-line px-3.5 text-sm font-medium hover:bg-panel">Open WhatsApp with this text</a>
        {share && <Button className="sm:min-h-11" onClick={() => void navigator.share({ text }).then(() => setOpened({ text, where: "Another app" })).catch(() => undefined)}>Share</Button>}
        <Button variant="ghost" className="sm:min-h-11" onClick={onBack}>Change something</Button>
      </div>
    </Centered>
  );
}
