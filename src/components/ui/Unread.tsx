"use client";
import type { Project } from "@/lib/state/project";
import { actions, useStore } from "@/lib/store/store";
import { Button } from "./Button";

const WAITING = {
  request: ["The request has not been read yet", "Read the request"],
  reply: ["The client's last message is saved, but the project has not been updated with it yet", "Update now"],
  interpretation: ["Your reading is saved, but has not been compared with the client's words yet", "Compare now"],
} as const;

/** Text that is saved but not analysed: after a failure, a Stop, a reload or in a mode that waits. Says so, and starts it from here. */
export function Unread({ project }: { project: Project }) {
  const error = useStore().errors[project.id];
  if (!project.pending) return null;
  const [title, label] = WAITING[project.pending];
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-warn-tint px-4 py-3 text-[15px] text-warn">
      <div className="min-w-0 flex-1 basis-60">
        <p className="font-medium">{title}.</p>
        <p>{error ? error.message : "Nothing is running now. If a reading was under way, it was stopped before it finished."} {project.pending === "request" && "Your text is saved."}</p>
      </div>
      <Button onClick={() => actions.analyse(project.id)}>{error ? "Try again" : label}</Button>
    </div>
  );
}
