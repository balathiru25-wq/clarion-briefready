"use client";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Composer } from "@/components/ui/Composer";
import { go } from "@/components/shell/nav";
import { Heading } from "@/components/ui/Page";
import { Evidence } from "@/components/workspace/evidence";
import { openPoints, type OpenPoint } from "@/lib/agent/readiness";
import { canInvestigate } from "@/lib/investigate/check";
import type { Alternatives, Handler, Risk } from "@/lib/state/agent";
import type { Project } from "@/lib/state/project";
import { actions } from "@/lib/store/store";
import { Why } from "./Why";

const RISKS: Record<Risk, { label: string; tone: string }> = {
  blocking: { label: "Settle first", tone: "text-bad" },
  judgement: { label: "Your professional choice", tone: "text-accent-ink" },
  deferrable: { label: "Can wait", tone: "text-muted" },
};
const ADVICE: Record<Handler, string> = {
  evidence: "The client's words may already answer this.",
  freelancer: "Find it out or decide it yourself, then tell the client.",
  client: "Ask the client.",
  demonstrate: "Show the client, because this is hard to describe.",
  defer: "Leave it for now.",
};

export function OpenDecisions({ project, busy }: { project: Project; busy: boolean }) {
  const points = openPoints(project);
  const looked = project.agent.investigated === project.revision;
  if (project.revision === 0) return null;
  return (
    <section aria-labelledby="open-decisions">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <Heading id="open-decisions">Open decisions</Heading>
          <p className="-mt-2 max-w-[60ch] text-[15px] leading-relaxed text-muted">
            {looked && points.length === 0 ? "Nothing is open." : looked ? "Checked against everything the client has said." : "Investigate to look for answers already given, and to compare ways to deliver the vague parts."}
          </p>
        </div>
        {canInvestigate(project) && <Button disabled={busy} onClick={() => actions.investigate(project.id)}>{looked ? "Investigate again" : "Investigate"}</Button>}
      </div>
      {points.length > 0 && (
        <ul className="mt-3 divide-y divide-line rounded-lg border border-line bg-raised px-4 sm:px-5">
          {points.map((x) => (
            <Point key={x.fact.topic} project={project} point={x} busy={busy} />
          ))}
        </ul>
      )}
    </section>
  );
}

export function Point({ project, point: x, busy }: { project: Project; point: OpenPoint; busy: boolean }) {
  const [deciding, setDeciding] = useState(false);
  const { fact } = x;
  const ways = project.agent.alternatives.find((a) => a.topic === fact.topic);
  return (
    <li className="py-4">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-60">
          <h3 className="text-base leading-snug font-semibold [overflow-wrap:anywhere]">{fact.text}</h3>
          {fact.quote && <Evidence project={project} quote={fact.quote} messageId={fact.messageId} />}
          <p className="mt-1 text-[15px] leading-relaxed text-muted">{ADVICE[x.handler]}</p>
        </div>
        <select
          aria-label={`How urgent: ${fact.text}`}
          value={x.risk}
          onChange={(e) => actions.setRisk(project.id, fact.topic, e.target.value as Risk)}
          className={`min-h-11 rounded-lg border border-line bg-raised px-2 text-sm sm:min-h-9 ${RISKS[x.risk].tone}`}
        >
          {(Object.keys(RISKS) as Risk[]).map((r) => <option key={r} value={r}>{RISKS[r].label}</option>)}
        </select>
      </div>
      {ways && <Ways ways={ways} />}
      {deciding ? (
        <div className="mt-3 space-y-2">
          <Composer label="What you will do" hint="The next message tells the client" placeholder="I'll…" submitLabel="Save my decision" rows={1} disabled={busy} onSubmit={(text) => actions.decide(project.id, fact.topic, text)} />
          <Button variant="ghost" onClick={() => setDeciding(false)}>Cancel</Button>
        </div>
      ) : (
        !x.clientOnly && x.risk !== "deferrable" && <Button className="mt-3" onClick={() => setDeciding(true)}>Decide this myself</Button>
      )}
      <Why
        evidence={fact.quote}
        reading={project.mismatches.find((m) => m.topic === fact.topic && m.freelancerQuote)?.freelancerQuote}
        because={x.reason}
        risk={project.questions.find((q) => q.topic === fact.topic)?.risk || (x.affects.length ? `Affects ${x.affects.join(", ")}.` : undefined)}
        recommend={ADVICE[x.handler]}
      />
    </li>
  );
}

export function Ways({ ways }: { ways: Alternatives }) {
  return (
    <details className="mt-2">
      <summary className="flex min-h-11 w-fit cursor-pointer items-center text-sm font-medium text-accent-ink sm:min-h-9">{ways.options.length} ways to build this from the same words</summary>
      <div className="mt-1 overflow-hidden rounded-lg border border-line">
        {ways.options.map((o) => (
          <div key={o.title} className="border-b border-line px-4 py-3 text-[15px] leading-relaxed">
            <h4 className="font-medium">{o.title}</h4>
            <p>{o.works}</p>
            <p className="mt-1 text-sm text-muted">{o.consequence}</p>
            <p className="mt-1 text-sm text-muted">
              Complexity {o.complexity}, effort {o.effort}.{o.dependencies.length > 0 && ` Needs ${o.dependencies.join(", ")}.`}
            </p>
          </div>
        ))}
        <div className="bg-panel px-4 py-3 text-[15px] leading-relaxed">
          <p><span className="text-muted">What separates them:</span> {ways.decision}</p>
          <p className="mt-1"><span className="text-muted">Simplest question:</span> {ways.question}</p>
          <p className="mt-1.5 text-sm text-muted">Compared by AI. The client has chosen none of these.</p>
        </div>
      </div>
      <Button className="mt-2" onClick={() => go("clarifications")}>Go to the message</Button>
    </details>
  );
}
