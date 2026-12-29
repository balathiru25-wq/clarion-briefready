"use client";
import type { Project } from "@/lib/state/project";
import { actions } from "@/lib/store/store";

export function TitleField({ project, className = "text-2xl" }: { project: Project; className?: string }) {
  return (
    <>
      <h1 className={`sr-only leading-tight font-semibold print:not-sr-only ${className}`}>{project.title}</h1>
    <textarea
      key={project.title}
      aria-label="Project title"
      rows={1}
      maxLength={90}
      defaultValue={project.title}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      onBlur={(e) => {
        const title = e.target.value.trim();
        if (title && title !== project.title) actions.rename(project.id, title);
        else e.target.value = project.title;
      }}
      className={`field-sizing-content -mx-2 block w-[calc(100%+1rem)] resize-none rounded-lg bg-transparent px-2 py-1 leading-tight font-semibold tracking-[-0.02em] transition-colors hover:bg-panel print:hidden ${className}`}
    />
    </>
  );
}
