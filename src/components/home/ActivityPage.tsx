"use client";
import { useState } from "react";
import { CircleCheck } from "lucide-react";
import { Timeline, WhoFilter, type Entry } from "@/components/agent/Timeline";
import { NavLink, sectionPath } from "@/components/shell/nav";
import { Button } from "@/components/ui/Button";
import { Heading, Page } from "@/components/ui/Page";
import { Skeleton, Working } from "@/components/ui/Working";
import { MODES } from "@/lib/agent/authority";
import { isLive } from "@/lib/agent/events";
import type { Activity } from "@/lib/state/agent";
import { actions, useStore } from "@/lib/store/store";

const PAGE = 60;

export function ActivityPage() {
  const { projects, busy, errors, ready } = useStore();
  const [by, setBy] = useState<Activity["by"] | null>(null);
  const [projectId, setProjectId] = useState("");
  const [shown, setShown] = useState(PAGE);
  const live = projects.filter(isLive);
  const running = live.filter((p) => busy[p.id]);
  const stopped = live.filter((p) => errors[p.id] && !busy[p.id]);
  const entries: Entry[] = live
    .filter((p) => !projectId || p.id === projectId)
    .flatMap((project) => project.agent.activity.filter((a) => !by || a.by === by).map((item) => ({ item, project })))
    .toSorted((a, b) => b.item.at.localeCompare(a.item.at));
  return (
    <Page title="AI activity" intro="What the agent did, what you decided and what clients sent. Only things that really happened are listed.">
      {!ready ? <Skeleton lines={6} /> : (
        <div className="grid grid-cols-1 items-start gap-x-12 gap-y-9 @4xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-9 @4xl:order-last">
            <section aria-labelledby="now">
              <Heading id="now">Right now</Heading>
              {running.length === 0 && stopped.length === 0 && <p className="flex items-center gap-2 text-[15px]"><CircleCheck className="size-4 text-good" aria-hidden /> Nothing is running</p>}
              <ul className="space-y-4">
                {running.map((p) => <li key={p.id}><NavLink href={sectionPath(p.id)} className="text-sm text-muted hover:underline">{p.title}</NavLink><Working projectId={p.id} busy={busy[p.id]} /></li>)}
                {stopped.map((p) => (
                  <li key={p.id} className="text-[15px]">
                    <NavLink href={sectionPath(p.id)} className="text-sm text-muted hover:underline">{p.title}</NavLink>
                    <p className="mb-2 text-bad">{errors[p.id].message}</p>
                    <Button onClick={() => actions.retry(p.id)}>Try again</Button>
                  </li>
                ))}
              </ul>
            </section>
            {live.length > 0 && (
              <section aria-labelledby="modes">
                <Heading id="modes">How it works per project</Heading>
                <ul className="divide-y divide-line border-y border-line">
                  {live.slice(0, 8).map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 py-1">
                      <span className="min-w-0 truncate text-[15px]">{p.title}</span>
                      <select aria-label={`How the agent works on ${p.title}`} value={p.agent.mode} onChange={(e) => actions.setMode(p.id, e.target.value as "manual")} className="min-h-11 min-w-0 max-w-[65%] rounded-lg bg-transparent px-1 text-sm text-muted hover:text-ink sm:min-h-9">
                        {Object.entries(MODES).map(([id, m]) => <option key={id} value={id}>{m.label}</option>)}
                      </select>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-sm leading-relaxed text-muted">No mode sends messages, changes requirements or approves a brief without you.</p>
              </section>
            )}
          </div>
          <div className="min-w-0">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
              <WhoFilter value={by} onChange={setBy} />
              {live.length > 1 && (
                <select aria-label="Project" value={projectId} onChange={(e) => setProjectId(e.target.value)} className="min-h-11 max-w-full rounded-lg border border-line bg-raised px-2.5 text-sm sm:min-h-9">
                  <option value="">Every project</option>
                  {live.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                </select>
              )}
            </div>
            {entries.length === 0 ? <p className="py-10 text-[15px] text-muted">Nothing has happened yet. Analyse a client request and each step appears here.</p> : <Timeline entries={entries.slice(0, shown)} />}
            {entries.length > shown && <Button className="mt-5" onClick={() => setShown(shown + PAGE)}>Show older</Button>}
          </div>
        </div>
      )}
    </Page>
  );
}
