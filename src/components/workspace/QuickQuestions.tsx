"use client";
import { useEffect, useState } from "react";
import { SignInToShare } from "@/components/account/AccountStatus";
import { Button } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";
import { canShare, useAccount } from "@/lib/account/session";
import { reviewRef } from "@/lib/agent/interaction";
import { firstQuestions, questionsMessage } from "@/lib/export/text";
import { packPreview } from "@/lib/share/link";
import type { Project } from "@/lib/state/project";
import { actions } from "@/lib/store/store";

export const TAP_LINE = "Or tap your answers here:";

/** The few questions that matter most, ready to send. Needs no AI call, because the first analysis already wrote them. */
export function QuickQuestions({ project }: { project: Project }) {
  const asked = firstQuestions(project);
  const standard = questionsMessage(project);
  const [edited, setEdited] = useState<{ from: string; text: string } | null>(null);
  const [linked, setLinked] = useState(true);
  const [made, setMade] = useState({ key: "", url: "" });
  const mayShare = canShare(useAccount());
  const key = JSON.stringify([reviewRef(project, false), asked.map((q) => [q.question, q.options.map((o) => o.label)])]);
  // Built ahead of the click, because some browsers refuse to copy after a delay.
  useEffect(() => {
    let current = true;
    const [ref, list] = JSON.parse(key) as [string, [string, string[]][]];
    void packPreview({ surface: "cards", flaws: [], questions: list.map(([question, options]) => ({ question, options })), ref }).then((code) => current && setMade({ key, url: `${window.location.origin}/client#${code}` }));
    return () => {
      current = false;
    };
  }, [key]);

  // A message written for other questions is not kept.
  const text = edited?.from === standard ? edited.text : standard;
  const url = mayShare && made.key === key ? made.url : "";
  const full = linked && url ? `${text.trim()}\n\n${TAP_LINE}\n${url}` : text.trim();
  return (
    <section aria-labelledby="quick" className="mb-6 space-y-3 rounded-lg border border-line bg-raised p-4 sm:p-5">
      <h3 id="quick" className="text-[17px] font-semibold tracking-[-0.01em]">{asked.length === 1 ? "Ask this now" : `Ask these ${asked.length} now`}</h3>
      <label htmlFor="quick-message" className="block text-sm font-medium">Message, change anything you like</label>
      <textarea id="quick-message" value={text} rows={5} maxLength={1500} onChange={(e) => setEdited({ from: standard, text: e.target.value })} className="field-sizing-content block w-full resize-none rounded-lg border border-line bg-page px-3 py-2 text-base leading-relaxed sm:text-[15px]" />
      {mayShare ? (
        <label className="flex min-h-11 items-center gap-2.5 text-[15px] sm:min-h-9"><input type="checkbox" className="size-4 accent-accent" checked={linked} onChange={(e) => setLinked(e.target.checked)} /> Add a link where the client can tap an answer, without an account</label>
      ) : <SignInToShare />}
      <div className="flex flex-wrap gap-2">
        <CopyButton text={() => full}>Copy message</CopyButton>
        <Button disabled={!text.trim()} onClick={() => actions.markAsked(project.id, full, asked)}>I&apos;ve sent it</Button>
        {url && linked && <a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-muted hover:bg-panel hover:text-ink sm:min-h-9">See it as the client</a>}
      </div>
      <p className="text-sm leading-relaxed text-muted">The client sends their answers back to you as a message. Paste it under the conversation.{url && linked ? " The link holds only these questions." : ""}</p>
    </section>
  );
}
