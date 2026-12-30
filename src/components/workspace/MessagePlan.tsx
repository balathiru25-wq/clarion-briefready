"use client";
import { useEffect, useId, useState } from "react";
import { SignInToShare } from "@/components/account/AccountStatus";
import { WorkPrompts } from "@/components/account/WorkPrompts";
import { Button } from "@/components/ui/Button";
import { canShare, useAccount } from "@/lib/account/session";
import { noteRouteChange } from "@/lib/account/suggest";
import { copyText, openFacts } from "@/lib/export/text";
import { isClientOnly } from "@/lib/plan/check";
import { messageFlaws, planMessage, safeStart, waitingFor, type PlannedMessage } from "@/lib/plan/flow";
import { reviewRef } from "@/lib/agent/interaction";
import { currentLayout } from "@/lib/preview/adapt";
import { grounded } from "@/lib/preview/basis";
import { packPreview, withoutNotes } from "@/lib/share/link";
import type { PlanItem, Project, Route } from "@/lib/state/project";
import { actions, type Busy } from "@/lib/store/store";

const ROUTES: Record<Route, string> = { decide: "I decide", show: "Show them", ask: "Ask them", leave: "Leave open" };
const box = "field-sizing-content block w-full resize-none rounded-lg border border-line bg-raised px-3 py-2 text-base leading-relaxed sm:text-[15px]";

export function MessagePlan({ project, busy }: { project: Project; busy?: Busy }) {
  const waiting = waitingFor(project);
  const { plan } = project;
  if (project.revision === 0) return null;
  if (plan?.stage === "stalled") return <SafeStart project={project} />;
  if (waiting && !plan?.draft) return <Waiting project={project} busy={busy} text={waiting.text} />;
  if (!plan) {
    return openFacts(project).length === 0 ? null : (
      <section className="rounded-lg border border-line bg-raised p-4 sm:p-5">
        <h2 className="text-[17px] font-semibold tracking-[-0.01em]">One message to the client</h2>
        <p className="mt-1 mb-4 max-w-[60ch] text-[15px] leading-relaxed text-muted">
          Sorts every open point into what you can decide, what to show and what only the client knows. You check it before it goes anywhere.
        </p>
        <Button variant="primary" disabled={Boolean(busy)} onClick={() => actions.createPlan(project.id)}>
          Plan the message
        </Button>
      </section>
    );
  }
  return <Draft project={project} busy={busy} />;
}

