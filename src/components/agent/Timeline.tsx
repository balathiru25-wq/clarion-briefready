"use client";
import { CircleUserRound, MessageSquare, Sparkles } from "lucide-react";
import { NavLink, sectionPath } from "@/components/shell/nav";
import type { Activity } from "@/lib/state/agent";
import type { Project } from "@/lib/state/project";
import { clock, dayOf } from "@/lib/time";

export const WHO = { agent: { label: "Agent", icon: Sparkles }, you: { label: "You", icon: CircleUserRound }, client: { label: "Client", icon: MessageSquare } } satisfies Record<Activity["by"], object>;
export interface Entry { item: Activity; project?: Project }

/** What happened, newest first, under the day it happened. */
export function Timeline({ entries }: { entries: Entry[] }) {
  const days = [...new Set(entries.map((e) => dayOf(e.item.at)))];
  return (
    <div className="space-y-7">
      {days.map((day) => (
        <section key={day}>
          <h3 className="mb-1 text-sm font-medium text-muted">{day}</h3>
          <ol className="divide-y divide-line border-y border-line">
            {entries.filter((e) => dayOf(e.item.at) === day).map(({ item: a, project }) => {
              const { label, icon: Icon } = WHO[a.by];
              return (
                <li key={`${project?.id}${a.id}`} className="flex gap-3 py-3">
                  <Icon className={`mt-0.5 size-4 shrink-0 ${a.by === "agent" ? "text-accent-ink" : "text-muted"}`} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] leading-snug [overflow-wrap:anywhere]"><span className="font-medium">{label}: </span>{a.text}</p>
                    {project && <NavLink href={sectionPath(project.id, "history")} className="mt-0.5 block w-fit max-w-full truncate text-sm text-muted hover:text-accent-ink hover:underline">{project.title}</NavLink>}
                  </div>
                  <time dateTime={a.at} className="shrink-0 font-mono text-[13px] leading-6 text-muted">{clock(a.at)}</time>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}

export function WhoFilter({ value, onChange }: { value: Activity["by"] | null; onChange: (by: Activity["by"] | null) => void }) {
  return (
    <div role="group" aria-label="Show" className="flex flex-wrap gap-1">
      {([null, "agent", "you", "client"] as const).map((by) => (
        <button key={by ?? "all"} type="button" aria-pressed={value === by} onClick={() => onChange(by)} className={`min-h-11 rounded-lg px-3 text-sm font-medium sm:min-h-8 ${value === by ? "bg-accent-tint text-accent-ink" : "text-muted hover:bg-panel hover:text-ink"}`}>
          {by ? WHO[by].label : "Everything"}
        </button>
      ))}
    </div>
  );
}
