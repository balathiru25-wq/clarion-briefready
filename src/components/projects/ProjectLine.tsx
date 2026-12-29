"use client";
import { CircleAlert, CircleCheck, Clock, Pin } from "lucide-react";
import { NavLink, resumePath } from "@/components/shell/nav";
import { STATE_LABELS, stateOf, type ProjectState } from "@/lib/agent/events";
import { WORKING } from "@/components/ui/Working";
import { nextStep } from "@/lib/agent/workspace";
import type { Project } from "@/lib/state/project";
import { useStore } from "@/lib/store/store";

const STATE = { attention: { icon: CircleAlert, tone: "text-warn" }, waiting: { icon: Clock, tone: "text-accent-ink" }, ready: { icon: CircleCheck, tone: "text-good" } } satisfies Record<ProjectState, object>;

export function StateMark({ project, label = true }: { project: Project; label?: boolean }) {
  const state = stateOf(project);
  const { icon: Icon, tone } = STATE[state];
  return (
    <span className={`inline-flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap ${tone}`} title={STATE_LABELS[state]}>
      <Icon className="size-3.5 shrink-0" aria-hidden /> <span className={label ? "" : "sr-only"}>{STATE_LABELS[state]}</span>
    </span>
  );
}

export function ProjectLine({ project }: { project: Project }) {
  const busy = useStore().busy[project.id];
  return (
    <NavLink href={resumePath(project.id)} className="group flex items-start gap-3 py-3">
      <span className="mt-0.5"><StateMark project={project} label={false} /></span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5"><span className="truncate text-[15px] font-medium group-hover:text-accent-ink">{project.title}</span>{project.shelf.pinned && <Pin className="size-3 shrink-0 text-muted" aria-label="Pinned" />}</span>
        <span className="mt-0.5 block truncate text-sm text-muted">{busy ? WORKING[busy] : nextStep(project).title}</span>
      </span>
    </NavLink>
  );
}
