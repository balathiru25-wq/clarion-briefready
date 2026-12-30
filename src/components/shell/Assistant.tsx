"use client";
import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import Link from "next/link";
import { History, Plus, Quote as QuoteIcon, Trash2, X } from "lucide-react";
import { Button, buttonClass, IconButton } from "@/components/ui/Button";
import { Composer } from "@/components/ui/Composer";
import { menuItem, Popover } from "@/components/ui/Popover";
import { Quote } from "@/components/ui/Quote";
import { Dots } from "@/components/ui/Working";
import { useTask } from "@/components/account/useTask";
import { isLive } from "@/lib/agent/events";
import { remember, useAccount } from "@/lib/account/session";
import type { AssistOutput } from "@/lib/assist/run";
import { clientMessages, type Project } from "@/lib/state/project";
import { chatActions, useChats, type Turn } from "@/lib/store/chat";
import { actions, useStore } from "@/lib/store/store";
import { currentUi, setUi, useUi } from "@/lib/store/ui";
import { ago } from "@/lib/time";
import { findSource } from "@/lib/validation/evidence";
import { navigate, sectionPath, SECTIONS, useRoute, type SectionId } from "./nav";

// Questions that fit what is on screen. Each one is sent as it is, like anything typed.
const STARTERS: Record<SectionId, string[]> = {
  overview: ["What should I settle first, and why?", "Can I start on anything yet?"],
  requirements: ["Which confirmed points could still be misread?", "What has the client not mentioned at all?"],
  alignment: ["Where am I assuming the most?", "Which difference would cause the most rework?"],
  clarifications: ["Which question matters most right now?", "What can I decide without asking the client?"],
  preview: ["Which open points are hard to put into words?", "Make a preview for the client"],
  engineering: ["What technical choices depend on the client?", "What would take the most effort here?"],
  brief: ["Is anything in this brief not backed by the client?", "What is still missing before I can approve this?"],
  history: ["What has changed since the first request?", "Which decisions did I make myself?"],
};

