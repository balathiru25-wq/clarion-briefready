"use client";
import { inDemo } from "@/lib/demo/mode";
import { briefProblem } from "@/lib/agent/propose";
import { Download, Plus, Printer, X } from "lucide-react";
import { Button, IconButton } from "@/components/ui/Button";
import { Quote } from "@/components/ui/Quote";
import { needsLook, overviewNeedsLook } from "@/lib/agent/lines";
import { briefStatus, bySource, exclusions, askedWith, assumptions, briefMarkdown, DECISION_IN_BRIEF, sourceOf, downloadMarkdown, factsWith, firstQuestions, groupByCategory, practices, leftForLater, openFacts } from "@/lib/export/text";
import { clientMessages, fromNotes, type Brief, type BriefItem, type Fact, type Project } from "@/lib/state/project";
import { actions, type Busy } from "@/lib/store/store";
import { CopyButton } from "@/components/ui/CopyButton";
import { FullView } from "@/components/ui/FullView";
import { Working } from "@/components/ui/Working";
import { showEvidence } from "./evidence";
import { TitleField } from "./TitleField";

const Heading = ({ children }: { children: React.ReactNode }) => <h2 className="mb-2.5 text-xl font-semibold break-after-avoid">{children}</h2>;
const field = "field-sizing-content block w-full resize-none rounded-md bg-transparent px-2 py-1.5 text-[17px] leading-relaxed transition-colors hover:bg-panel focus:bg-panel print:hidden";
/** A text box prints cut off in some browsers, so paper gets the text itself. */
const OnPaper = ({ children }: { children: string }) => <p className="hidden whitespace-pre-wrap [overflow-wrap:anywhere] print:block">{children}</p>;
const Look = ({ project, line }: { project: Project; line: string | null }) => (
  <p className="flex flex-wrap items-center gap-x-2 px-2 font-sans text-sm text-warn print:hidden">
    The client&apos;s points have changed since you wrote this. Check that it still fits.
    <button type="button" className="min-h-11 font-medium underline sm:min-h-8" onClick={() => actions.keepLine(project.id, line)}>It still fits</button>
  </p>
);

