import { MessageSquareX } from "lucide-react";
import { NavLink, sectionPath } from "@/components/shell/nav";
import type { Project } from "@/lib/state/project";

/** The way to Not That! from the home page: for the project worked on last, or on the example when there is none yet. */
export function NotThatCard({ project }: { project?: Project }) {
  const button = "inline-flex min-h-11 max-w-full items-center gap-2 rounded-lg bg-night px-4 text-[15px] font-semibold text-paper";
  return (
    <section aria-labelledby="not-that" className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5 rounded-xl bg-lavender p-5 text-night sm:p-7">
      <div className="min-w-0 flex-1 basis-72">
        <h2 id="not-that" className="display text-[clamp(2.4rem,5vw,3.8rem)] leading-[0.9]!">Not That!</h2>
        <p className="mt-3 max-w-[52ch] text-[15px] leading-relaxed sm:text-base">Show your client an early version that follows their words and may still be wrong. They tap what they don’t want, and you learn what they meant before you build.</p>
      </div>
      {project ? (
        <NavLink href={sectionPath(project.id, "preview")} className={button}><MessageSquareX className="size-4 shrink-0" aria-hidden /> <span className="truncate">Open for {project.title}</span></NavLink>
      ) : (
        <a href="/demo#preview" target="_blank" rel="noreferrer" className={button}><MessageSquareX className="size-4 shrink-0" aria-hidden /> Try it on an example<span className="sr-only"> (opens a new tab)</span></a>
      )}
    </section>
  );
}