export function Assistant() {
  const { projects } = useStore();
  const ui = useUi();
  const chats = useChats();
  const { projectId, section } = useRoute();
  const [picked, setPicked] = useState<string | null>(null);
  const [chatId, setChatId] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);

  const live = projects.filter(isLive).toSorted((a, b) => (ui.opened[b.id]?.at ?? b.updatedAt).localeCompare(ui.opened[a.id]?.at ?? a.updatedAt));
  const project = live.find((p) => p.id === (projectId ?? picked)) ?? (projectId ? undefined : live[0]);
  const mine = chats.filter((c) => c.projectId === project?.id);
  const chat = chatId === "new" ? undefined : (mine.find((c) => c.id === chatId) ?? mine[0]);
  const asking = chat?.turns.some((t) => t.status === "asking");
  const ready = Boolean(project && project.revision > 0);

  const ask = (question: string) => {
    if (!project || !ready || asking) return;
    setChatId(chatActions.ask(project, question.slice(0, 500), { chatId: chat?.id, selection: ui.selection, view: projectId ? SECTIONS.find((s) => s.id === section)?.label : "Home" }));
    setUi({ selection: "" });
  };

  // A question chosen elsewhere, from selected text or the search box, is asked once the panel is open.
  const waiting = ui.asking;
  useEffect(() => {
    if (!waiting || !ready || asking) return;
    const timer = setTimeout(() => {
      if (currentUi().asking !== waiting) return;
      setUi({ asking: "" });
      ask(waiting);
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- asks once for each question handed over
  }, [waiting, ready, asking]);

  useEffect(() => panel.current?.querySelector("textarea")?.focus({ preventScroll: true }), []);
  const count = chat?.turns.length ?? 0;
  // The braces matter: newer browsers return a promise from scrollTo, and an effect may only return a clean-up.
  useEffect(() => {
    end.current?.parentElement?.scrollTo({ top: end.current.offsetTop, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [count, asking, chat?.id]);

  return (
    <motion.aside
      ref={panel}
      aria-label="Ask AI"
      initial={{ opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      onKeyDown={(e) => e.key === "Escape" && !e.defaultPrevented && setUi({ assistant: false })}
      className="fixed inset-0 z-40 flex h-dvh flex-col border-l border-line bg-raised sm:left-auto sm:w-[400px] sm:shadow-pop xl:sticky xl:top-14 xl:z-10 xl:h-[calc(100dvh-3.5rem)] xl:shrink-0 xl:shadow-none print:hidden"
    >
      <div className="flex items-center gap-1 border-b border-line py-1.5 pr-1.5 pl-4">
        <h2 className="flex-1 text-[15px] font-semibold">Ask AI</h2>
        {mine.length > 0 && (
          <>
            <IconButton label="New conversation" onClick={() => setChatId("new")}><Plus className="size-4" /></IconButton>
            <Popover label="Earlier conversations" className="right-0 w-72 p-1.5" button={(p) => <IconButton label="Earlier conversations" {...p}><History className="size-4" /></IconButton>}>
              {(close) => mine.map((c) => (
                <div key={c.id} className="flex items-center">
                  <button type="button" onClick={() => { setChatId(c.id); close(); }} className={`${menuItem} min-w-0 flex-1 ${c.id === chat?.id ? "bg-panel" : ""}`}>
                    <span className="min-w-0 flex-1"><span className="block truncate">{c.turns[0]?.question ?? "Empty"}</span><span className="block text-[13px] text-muted">{ago(c.at)}</span></span>
                  </button>
                  <IconButton label={`Delete the conversation “${c.turns[0]?.question ?? ""}”`} onClick={() => chatActions.remove(c.id)}><Trash2 className="size-4" /></IconButton>
                </div>
              ))}
            </Popover>
          </>
        )}
        <IconButton label="Close" onClick={() => setUi({ assistant: false })}><X className="size-4" /></IconButton>
      </div>

      {!project ? (
        <p className="p-4 text-[15px] leading-relaxed text-muted">The assistant answers from a project&apos;s own records. Paste a client&apos;s request on the home page first, then ask away.</p>
      ) : (
        <>
          <div className="border-b border-line px-4 py-2 text-[13px] text-muted">
            {projectId ? (
              <p className="truncate">About <span className="font-medium text-ink">{project.title}</span></p>
            ) : (
              <label className="flex items-center gap-2">About
                <select value={project.id} onChange={(e) => { setPicked(e.target.value); setChatId(null); }} className="min-h-9 min-w-0 flex-1 rounded-md border border-line bg-raised px-2 text-sm text-ink">
                  {live.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                </select>
              </label>
            )}
          </div>
          <div className="relative min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-4 py-4" aria-live="polite">
            {!chat && (
              <div>
                <p className="text-[15px] leading-relaxed text-muted">
                  {ready ? "It knows this project, what you have on screen, and any text you select. It can suggest an action, and you press the button." : "This project has not been analysed yet, so there is nothing to answer from."}
                </p>
                {ready && (
                  <ul className="mt-4 divide-y divide-line border-y border-line">
                    {STARTERS[projectId ? section : "overview"].map((q) => <li key={q}><button type="button" onClick={() => ask(q)} className="min-h-11 w-full py-2.5 text-left text-[15px] text-accent-ink hover:underline">{q}</button></li>)}
                  </ul>
                )}
              </div>
            )}
            {chat?.turns.map((t) => <Exchange key={t.id} project={project} chatId={chat.id} turn={t} onRetry={() => { chatActions.removeTurn(chat.id, t.id); setUi({ selection: t.selection ?? "" }); setTimeout(() => ask(t.question), 0); }} />)}
            <div ref={end} />
          </div>
          <div className="border-t border-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {ui.selection && (
              <div className="mb-2 flex items-start gap-2 rounded-lg bg-panel py-1 pr-1 pl-3 text-sm">
                <QuoteIcon className="mt-2 size-3.5 shrink-0 text-accent-ink" aria-hidden />
                <p className="line-clamp-2 min-w-0 flex-1 py-1.5 [overflow-wrap:anywhere]">{ui.selection}</p>
                <IconButton label="Remove the selected text" onClick={() => setUi({ selection: "" })}><X className="size-4" /></IconButton>
              </div>
            )}
            <Composer chat label="Your question" hideLabel draftKey={`ask.${project.id}`} max={500} rows={1} placeholder={ui.selection ? "What do you want to know about this?" : "Ask, or say what you want done"} submitLabel="Ask" disabled={!ready || asking} onSubmit={ask} />
          </div>
        </>
      )}
    </motion.aside>
  );
}

function Exchange({ project, chatId, turn: t, onRetry }: { project: Project; chatId: string; turn: Turn; onRetry: () => void }) {
  const screen = SECTIONS.find((s) => s.id === t.output?.open);
  const { projectId, section } = useRoute();
  const show = (quote: string) => {
    setUi({ evidence: { messageId: findSource(clientMessages(project), quote)?.id, quote }, ...(window.innerWidth < 1280 ? { assistant: false } : {}) });
    navigate(sectionPath(project.id, "requirements"));
  };
  return (
    <article>
      {t.selection && <p className="mb-1 line-clamp-2 border-l-2 border-accent pl-2.5 text-sm text-muted">{t.selection}</p>}
      <h3 className="text-[15px] font-medium [overflow-wrap:anywhere]">{t.question}</h3>
      {t.status === "asking" && (
        <div className="mt-2 flex items-center gap-3 text-sm text-muted"><Dots /> Looking through the project <Button variant="ghost" onClick={() => chatActions.stop(t.id)}>Stop</Button></div>
      )}
      {(t.status === "failed" || t.status === "stopped") && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <p className={t.status === "failed" ? "text-bad" : "text-muted"}>{t.error ?? "Stopped before there was an answer."}</p>
          <Button onClick={onRetry}>Ask again</Button>
        </div>
      )}
      {t.output && (
        <div className="mt-1.5 space-y-2.5">
          <p className="text-[15px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{t.output.answer}</p>
          {t.output.quotes.length > 0 && (
            <ul className="space-y-1">{t.output.quotes.map((q) => <li key={q}><button type="button" title="Show where the client said this" onClick={() => show(q)} className="rounded text-left hover:bg-accent-tint"><Quote>{q}</Quote></button></li>)}</ul>
          )}
          <Suggested project={project} action={t.output.action} acted={Boolean(t.acted)} onActed={() => chatActions.acted(chatId, t.id)} />
          {screen && !(projectId === project.id && section === screen.id) && <Button variant="ghost" className="-ml-3.5 text-accent-ink!" onClick={() => navigate(sectionPath(project.id, screen.id))}>Open {screen.label}</Button>}
        </div>
      )}
    </article>
  );
}

/** One thing the assistant offers to do. Nothing happens until the freelancer presses it. */
function Suggested({ project, action, acted, onActed }: { project: Project; action?: AssistOutput["action"]; acted: boolean; onActed: () => void }) {
  const busy = Boolean(useStore().busy[project.id]);
  const account = useAccount();
  const task = useTask();
  if (!action || action.type === "none") return null;
  const { type, topic, value } = action;
  const point = project.facts.find((f) => f.topic === topic)?.text ?? "";
  if (type === "remember" && account.status !== "member") {
    return <p className="text-sm text-muted">Remembering how you like to work needs an account. <Link href="/sign-in" className="font-medium text-accent-ink underline underline-offset-4">Sign in</Link></p>;
  }
  const open = (section: SectionId, start: (id: string) => void) => () => {
    start(project.id);
    navigate(sectionPath(project.id, section));
  };
  const does: Record<Exclude<typeof type, "none">, { label: string; note?: string; run: () => void }> = {
    investigate: { label: "Investigate the open points", run: open("overview", actions.investigate) },
    plan_message: { label: "Draft the message", note: "Nothing is sent. You check the draft first.", run: open("clarifications", actions.createPlan) },
    write_brief: { label: project.brief ? "Update the brief" : "Write the brief", run: open("brief", actions.writeBrief) },
    make_preview: { label: "Make the preview", run: open("preview", actions.createPreview) },
    set_risk: { label: `Mark as “${{ blocking: "settle first", judgement: "my choice", deferrable: "can wait" }[value] ?? value}”`, note: point, run: () => actions.setRisk(project.id, topic, value as "blocking") },
    decide: { label: "Save as my decision", note: value, run: () => actions.decide(project.id, topic, value) },
    remember: { label: "Remember this", note: value, run: () => void task.run(() => remember(value, "suggested")) },
  };
  const { label, note, run } = does[type];
  return (
    <div className="rounded-lg border border-line p-3">
      {note && <p className="mb-2 text-[15px] leading-snug [overflow-wrap:anywhere]">{note}</p>}
      {task.error && <p role="alert" className="mb-2 text-sm text-bad">{task.error}</p>}
      {acted && !task.error ? <p className="text-sm font-medium text-good">Done</p> : <button type="button" disabled={(busy && type !== "remember") || task.busy} onClick={() => { run(); onActed(); }} className={buttonClass("primary")}>{label}</button>}
    </div>
  );
}
