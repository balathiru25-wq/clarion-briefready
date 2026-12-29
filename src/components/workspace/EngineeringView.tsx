"use client";
import { X } from "lucide-react";
import { Point, Ways } from "@/components/agent/OpenDecisions";
import { Button, IconButton } from "@/components/ui/Button";
import { Heading, Page } from "@/components/ui/Page";
import { Status } from "@/components/ui/Status";
import { Working } from "@/components/ui/Working";
import { openPoints } from "@/lib/agent/readiness";
import { factsWith } from "@/lib/export/text";
import { canInvestigate } from "@/lib/investigate/check";
import type { Category, Project } from "@/lib/state/project";
import { actions, type Busy } from "@/lib/store/store";
import { Evidence } from "./evidence";

const AREAS: { title: string; categories: Category[] }[] = [
  { title: "What is included", categories: ["feature", "scope"] },
  { title: "How it is made", categories: ["technical"] },
  { title: "How it is run", categories: ["operations", "content"] },
];
const TECHNICAL = new Set<Category>(AREAS.flatMap((a) => a.categories));

/** Technical thinking about the project. What the client approved stays apart from what is only being considered. */
export function EngineeringView({ project, busy }: { project: Project; busy?: Busy }) {
  const { agent } = project;
  const approved = factsWith(project, "confirmed").filter((f) => TECHNICAL.has(f.category));
  const points = openPoints(project).filter((x) => TECHNICAL.has(x.fact.category));
  const shown = new Set(points.map((x) => x.fact.topic));
  const others = agent.alternatives.filter((a) => !shown.has(a.topic));
  const needs = [...new Set(agent.alternatives.flatMap((a) => a.options.flatMap((o) => o.dependencies)))];
  const looked = agent.investigated === project.revision;
  const ideas = project.suggestions.filter((s) => s.status === "open");
  const investigate = canInvestigate(project) && <Button variant={looked ? "secondary" : "primary"} disabled={Boolean(busy)} onClick={() => actions.investigate(project.id)}>{looked ? "Investigate again" : "Investigate"}</Button>;

  return (
    <Page title="Engineering" intro="How the work gets done, whatever the field. Only the first list has been agreed. Everything else is being considered." actions={investigate}>
      {busy && <div className="mb-6"><Working projectId={project.id} busy={busy} /></div>}
      {project.revision === 0 ? <p className="text-[15px] text-muted">This fills in once the request has been analysed.</p> : (
        <div className="space-y-11">
          <section aria-labelledby="approved">
            <Heading id="approved" aside={<Status is="confirmed" />}>Agreed scope</Heading>
            {approved.length === 0 ? <p className="text-[15px] text-muted">The client has not confirmed how any of the work is done yet.</p> : (
              <div className="grid overflow-hidden rounded-lg border border-line bg-raised @2xl:grid-cols-3 @2xl:divide-x @2xl:divide-line @max-2xl:divide-y @max-2xl:divide-line">
                {AREAS.map((a) => {
                  const facts = approved.filter((f) => a.categories.includes(f.category));
                  return (
                    <div key={a.title} className="p-4 sm:p-5">
                      <h3 className="text-sm font-medium text-muted">{a.title}</h3>
                      {facts.length === 0 ? <p className="mt-2 text-[15px] text-muted">Nothing agreed</p> : <ul className="mt-2 space-y-3">{facts.map((f) => <li key={f.id} className="text-[15px] leading-snug">{f.text}{f.quote && <Evidence project={project} quote={f.quote} messageId={f.messageId} />}</li>)}</ul>}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
          <section aria-labelledby="choices">
            <Heading id="choices" aside={<Status is="unclear">Not agreed</Status>}>Technical choices still open</Heading>
            {points.length === 0 ? <p className="text-[15px] text-muted">None right now.</p> : <ul className="divide-y divide-line rounded-lg border border-line bg-raised px-4 sm:px-5">{points.map((x) => <Point key={x.fact.topic} project={project} point={x} busy={Boolean(busy)} />)}</ul>}
          </section>
          {!looked && canInvestigate(project) && !busy && <p className="max-w-[65ch] text-[15px] leading-relaxed text-muted">Investigate to compare ways of delivering the vague parts, with their effort and what each one depends on.</p>}
          {others.length > 0 && (
            <section aria-labelledby="ways">
              <Heading id="ways">Agreed words that could still mean different work</Heading>
              <ul className="divide-y divide-line rounded-lg border border-line bg-raised px-4 sm:px-5">{others.map((a) => <li key={a.topic} className="py-3.5"><h3 className="text-base font-semibold">{a.decision}</h3>{a.quote && <Evidence project={project} quote={a.quote} />}<Ways ways={a} /></li>)}</ul>
            </section>
          )}
          <div className="grid gap-10 @2xl:grid-cols-2">
            {needs.length > 0 && (
              <section aria-labelledby="needs">
                <Heading id="needs">What the options depend on</Heading>
                <ul className="divide-y divide-line border-y border-line font-mono text-sm">{needs.map((n) => <li key={n} className="py-2">{n}</li>)}</ul>
              </section>
            )}
            {agent.inferences.length > 0 && looked && (
              <section aria-labelledby="inferred">
                <Heading id="inferred">Probably true, but nobody said it</Heading>
                <ul className="space-y-3 text-[15px] leading-relaxed">{agent.inferences.map((i) => <li key={i.text}>{i.text}<Evidence project={project} quote={i.quote} /></li>)}</ul>
              </section>
            )}
            {ideas.length > 0 && (
              <section aria-labelledby="ideas">
                <Heading id="ideas" aside={<Status is="idea" />}>Worth suggesting</Heading>
                <ul className="divide-y divide-line border-y border-line">
                  {ideas.map((s) => <li key={s.id} className="flex items-start gap-2 py-2"><div className="min-w-0 flex-1 py-1 text-[15px] leading-snug">{s.text}<span className="mt-0.5 block text-sm text-muted">{s.reason}</span></div><IconButton label={`Dismiss: ${s.text}`} onClick={() => actions.dismissSuggestion(project.id, s.id)}><X className="size-4" /></IconButton></li>)}
                </ul>
              </section>
            )}
          </div>
        </div>
      )}
    </Page>
  );
}
