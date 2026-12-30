"use client";
import { CircleAlert, CircleCheck, Clock, Pin } from "lucide-react";
import { NavLink, resumePath } from "@/components/shell/nav";
import { STATE_LABELS, stateOf, type ProjectState } from "@/lib/agent/events";
import { WORKING } from "@/components/ui/Working";
import { nextStep } from "@/lib/agent/workspace";
import type { Project } from "@/lib/state/project";
import { factsWith, openFacts } from "@/lib/export/text";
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

/** A project as a sheet on the desk. The numbers are counted from the project itself. */
export function ProjectSheet({ project }: { project: Project }) {
  const busy = useStore().busy[project.id];
  const open = openFacts(project).length;
  return (
    <NavLink href={resumePath(project.id)} className="doc flex h-full min-h-32 flex-col p-4 pr-7 text-ink active:scale-[0.99] sm:min-h-48 sm:p-5 sm:pr-8">
      <span className="display line-clamp-3 text-xl [overflow-wrap:anywhere]">{project.title}{project.shelf.pinned && <Pin className="ml-1.5 inline size-3.5 text-muted" aria-label="Pinned" />}</span>
      <span className="mt-2 line-clamp-2 text-[15px] leading-snug text-muted">{busy ? WORKING[busy] : nextStep(project).title}</span>
      <span className="mt-auto flex flex-wrap items-center justify-between gap-x-3 pt-4"><StateMark project={project} />{project.revision > 0 && <span className="text-[13px] text-muted">{factsWith(project, "confirmed").length} confirmed, {open} open</span>}</span>
    </NavLink>
  );
}
