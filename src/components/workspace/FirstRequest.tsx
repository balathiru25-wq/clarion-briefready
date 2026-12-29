"use client";
import { RequestBox } from "@/components/home/RequestBox";
import type { Project } from "@/lib/state/project";
import { actions } from "@/lib/store/store";
import { TitleField } from "./TitleField";

/** A project without any client words yet, such as a copy made without client information. */
export function FirstRequest({ project }: { project: Project }) {
  return (
    <div className="mx-auto max-w-[760px] px-4 pt-6 pb-16 sm:px-8 sm:pt-10">
      <TitleField project={project} />
      <p className="mt-2 mb-6 text-[15px] leading-relaxed text-muted">This project has no client messages yet. Paste the request to start.</p>
      <RequestBox draftKey={`first.${project.id}`} rows={5} onCreate={(text, extra) => actions.addRequest(project.id, text, extra)} />
    </div>
  );
}
