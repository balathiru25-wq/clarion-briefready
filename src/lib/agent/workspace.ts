// What the freelancer should look at now, worked out from the project's state. Plain code only, no AI.
import { MAX_ASKS, timesAsked } from "@/lib/plan/check";
import { waitingFor } from "@/lib/plan/flow";
import { isClientMessage, pendingProposals, type Mismatch, type Project } from "@/lib/state/project";
import { openPoints, readiness, STAGE_LABELS } from "./readiness";

export type Step = "analyse" | "approvals" | "differences" | "message" | "waiting" | "plan" | "preview" | "decide" | "reading" | "brief" | "stage" | "none";

/** The single most useful next step. */
export function nextStep(p: Project): { step: Step; title: string; reason: string } {
  const pending = pendingProposals(p);
  const approvals = pending.filter((x) => !x.later).length;
  const points = openPoints(p);
  const blocking = points.filter((x) => x.risk === "blocking");
  const judgement = points.filter((x) => x.risk === "judgement");
  const serious = p.mismatches.filter((m) => m.status === "open" && (m.kind === "contradiction" || m.kind === "client_conflict"));
  const askable = blocking.filter((x) => timesAsked(p, x.fact.topic) < MAX_ASKS);
  const ready = readiness(p);
  if (p.pending) return { step: "analyse", title: "Analyse the new text", reason: "It is saved, and nothing has been read from it yet." };
  if (approvals) return { step: "approvals", title: approvals === 1 ? "Review 1 proposed change" : `Review ${approvals} proposed changes`, reason: "Your saved requirements stay as they are until you approve these." };
  if (waitingFor(p) && !p.plan?.draft) return { step: "waiting", title: "Waiting for the client", reason: "Add their reply when it arrives. If they go quiet, you can plan a reminder." };
  if (serious.length) return { step: "differences", title: "Settle what does not fit together", reason: serious[0].explanation };
  if (p.plan?.draft) return { step: "message", title: "Check the message to the client", reason: "It is a draft. Nothing is sent until you send it." };
  // Taste is easier to recognise than to describe, so a question about it would only bring back another vague word.
  if (askable.length && askable.every((x) => x.handler === "demonstrate") && !p.preview?.flaws.some((f) => askable.some((x) => x.fact.topic === f.topic))) return { step: "preview", title: "Check for misunderstandings with a preview", reason: `This is a matter of taste, so seeing it tells more than asking: ${askable[0].fact.text}` };
  if (askable.length) return { step: "plan", title: "Ask the client", reason: askable[0].reason || `This is still open: ${askable[0].fact.text}` };
  if (!p.interpretation && p.revision > 0) return { step: "reading", title: "Write down your own reading", reason: "Comparing it with the client's words shows what you may have assumed." };
  if (blocking.length) return { step: "decide", title: "Decide how to go on without an answer", reason: "You have already asked twice, so asking again is unlikely to help." };
  if (judgement.length) return { step: "decide", title: judgement.length === 1 ? "Make 1 professional choice" : `Make ${judgement.length} professional choices`, reason: "The client does not need to be asked about these." };
  if (p.revision > 0 && p.facts.some((f) => f.status === "confirmed") && (!p.brief || p.brief.revision !== p.revision)) return { step: "brief", title: p.brief ? "Update the brief" : "Write the brief", reason: "Nothing serious is open." };
  if (pending.length) return { step: "approvals", title: "Come back to what you set aside", reason: `${pending.length === 1 ? "1 proposed change is" : `${pending.length} proposed changes are`} still waiting for your approval.` };
  if (ready.next && ready.inTheWay.length === 0) return { step: "stage", title: `Move to “${STAGE_LABELS[ready.next]}”`, reason: "Nothing known stands in the way. The move is yours to approve." };
  return { step: "none", title: "Nothing needs you right now", reason: "Add the client's next message when it arrives." };
}

export const ALIGNMENT: Record<Mismatch["kind"], "mismatch" | "assumption" | "omission" | "unclear"> = {
  contradiction: "mismatch",
  client_conflict: "mismatch",
  unsupported_assumption: "assumption",
  narrow_reading: "unclear",
  omission: "omission",
};

export const changesSinceReview = (p: Project) => (p.agent.reviewedAt ? p.agent.activity.filter((a) => a.at > p.agent.reviewedAt! && a.by !== "you") : p.agent.activity.filter((a) => a.by !== "you"));
export const lastClientMessage = (p: Project) => p.messages.findLast(isClientMessage);

