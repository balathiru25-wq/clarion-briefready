"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bell as BellIcon, BellOff, X } from "lucide-react";
import { Button, IconButton } from "@/components/ui/Button";
import { Popover } from "@/components/ui/Popover";
import { NOTICE_KINDS, notices, type Notice, type NoticeKind } from "@/lib/agent/events";
import { proposalKey } from "@/lib/agent/interaction";
import { useStore, actions, currentState } from "@/lib/store/store";
import { isQuiet, markRead, setUi, useUi, type Ui } from "@/lib/store/ui";
import { ago } from "@/lib/time";
import { navigate, sectionPath, useRoute } from "./nav";

function useNotices() {
  const { projects, errors } = useStore();
  const ui = useUi();
  const all = notices(projects, errors).filter((n) => !ui.muted.includes(n.kind));
  const read = new Set(ui.read);
  return { ui, all, unread: all.filter((n) => !read.has(n.id)), calm: ui.focus || isQuiet(ui.quiet) };
}

const open = (n: Notice) => {
  markRead([n.id]);
  navigate(sectionPath(n.projectId, n.section));
};

/** Settles one change without leaving the page. Anything that needs more thought opens the project. */
function Act({ notice: n, onOpen }: { notice: Notice; onOpen: () => void }) {
  const busy = Boolean(useStore().busy[n.projectId]);
  if (n.kind === "problem") return <Button disabled={busy} onClick={() => { markRead([n.id]); actions.retry(n.projectId); }}>Try again</Button>;
  if (!n.proposal) return null;
  const settle = (agreed: boolean) => {
    markRead([n.id]);
    const project = currentState().projects.find((p) => p.id === n.projectId);
    if (project) actions.settleProposal(n.projectId, n.proposal!.id, agreed, proposalKey(project, n.proposal!));
  };
  return (
    <>
      <Button disabled={busy} onClick={() => settle(true)}>{n.proposal.kind === "doubt" ? "Mark as unclear" : "Approve"}</Button>
      <Button variant="ghost" disabled={busy} onClick={() => settle(false)}>{n.proposal.kind === "doubt" ? "Keep it" : "Turn down"}</Button>
      <Button variant="ghost" onClick={onOpen}>See why</Button>
    </>
  );
}

export function Bell() {
  const { ui, all, unread, calm } = useNotices();
  const shown = calm ? 0 : unread.length;
  return (
    <Popover
      label="Notifications"
      className="fixed! inset-x-2 top-14! sm:absolute! sm:top-full! sm:right-0 sm:left-auto sm:w-[26rem]"
      button={(p) => (
        <IconButton label={calm ? "Notifications, quiet for now" : shown ? `Notifications, ${shown} unread` : "Notifications"} {...p}>
          {calm ? <BellOff className="size-[18px]" /> : <BellIcon className="size-[18px]" />}
          {shown > 0 && <span className="absolute top-1.5 right-1 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[11px] font-semibold text-on-accent sm:top-0.5 sm:right-0.5">{shown > 9 ? "9+" : shown}</span>}
        </IconButton>
      )}
    >
      {(close) => <Panel ui={ui} all={all} unread={unread} close={close} />}
    </Popover>
  );
}