function Draft({ project, busy }: { project: Project; busy?: Busy }) {
  const plan = project.plan!;
  const first = plan.stage === "first";
  const flaws = messageFlaws(project);
  const [link, setLink] = useState<{ key: string; url: string }>({ key: "", url: "" });
  const shown = flaws.map((f) => f.id).join();
  const surface = project.preview?.surface ?? "cards";
  const [tap, setTap] = useState(true);
  // The same questions can be answered by tapping, so the client does not have to type.
  const asked = JSON.stringify(plan.stage === "which" ? [] : planMessage(project).questions.map((q) => ({ question: q.question.trim(), options: q.options })));
  const key = shown || (tap && asked !== "[]") ? `${shown}|${asked}` : "";
  const ref = reviewRef(project, Boolean(shown));
  // Built ahead of the click, because some browsers refuse to copy after a delay.
  useEffect(() => {
    if (!key) return;
    let current = true;
    const chosen = withoutNotes(project, (project.preview?.flaws.filter((f) => shown.split(",").includes(f.id)) ?? []).map((f) => grounded(project, f)));
    void packPreview({ surface, layout: currentLayout(project), flaws: chosen, questions: JSON.parse(asked), ref }).then((code) => current && setLink({ key, url: `${window.location.origin}/client#${code}` }));
    return () => {
      current = false;
    };
  }, [key, shown, asked, ref, surface, project]);

  const mayShare = canShare(useAccount());
  const url = mayShare && key && link.key === key ? link.url : "";
  const message = planMessage(project, url);
  const needsPreview = first && !shown && plan.items.some((i) => i.route === "show");
  const line = first ? "opening" : plan.stage === "which" ? "whichPart" : "nudge";
  const send = async (how: "copy" | "whatsapp") => {
    if (how === "copy" && !(await copyText(message.text))) return actions.notify("This browser blocked copying. Select the message, copy it by hand, then press “I've sent it”.");
    actions.markSent(project.id, message);
  };

  return (
    <section className="space-y-5 rounded-lg border border-line bg-raised p-4 sm:p-5">
      <div>
        <h2 className="text-[17px] font-semibold tracking-[-0.01em]">{first ? "One message to the client" : plan.stage === "which" ? "Ask what they want changed" : "A short follow-up"}</h2>
        <p className="mt-1 max-w-[60ch] text-[15px] leading-relaxed text-muted">
          {first ? "Check who settles each point. Change anything, including the wording." : "Just one question, so it is easy to answer."}
        </p>
      </div>
      {plan.revision !== project.revision && <p className="rounded-lg bg-warn-tint px-3 py-2 text-sm text-warn">The project changed after this was planned. Plan it again before you send it.</p>}

      <LineField label="First line" value={plan[line]} onChange={(v) => actions.editPlanLine(project.id, { [line]: v })} />
      {first && (
        <ul className="divide-y divide-line border-y border-line">
          {plan.items.map((i) => (
            <Item key={i.topic} project={project} item={i} message={message} />
          ))}
        </ul>
      )}
      {!first && message.questions.map((q) => <LineField key={q.topic} label="Question" value={q.question} onChange={(v) => actions.editPlanItem(project.id, q.topic, { question: v })} />)}

      {first && <WorkPrompts />}
      {key && !mayShare && <SignInToShare />}
      {mayShare && !shown && asked !== "[]" && <label className="flex min-h-11 items-center gap-2.5 text-[15px] sm:min-h-9"><input type="checkbox" className="size-4 accent-accent" checked={tap} onChange={(e) => setTap(e.target.checked)} /> Add a link where the client can tap an answer, without an account</label>}
      {needsPreview && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-accent-tint px-3 py-2.5">
          <p className="min-w-0 flex-1 basis-60 text-[15px]">Some points are easier to show than ask. Make the preview to add its link here, or choose another route.</p>
          <Button disabled={Boolean(busy)} onClick={() => actions.createPreview(project.id)}>Make the preview</Button>
        </div>
      )}

      <div>
        <h3 className="mb-1.5 text-sm font-medium">What the client will read</h3>
        {message.text ? (
          <p className="rounded-lg bg-panel px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{message.text}</p>
        ) : (
          <p className="text-[15px] text-muted">Nothing here needs another message right now. Choose a point to decide or ask if you want to send one.</p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <a
          href={message.text ? `https://wa.me/?text=${encodeURIComponent(message.text)}` : undefined}
          target="_blank"
          rel="noreferrer"
          aria-disabled={!message.text}
          onClick={() => message.text && void send("whatsapp")}
          className={`inline-flex min-h-11 items-center rounded-lg px-3.5 text-sm font-medium sm:min-h-9 ${message.text ? "bg-accent text-on-accent hover:bg-accent-hover" : "bg-line text-muted"}`}
        >
          Open in WhatsApp
        </a>
        <Button disabled={!message.text} onClick={() => void send("copy")}>Copy message</Button>
        <Button disabled={!message.text} onClick={() => actions.markSent(project.id, message)}>I&apos;ve sent it</Button>
        <Button variant="ghost" disabled={Boolean(busy)} onClick={() => actions.createPlan(project.id)}>Plan it again</Button>
      </div>
      {url && /^(localhost|127\.|192\.168\.|10\.|\[::1\])/.test(window.location.hostname) && <p className="text-sm text-warn">The client link only opens on this computer until Brief Ready is deployed.</p>}
    </section>
  );
}

function LineField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      <textarea id={id} rows={1} maxLength={400} value={value} onChange={(e) => onChange(e.target.value)} className={box} />
    </div>
  );
}

