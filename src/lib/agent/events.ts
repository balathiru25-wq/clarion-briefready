// What the freelancer should hear about, worked out from the projects themselves. The home page, notifications and inbox all read from here. Plain code only, no AI.
import { waitingFor } from "@/lib/plan/flow";
import { STAGES } from "@/lib/state/agent";
import { pendingProposals, type Project, type Proposal } from "@/lib/state/project";
import { plural } from "./activity";
import { readiness, STAGE_LABELS } from "./readiness";
import { nextStep } from "./workspace";

export const NOTICE_KINDS = {
  approval: "Changes waiting for approval",
  problem: "Work that stopped",
  readiness: "Projects that are no longer as ready",
  silence: "Clients who have gone quiet",
  work: "Work the agent finished",
} as const;
export type NoticeKind = keyof typeof NOTICE_KINDS;

export interface Notice {
  id: string; // the same event always has the same id, so it is never shown twice
  kind: NoticeKind;
  projectId: string;
  project: string;
  title: string;
  detail: string;
  at: string;
  high: boolean;
  section: "overview" | "clarifications" | "history";
  proposal?: Proposal; // when one approval can be settled right here
}

const QUIET_CLIENT = 2 * 24 * 60 * 60_000;

export const isLive = (p: Project) => !p.shelf.archivedAt && !p.shelf.deletedAt;
export const waitingNow = (p: Project) => pendingProposals(p).filter((x) => !x.later);

export function notices(projects: Project[], errors: Record<string, { message: string; at: string }> = {}, now = Date.now()): Notice[] {
  return projects
    .filter(isLive)
    .flatMap((p): Notice[] => {
      const base = { projectId: p.id, project: p.title };
      const found: Notice[] = [];
      const error = errors[p.id];
      if (error) found.push({ ...base, id: `problem:${p.id}:${error.at}`, kind: "problem", title: "The AI could not finish", detail: error.message, at: error.at, high: true, section: "overview" });

      const waiting = waitingNow(p);
      const newest = waiting.at(-1);
      if (newest) {
        const one = waiting.length === 1;
        found.push({ ...base, id: `approval:${newest.id}:${waiting.length}`, kind: "approval", title: one ? newest.fact.text : `${waiting.length} proposed changes`, detail: one ? (newest.fact.quote ?? "") : waiting.map((x) => x.fact.text).join("; "), at: newest.at, high: waiting.some((x) => x.kind !== "answer"), section: "overview", ...(one ? { proposal: newest } : {}) });
      }

      const r = readiness(p);
      if (r.slipped || r.outdated) found.push({ ...base, id: `readiness:${p.id}:${p.revision}`, kind: "readiness", title: r.outdated ? "Your approval no longer covers this brief" : `No longer “${STAGE_LABELS[r.stage]}”`, detail: "The project has changed since you set its stage.", at: p.updatedAt, high: true, section: "overview" });

      const sent = waitingFor(p);
      const days = sent ? Math.floor((now - Date.parse(sent.at)) / (24 * 60 * 60_000)) : 0;
      if (sent && now - Date.parse(sent.at) >= QUIET_CLIENT && p.plan?.stage !== "stalled") found.push({ ...base, id: `silence:${sent.id}`, kind: "silence", title: `No reply for ${plural(days, "day")}`, detail: "You can plan a short reminder.", at: new Date(Date.parse(sent.at) + QUIET_CLIENT).toISOString(), high: false, section: "clarifications" });

      // An analysis that proposed something is already covered by the approval.
      const done = p.agent.activity.findLast((a) => a.by === "agent" && !a.text.startsWith("Proposed "));
      if (done && !(newest && Math.abs(Date.parse(newest.at) - Date.parse(done.at)) < 1000)) found.push({ ...base, id: `work:${done.id}`, kind: "work", title: done.text, detail: "", at: done.at, high: false, section: "history" });
      return found;
    })
    .toSorted((a, b) => Number(b.high) - Number(a.high) || b.at.localeCompare(a.at));
}

const URGENCY: Record<Proposal["kind"], number> = { doubt: 0, change: 1, scope: 2, answer: 3 };
/** Every change waiting for approval, across projects. What could undo agreed work comes first. */
export const approvalQueue = (projects: Project[]) =>
  projects
    .filter(isLive)
    .flatMap((project) => waitingNow(project).map((proposal) => ({ project, proposal })))
    .toSorted((a, b) => URGENCY[a.proposal.kind] - URGENCY[b.proposal.kind] || a.proposal.at.localeCompare(b.proposal.at));

/** The next step in each project that needs the freelancer, leaving out what the approval queue already shows. */
export const stepQueue = (projects: Project[]) =>
  projects
    .filter(isLive)
    .map((project) => ({ project, next: nextStep(project) }))
    .filter(({ project, next }) => !["waiting", "none"].includes(next.step) && !(next.step === "approvals" && waitingNow(project).length));

export type ProjectState = "attention" | "waiting" | "ready";
export const STATE_LABELS: Record<ProjectState, string> = { attention: "Requires attention", waiting: "Waiting for client", ready: "Ready to proceed" };
/** Where a project belongs in the inbox. It uses the same rules as the readiness on its own page. */
export function stateOf(p: Project): ProjectState {
  const { step } = nextStep(p);
  if (step === "waiting") return "waiting";
  return !waitingNow(p).length && !p.pending && STAGES.indexOf(readiness(p).supported) >= STAGES.indexOf("development") ? "ready" : "attention";
}

/** What the agent and clients did since a moment, one entry per project, newest first. */
export const changesSince = (projects: Project[], since: string | null) =>
  since
    ? projects
        .filter(isLive)
        .map((project) => ({ project, items: project.agent.activity.filter((a) => a.by !== "you" && a.at > since) }))
        .filter((x) => x.items.length > 0)
        .toSorted((a, b) => b.items.at(-1)!.at.localeCompare(a.items.at(-1)!.at))
    : [];
