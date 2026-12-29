"use client";
import { useState } from "react";
import { Check, Circle, CircleDot } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Heading } from "@/components/ui/Page";
import { approvalProblem, readiness, STAGE_LABELS } from "@/lib/agent/readiness";
import { briefKey } from "@/lib/agent/interaction";
import { STAGES, type Stage } from "@/lib/state/agent";
import type { Project } from "@/lib/state/project";
import { actions } from "@/lib/store/store";
import { ClientApproval } from "./ClientApproval";

export function Readiness({ project }: { project: Project }) {
  const r = readiness(project);
  const at = STAGES.indexOf(r.stage);
  return (
    <section aria-labelledby="readiness">
      <Heading id="readiness">Readiness</Heading>
      <ol className="text-[15px]">
        {STAGES.map((s, i) => {
          const Icon = i < at ? Check : i === at ? CircleDot : Circle;
          return (
            <li key={s} aria-current={i === at ? "step" : undefined} className={`relative flex items-center gap-3 py-1.5 ${i === at ? "font-semibold" : i > at ? "text-muted" : ""}`}>
              {i > 0 && <span aria-hidden className={`absolute bottom-1/2 left-[7.5px] mb-2.5 h-[calc(100%-1.25rem)] w-px ${i <= at ? "bg-good" : "bg-line"}`} />}
              <Icon className={`size-4 shrink-0 ${i <= at ? "text-good" : "text-muted/60"}`} aria-hidden /> {STAGE_LABELS[s]}
              {i < at && <span className="sr-only">, passed</span>}
            </li>
          );
        })}
      </ol>
      {project.agent.readiness?.reason && <p className="mt-2 text-sm text-warn">You moved it here with open risks. Your reason: {project.agent.readiness.reason}</p>}
      {(r.slipped || r.outdated) && (
        <div className="mt-3 rounded-lg bg-warn-tint px-4 py-3 text-[15px] text-warn">
          <p>{r.slipped ? `The project has changed. What is known now supports “${STAGE_LABELS[r.supported]}”.` : "The project has changed since you approved the brief, so that approval no longer covers it."}</p>
          <Button className="mt-2 whitespace-normal" onClick={() => actions.setStage(project.id, r.slipped ? r.supported : "development", "")}>Move back to “{STAGE_LABELS[r.slipped ? r.supported : "development"]}”</Button>
        </div>
      )}
      {r.next && <Move key={r.next} project={project} next={r.next} inTheWay={r.inTheWay.map((b) => b.text)} />}
      {!r.next && !r.outdated && <ClientApproval project={project} />}
      {r.next === "approved" && r.deferred.length > 0 && <p className="mt-2 text-sm text-muted">Left for later: {r.deferred.map((d) => d.fact.text).join("; ")}</p>}
    </section>
  );
}

function Move({ project, next, inTheWay }: { project: Project; next: Stage; inTheWay: string[] }) {
  const [overriding, setOverriding] = useState(false);
  const [reason, setReason] = useState("");
  const label = next === "approved" ? "Approve the brief" : `Move to “${STAGE_LABELS[next]}”`;
  const impossible = next === "approved" && approvalProblem(project) !== null;
  if (inTheWay.length === 0) {
    return (
      <div className="mt-3">
        <p className="mb-2 text-[15px] text-muted">Nothing known stands in the way of “{STAGE_LABELS[next]}”.</p>
        <Button variant="primary" onClick={() => actions.setStage(project.id, next, "", briefKey(project))}>{label}</Button>
      </div>
    );
  }
  return (
    <div className="mt-3">
      <p className="text-[15px] font-medium">Before “{STAGE_LABELS[next]}”</p>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-[15px] leading-relaxed text-muted">{inTheWay.map((t) => <li key={t} className="[overflow-wrap:anywhere]">{t}</li>)}</ul>
      {overriding ? (
        <div className="mt-3 space-y-2">
          <TextField label="Why is it safe to go on?" hint="Kept in the project history" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={!reason.trim()} onClick={() => actions.setStage(project.id, next, reason, briefKey(project))}>{label} anyway</Button>
            <Button variant="ghost" onClick={() => setOverriding(false)}>Cancel</Button>
          </div>
        </div>
      ) : (
        !impossible && <Button className="mt-3" onClick={() => setOverriding(true)}>Go on anyway</Button>
      )}
    </div>
  );
}
