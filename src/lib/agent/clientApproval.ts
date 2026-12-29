// The client's own yes to a brief. It is never worked out or assumed: it needs their words, and it covers one exact brief.
import { bareReply } from "@/lib/plan/reply";
import { pendingProposals, withAgent, type Project } from "@/lib/state/project";
import { doubtAbout } from "@/lib/validation/meaning";
import { log, type Stamp } from "./activity";
import { briefKey } from "./interaction";
import { readiness } from "./readiness";

const CODE = /\bbrief\s+([0-9A-Z]{8})\b/i;
const YES = /\b(?:approved?|agreed?|accept(?:ed)?|confirm(?:ed)?|go ahead|looks? (?:good|right|correct|fine|perfect)|(?:is|are) (?:right|correct|fine|good|perfect)|happy with|yes)\b|சரி|ஒப்புதல்|मंजूर|स्वीकार|ठीक/i;
const CONDITION = /\b(?:but|except|unless|if|once|after|until|provided|change|instead|however|only)\b/i;

/** The freelancer has approved the brief as it is now, so the client can be asked about it. */
export const canAskClient = (p: Project) => {
  const r = readiness(p);
  return r.stage === "approved" && !r.outdated;
};

export const approvalRequest = (p: Project) =>
  `Please read the brief for “${p.title}” below. If it is right, reply with this line:\n\nI approve brief ${briefKey(p)}\n\nIf anything is wrong or missing, tell me what to change instead.`;

export type Approval = { ok: true; coded: boolean } | { ok: false; problem: string };

export function readApproval(p: Project, words: string): Approval {
  const no = (problem: string): Approval => ({ ok: false, problem });
  if (!canAskClient(p)) return no("Approve the brief yourself first, so it is clear what the client is saying yes to.");
  if (p.pending || pendingProposals(p).length > 0) return no("The client has asked for something that is not settled yet. Settle it and approve the brief again, so it is clear what they are saying yes to.");
  const code = words.match(CODE)?.[1].toUpperCase();
  if (code && code !== briefKey(p)) return no("This names an earlier version of the brief. Send the client the current one and ask again.");
  const rest = words.replace(CODE, "brief");
  if (!code && typeof bareReply(words) !== "object") return no("This is too short to show what they said yes to. Ask them to reply with the line that names the brief.");
  if (!YES.test(rest)) return no("These words do not say that they approve the brief.");
  if (CONDITION.test(rest) || doubtAbout(rest, rest, "They approve the brief")) return no("This approval comes with a condition or a doubt. Add it as a client reply first.");
  return { ok: true, coded: Boolean(code) };
}

/** A reply that holds the approval line and nothing else. */
export const isApprovalLine = (text: string) => /^\W*(?:(?:yes|ok|hi|hello)\W+)?i approve brief [0-9a-z]{8}\W*(?:thanks|thank you)?\W*$/i.test(text.trim());

export function recordClientApproval(p: Project, words: string, stamp: Stamp): Project {
  const quote = words.trim().slice(0, 500);
  const read = readApproval(p, quote);
  if (!read.ok) return p;
  return log(withAgent(p, { clientApproval: { key: briefKey(p), quote, coded: read.coded, at: stamp.now } }), "client", `Approved the brief: “${quote}”`, stamp);
}

/** Their approval covers only the brief they were shown. */
export const clientApproval = (p: Project) => {
  const saved = p.agent.clientApproval;
  return saved && { ...saved, current: saved.key === briefKey(p) };
};
