"use client";
import { Suspense, useEffect } from "react";
import { motion } from "motion/react";
import { Boundary } from "@/components/shell/Boundary";
import { NavLink, SECTIONS, useRoute } from "@/components/shell/nav";
import { EngineeringView } from "@/components/workspace/EngineeringView";
import { HistoryView } from "@/components/workspace/HistoryView";
import { NotThatView } from "@/components/preview/NotThatView";
import { BriefView } from "@/components/workspace/BriefView";
import { ClarificationsView } from "@/components/workspace/ClarificationsView";
import { OverviewView } from "@/components/workspace/OverviewView";
import { ReadingView } from "@/components/workspace/ReadingView";
import { RequirementsView } from "@/components/workspace/RequirementsView";
import { FirstRequest } from "@/components/workspace/FirstRequest";
import { Button, buttonClass } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Working";
import { actions, useStore } from "@/lib/store/store";
import { markOpened, setUi, useUi } from "@/lib/store/ui";
import { Inbox } from "./Inbox";

const VIEWS = {
  overview: OverviewView,
  requirements: RequirementsView,
  alignment: ReadingView,
  clarifications: ClarificationsView,
  preview: NotThatView,
  engineering: EngineeringView,
  brief: BriefView,
  history: HistoryView,
};

/** Everything under /projects: the inbox, or one section of one project. */
export function ProjectsRoute() {
  return <Suspense fallback={<Opening />}><Route /></Suspense>;
}
const Opening = () => <div role="status" aria-label="Opening the project" className="mx-auto max-w-[1120px] px-4 pt-20 sm:px-8 md:pt-10"><Skeleton lines={7} /></div>;

function Route() {
  const { projectId, section } = useRoute();
  const store = useStore();
  const ui = useUi();
  const project = store.projects.find((p) => p.id === projectId);
  const found = Boolean(project && !project.shelf.deletedAt);

  useEffect(() => {
    if (!projectId || !found) return;
    actions.select(projectId);
    markOpened(projectId, section);
  }, [projectId, section, found]);
  // Each project and section has its own name in the browser's tabs and history.
  const title = !projectId ? "Projects" : project ? `${project.title}: ${SECTIONS.find((s) => s.id === section)!.label}` : "Project";
  useEffect(() => {
    const name = `${title} | Brief Ready`;
    const apply = () => {
      if (document.title !== name) document.title = name;
    };
    apply();
    // Next writes the page's own title a moment later, after a move from another page.
    const watch = new MutationObserver(apply);
    watch.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => watch.disconnect();
  }, [title]);
  // The full view belongs to the page it was opened on.
  useEffect(() => () => setUi({ wide: false }), [projectId, section]);

  if (!projectId) return <Inbox />;
  if (!store.ready) return <Opening />;
  if (!project || project.shelf.deletedAt) {
    return (
      <div className="mx-auto max-w-[560px] px-4 py-24 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">{project ? "This project was deleted" : "This project is not here"}</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">{project ? "You can still restore it with everything in it." : "It may be in another account or another browser. Guest projects open only where they were made."}</p>
        <div className="mt-5 flex justify-center gap-2">
          {project && <Button variant="primary" onClick={() => actions.shelve(project.id, { deletedAt: null })}>Restore it</Button>}
          <NavLink href="/projects" className={buttonClass()}>All projects</NavLink>
        </div>
      </div>
    );
  }
  const View = VIEWS[section];
  const busy = store.busy[project.id];
  const dropped = store.dropped[project.id];
  return (
    <div className={ui.wide ? "" : "pt-14 md:pt-0"}>
      {dropped > 0 && !busy && <p className="border-b border-line px-4 py-2 text-sm text-muted sm:px-8 print:hidden">{dropped === 1 ? "1 point was" : `${dropped} points were`} left out of the last analysis because the quote could not be found in the client&apos;s text.</p>}
      <Boundary key={`${project.id}${section}`} title={`${SECTIONS.find((s) => s.id === section)!.label} hit a problem`}>
        <motion.div key={`${project.id}${section}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }}>
          {project.messages.length === 0 ? <FirstRequest project={project} /> : <View project={project} busy={busy} />}
        </motion.div>
      </Boundary>
    </div>
  );
}
