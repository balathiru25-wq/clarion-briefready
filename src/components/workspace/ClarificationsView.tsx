"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ReplyBox } from "@/components/agent/ReplyBox";
import { Button } from "@/components/ui/Button";
import { Composer } from "@/components/ui/Composer";
import { Heading, Page } from "@/components/ui/Page";
import { Quote } from "@/components/ui/Quote";
import { Working } from "@/components/ui/Working";
import { questionKey } from "@/lib/agent/interaction";
import { openQuestions } from "@/lib/export/text";
import type { Importance, Project, Question } from "@/lib/state/project";
import { actions, type Busy } from "@/lib/store/store";
import { waitingFor } from "@/lib/plan/flow";
import { ReviewSummary } from "@/components/preview/ReviewSummary";
import { MessagePlan } from "./MessagePlan";
import { QuickQuestions } from "./QuickQuestions";
import { Messages } from "./Messages";

const PRIORITY: Record<Importance, { label: string; tone: string }> = {
  blocker: { label: "Ask before starting", tone: "text-bad" },
  important: { label: "Changes the work", tone: "text-warn" },
  nice: { label: "Good to know", tone: "text-muted" },
};
const RECENT = 4;

export function ClarificationsView({ project, busy }: { project: Project; busy?: Busy }) {
  const [all, setAll] = useState(false);
  const open = openQuestions(project);
  const closed = project.questions.filter((q) => q.status !== "open");
  const earlier = project.messages.length - RECENT;
  return (
    <Page width="full" title="Clarifications" intro="Ask once, ask what matters, and keep the client's answers with the questions.">
      {busy && <div className="mb-6"><Working projectId={project.id} busy={busy} /></div>}
      {!busy && project.pending === "reply" && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-warn-tint px-4 py-3 text-[15px] text-warn">
          <p>The client&apos;s last message is saved, but the project has not been updated with it yet.</p>
          <Button onClick={() => actions.retry(project.id)}>Update now</Button>
        </div>
      )}
      <ReviewSummary project={project} />
      <div className="grid items-start gap-x-10 gap-y-9 @4xl:grid-cols-[minmax(0,1fr)_minmax(0,400px)] @4xl:grid-rows-[auto_1fr]">
        <div className="min-w-0"><MessagePlan project={project} busy={busy} /></div>
        <section aria-labelledby="conversation" className="min-w-0 rounded-lg border border-line bg-raised @4xl:sticky @4xl:top-20 @4xl:col-start-2 @4xl:row-span-2 @4xl:row-start-1 @4xl:flex @4xl:max-h-[calc(100dvh-6.5rem)] @4xl:flex-col">
          <h2 id="conversation" className="scroll-mt-28 border-b border-line px-4 py-3 text-[15px] font-semibold">Conversation</h2>
          <div className="px-4 py-4 @4xl:min-h-0 @4xl:flex-1 @4xl:overflow-y-auto">
            {earlier > 0 && !all && <Button variant="ghost" className="mb-3 -ml-3.5" onClick={() => setAll(true)}>Show {earlier} earlier</Button>}
            <Messages messages={all ? project.messages : project.messages.slice(-RECENT)} />
          </div>
          <div className="border-t border-line p-3">
            <ReplyBox draftKey={`reply.${project.id}`} label="Add the client's reply" placeholder="Paste what they wrote, even if it is just “ok”" submitLabel="Update project" rows={1} disabled={Boolean(busy)} onText={(t) => actions.addReply(project.id, t)} onThread={(...chat) => actions.addThread(project.id, ...chat)} />
          </div>
        </section>
        <section aria-labelledby="questions" className="min-w-0">
          {open.length > 0 && !project.plan && !waitingFor(project) && <QuickQuestions project={project} />}
          <Heading id="questions">All open questions</Heading>
          {open.length === 0 && !busy && <p className="text-[15px] text-muted">{project.revision === 0 ? "Questions appear once the request has been analysed." : "Nothing left to ask right now."}</p>}
          <ol className="divide-y divide-line">
            <AnimatePresence initial={false}>
              {open.map((q) => <motion.li key={q.id} layout="position" exit={{ opacity: 0 }} className="py-5 first:pt-1"><QuestionItem project={project} question={q} busy={Boolean(busy)} /></motion.li>)}
            </AnimatePresence>
          </ol>
          {closed.length > 0 && (
            <details className="mt-3 text-sm">
              <summary className="flex min-h-11 w-fit items-center font-medium text-muted hover:text-ink">Answered or left for later ({closed.length})</summary>
              <ul className="space-y-3 pt-1">
                {closed.map((q) => (
                  <li key={q.id} className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0 flex-1 basis-56"><p className="text-[15px]">{q.question}</p>{q.answer && <Quote>{q.answer}</Quote>}</div>
                    {q.status === "skipped" && <Button variant="ghost" onClick={() => actions.setQuestionStatus(project.id, q.id, "open")}>Ask again</Button>}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      </div>
    </Page>
  );
}

function QuestionItem({ project, question: q, busy }: { project: Project; question: Question; busy: boolean }) {
  const [answering, setAnswering] = useState(false);
  const [seen, setSeen] = useState(""); // the question as it was when the answer was started
  const answer = (text: string) => actions.answerQuestion(project.id, q.id, seen, text);
  return (
    <>
      <p className={`text-sm font-medium ${PRIORITY[q.importance].tone}`}>{PRIORITY[q.importance].label}</p>
      <h3 className="mt-0.5 text-[17px] leading-snug font-semibold">{q.question}</h3>
      <p className="mt-1 max-w-[65ch] text-[15px] leading-relaxed text-muted">{q.why} {q.risk}</p>
      {answering ? (
        <div className="mt-4 space-y-3">
          {q.options.length > 0 && (
            <fieldset disabled={busy}>
              <legend className="mb-2 text-sm font-medium">The client chose</legend>
              <div className="overflow-hidden rounded-lg border border-line bg-raised">
                {q.options.map((o) => (
                  <button key={o.label} type="button" onClick={() => answer(o.label)} className="block w-full border-b border-line px-4 py-3 text-left transition-colors last:border-0 enabled:hover:bg-accent-tint">
                    <span className="block text-[15px] font-medium">{o.label}</span>
                    <span className="block text-sm text-muted">{o.consequence}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          <Composer label={q.options.length ? "Or type what they said" : "What the client said"} placeholder="Use the client's own words" submitLabel="Save answer" rows={1} disabled={busy} onSubmit={answer} />
          <Button variant="ghost" onClick={() => setAnswering(false)}>Cancel</Button>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => { setSeen(questionKey(q)); setAnswering(true); }}>Record the answer</Button>
          <Button variant="ghost" disabled={busy} onClick={() => actions.setQuestionStatus(project.id, q.id, "skipped")}>Decide later</Button>
        </div>
      )}
    </>
  );
}
