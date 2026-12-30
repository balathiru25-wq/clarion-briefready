"use client";
import { useEffect, useState } from "react";
import { LayoutGroup, motion } from "motion/react";
import { X } from "lucide-react";
import { IconButton } from "@/components/ui/Button";
import { Quote } from "@/components/ui/Quote";
import { Page } from "@/components/ui/Page";
import { Status, type StatusId } from "@/components/ui/Status";
import { Unread } from "@/components/ui/Unread";
import { Skeleton, Working } from "@/components/ui/Working";
import { askedWith, assumptions, background, byImportance, DECISION_STATE, exclusions, factsWith, openFacts } from "@/lib/export/text";
import { CATEGORY_LABELS, clientMessages, fromNotes, pendingProposals, type Fact, type Project } from "@/lib/state/project";
import { actions, type Busy } from "@/lib/store/store";
import { setUi, useUi } from "@/lib/store/ui";
import { Messages } from "./Messages";

export function RequirementsView({ project, busy }: { project: Project; busy?: Busy }) {
  const { evidence } = useUi();
  const [only, setOnly] = useState<StatusId | null>(null);
  const [side, setSide] = useState<"points" | "words">("points"); // phones show one side at a time
  const open = openFacts(project);
  const mine = assumptions(project);
  const ideas = project.suggestions.filter((s) => s.status === "open");
  const waiting = pendingProposals(project);

  // Coming here from a quote on another screen should show the quote.
  useEffect(() => {
    if (!evidence) return;
    const timer = setTimeout(() => setSide("words"), 0);
    return () => clearTimeout(timer);
  }, [evidence]);
  useEffect(() => () => setUi({ evidence: null }), []);

  const row = (f: Fact, status: StatusId) => {
    const here = Boolean(evidence?.quote && evidence.quote === f.quote);
    const inner = (
      <>
        <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5"><span className="text-[13px] text-muted">{CATEGORY_LABELS[f.category]}</span><Status is={status} /></span>
        <span className="mt-0.5 block text-[15px] leading-snug font-medium [overflow-wrap:anywhere]">{f.text}</span>
        {askedWith(project, f) && <span className="mt-0.5 block text-sm leading-snug text-muted">You asked: {askedWith(project, f)}</span>}
        {f.meaning && <span className="mt-0.5 block text-sm text-muted">AI reads this as: {f.meaning}</span>}
        {f.quote && <span className="mt-0.5 block leading-relaxed"><Quote vague={status === "unclear"}>{f.quote}</Quote></span>}
        {f.why && <span className="mt-0.5 block text-sm leading-snug text-muted">{f.why}</span>}
        {fromNotes(project, f) && <span className="mt-0.5 block text-sm text-warn">From your notes, not written by the client</span>}
        {f.source === "client_choice" && <span className="mt-0.5 block text-sm text-good">Chosen by the client</span>}
        {f.addedAfterOriginal && <span className="mt-0.5 block text-sm text-warn">Added after the original request</span>}
      </>
    );
    // The shared id lets a point slide from "Missing" to "Confirmed" when an answer is approved.
    return (
      <motion.li key={f.topic} layout="position" layoutId={f.topic}>
        {f.messageId ? <button type="button" aria-pressed={here} onClick={() => setUi({ evidence: { messageId: f.messageId, quote: f.quote } })} className={`w-full px-4 py-3 text-left transition-colors sm:px-5 ${here ? "bg-accent-tint" : "hover:bg-page"}`}>{inner}</button> : <div className="px-4 py-3 sm:px-5">{inner}</div>}
      </motion.li>
    );
  };
  const groups: { status: StatusId; title: string; note?: string; count: number; body: React.ReactNode }[] = [
    { status: "confirmed", title: clientMessages(project).some((m) => m.notes) ? "Confirmed" : "Confirmed by the client", items: factsWith(project, "confirmed") },
    { status: "unclear", title: "Said, but unclear", items: open.filter((f) => f.status === "unclear") },
    { status: "missing", title: "Not mentioned yet", items: byImportance(open.filter((f) => f.status === "missing")) },
    { status: "excluded", title: "Not wanted by the client", items: exclusions(project) },
  ].map((g) => ({ status: g.status as StatusId, title: g.title, count: g.items.length, body: g.items.map((f) => row(f, g.status as StatusId)) }));
  const line = "px-4 py-3 text-[15px] leading-snug sm:px-5";
  groups.push(
    { status: "unapproved", title: "Waiting for your approval", note: "Read from the client's words, and not saved as a requirement yet.", count: waiting.length, body: waiting.map((x) => <li key={x.id} className={line}><p className="flex flex-wrap justify-between gap-x-4"><span className="min-w-0 flex-1 basis-56 font-medium">{x.fact.text}</span><Status is="unapproved" /></p>{x.fact.quote && <Quote>{x.fact.quote}</Quote>}</li>) },
    { status: "yours", title: "Your view, not the client's", note: "What you decided or assumed. The client has confirmed none of it.", count: project.decisions.length + mine.length, body: [
      ...project.decisions.map((d) => <li key={d.id} className={line}>{d.text}<span className={`mt-0.5 block text-sm ${d.state === "objected" ? "text-bad" : "text-muted"}`}>{DECISION_STATE[d.state]}</span></li>),
      ...mine.map((m) => <li key={m.id} className={`${line} [overflow-wrap:anywhere]`}>{m.freelancerQuote}<span className="mt-0.5 block text-sm text-warn">Your assumption</span></li>),
    ] },
    { status: "idea", title: "Ideas from the AI", note: "Nobody asked for these.", count: ideas.length, body: ideas.map((s) => (
      <li key={s.id} className="flex items-start gap-2 py-2 pr-2 pl-4 sm:pl-5">
        <div className="min-w-0 flex-1 py-1 text-[15px] leading-snug">{s.text}<span className="mt-0.5 block text-sm text-muted">{s.reason}</span></div>
        <IconButton label={`Dismiss: ${s.text}`} onClick={() => actions.dismissSuggestion(project.id, s.id)}><X className="size-4" /></IconButton>
      </li>
    )) },
  );
  const filled = groups.filter((g) => g.count > 0);
  const chosen = filled.some((g) => g.status === only) ? only : null;
  const toggle = (id: typeof side, label: string) => <button key={id} type="button" aria-pressed={side === id} onClick={() => setSide(id)} className={`min-h-11 flex-1 rounded-md text-sm font-medium ${side === id ? "bg-raised shadow-sm" : "text-muted"}`}>{label}</button>;

  return (
    <Page width="full" title="Requirements" intro={`Every point rests on ${clientMessages(project).some((m) => m.notes) ? "your notes or the client's own words" : "the client's own words"}. Press one to see where it came from.`}>
      <div className="mb-4 flex gap-0.5 rounded-lg bg-panel p-0.5 @4xl:hidden">{toggle("points", "Requirements")}{toggle("words", "Client's words")}</div>
      <div className="grid items-start gap-x-10 gap-y-8 @4xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <section aria-label="What the client wrote" className={`min-w-0 @4xl:sticky @4xl:top-20 @4xl:block @4xl:max-h-[calc(100dvh-6.5rem)] @4xl:overflow-y-auto @4xl:pr-4 ${side === "words" ? "" : "hidden"}`}>
          <Messages messages={clientMessages(project)} large />
        </section>
        <div className={`min-w-0 @4xl:block ${side === "points" ? "" : "hidden"}`}>
          {busy && <div className="mb-5"><Working projectId={project.id} busy={busy} /></div>}
          {project.revision === 0 ? (busy ? <Skeleton lines={8} /> : <Unread project={project} />) : (
            <>
              {filled.length > 2 && (
                <div role="group" aria-label="Show" className="mb-4 flex flex-wrap gap-1">
                  {[null, ...filled.map((g) => g.status)].map((s) => (
                    <button key={s ?? "all"} type="button" aria-pressed={chosen === s} onClick={() => setOnly(s)} className={`min-h-11 rounded-lg px-2.5 sm:min-h-8 ${chosen === s ? "bg-accent-tint" : "hover:bg-panel"}`}>
                      {s ? <Status is={s} /> : <span className="text-[13px] font-medium">All</span>}
                    </button>
                  ))}
                </div>
              )}
              <LayoutGroup id={project.id}>
                <div className="space-y-7">
                  {filled.filter((g) => !chosen || g.status === chosen).map((g) => (
                    <section key={g.status}>
                      <h2 className="text-[17px] font-semibold tracking-[-0.01em]">{g.title} <span className="font-normal text-muted tabular-nums">{g.count}</span></h2>
                      {g.note && <p className="mt-0.5 text-sm text-muted">{g.note}</p>}
                      <ul className="mt-2 divide-y divide-line overflow-hidden rounded-lg border border-line bg-raised">{g.body}</ul>
                    </section>
                  ))}
                </div>
              </LayoutGroup>
              {background(project).length > 0 && !chosen && (
                <details className="mt-7">
                  <summary className="flex min-h-11 w-fit items-center text-[15px] font-medium text-muted hover:text-ink">Background, not a request ({background(project).length})</summary>
                  <ul className="mt-1 space-y-2">{background(project).map((f) => <li key={f.id} className="text-[15px] leading-snug">{f.text} {f.quote && <span className="block"><Quote>{f.quote}</Quote></span>}</li>)}</ul>
                </details>
              )}
            </>
          )}
        </div>
      </div>
    </Page>
  );
}
