"use client";
import { useState } from "react";
import { Approvals } from "@/components/agent/Approvals";
import { Button } from "@/components/ui/Button";
import { Heading, Page } from "@/components/ui/Page";
import { Quote } from "@/components/ui/Quote";
import { Working } from "@/components/ui/Working";
import { Messages } from "@/components/workspace/Messages";
import { QuickQuestions } from "@/components/workspace/QuickQuestions";
import { REPLY } from "@/lib/demo/answers";
import { firstQuestions, openQuestions } from "@/lib/export/text";
import { pendingProposals, type Project } from "@/lib/state/project";
import { actions, type Busy } from "@/lib/store/store";

const MOST = 3; // what one message holds, also in the app
/** The questions, the message and one example reply, with the app's own approval step behind it. */
export function Clarify({ project, busy }: { project: Project; busy?: Busy }) {
  const open = openQuestions(project);
  const [picked, setPicked] = useState(() => firstQuestions(project).map((q) => q.id));
  const chosen = open.filter((q) => picked.includes(q.id));
  const reply = project.messages.find((m) => m.text === REPLY);
  const settled = reply ? project.facts.filter((f) => f.messageId === reply.id) : [];
  const simulate = () => {
    if (actions.addReply(project.id, REPLY)) actions.analyse(project.id);
  };
  return (
    <Page width="full" title="Questions" intro="Ask once, ask what matters, and see exactly what each answer changes.">
      <div className="grid items-start gap-x-10 gap-y-9 @4xl:grid-cols-[minmax(0,1fr)_minmax(0,400px)]">
        <div className="min-w-0 space-y-9">
          {busy && <Working projectId={project.id} busy={busy} />}
          <Approvals project={project} />
          {settled.length > 0 && (
            <section aria-labelledby="changed">
              <Heading id="changed">What the reply changed</Heading>
              <ul className="divide-y divide-line rounded-lg border border-line bg-raised">
                {settled.map((f) => <li key={f.id} className="px-4 py-3 sm:px-5"><p className="font-medium">{f.text} <span className={`ml-1 text-sm ${f.nature === "exclusion" ? "text-warn" : "text-good"}`}>{f.nature === "exclusion" ? "Not wanted" : f.status === "confirmed" ? "Confirmed" : "Still unclear"}</span></p>{f.quote && <Quote>{f.quote}</Quote>}</li>)}
              </ul>
              {pendingProposals(project).length === 0 && <p className="mt-3 text-[15px] text-muted">The requirements, the preview and the brief already follow these answers.</p>}
            </section>
          )}
          {open.length > 0 && (
            <section aria-labelledby="choose">
              <Heading id="choose" aside={<span className="text-sm text-muted">Up to {MOST} in one message</span>}>Open questions</Heading>
              <ul className="mb-5 divide-y divide-line rounded-lg border border-line bg-raised">
                {open.map((q) => {
                  const on = picked.includes(q.id);
                  return (
                    <li key={q.id}>
                      <label className="flex items-start gap-3 px-4 py-3 sm:px-5">
                        <input type="checkbox" className="mt-1 size-4 shrink-0 accent-accent" checked={on} disabled={!on && chosen.length >= MOST} onChange={() => setPicked(on ? picked.filter((x) => x !== q.id) : [...picked, q.id])} />
                        <span><span className="block font-medium">{q.question}</span><span className="block text-sm leading-snug text-muted">{q.why}</span></span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              {chosen.length > 0 ? <QuickQuestions project={{ ...project, questions: chosen }} /> : <p className="text-[15px] text-muted">Pick at least one question to write the message.</p>}
            </section>
          )}
        </div>
        <section aria-labelledby="conversation-title" className="min-w-0 rounded-lg border border-line bg-raised">
          <h2 id="conversation-title" className="border-b border-line px-4 py-3 text-[15px] font-semibold">Conversation</h2>
          <div className="px-4 py-4"><Messages messages={project.messages} /></div>
          {!reply && (
            <div className="border-t border-line p-4">
              <p className="text-sm font-medium text-muted">Example client reply</p>
              <p className="mt-1 mb-3 font-serif leading-relaxed">{REPLY}</p>
              <Button variant="primary" disabled={Boolean(busy)} onClick={simulate}>Simulate this reply</Button>
            </div>
          )}
        </section>
      </div>
    </Page>
  );
}
