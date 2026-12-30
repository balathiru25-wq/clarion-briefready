"use client";
import { useState } from "react";
import { Archive, ArchiveRestore, Copy, Ellipsis, LayoutGrid, List, Pencil, Pin, PinOff, Plus, Search, Trash2, Undo2 } from "lucide-react";
import { Tilt } from "@/components/art/Tilt";
import { NavLink, navigate, resumePath, sectionPath } from "@/components/shell/nav";
import { Button, buttonClass, IconButton } from "@/components/ui/Button";
import { Page } from "@/components/ui/Page";
import { menuItem, Popover } from "@/components/ui/Popover";
import { Skeleton, WORKING } from "@/components/ui/Working";
import { isLive, STATE_LABELS, stateOf, type ProjectState } from "@/lib/agent/events";
import { nextStep } from "@/lib/agent/workspace";
import { factsWith, openFacts } from "@/lib/export/text";
import { pendingProposals, type Project } from "@/lib/state/project";
import { actions, useStore } from "@/lib/store/store";
import { setUi, useUi } from "@/lib/store/ui";
import { ago } from "@/lib/time";
import { StateMark } from "./ProjectLine";

type Filter = "all" | ProjectState | "pinned" | "recent" | "archived" | "deleted";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "attention", label: STATE_LABELS.attention },
  { id: "waiting", label: STATE_LABELS.waiting },
  { id: "ready", label: STATE_LABELS.ready },
  { id: "recent", label: "Recently opened" },
  { id: "pinned", label: "Pinned" },
  { id: "archived", label: "Archived" },
  { id: "deleted", label: "Deleted" },
];
const WEEK = 7 * 24 * 60 * 60_000;