function Panel({ ui, all, unread, close }: { ui: Ui; all: Notice[]; unread: Notice[]; close: () => void }) {
  const [filter, setFilter] = useState<"unread" | "approval" | "all">(unread.length ? "unread" : "all");
  const [choosing, setChoosing] = useState(false);
  const list = filter === "all" ? all : filter === "unread" ? unread : all.filter((n) => n.kind === "approval");
  const ids = new Set(unread.map((n) => n.id));
  const groups = [...new Set(list.map((n) => n.projectId))].map((id) => list.filter((n) => n.projectId === id));
  return (
    <div className="text-sm">
      <div className="flex items-center justify-between gap-2 px-4 pt-3">
        <h2 className="text-[15px] font-semibold">Notifications</h2>
        <button type="button" onClick={() => setChoosing(!choosing)} aria-expanded={choosing} className="min-h-9 rounded-md px-2 text-[13px] font-medium text-accent-ink hover:bg-panel">{choosing ? "Done" : "Preferences"}</button>
      </div>
      {choosing ? (
        <NoticePreferences />
      ) : (
        <>
          <div className="flex items-center gap-1 border-b border-line px-3 py-2">
            {([["unread", `Unread ${unread.length || ""}`], ["approval", "Approvals"], ["all", "All"]] as const).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)} className={`min-h-9 rounded-md px-2.5 text-[13px] font-medium sm:min-h-8 ${filter === id ? "bg-panel text-ink" : "text-muted hover:text-ink"}`}>{label.trim()}</button>
            ))}
            {unread.length > 0 && <button type="button" onClick={() => markRead(unread.map((n) => n.id))} className="ml-auto min-h-9 rounded-md px-2 text-[13px] text-muted hover:text-ink">Mark all read</button>}
          </div>
          {ui.focus && <p className="bg-panel px-4 py-2 text-[13px] text-muted">Focus mode is on. Nothing will interrupt you.</p>}
          {groups.length === 0 && <p className="px-4 py-8 text-center text-muted">{filter === "unread" ? "You have seen everything." : filter === "approval" ? "Nothing is waiting for your approval." : "Nothing yet. Updates from your projects appear here."}</p>}
          {groups.map((g) => (
            <section key={g[0].projectId} className="border-b border-line py-2 last:border-0">
              <h3 className="truncate px-4 pt-1 text-[13px] font-medium text-muted">{g[0].project}</h3>
              <ul>
                {g.map((n) => {
                  const go = () => { close(); open(n); };
                  return (
                    <li key={n.id} className="px-2">
                      <button type="button" onClick={go} className="flex w-full items-start gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-panel">
                        <span className={`mt-1.5 size-2 shrink-0 rounded-full ${ids.has(n.id) ? (n.high ? "bg-bad" : "bg-accent") : "bg-transparent"}`} aria-label={ids.has(n.id) ? "Unread" : undefined} />
                        <span className="min-w-0 flex-1">
                          <span className={`line-clamp-2 leading-snug [overflow-wrap:anywhere] ${ids.has(n.id) ? "font-medium" : ""}`}>{n.title}</span>
                          {n.detail && <span className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-muted">{n.detail}</span>}
                          <span className="mt-0.5 block text-[13px] text-muted">{n.high && <span className="text-bad">Priority. </span>}{ago(n.at)}</span>
                        </span>
                      </button>
                      {(n.proposal || n.kind === "problem") && <div className="flex flex-wrap gap-1.5 pt-0.5 pb-2 pl-6"><Act notice={n} onOpen={go} /></div>}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </>
      )}
    </div>
  );
}

const Check = ({ checked, onChange, children }: { checked: boolean; onChange: (on: boolean) => void; children: string }) => (
  <label className="flex min-h-11 items-center gap-3 sm:min-h-8">
    <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-accent" /> {children}
  </label>
);

export function NoticePreferences() {
  const { muted, focus, quiet } = useUi();
  const time = "min-h-10 rounded-lg border border-line bg-raised px-2 text-sm disabled:opacity-50 sm:min-h-8";
  return (
    <div className="space-y-4 px-4 pt-2 pb-4 text-sm">
      <fieldset>
        <legend className="mb-1 font-medium">Tell me about</legend>
        {(Object.keys(NOTICE_KINDS) as NoticeKind[]).map((k) => (
          <Check key={k} checked={!muted.includes(k)} onChange={(on) => setUi({ muted: on ? muted.filter((m) => m !== k) : [...muted, k] })}>{NOTICE_KINDS[k]}</Check>
        ))}
      </fieldset>
      <div>
        <Check checked={focus} onChange={(on) => setUi({ focus: on })}>Focus mode: no counts and no alerts</Check>
        <Check checked={quiet.on} onChange={(on) => setUi({ quiet: { ...quiet, on } })}>Quiet hours</Check>
        <div className="flex flex-wrap items-center gap-2 pl-7 text-muted">
          <label>From <input type="time" disabled={!quiet.on} value={quiet.from} onChange={(e) => setUi({ quiet: { ...quiet, from: e.target.value } })} className={time} /></label>
          <label>to <input type="time" disabled={!quiet.on} value={quiet.to} onChange={(e) => setUi({ quiet: { ...quiet, to: e.target.value } })} className={time} /></label>
        </div>
      </div>
      <p className="text-[13px] text-muted">These choices are kept in this browser.</p>
    </div>
  );
}

/** A short alert for something important in a project that is not on screen. */
export function Alerts() {
  const { ui, unread, calm } = useNotices();
  const { projectId } = useRoute();
  const { ready } = useStore();
  const known = useRef<Set<string> | null>(null);
  const [shown, setShown] = useState<Notice | null>(null);
  const urgent = unread.filter((n) => n.high);
  const key = urgent.map((n) => n.id).join();

  useEffect(() => {
    if (!ready || !ui.ready) return;
    const ids = key ? key.split(",") : [];
    const first = known.current === null;
    const fresh = ids.filter((id) => !known.current?.has(id));
    known.current = new Set([...(known.current ?? []), ...ids]);
    if (first || calm) return; // what was already there is in the bell, not news
    const next = urgent.find((n) => fresh.includes(n.id) && n.projectId !== projectId);
    if (!next) return;
    const show = setTimeout(() => setShown(next), 0);
    const hide = setTimeout(() => setShown(null), 9000);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new event should start an alert
  }, [key, ready, ui.ready]);

  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-4 z-40 flex justify-end sm:right-4 sm:left-auto print:hidden">
      <AnimatePresence>
        {shown && unread.some((n) => n.id === shown.id) && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ type: "spring", stiffness: 420, damping: 34 }} className="pointer-events-auto w-full max-w-sm rounded-xl border border-line bg-raised p-3 text-sm shadow-pop">
            <div className="flex items-start gap-2">
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => { open(shown); setShown(null); }}>
                <span className="block truncate text-[13px] text-muted">{shown.project}</span>
                <span className="mt-0.5 line-clamp-2 font-medium">{shown.title}</span>
              </button>
              <IconButton label="Close" className="-mt-1 -mr-1" onClick={() => setShown(null)}><X className="size-4" /></IconButton>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
