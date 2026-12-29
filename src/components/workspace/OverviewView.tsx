"use client";
import { ModePicker } from "@/components/agent/ModePicker";
import { NextStep } from "@/components/agent/NextStep";
import { OpenDecisions } from "@/components/agent/OpenDecisions";
import { Approvals } from "@/components/agent/Approvals";
import { Readiness } from "@/components/agent/Readiness";
import { NavLink, sectionPath } from "@/components/shell/nav";
import { Button } from "@/components/ui/Button";
import { Heading } from "@/components/ui/Page";
import { Status } from "@/components/ui/Status";
import { Skeleton, Working } from "@/components/ui/Working";
import { questionLimit } from "@/lib/agent/priority";
import { changesSinceReview, nextStep } from "@/lib/agent/workspace";
import { exclusions, factsWith, openFacts, openMismatches } from "@/lib/export/text";
import { clientMessages, type Project } from "@/lib/state/project";
import { actions, type Busy } from "@/lib/store/store";
import { ago } from "@/lib/time";
import { Details } from "./Details";
import { TitleField } from "./TitleField";

export function OverviewView({ project, busy }: { project: Project; busy?: Busy }) {
  const { agent } = project;
  const differences = openMismatches(project);
  const news = changesSinceReview(project).toReversed();
  const open = openFacts(project);
  const summary = [
    ["confirmed", factsWith(project, "confirmed").length],
    ["unclear", open.filter((f) => f.status === "unclear").length],
    ["missing", open.filter((f) => f.status === "missing").length],
    ["excluded", exclusions(project).length],
  ] as const;
  const select = "min-h-11 rounded-lg border border-line bg-raised px-2.5 text-sm sm:min-h-9";

  if (project.revision === 0) {
    return (
      <div className="mx-auto max-w-[760px] px-4 pt-6 pb-16 sm:px-8 sm:pt-10">
        <TitleField project={project} />
        <div className="mt-5">{busy ? <Working projectId={project.id} busy={busy} /> : <NextStep project={project} />}</div>
        <h2 className="mt-8 mb-2 text-sm font-medium text-muted">{clientMessages(project)[0]?.notes ? "Your notes of what they asked for" : "What the client wrote"}</h2>
        {clientMessages(project).map((m) => <p key={m.id} className="mb-4 font-serif text-[17px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{m.text}</p>)}
        {busy && <div className="mt-8 border-t border-line pt-6"><p className="mb-4 text-sm text-muted">Requirements, open points and questions appear here as they are found.</p><Skeleton lines={5} /></div>}
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-[1160px] px-4 pt-6 pb-16 sm:px-8 sm:pt-8">
      <TitleField project={project} />
      <NavLink href={sectionPath(project.id, "requirements")} className="mt-1.5 flex w-fit flex-wrap gap-x-5 gap-y-1 rounded py-1 hover:underline" aria-label="Open the requirements">
        {summary.filter(([, n]) => n > 0).map(([status, n]) => <Status key={status} is={status}>{`${n} ${status}`}</Status>)}
      </NavLink>
      <Details project={project} />

      <div className="mt-8 grid items-start gap-x-12 gap-y-10 @4xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-10">
          {busy ? <div className="rounded-lg border border-line bg-raised p-4 sm:px-5"><Working projectId={project.id} busy={busy} /></div> : nextStep(project).step !== "approvals" && <NextStep project={project} />}
          <Approvals project={project} />
          {differences.length > 0 && nextStep(project).step !== "differences" && (
            <section aria-labelledby="differences">
              <Heading id="differences">{differences.length === 1 ? "1 difference" : `${differences.length} differences`} between you and the client</Heading>
              <p className="text-[15px] leading-relaxed text-muted">{differences[0].explanation}</p>
              <NavLink href={sectionPath(project.id, "alignment")} className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-accent-ink hover:underline sm:min-h-9">Compare side by side</NavLink>
            </section>
          )}
          <OpenDecisions project={project} busy={Boolean(busy)} />
        </div>
        <div className="min-w-0 space-y-9">
          <Readiness project={project} />
          {news.length > 0 && (
            <section aria-labelledby="news">
              <Heading id="news" aside={<Button variant="ghost" className="-my-2 -mr-3" onClick={() => actions.markReviewed(project.id)}>Mark as seen</Button>}>New since you looked</Heading>
              <ul className="space-y-2.5">{news.slice(0, 3).map((a) => <li key={a.id} className="text-[15px] leading-snug"><span className="line-clamp-3">{a.text}</span><span className="text-sm text-muted">{ago(a.at)}</span></li>)}</ul>
              <NavLink href={sectionPath(project.id, "history")} className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-accent-ink hover:underline sm:min-h-9">Full history</NavLink>
            </section>
          )}
          <section aria-labelledby="setup" className="space-y-4 border-t border-line pt-6">
            <h2 id="setup" className="sr-only">Project settings</h2>
            <label className="flex items-center justify-between gap-3 text-sm font-medium">Questions per message
              <select value={questionLimit(project)} onChange={(e) => actions.setQuestionBudget(project.id, Number(e.target.value))} className={select}>
                {[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <ModePicker value={agent.mode} onChange={(mode) => actions.setMode(project.id, mode)} />
          </section>
        </div>
      </div>
    </div>
  );
}
