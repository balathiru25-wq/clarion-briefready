"use client";
import type { ReactNode } from "react";
import { ChevronDown, ChevronsUpDown, PanelLeftClose, PanelLeftOpen, Plus } from "lucide-react";
import { menuItem, Popover } from "@/components/ui/Popover";
import { isLive, waitingNow } from "@/lib/agent/events";
import { openMismatches, openQuestions } from "@/lib/export/text";
import type { Project } from "@/lib/state/project";
import { useStore } from "@/lib/store/store";
import { setUi, useUi } from "@/lib/store/ui";
import { NavLink, resumePath, sectionPath, MORE, SECTIONS, useRoute, type SectionId } from "./nav";

const countsOf = (p: Project): Partial<Record<SectionId, number>> => ({ overview: waitingNow(p).length, alignment: openMismatches(p).length, clarifications: openQuestions(p).length });

function Switcher({ project, close }: { project: Project; close: () => void }) {
  const { projects } = useStore();
  const { opened } = useUi();
  const others = projects.filter((p) => isLive(p) && p.id !== project.id).toSorted((a, b) => (opened[b.id]?.at ?? b.updatedAt).localeCompare(opened[a.id]?.at ?? a.updatedAt));
  return (
    <div className="p-1.5" onClick={close}>
      {others.slice(0, 8).map((p) => <NavLink key={p.id} href={resumePath(p.id)} className={menuItem}><span className="truncate">{p.title}</span></NavLink>)}
      {others.length === 0 && <p className="px-2.5 py-2 text-sm text-muted">This is your only project.</p>}
      <div className="mt-1 border-t border-line pt-1">
        {others.length > 8 && <NavLink href="/projects" className={`${menuItem} text-muted`}>All projects</NavLink>}
        <NavLink href="/workspace" className={menuItem}><Plus className="size-4 text-muted" /> New project</NavLink>
      </div>
    </div>
  );
}

/** A full sidebar on wide screens, icons on a tablet, and one menu above the page on a phone. */
/** The sections needed less often. Open while one of them is on screen. */
const More = ({ inside, className, children }: { inside: boolean; className: string; children: ReactNode }) => (
  <details open={inside || undefined} className="mt-2 border-t border-line pt-2">
    <summary className={className}>More</summary>
    {children}
  </details>
);

export function ProjectNav({ project }: { project: Project }) {
  const { section } = useRoute();
  const { sidebar } = useUi();
  const counts = countsOf(project);
  const current = SECTIONS.find((s) => s.id === section)!;
  const text = sidebar ? "hidden lg:inline" : "hidden";
  const inside = MORE.includes(section);
  const main = SECTIONS.filter((s) => !MORE.includes(s.id));
  const more = SECTIONS.filter((s) => MORE.includes(s.id));
  const sideLink = (s: (typeof SECTIONS)[number]) => {
    const active = s.id === section;
    const count = counts[s.id];
    return (
      <NavLink key={s.id} href={sectionPath(project.id, s.id)} title={s.label} aria-label={count ? `${s.label}, ${count} open` : s.label} aria-current={active ? "page" : undefined} className={`relative flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors lg:min-h-9 ${active ? "bg-accent-tint font-medium text-accent-ink" : "text-muted hover:bg-panel hover:text-ink"}`}>
        <s.icon className="size-4 shrink-0" aria-hidden />
        <span className={`flex-1 truncate ${text}`}>{s.label}</span>
        {count ? <span className={`text-[13px] tabular-nums ${sidebar ? "hidden lg:inline" : "hidden"}`}>{count}</span> : null}
        {count ? <span className={`absolute top-1.5 right-1.5 size-1.5 rounded-full bg-accent ${sidebar ? "lg:hidden" : ""}`} aria-hidden /> : null}
      </NavLink>
    );
  };
  const menuLink = (s: (typeof SECTIONS)[number]) => (
    <NavLink key={s.id} href={sectionPath(project.id, s.id)} aria-current={s.id === section ? "page" : undefined} className={`${menuItem} ${s.id === section ? "bg-accent-tint font-medium text-accent-ink" : ""}`}>
      <s.icon className="size-4 shrink-0" aria-hidden /> <span className="flex-1">{s.label}</span>
      {counts[s.id] ? <span className="tabular-nums">{counts[s.id]}</span> : null}
    </NavLink>
  );

  return (
    <>
      <aside className={`sticky top-14 hidden h-[calc(100dvh-3.5rem)] shrink-0 flex-col border-r border-line bg-raised md:flex print:hidden ${sidebar ? "w-14 lg:w-60" : "w-14"}`}>
        <div className="border-b border-line p-2">
          <Popover
            label="Switch project"
            className="left-0 w-72"
            button={(p) => (
              <button type="button" title={project.title} aria-label={`Switch project. Now: ${project.title}`} className="flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-left text-sm font-semibold hover:bg-panel" {...p}>
                <span className={`min-w-0 flex-1 truncate ${text}`}>{project.title}</span>
                <ChevronsUpDown className="mx-auto size-4 shrink-0 text-muted" />
              </button>
            )}
          >
            {(close) => <Switcher project={project} close={close} />}
          </Popover>
        </div>
        <nav aria-label="Project" className="flex-1 space-y-0.5 overflow-y-auto p-2">
          {main.map(sideLink)}
          <More inside={inside} className="min-h-9 content-center rounded-lg px-1.5 text-[13px] text-muted hover:text-ink">{more.map(sideLink)}</More>
        </nav>
        <div className="hidden border-t border-line p-2 lg:block">
          <button type="button" onClick={() => setUi({ sidebar: !sidebar })} aria-label={sidebar ? "Collapse the sidebar" : "Expand the sidebar"} className="flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-sm text-muted hover:bg-panel hover:text-ink">
            {sidebar ? <PanelLeftClose className="size-4" /> : <PanelLeftOpen className="size-4" />} <span className={text}>Collapse</span>
          </button>
        </div>
      </aside>

      <div className="fixed inset-x-0 top-14 z-20 border-b border-line bg-raised px-3 py-1.5 md:hidden print:hidden">
        <Popover
          label="Sections of this project"
          className="inset-x-0"
          button={(p) => (
            <button type="button" className="flex min-h-11 w-full items-center gap-2 rounded-lg px-1.5 text-left" {...p}>
              <current.icon className="size-4 shrink-0 text-accent-ink" aria-hidden />
              <span className="shrink-0 text-[15px] font-semibold">{current.label}</span>
              <span className="min-w-0 flex-1 truncate text-right text-sm text-muted">{project.title}</span>
              <ChevronDown className="size-4 shrink-0 text-muted" />
            </button>
          )}
        >
          {(close) => (
            <>
              <nav aria-label="Project" className="p-1.5" onClick={(e) => (e.target as Element).closest("a") && close()}>
                {main.map(menuLink)}
                <More inside={inside} className="min-h-11 content-center px-2.5 text-sm text-muted">{more.map(menuLink)}</More>
              </nav>
              <div className="border-t border-line"><p className="px-4 pt-3 text-[13px] text-muted">Switch project</p><Switcher project={project} close={close} /></div>
            </>
          )}
        </Popover>
      </div>
    </>
  );
}
