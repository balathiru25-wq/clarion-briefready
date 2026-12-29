// How far a project may safely go, worked out from what is still open. Plain code only, no AI.
import { openFacts } from "@/lib/export/text";
import { isClientOnly } from "@/lib/plan/check";
import { waitingFor } from "@/lib/plan/flow";
import { STAGES, type Handler, type Risk, type Stage } from "@/lib/state/agent";
import { isRequirement, pendingProposals, putOff, withAgent, type Fact, type Project } from "@/lib/state/project";
import { log, plural, type Stamp } from "./activity";
import { briefKey } from "./interaction";
import { linesToCheck } from "./lines";
import { priority } from "./priority";
import { briefProblem } from "./propose";
import { keepVersion } from "./versions";

export const STAGE_LABELS: Record<Stage, string> = {
  draft: "Initial draft",
  discussion: "Ready for discussion",
  estimation: "Ready for estimation",
  development: "Ready for development",
  approved: "Approved by you",
};

export interface OpenPoint {
  fact: Fact;
  risk: Risk;
  handler: Handler;
  reason: string;
  affects: string[];
  clientOnly: boolean;
}

/** Every open decision with its risk. The freelancer's own classification wins over the AI's. */
export function openPoints(p: Project): OpenPoint[] {
  const rank = { blocking: 0, judgement: 1, deferrable: 2 };
  const waiting = new Set(pendingProposals(p).map((x) => x.fact.topic));
  const skipped = putOff(p);
  return openFacts(p)
    .filter((f) => !waiting.has(f.topic))
    .map((fact): OpenPoint => {
      const clientOnly = isClientOnly(p, fact.topic);
      const triage = p.agent.triage.find((t) => t.topic === fact.topic);
      const split = p.agent.alternatives.some((a) => a.topic === fact.topic); // two different products fit the words
      const fallback: Risk = fact.importance === "blocker" || split ? "blocking" : fact.importance === "nice" || clientOnly ? "deferrable" : "judgement";
      const risk = p.agent.risks[fact.topic] ?? (skipped.has(fact.topic) ? "deferrable" : (triage?.risk ?? fallback));
      const handler = risk === "deferrable" ? "defer" : (triage?.handler ?? (risk === "judgement" ? "freelancer" : "client"));
      return { fact, risk, handler, reason: triage?.reason || fact.why, affects: triage?.affects ?? [], clientOnly };
    })
    .toSorted((a, b) => rank[a.risk] - rank[b.risk] || priority(p, b.fact.topic) - priority(p, a.fact.topic));
}

/** What makes approving the brief pointless, whatever the reason given: it would not be the brief as things stand now. */
export const approvalProblem = (p: Project): string | null =>
  !p.brief ? "The brief has not been written."
    : (briefProblem(p) ?? (p.pending ? "There is new text from the client that the brief does not cover yet." : p.brief.revision !== p.revision ? "The brief is older than the latest changes. Update it first." : null));

export interface Obstacle {
  text: string;
  before: Stage; // the first stage it prevents
}

export function readiness(p: Project) {
  const all: Obstacle[] = [];
  const stop = (before: Stage, text: string) => all.push({ before, text });
  const points = openPoints(p);
  const asked = p.facts.some((f) => f.quote && isRequirement(f));
  const confirmed = p.facts.some((f) => f.status === "confirmed" && isRequirement(f));

  if (p.revision === 0) stop("discussion", "The client's request has not been analysed yet.");
  else if (!asked) stop("discussion", "The client has not asked for anything yet.");
  else if (!confirmed) stop("estimation", "The client has not clearly confirmed anything yet.");
  if (p.pending && p.revision > 0) stop("estimation", "There is new text that has not been analysed.");
  const waiting = pendingProposals(p).length;
  if (waiting) stop("estimation", `${plural(waiting, "proposed change")} ${waiting === 1 ? "is" : "are"} waiting for your approval.`);
  for (const m of p.mismatches.filter((x) => x.status === "open")) {
    if (m.kind === "client_conflict") stop("estimation", `The client said two different things: “${m.clientQuote}” and “${m.otherClientQuote}”.`);
    else if (m.kind === "contradiction") stop("estimation", `Your reading goes against the client: ${m.explanation}`);
    else if (m.severity === "blocker") stop("development", `Not settled between you and the client: ${m.explanation}`);
  }
  for (const x of points) {
    // A budget or a date is needed before work starts, not to work out what the job would take.
    if (x.risk === "blocking") stop(x.fact.category === "budget" || x.fact.category === "timeline" ? "development" : "estimation", `Still open: ${x.fact.text}`);
    else if (x.risk === "judgement") stop("development", `Waiting for your decision: ${x.fact.text}`);
  }
  for (const d of p.decisions.filter((x) => x.state === "objected")) stop("development", `The client objected to: ${d.text}`);
  if (waitingFor(p) && points.some((x) => x.risk === "blocking")) stop("development", "You are still waiting for the client's reply.");
  const problem = approvalProblem(p);
  if (problem) stop("approved", problem);
  const lines = linesToCheck(p);
  if (lines) stop("approved", `${plural(lines, "line")} you wrote in the brief may no longer fit what the client confirmed.`);

  const blocked = (stage: Stage) => all.filter((b) => STAGES.indexOf(b.before) <= STAGES.indexOf(stage));
  const supported = STAGES.findLast((s) => blocked(s).length === 0) ?? "draft";
  const saved = p.agent.readiness;
  const stage = saved?.stage ?? "draft";
  const next = STAGES[STAGES.indexOf(stage) + 1] as Stage | undefined;
  return {
    stage,
    supported,
    next,
    inTheWay: next ? blocked(next) : [],
    blocked,
    /** Something changed after this stage was chosen, and the project no longer supports it. */
    slipped: Boolean(saved && saved.revision !== p.revision && STAGES.indexOf(supported) < STAGES.indexOf(stage)),
    // Approvals from before content codes existed are compared by revision.
    outdated: Boolean(saved && stage === "approved" && (saved.key ? saved.key !== briefKey(p) : saved.revision !== p.revision)),
    deferred: points.filter((x) => x.risk === "deferrable"),
  };
}

/** Only the freelancer moves a project. Moving past an open risk needs a reason, and the reason is kept. `seen` is the brief that was on screen. */
export function setStage(p: Project, stage: Stage, reason: string, stamp: Stamp, seen = briefKey(p)): Project {
  const obstacles = readiness(p).blocked(stage);
  const why = reason.trim().slice(0, 300);
  if (obstacles.length > 0 && !why) return p;
  // A draft can be written from very little. Approving one needs something the client confirmed.
  if (stage === "approved" && (approvalProblem(p) || seen !== briefKey(p))) return p;
  const next = withAgent(p, { readiness: { stage, revision: p.revision, reason: obstacles.length ? why : "", at: stamp.now, key: stage === "approved" ? seen : "" } });
  const done = log(next, "you", `Set the project to “${STAGE_LABELS[stage]}”${obstacles.length ? `, with ${plural(obstacles.length, "open risk")}. Reason: ${why}` : ""}.`, stamp);
  return stage === "approved" ? keepVersion(p, done, "brief", "Approved the brief", stamp) : done;
}
