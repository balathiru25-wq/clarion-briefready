"use client";
import { AnimatePresence, motion } from "motion/react";
import { CircleAlert, CircleCheck, CircleDashed, CircleHelp } from "lucide-react";
import { NavLink, sectionPath } from "@/components/shell/nav";
import { Button, buttonClass } from "@/components/ui/Button";
import { Composer } from "@/components/ui/Composer";
import { Page } from "@/components/ui/Page";
import { Quote } from "@/components/ui/Quote";
import { Working } from "@/components/ui/Working";
import { pendingProposals, type Mismatch, type Project } from "@/lib/state/project";
import { actions, type Busy } from "@/lib/store/store";
import { Evidence } from "./evidence";

const KIND: Record<Mismatch["kind"], { label: string; tone: string; bar: string; icon: typeof CircleAlert }> = {
  contradiction: { label: "Goes against what the client said", tone: "text-bad", bar: "bg-bad", icon: CircleAlert },
  client_conflict: { label: "The client said two different things", tone: "text-bad", bar: "bg-bad", icon: CircleAlert },
  unsupported_assumption: { label: "The client never said this", tone: "text-warn", bar: "bg-warn", icon: CircleDashed },
  narrow_reading: { label: "One of several possible meanings", tone: "text-warn", bar: "bg-warn", icon: CircleHelp },
  omission: { label: "Missing from your reading", tone: "text-warn", bar: "bg-warn", icon: CircleDashed },
};
const RANK: Record<Mismatch["kind"], number> = { contradiction: 0, client_conflict: 0, unsupported_assumption: 1, narrow_reading: 2, omission: 3 };

function Side({ project, who, quote, client }: { project: Project; who: string; quote: string; client?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-[13px] text-muted @2xl:sr-only">{who}</p>
      {!quote ? <p className="text-[15px] text-muted">Nothing about this</p> : client ? <Evidence project={project} quote={quote} /> : <p className="text-[15px] leading-snug [overflow-wrap:anywhere]">{quote}</p>}
    </div>
  );
}
const columns = "grid gap-x-6 gap-y-2 @2xl:grid-cols-[minmax(0,1fr)_2px_minmax(0,1fr)]";