export function BriefView({ project, busy }: { project: Project; busy?: Busy }) {
  const { brief } = project;
  const confirmed = factsWith(project, "confirmed");
  const { written, noted } = bySource(project, confirmed);
  const details = project.details.filter((d) => d.value);
  const open = openFacts(project);
  const questions = firstQuestions(project);
  const mine = assumptions(project);
  const ideas = project.suggestions.filter((s) => s.status === "open");
  const status = briefStatus(project);
  const stale = brief && brief.revision < project.revision;

  return (
    <div className="mx-auto max-w-[820px] px-4 pt-6 pb-16 sm:px-8 sm:pt-8 print:max-w-none print:p-0">
      <div className="mb-5 print:hidden">
          <div className="flex flex-wrap gap-2">
            {project.revision > 0 && (!brief || stale || (brief.by === "evidence" && briefProblem(project) === null && !inDemo())) && (
              <Button variant="primary" disabled={Boolean(busy)} onClick={() => actions.writeBrief(project.id)}>
                {!brief ? "Write the brief" : stale ? "Update the brief" : "Improve with AI"}
              </Button>
            )}
            <CopyButton text={() => briefMarkdown(project)}>Copy brief</CopyButton>
            <Button onClick={() => downloadMarkdown(project)}>
              <Download className="size-4" /> Download
            </Button>
            <Button onClick={() => window.print()}>
              <Printer className="size-4" /> Print or save as PDF
            </Button>
            <FullView />
          </div>
          <div className="mt-3 text-sm text-muted">
            {busy ? (
              <Working projectId={project.id} busy={busy} />
            ) : stale ? (
              <p className="text-warn">The project changed after this brief was written. Updating keeps the lines you wrote or edited.</p>
            ) : !brief ? (
              <p>{project.revision === 0 ? "The request has not been analysed yet, so this holds only what the client wrote." : "The overview, deliverables and acceptance checks are written from the confirmed points below."}</p>
            ) : brief.by === "evidence" ? (
              <p>Put together from the confirmed points without the AI, so the wording is plain. {brief.reason}</p>
            ) : open.length > 0 ? (
              <p>A partial draft. What is still open is listed under “To be confirmed”.</p>
            ) : null}
          </div>
      </div>
      <article className="space-y-9 rounded-lg border border-line bg-raised px-5 py-8 font-serif text-[17px] leading-relaxed sm:px-14 sm:py-12 print:border-0 print:p-0">
        <div>
          <TitleField project={project} className="text-[32px]" />
          <div role="status" className={`mt-3 rounded-md px-3 py-2 font-sans text-sm leading-relaxed print:border print:border-line print:bg-transparent print:text-ink ${status.kind === "outdated" ? "bg-warn-tint text-warn" : "bg-panel"}`}>
            <p className="font-semibold">{status.title}</p>
            {status.text && <p className="[overflow-wrap:anywhere]">{status.text}</p>}
          </div>
        </div>

        {brief && (
          <section className={brief.overview.trim() ? "" : "print:hidden"}>
            <Heading>Overview</Heading>
            <textarea
              aria-label="Overview"
              value={brief.overview}
              onChange={(e) => actions.editBrief(project.id, (b) => ({ ...b, overview: e.target.value, overviewEdited: true }))}
              className={`${field} -mx-2 w-[calc(100%+1rem)]`}
            />
            <OnPaper>{brief.overview}</OnPaper>
            {overviewNeedsLook(project) ? <Look project={project} line={null} /> : brief.overviewEdited && <p className="text-sm text-muted print:hidden">Edited by you</p>}
          </section>
        )}

        {project.revision === 0 && clientMessages(project).length > 0 && (
          <section>
            <Heading>The client&apos;s request, not analysed yet</Heading>
            {clientMessages(project).map((m) => <p key={m.id} className={`whitespace-pre-wrap [overflow-wrap:anywhere] ${m.notes ? "print:hidden" : ""}`}><Quote plain>{m.text}</Quote></p>)}
          </section>
        )}
        {(project.kind || details.length > 0) && (
          <section>
            <Heading>At a glance</Heading>
            <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
              {[...(project.kind ? [{ id: "kind", label: "Kind of work", value: project.kind, by: "client" }] : []), ...details].map((d) => (
                <div key={d.id} className="break-inside-avoid"><dt className="font-sans text-sm text-muted">{d.label}{d.by === "you" ? ", entered by the freelancer" : ""}</dt><dd className="[overflow-wrap:anywhere]">{d.value}</dd></div>
              ))}
            </dl>
          </section>
        )}
        {([["Confirmed by the client", written], ["From the freelancer's notes", noted]] as const).map(([title, facts]) => facts.length > 0 && (
          <section key={title}>
            <Heading>{title}</Heading>
            {facts === noted && <p className="mb-2 text-sm text-muted">Noted by the freelancer after talking to the client. Not in the client&apos;s own words.</p>}
            <dl className="divide-y divide-line border-y border-line">
              {groupByCategory(facts).map((g) => (
                <div key={g.label} className="gap-6 py-3 sm:grid sm:grid-cols-[7rem_1fr]">
                  <dt className="font-sans text-sm leading-7 text-muted">{g.label}</dt>
                  <dd className="space-y-2.5">
                    {g.facts.map((f) => (
                      <button key={f.id} type="button" onClick={() => showEvidence(project, f.quote ?? "", f.messageId)} className="block w-full rounded-md text-left break-inside-avoid hover:bg-panel">
                        <span className="block leading-7">{f.text}</span>
                        {askedWith(project, f) && <span className="block text-sm text-muted">{askedWith(project, f)}</span>}
                        <span className={facts === noted ? "print:hidden" : ""}><Quote>{f.quote ?? ""}</Quote></span>
                        {f.addedAfterOriginal && <span className="block text-sm text-warn">Added after the original request</span>}
                      </button>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}

        {exclusions(project).length > 0 && (
          <section>
            <Heading>Not included, at the client&apos;s request</Heading>
            <ul className="space-y-2.5">{exclusions(project).map((f) => <li key={f.id} className="break-inside-avoid">{f.text} <Proof project={project} fact={f} /></li>)}</ul>
          </section>
        )}
        {practices(project).length > 0 && (
          <section>
            <Heading>How the client works today</Heading>
            <ul className="space-y-2.5">{practices(project).map((f) => <li key={f.id} className="break-inside-avoid">{f.text} <Proof project={project} fact={f} /></li>)}</ul>
          </section>
        )}
        {brief && <Checklist project={project} title="Deliverables" list="deliverables" brief={brief} addLabel="Add a deliverable" />}
        {brief && <Checklist project={project} title="Acceptance checks" list="acceptance" brief={brief} addLabel="Add a check" />}

        {project.decisions.length > 0 && (
          <section>
            <Heading>Freelancer&apos;s decisions</Heading>
            <p className="mb-2 text-sm text-muted">Professional choices. Not confirmed by the client.</p>
            <ul className="space-y-2.5">
              {project.decisions.map((d) => (
                <li key={d.id} className="break-inside-avoid">
                  {d.text} <span className={`block text-sm ${d.state === "objected" ? "text-bad" : "text-muted"}`}>{DECISION_IN_BRIEF[d.state]}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {open.length > 0 && (
          <section>
            <Heading>To be confirmed</Heading>
            {([["Unclear wording", open.filter((f) => f.status === "unclear")], ["Missing decisions", open.filter((f) => f.status !== "unclear")]] as const).map(([label, facts]) => facts.length > 0 && (
            <div key={label} className="mt-3 first:mt-0">
            <h3 className="mb-1.5 font-sans text-sm text-muted">{label}</h3>
            <ul className="space-y-2.5">
              {facts.map((f) => (
                <li key={f.id} className="break-inside-avoid">
                  {f.text} {leftForLater(project, f) ? <><span className="text-sm text-muted">The client will decide later</span> <Quote>{leftForLater(project, f)!}</Quote></> : f.quote ? <Proof project={project} fact={f} /> : <span className="text-sm text-muted">Not mentioned by the client</span>}
                </li>
              ))}
            </ul>
            </div>
            ))}
          </section>
        )}
        {questions.length > 0 && (
          <section>
            <Heading>Questions for the client</Heading>
            <ol className="list-decimal space-y-1.5 pl-5">{questions.map((q) => <li key={q.id}>{q.question}</li>)}</ol>
          </section>
        )}
        {mine.length > 0 && (
          <section className="print:hidden">
            <Heading>Your assumptions</Heading>
            <p className="mb-2 text-sm text-muted">Only you see these. They are left out when you copy, download or print.</p>
            <ul className="list-disc space-y-1.5 pl-5">{mine.map((m) => <li key={m.id}>{m.freelancerQuote}</li>)}</ul>
          </section>
        )}
        {ideas.length > 0 && (
          <section className="print:hidden">
            <Heading>AI recommendations</Heading>
            <p className="mb-2 text-sm text-muted">Ideas only you see. Nobody has agreed to these, so they are left out when you copy, download or print.</p>
            <ul className="list-disc space-y-1.5 pl-5">{ideas.map((s) => <li key={s.id}>{s.text}</li>)}</ul>
          </section>
        )}
        <p className="font-sans text-[13px] text-muted">Prepared with Brief Ready by Team Clarion</p>
      </article>
    </div>
  );
}

/** The words of the freelancer's own notes stay on screen. */
const Proof = ({ project, fact }: { project: Project; fact: Fact }) =>
  fromNotes(project, fact) ? <><span className="print:hidden"><Quote>{fact.quote ?? ""}</Quote></span> <span className="text-sm text-muted">Noted by the freelancer</span></> : <Quote>{fact.quote ?? ""}</Quote>;

function Checklist({ project, brief, title, list, addLabel }: { project: Project; brief: Brief; title: string; list: "deliverables" | "acceptance"; addLabel: string }) {
  const change = (fn: (items: BriefItem[]) => BriefItem[]) => actions.editBrief(project.id, (b) => ({ ...b, [list]: fn(b[list]) }));
  const patch = (id: string, values: Partial<BriefItem>) => change((items) => items.map((i) => (i.id === id ? { ...i, ...values } : i)));
  const items = brief[list];

  return (
    <section className={items.some((i) => i.text.trim()) ? "" : "print:hidden"}>
      <Heading>{title}</Heading>
      {items.length === 0 && <p className="text-sm text-muted">The confirmed points do not support any yet.</p>}
      <ul>
        {items.map((i) => (
          <li key={i.id} className={`flex items-start gap-1 break-inside-avoid ${i.text.trim() ? "" : "print:hidden"}`}>
            <label className="grid size-11 shrink-0 place-items-center sm:size-9">
              <input type="checkbox" checked={i.done} onChange={(e) => patch(i.id, { done: e.target.checked })} aria-label={i.text ? `Done: ${i.text}` : "Done"} className="size-4 accent-accent" />
            </label>
            <div className="min-w-0 flex-1 pb-2">
              <textarea
                aria-label={`${title} item`}
                rows={1}
                autoFocus={i.text === ""}
                value={i.text}
                onChange={(e) => patch(i.id, { text: e.target.value, origin: "freelancer" })}
                className={`${field} ${i.done ? "text-muted line-through" : ""}`}
              />
              <OnPaper>{i.text}</OnPaper>
              {needsLook(project, i) && <Look project={project} line={i.id} />}
              <p className="px-2 font-sans text-[13px] text-muted print:px-0">{sourceOf(project, i)}</p>
            </div>
            <IconButton label={`Remove ${i.text || "empty item"}`} className="print:hidden" onClick={() => change((all) => all.filter((x) => x.id !== i.id))}>
              <X className="size-4" />
            </IconButton>
          </li>
        ))}
      </ul>
      <Button variant="ghost" className="font-sans print:hidden" onClick={() => change((all) => [...all, { id: crypto.randomUUID(), text: "", topics: [], origin: "freelancer", done: false }])}>
        <Plus className="size-4" /> {addLabel}
      </Button>
    </section>
  );
}