export function Inbox() {
  const { projects, ready } = useStore();
  const ui = useUi();
  const [filter, setFilter] = useState<Filter>("all");
  const [kind, setKind] = useState("");
  const [query, setQuery] = useState("");
  const [week] = useState(() => new Date(Date.now() - WEEK).toISOString());
  const opened = (p: Project) => ui.opened[p.id]?.at ?? "";

  const inside: Record<Filter, (p: Project) => boolean> = {
    all: isLive,
    attention: (p) => isLive(p) && stateOf(p) === "attention",
    waiting: (p) => isLive(p) && stateOf(p) === "waiting",
    ready: (p) => isLive(p) && stateOf(p) === "ready",
    recent: (p) => isLive(p) && opened(p) > week,
    pinned: (p) => isLive(p) && p.shelf.pinned,
    archived: (p) => Boolean(p.shelf.archivedAt) && !p.shelf.deletedAt,
    deleted: (p) => Boolean(p.shelf.deletedAt),
  };
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const order = {
    recent: (a: Project, b: Project) => (opened(b) || b.updatedAt).localeCompare(opened(a) || a.updatedAt),
    name: (a: Project, b: Project) => a.title.localeCompare(b.title),
    created: (a: Project, b: Project) => b.createdAt.localeCompare(a.createdAt),
  }[ui.sort];
  const list = projects
    .filter(inside[filter])
    .filter((p) => !kind || p.kind === kind)
    .filter((p) => words.every((w) => `${p.title} ${p.kind} ${p.details.map((d) => d.value).join(" ")} ${p.messages.map((m) => m.text).join(" ")}`.toLowerCase().includes(w)))
    .toSorted((a, b) => Number(b.shelf.pinned) - Number(a.shelf.pinned) || order(a, b));
  const kinds = [...new Set(projects.map((p) => p.kind).filter(Boolean))];
  const select = "min-h-11 rounded-lg border border-line bg-raised px-2.5 text-sm sm:min-h-9";

  return (
    <Page title="Projects" actions={<NavLink href="/workspace" className={buttonClass("primary")}><Plus className="size-4" /> New project</NavLink>}>
      <div className="flex flex-wrap gap-1 border-b border-line pb-3" role="group" aria-label="Show">
        {FILTERS.map((f) => {
          const count = projects.filter(inside[f.id]).length;
          if (count === 0 && f.id !== "all" && f.id !== filter) return null;
          return (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)} className={`min-h-11 rounded-lg px-3 text-sm font-medium transition-colors sm:min-h-8 ${filter === f.id ? "bg-accent-tint text-accent-ink" : "text-muted hover:bg-panel hover:text-ink"}`}>
              {f.label} <span className="ml-0.5 font-normal tabular-nums">{count}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label className="flex min-h-11 min-w-0 flex-1 basis-56 items-center gap-2 rounded-lg border border-line bg-raised px-3 focus-within:border-accent-ink sm:min-h-9 sm:max-w-sm">
          <Search className="size-4 shrink-0 text-muted" aria-hidden />
          <input type="search" aria-label="Search projects" placeholder="Search titles, details and messages" value={query} onChange={(e) => setQuery(e.target.value)} className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted sm:text-sm" />
        </label>
        {kinds.length > 1 && <select aria-label="Kind of project" value={kind} onChange={(e) => setKind(e.target.value)} className={select}><option value="">Every kind</option>{kinds.map((k) => <option key={k}>{k}</option>)}</select>}
        <select aria-label="Sort by" value={ui.sort} onChange={(e) => setUi({ sort: e.target.value as typeof ui.sort })} className={select}><option value="recent">Last opened</option><option value="created">Newest</option><option value="name">Name</option></select>
        <div className="flex">
          <IconButton label="Show as a list" aria-pressed={ui.view === "list"} className={ui.view === "list" ? "bg-panel text-ink" : ""} onClick={() => setUi({ view: "list" })}><List className="size-4" /></IconButton>
          <IconButton label="Show as cards" aria-pressed={ui.view === "cards"} className={ui.view === "cards" ? "bg-panel text-ink" : ""} onClick={() => setUi({ view: "cards" })}><LayoutGrid className="size-4" /></IconButton>
        </div>
      </div>

      {!ready ? (
        <div role="status" aria-label="Opening your projects" className="mt-8"><Skeleton lines={6} /></div>
      ) : list.length === 0 ? (
        <div className="py-16 text-center">
          <p className="font-medium">{query || kind ? "No project matches" : filter === "all" ? "No projects yet" : "Nothing here"}</p>
          <p className="mt-1 text-[15px] text-muted">{query || kind ? "Try fewer words, or clear the filters." : filter === "all" ? "Paste a client's request on the home page to start one." : "Projects appear here as they change."}</p>
          {(query || kind) && <Button className="mt-4" onClick={() => { setQuery(""); setKind(""); }}>Clear the search</Button>}
        </div>
      ) : (
        <ul className={ui.view === "cards" ? "mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3" : "mt-4 divide-y divide-line sheet-paper"}>
          {list.map((p) => <Row key={p.id} project={p} card={ui.view === "cards"} opened={opened(p)} />)}
        </ul>
      )}
    </Page>
  );
}

function Row({ project: p, card, opened }: { project: Project; card: boolean; opened: string }) {
  const busy = useStore().busy[p.id];
  const [step, setStep] = useState<"rename" | "copy" | "erase" | null>(null);
  const gone = Boolean(p.shelf.deletedAt);
  const waiting = pendingProposals(p).length;
  const facts = p.revision ? `${factsWith(p, "confirmed").length} confirmed, ${openFacts(p).length} open${waiting ? `, ${waiting} to approve` : ""}` : "Not analysed yet";

  if (step === "rename") {
    return (
      <li className={card ? "rounded-lg border border-line bg-raised p-4" : "p-3"}>
        <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); const title = String(new FormData(e.currentTarget).get("title")).trim(); if (title) actions.rename(p.id, title); setStep(null); }}>
          <input name="title" aria-label="Project name" autoFocus defaultValue={p.title} maxLength={90} onKeyDown={(e) => e.key === "Escape" && setStep(null)} className="min-h-11 min-w-0 flex-1 basis-56 rounded-lg border border-line bg-raised px-3 text-base sm:min-h-9 sm:text-[15px]" />
          <Button type="submit" variant="primary">Rename</Button>
          <Button variant="ghost" onClick={() => setStep(null)}>Cancel</Button>
        </form>
      </li>
    );
  }
  if (step === "copy" || step === "erase") {
    const duplicate = (withClient: boolean) => { const id = actions.duplicate(p.id, withClient); setStep(null); if (id) navigate(sectionPath(id)); };
    return (
      <li className={`${card ? "rounded-lg border border-line" : ""} ${step === "erase" ? "bg-bad-tint" : "bg-raised"} p-4 text-[15px]`}>
        <p className="font-medium">{step === "copy" ? `Duplicate “${p.title}”` : `Delete “${p.title}” for good?`}</p>
        <p className="mt-0.5 text-sm text-muted">{step === "copy" ? "By default only the kind of project and your agent settings are copied. Nothing the client wrote comes along." : "The messages, decisions and brief are removed from this browser and your account. This cannot be undone."}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {step === "copy" ? <><Button variant="primary" onClick={() => duplicate(false)}>Without client information</Button><Button onClick={() => duplicate(true)}>Copy everything</Button></> : <Button onClick={() => { actions.remove(p.id); setStep(null); }} className="text-bad!">Delete for good</Button>}
          <Button variant="ghost" onClick={() => setStep(null)}>Cancel</Button>
        </div>
      </li>
    );
  }

  const menu = gone ? (
    <div className="flex shrink-0">
      <Button variant="ghost" onClick={() => actions.shelve(p.id, { deletedAt: null })}><Undo2 className="size-4" /> Restore</Button>
      <IconButton label={`Delete ${p.title} for good`} onClick={() => setStep("erase")}><Trash2 className="size-4" /></IconButton>
    </div>
  ) : (
    <Popover label={`Options for ${p.title}`} className="right-0 w-52 p-1.5" button={(b) => <IconButton label={`Options for ${p.title}`} {...b}><Ellipsis className="size-4" /></IconButton>}>
      {(close) => (
        <div onClick={close}>
          <button type="button" className={menuItem} onClick={() => actions.shelve(p.id, { pinned: !p.shelf.pinned })}>{p.shelf.pinned ? <PinOff className="size-4 text-muted" /> : <Pin className="size-4 text-muted" />} {p.shelf.pinned ? "Unpin" : "Pin"}</button>
          <button type="button" className={menuItem} onClick={() => setStep("rename")}><Pencil className="size-4 text-muted" /> Rename</button>
          <button type="button" className={menuItem} onClick={() => setStep("copy")}><Copy className="size-4 text-muted" /> Duplicate</button>
          <button type="button" className={menuItem} onClick={() => actions.shelve(p.id, { archivedAt: p.shelf.archivedAt ? null : new Date().toISOString() })}>{p.shelf.archivedAt ? <ArchiveRestore className="size-4 text-muted" /> : <Archive className="size-4 text-muted" />} {p.shelf.archivedAt ? "Move back" : "Archive"}</button>
          <button type="button" className={`${menuItem} text-bad`} onClick={() => actions.shelve(p.id, { deletedAt: new Date().toISOString() })}><Trash2 className="size-4" /> Delete</button>
        </div>
      )}
    </Popover>
  );
  const title = <span className="flex items-center gap-1.5"><span className={`font-medium [overflow-wrap:anywhere] ${card ? "line-clamp-2" : "truncate"}`}>{p.title}</span>{p.shelf.pinned && <Pin className="size-3 shrink-0 text-muted" aria-label="Pinned" />}</span>;
  const doing = busy ? WORKING[busy] : gone ? "Deleted. You can still restore it" : nextStep(p).title;

  if (card) {
    return (
      <li className="relative perspective-(--depth) has-[[role=dialog]]:z-20">
        <Tilt degrees={3} className="doc flex h-full min-h-44 flex-col p-5 pr-6">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1 pt-1.5">{gone ? title : <NavLink href={resumePath(p.id)} className="hover:text-accent-ink">{title}</NavLink>}</div>
          {menu}
        </div>
        <p className="mt-1 flex-1 text-[15px] text-muted">{doing}</p>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted">{!gone && <StateMark project={p} />}<span>{facts}</span></div>
        </Tilt>
      </li>
    );
  }
  const body = (
    <>
      <span className="min-w-0 flex-1 basis-60">{title}<span className="mt-0.5 block truncate text-sm text-muted">{doing}</span></span>
      <span title={p.kind} className="hidden w-36 truncate text-sm text-muted lg:block">{p.kind}</span>
      <span className="hidden w-44 text-sm text-muted tabular-nums md:block">{facts}</span>
      {!gone && <span className="sm:w-40"><StateMark project={p} /></span>}
      <span className="hidden w-24 text-right text-sm text-muted sm:block">{ago(opened || p.updatedAt)}</span>
    </>
  );
  const row = "flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 rounded-lg px-4 py-3 sm:flex-nowrap";
  return <li className="flex items-center pr-2 transition-colors hover:bg-page">{gone ? <div className={row}>{body}</div> : <NavLink href={resumePath(p.id)} className={row}>{body}</NavLink>}{menu}</li>;
}