export function ReadingView({ project, busy }: { project: Project; busy?: Busy }) {
  const open = project.mismatches.filter((m) => m.status === "open").toSorted((a, b) => RANK[a.kind] - RANK[b.kind]);
  const closed = project.mismatches.filter((m) => m.status !== "open");
  const scope = pendingProposals(project).filter((x) => x.kind === "scope");
  const { matches } = project.agent;
  const compared = Boolean(project.interpretation) && !project.pending && !busy;
  const rows = open.length + (project.interpretation ? matches.length : 0);

  return (
    <Page title="Check my understanding" intro="Write what you plan to deliver, in your own words. It is compared with what the client said, and never treated as something they confirmed.">
      <Composer
        key={project.interpretation}
        initial={project.interpretation}
        draftKey={`reading.${project.id}`}
        label="Your reading"
        placeholder="I think they want… I will deliver… I am assuming…"
        submitLabel={project.interpretation ? "Compare again" : "Compare"}
        rows={project.interpretation ? 2 : 4}
        keepText
        disabled={Boolean(busy)}
        onSubmit={(text) => actions.submitInterpretation(project.id, text)}
      />
      <div className="mt-8">
        {busy && <Working projectId={project.id} busy={busy} />}
        {compared && open.length === 0 && <p className="flex items-center gap-2 text-[15px]"><CircleCheck className="size-4 text-good" aria-hidden /> No open differences. The client&apos;s words support what you wrote so far.</p>}
        {rows > 0 && (
          <div className="mt-4 overflow-hidden rounded-lg border border-line bg-raised">
            <div className={`hidden border-b border-line px-5 py-2.5 text-sm font-medium @2xl:grid ${columns}`}><h2>You</h2><span /><h2>The client</h2></div>
            <ul className="divide-y divide-line">
              <AnimatePresence initial={false}>
                {open.map((m) => {
                  const kind = KIND[m.kind];
                  const conflict = m.kind === "client_conflict";
                  const asked = project.questions.some((q) => q.status === "open" && q.topic === m.topic);
                  return (
                    <motion.li key={m.id} layout="position" exit={{ opacity: 0 }} className="px-4 py-4 sm:px-5">
                      <h3 className={`mb-2 flex items-center gap-1.5 text-sm font-medium ${kind.tone}`}><kind.icon className="size-4" aria-hidden /> {kind.label}</h3>
                      <div className={columns}>
                        <Side project={project} who={conflict ? "The client, once" : "You"} quote={conflict ? m.clientQuote : m.freelancerQuote} client={conflict} />
                        <span aria-hidden className={`apart hidden @2xl:block ${kind.bar}`} />
                        <Side project={project} who={conflict ? "The client, elsewhere" : "The client"} quote={conflict ? m.otherClientQuote : m.clientQuote} client />
                      </div>
                      <p className="mt-3 max-w-[72ch] text-[15px] leading-relaxed text-muted">{m.explanation}{m.consequence && <span className="text-ink"> {m.consequence}</span>}</p>
                      {conflict && <p className="mt-2 text-sm text-muted">Choose only what the client has told you. It is saved as your note.</p>}
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {asked && <NavLink href={sectionPath(project.id, "clarifications")} className={buttonClass()}>See the question</NavLink>}
                        {conflict && (["first", "second", "both"] as const).map((c) => (
                          <Button key={c} disabled={Boolean(busy)} onClick={() => actions.settleConflict(project.id, m.id, c)}>{c === "first" ? "They meant the first" : c === "second" ? "They meant the second" : "Both are right"}</Button>
                        ))}
                        {!conflict && <Button variant={asked ? "ghost" : "secondary"} onClick={() => actions.setMismatchStatus(project.id, m.id, "dismissed")}>{m.kind === "omission" ? "I left this out on purpose" : "Keep as my assumption"}</Button>}
                      </div>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
              {project.interpretation && matches.map((m) => (
                <li key={m.topic} className="px-4 py-4 sm:px-5">
                  <h3 className="mb-2 flex items-center gap-1.5 text-sm font-medium text-good"><CircleCheck className="size-4" aria-hidden /> You agree</h3>
                  <div className={columns}><Side project={project} who="You" quote={m.freelancerQuote} /><span aria-hidden className="hidden bg-good/40 @2xl:block" /><Side project={project} who="The client" quote={m.clientQuote} client /></div>
                </li>
              ))}
            </ul>
          </div>
        )}
        {scope.length > 0 && (
          <section className="mt-8">
            <h2 className="text-[17px] font-semibold">Work the client added later</h2>
            <ul className="mt-2 space-y-2 text-[15px]">{scope.map((x) => <li key={x.id}>{x.fact.text}{x.impact && <span className="block text-sm text-muted">{x.impact}</span>}</li>)}</ul>
            <NavLink href={sectionPath(project.id)} className={`${buttonClass()} mt-3`}>Decide on it</NavLink>
          </section>
        )}
        {closed.length > 0 && (
          <details className="mt-6 text-sm">
            <summary className="flex min-h-11 w-fit items-center font-medium text-muted hover:text-ink">Settled ({closed.length})</summary>
            <ul className="divide-y divide-line border-y border-line">
              {closed.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="min-w-0 flex-1 basis-56"><Quote>{m.freelancerQuote || m.clientQuote}</Quote></span>
                  {m.status === "dismissed" ? <Button variant="ghost" onClick={() => actions.setMismatchStatus(project.id, m.id, "open")}>Reopen</Button> : <span className="text-muted">Resolved</span>}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </Page>
  );
}
