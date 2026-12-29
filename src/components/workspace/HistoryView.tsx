"use client";
import { useState } from "react";
import { Timeline, WhoFilter } from "@/components/agent/Timeline";
import { Button } from "@/components/ui/Button";
import { Heading, Page } from "@/components/ui/Page";
import { counts } from "@/lib/agent/activity";
import { canReconsider } from "@/lib/agent/propose";
import { changesSinceReview } from "@/lib/agent/workspace";
import type { Activity } from "@/lib/state/agent";
import type { Project } from "@/lib/state/project";
import { actions, type Busy } from "@/lib/store/store";
import { Evidence } from "./evidence";
import { Versions } from "./Versions";

export function HistoryView({ project, busy }: { project: Project; busy?: Busy }) {
  const [by, setBy] = useState<Activity["by"] | null>(null);
  const items = project.agent.activity.filter((a) => !by || a.by === by).toReversed();
  const settled = project.agent.proposals.filter((x) => x.status !== "pending").toReversed();
  const unseen = changesSinceReview(project).length;
  return (
    <Page title="History" intro="Everything that happened, newest first, and each version of what was agreed." actions={unseen > 0 && <Button onClick={() => actions.markReviewed(project.id)}>Mark {unseen} as seen</Button>}>
      <div className="grid items-start gap-x-12 gap-y-10 @4xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          <div className="mb-5"><WhoFilter value={by} onChange={setBy} /></div>
          {items.length === 0 ? <p className="text-[15px] text-muted">Nothing recorded yet.</p> : <Timeline entries={items.map((item) => ({ item }))} />}
        </div>
        <div className="min-w-0 space-y-10">
          <Versions project={project} busy={busy} />
          {settled.length > 0 && (
            <section aria-labelledby="settled">
              <Heading id="settled">Changes you settled</Heading>
              <ul className="divide-y divide-line border-y border-line">
                {settled.slice(0, 20).map((x) => (
                  <li key={x.id} className="py-3">
                    <p className={`text-sm font-medium ${x.status === "approved" ? "text-good" : "text-muted"}`}>{x.status === "approved" ? "Approved" : "Turned down"}</p>
                    <p className="text-[15px] leading-snug">{x.fact.text}</p>
                    {x.fact.quote && <Evidence project={project} quote={x.fact.quote} messageId={x.fact.messageId} />}
                    {canReconsider(project, x) && <Button variant="ghost" className="mt-1 -ml-3.5" disabled={Boolean(busy)} onClick={() => actions.reconsider(project.id, x.id)}>Reconsider</Button>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <Counts project={project} />
        </div>
      </div>
    </Page>
  );
}

function Counts({ project }: { project: Project }) {
  const c = counts(project);
  if (!project.agent.tracked) return null;
  const rows: [string, number][] = [
    [c.complete ? "Open points found in the first request" : "Open points when counting began", c.initial],
    ["Settled from what the client had already said", c.evidence],
    ["Settled by your professional judgement", c.judgement],
    ["Settled by the client's replies", c.client],
    ["Merged into another point, or no longer needed", c.merged],
    ["Questions sent to the client", c.asked],
    ["Still open", c.remaining],
  ];
  return (
    <section aria-labelledby="counts">
      <Heading id="counts">How the open points were settled</Heading>
      <dl className="divide-y divide-line border-y border-line text-[15px]">
        {rows.map(([label, value]) => <div key={label} className="flex items-baseline justify-between gap-4 py-2"><dt>{label}</dt><dd className="font-mono tabular-nums">{value}</dd></div>)}
      </dl>
      {!c.complete && <p className="mt-2 text-sm text-muted">This project began before counting did, so earlier work is not included.</p>}
    </section>
  );
}
