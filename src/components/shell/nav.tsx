"use client";
import type { ComponentProps } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Ban, FileText, GitCompareArrows, History, LayoutDashboard, ListChecks, MessagesSquare, Wrench } from "lucide-react";
import { currentUi } from "@/lib/store/ui";

export const SECTIONS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "requirements", label: "Requirements", icon: ListChecks },
  { id: "alignment", label: "Alignment", icon: GitCompareArrows },
  { id: "clarifications", label: "Clarifications", icon: MessagesSquare },
  { id: "preview", label: "Not That! preview", icon: Ban },
  { id: "engineering", label: "Engineering", icon: Wrench },
  { id: "brief", label: "Project brief", icon: FileText },
  { id: "history", label: "History", icon: History },
] as const;
export type SectionId = (typeof SECTIONS)[number]["id"];

const isSection = (id: string | undefined): id is SectionId => SECTIONS.some((s) => s.id === id);
function parse(path: string): { projectId: string | null; section: SectionId } {
  const [root, id, section] = path.split("/").filter(Boolean);
  return { projectId: root === "projects" && id ? id : null, section: isSection(section) ? section : "overview" };
}
export const useRoute = () => {
  const path = usePathname();
  return { path, ...parse(path) };
};
export const currentRoute = () => parse(window.location.pathname);
export const sectionPath = (id: string, section: SectionId = "overview") => `/projects/${id}/${section}`;
/** Opens a project where it was left. */
export const resumePath = (id: string) => {
  const last = currentUi().opened[id]?.section;
  return sectionPath(id, isSection(last) ? last : "overview");
};

let push: ((path: string) => void) | null = null;
export const bindRouter = (to: (path: string) => void) => {
  push = to;
};

/** Everything under /projects is one page, so moving around in it needs no request and also works offline. */
export function navigate(path: string) {
  if (/^\/projects(\/|$)/.test(window.location.pathname) && /^\/projects(\/|$)/.test(path)) {
    if (path !== window.location.pathname) window.history.pushState(null, "", path);
    window.scrollTo(0, 0);
  } else push?.(path);
}

/** Opens a section of the project on screen. */
export const go = (section: SectionId) => {
  const { projectId } = currentRoute();
  if (projectId) navigate(sectionPath(projectId, section));
};

export function NavLink({ href, onClick, ...rest }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  return (
    <Link
      href={href}
      prefetch={href.startsWith("/projects/") ? false : undefined}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        navigate(href);
      }}
      {...rest}
    />
  );
}
