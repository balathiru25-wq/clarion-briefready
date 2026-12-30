"use client";
import { Suspense, useEffect, type ReactNode } from "react";
import { MotionConfig } from "motion/react";
import { useRouter } from "next/navigation";
import { Activity, Briefcase, Ellipsis, FolderKanban, House, MessageSquareText, Minimize2, Settings, X } from "lucide-react";
import Link from "next/link";
import { DemoLink } from "@/components/demo/DemoLink";
import { Button, buttonClass, IconButton } from "@/components/ui/Button";
import { menuItem, Popover } from "@/components/ui/Popover";
import { Skeleton } from "@/components/ui/Working";
import { comeBackHere, useAccount } from "@/lib/account/session";
import { useOnline } from "@/lib/store/online";
import { actions, holdsExample, useStore } from "@/lib/store/store";
import { currentUi, setUi, useUi } from "@/lib/store/ui";
import { Assistant } from "./Assistant";
import { Boundary } from "./Boundary";
import { bindRouter, NavLink, useRoute } from "./nav";
import { Alerts } from "./Notifications";
import { Palette } from "./Palette";
import { ProjectNav } from "./ProjectNav";
import { SelectionMenu } from "./SelectionMenu";
import { TopNav } from "./TopNav";

export const PAGES = [
  { href: "/workspace", label: "Home", icon: House },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/portfolio", label: "Portfolio", icon: Briefcase },
  { href: "/activity", label: "AI activity", icon: Activity },
] as const;
export const isCurrent = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

/** The address is only known in the browser for a project page, so the frame shows first and fills in. */
export function Shell({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div role="status" aria-label="Opening Brief Ready">
          <div className="h-14 border-b border-line bg-raised" />
          <div className="mx-auto max-w-[1120px] px-4 pt-10 sm:px-8"><Skeleton lines={6} /></div>
        </div>
      }
    >
      <Frame>{children}</Frame>
    </Suspense>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const router = useRouter();
  const ui = useUi();
  const { path, projectId } = useRoute();
  const { projects } = useStore();
  useAccount(); // keeps the session running on every page
  const project = projects.find((p) => p.id === projectId && !p.shelf.deletedAt);

  useEffect(() => bindRouter((to) => router.push(to)), [router]);
  // The example and real work never share a page. A new page reads the real projects.
  useEffect(() => {
    if (holdsExample()) window.location.reload();
  }, []);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setUi({ palette: !currentUi().palette });
      } else if (mod && !e.altKey && e.key === "/") {
        e.preventDefault();
        setUi({ assistant: !currentUi().assistant });
      }
    };
    document.addEventListener("keydown", keys);
    return () => document.removeEventListener("keydown", keys);
  }, []);

  const wide = ui.wide && Boolean(project);
  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}>
      <a href="#main" className="sr-only z-50 rounded-lg bg-accent px-4 py-2 text-on-accent focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to the page</a>
      {!wide && <TopNav path={path} assistant={ui.assistant} />}
      <Banners projectId={project?.id} />
      <div className="flex">
        {project && !wide && <ProjectNav project={project} />}
        <main id="main" tabIndex={-1} data-askable className="@container min-w-0 flex-1 pb-[calc(4rem+env(safe-area-inset-bottom))] outline-none md:pb-0">
          <Boundary key={path} title="This page hit a problem">{children}</Boundary>
        </main>
        {ui.assistant && <Boundary title="The assistant hit a problem"><Assistant /></Boundary>}
      </div>
      {wide && (
        <Button className="fixed right-4 bottom-4 z-30 shadow-pop print:hidden" onClick={() => setUi({ wide: false })}>
          <Minimize2 className="size-4" /> Exit full view
        </Button>
      )}
      {!wide && <BottomNav path={path} assistant={ui.assistant} />}
      <SelectionMenu />
      <Alerts />
      {ui.palette && <Palette />}
    </MotionConfig>
  );
}

