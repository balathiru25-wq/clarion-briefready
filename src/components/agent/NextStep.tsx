"use client";
import { navigate, sectionPath, type SectionId } from "@/components/shell/nav";
import { Button } from "@/components/ui/Button";
import { nextStep, type Step } from "@/lib/agent/workspace";
import type { Project } from "@/lib/state/project";
import { actions } from "@/lib/store/store";

const BUTTON: Partial<Record<Step, { label: string; section: SectionId; target?: string; start?: (id: string) => void }>> = {
  analyse: { label: "Analyse now", section: "overview", start: actions.retry },
  approvals: { label: "Review", section: "overview", target: "approvals" },
  differences: { label: "Review differences", section: "alignment" },
  message: { label: "Open the draft", section: "clarifications" },
  waiting: { label: "Add their reply", section: "clarifications", target: "conversation" },
  plan: { label: "Draft the message", section: "clarifications", start: actions.createPlan },
  preview: { label: "Open the preview", section: "preview" },
  decide: { label: "See the decisions", section: "overview", target: "open-decisions" },
  reading: { label: "Write my reading", section: "alignment" },
  brief: { label: "Open the brief", section: "brief" },
  stage: { label: "See readiness", section: "overview", target: "readiness" },
};

/** The heading may still be on its way when another page is opening. */
function reveal(id: string, tries = 20) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ block: "start" });
  else if (tries) setTimeout(() => reveal(id, tries - 1), 80);
}

/** What the button for a step says and does, from any page. */
export function stepButton(step: Step) {
  const button = BUTTON[step];
  return (
    button && {
      label: button.label,
      run: (project: Project) => {
        button.start?.(project.id);
        navigate(sectionPath(project.id, button.section));
        if (button.target) setTimeout(() => reveal(button.target!), 60);
      },
    }
  );
}

export function NextStep({ project }: { project: Project }) {
  const next = nextStep(project);
  const button = stepButton(next.step);
  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-line bg-raised p-4 sm:px-5">
      <div className="min-w-0 flex-1 basis-64">
        <h2 className="text-lg font-semibold tracking-[-0.01em]">{next.title}</h2>
        <p className="mt-0.5 text-[15px] leading-relaxed text-muted [overflow-wrap:anywhere]">{next.reason}</p>
      </div>
      {button && <Button variant="primary" onClick={() => button.run(project)}>{button.label}</Button>}
    </section>
  );
}