function Item({ project, item: i, message }: { project: Project; item: PlanItem; message: PlannedMessage }) {
  const locked = isClientOnly(project, i.topic);
  const inMessage = message.decisions.includes(i) || message.questions.includes(i);
  const editing = i.route === "decide" ? "say" : i.route === "ask" ? "question" : null;
  return (
    <li className="space-y-2 py-3">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <p className="text-[15px] font-medium">{i.label}</p>
          {i.reason && <p className="mt-0.5 text-sm leading-snug text-muted">{i.reason}</p>}
        </div>
        <select
          aria-label={`Who settles: ${i.label}`}
          value={i.route}
          onChange={(e) => {
            noteRouteChange(i.route, e.target.value as Route);
            actions.setRoute(project.id, i.topic, e.target.value as Route);
          }}
          className="min-h-11 rounded-lg border border-line bg-raised px-2 text-sm sm:min-h-9"
        >
          {(Object.keys(ROUTES) as Route[]).map((r) => (
            <option key={r} value={r} disabled={r === "decide" && locked}>
              {r === "decide" && locked ? "I decide (only the client can)" : ROUTES[r]}
            </option>
          ))}
        </select>
      </div>
      {editing && (
        <textarea
          aria-label={editing === "say" ? "What you will tell the client" : "What you will ask the client"}
          placeholder={editing === "say" ? "I'll…" : "Write the question"}
          rows={1}
          maxLength={400}
          value={i[editing]}
          onChange={(e) => actions.editPlanItem(project.id, i.topic, { [editing]: e.target.value })}
          className={box}
        />
      )}
      {editing && !inMessage && i[editing].trim() && <p className="text-sm text-muted">Waits for the next message, so this one stays short.</p>}
    </li>
  );
}

function Waiting({ project, busy, text }: { project: Project; busy?: Busy; text: string }) {
  return (
    <section className="space-y-4 rounded-lg border border-line bg-raised p-4 sm:p-5">
      <h2 className="text-[17px] font-semibold tracking-[-0.01em]">Waiting for the client&apos;s reply</h2>
      <p className="rounded-lg bg-panel px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{text}</p>
      <p className="text-[15px] text-muted">Add their reply under the conversation when it arrives.</p>
      <div className="flex flex-wrap gap-2">
        {project.plan && <Button disabled={Boolean(busy)} onClick={() => actions.noReply(project.id)}>No reply yet</Button>}
        <Button variant="ghost" disabled={Boolean(busy)} onClick={() => actions.undoSent(project.id)}>I did not send this</Button>
      </div>
    </section>
  );
}

function SafeStart({ project }: { project: Project }) {
  const { ready, wait } = safeStart(project);
  return (
    <section className="space-y-4 rounded-lg border border-line bg-raised p-4 sm:p-5">
      <div>
        <h2 className="text-[17px] font-semibold tracking-[-0.01em]">No reply. Here is where that leaves you</h2>
        <p className="mt-1 max-w-[60ch] text-[15px] leading-relaxed text-muted">Silence confirms nothing. You have asked twice, so it is your call whether to start.</p>
      </div>
      {ready.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-good">You can work on</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-[15px]">{ready.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
      )}
      {wait.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-warn">Wait for an answer on</h3>
          <ul className="mt-1 list-disc space-y-1.5 pl-5 text-[15px]">
            {wait.map((w) => <li key={w.topic}>{w.text}{w.why && <span className="block text-sm text-muted">{w.why}</span>}</li>)}
          </ul>
        </div>
      )}
      <p className="text-[15px] text-muted">If they do reply, add it under the conversation.</p>
    </section>
  );
}