/** The same places as in the top bar, within reach of a thumb. Only on phones. */
function BottomNav({ path, assistant }: { path: string; assistant: boolean }) {
  const item = "flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium";
  const link = (p: (typeof PAGES)[number]) => (
    <NavLink key={p.href} href={p.href} aria-current={isCurrent(path, p.href) ? "page" : undefined} className={`${item} ${isCurrent(path, p.href) ? "text-accent-ink" : "text-muted"}`}>
      <p.icon className="size-5" aria-hidden /> {p.label}
    </NavLink>
  );
  return (
    <nav aria-label="Main" className={`fixed inset-x-0 bottom-0 z-30 border-t border-line bg-raised px-1 pb-[env(safe-area-inset-bottom)] md:hidden print:hidden ${assistant ? "max-xl:hidden" : ""}`}>
      <div className="flex">
      {PAGES.slice(0, 2).map(link)}
      <button type="button" aria-pressed={assistant} title="Ask AI (Ctrl /)" onClick={() => setUi({ assistant: !assistant })} className={`${item} ${assistant ? "text-accent-ink" : "text-muted"}`}>
        <MessageSquareText className="size-5" aria-hidden /> Ask AI
      </button>
      <div className="min-w-0 flex-1 [&>div]:h-full">
        <Popover label="More" className="top-auto! right-0 bottom-full mb-2 w-60 p-1.5" button={(p) => <button type="button" className={`${item} w-full ${isMore(path) ? "text-accent-ink" : "text-muted"}`} {...p}><Ellipsis className="size-5" aria-hidden /> More</button>}>
          {(close) => <div onClick={close}><MoreLinks path={path} /></div>}
        </Popover>
      </div>
      </div>
    </nav>
  );
}

const isMore = (path: string) => PAGES.slice(2).some((p) => isCurrent(path, p.href)) || path === "/settings";
/** Pages that are useful now and then. They stay out of the main bar. */
export function MoreLinks({ path }: { path: string }) {
  return (
    <>
      {PAGES.slice(2).map((p) => <NavLink key={p.href} href={p.href} aria-current={isCurrent(path, p.href) ? "page" : undefined} className={menuItem}><p.icon className="size-4 text-muted" aria-hidden /> {p.label}</NavLink>)}
      <Link href="/settings" className={menuItem}><Settings className="size-4 text-muted" aria-hidden /> Settings</Link>
      <DemoLink plain newTab className={menuItem} />
    </>
  );
}

/** Problems that matter on every page. Each one says what happened and what to do. */
function Banners({ projectId }: { projectId?: string }) {
  const store = useStore();
  const online = useOnline();
  const error = projectId && !store.busy[projectId] ? store.errors[projectId] : undefined;
  const row = "flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-line px-4 py-1.5 text-sm sm:px-6 [&>p]:py-1.5";
  return (
    <div aria-live="polite" className="print:hidden">
      {!online && <div className={`${row} bg-warn-tint text-warn`}><p>You are offline. You can keep writing and editing. The AI will be back when the connection is.</p></div>}
      {store.aiConfigured === false && (
        <div className={`${row} bg-warn-tint text-warn`}><p>The AI is not connected, so requests cannot be analysed yet. Your text is saved. If you run this copy, add <code className="font-mono">GEMINI_API_KEY</code> to its server settings and restart it.</p></div>
      )}
      {store.unreadable > 0 && <div className={`${row} bg-warn-tint text-warn`}><p>{store.unreadable === 1 ? "1 saved project" : `${store.unreadable} saved projects`} cannot be opened by this version. Nothing was deleted: the data stays in this browser.</p></div>}
      {store.notice && (
        <div className={`${row} bg-warn-tint text-warn`}>
          <p className="min-w-0 flex-1">{store.notice}</p>
          <IconButton label="Dismiss" onClick={() => actions.notify(null)}><X className="size-4" /></IconButton>
        </div>
      )}
      {projectId && error && (
        <div className={`${row} bg-bad-tint text-bad`}>
          <p className="min-w-0 flex-1 basis-60">{error.message} Your text and earlier results are saved.</p>
          <div className="flex gap-2">
            {error.code === "guest_limit" || error.code === "signed_out" ? (
              <Link href="/sign-in" onClick={comeBackHere} className={buttonClass("secondary")}>Sign in</Link>
            ) : (
              <Button onClick={() => actions.retry(projectId)}>Try again</Button>
            )}
            <IconButton label="Dismiss" onClick={() => actions.dismissError(projectId)}><X className="size-4" /></IconButton>
          </div>
        </div>
      )}
    </div>
  );
}
