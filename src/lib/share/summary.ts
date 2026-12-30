// What the client's last review said, matched to the preview it answers. Read from their message only; it changes nothing.
import { topicKey } from "@/lib/agent/check";
import { isSettled } from "@/lib/preview/apply";
import type { Flaw, Message, Project, Proposal } from "@/lib/state/project";
import { layoutOf } from "@/lib/preview/adapt";
import { clashes } from "@/lib/validation/money";
import { isForeign, isOldReply } from "./read";
import { isPreviewReply, plain, replyLines } from "./reply";

export type Verdict = "changed" | "refused" | "right" | "unsure";
export interface Reviewed {
  flaw: Flaw;
  verdict: Verdict;
  wants: string; // the client's words, when they said what they want
  where: string; // the screen and part of the sketch
  status: "waiting" | "approved" | "rejected" | "none"; // of the proposed change
  clash: boolean; // goes against something the client ruled out, or that is confirmed differently
  check: string[]; // other decisions that rest on this one
}
export interface Review { message: Message; old: boolean; items: Reviewed[]; open: string[]; also: string }

function where(p: Project, f: Flaw): string {
  for (const x of layoutOf(p)?.screens ?? []) for (const s of x.sections) if (s.flaws.includes(f.id)) return [x.name, s.title].filter(Boolean).join(", ");
  return f.screen ?? "";
}

export function lastReview(p: Project): Review | null {
  const message = p.messages.findLast((m) => (m.kind === "reply" || m.kind === "answer") && isPreviewReply(m.text));
  if (!message || !p.preview || isForeign(p, message.text)) return null;
  if (isOldReply(p, message.text)) return { message, old: true, items: [], open: [], also: "" };
  const { flaws, layout } = p.preview;
  const items: Reviewed[] = [];
  let also = "";
  for (const line of replyLines(message.text)) {
    if (/^Also:/i.test(line)) also = line.slice(5).trim();
    const body = line.replace(/^\d+\.\s+/, "");
    const flaw = flaws.find((f) => plain(body).startsWith(`${plain(f.label)}. `));
    if (!flaw || body === line || items.some((x) => x.flaw.id === flaw.id)) continue;
    const said = body.slice(flaw.label.length + 1).trim();
    const wants = said.match(/\bI want:\s*(.+)$/i)?.[1] ?? "";
    const verdict: Verdict = /^I[’']m happy with:/i.test(said) ? "right" : wants ? "changed" : /^Not that:/i.test(said) ? "refused" : "unsure";
    const topic = verdict === "refused" ? topicKey(`${flaw.topic} not this`) : flaw.topic;
    const proposal: Proposal | undefined = p.agent.proposals.findLast((x) => x.fact.messageId === message.id && x.fact.topic === topic);
    items.push({
      flaw, verdict, wants, where: where(p, flaw),
      status: !proposal ? "none" : proposal.status === "pending" ? "waiting" : proposal.status,
      clash: Boolean(wants && clashes(p, `${flaw.label} ${wants}`)) || proposal?.kind === "change" || p.mismatches.some((m) => m.status === "open" && m.kind === "client_conflict" && m.topic === flaw.topic),
      check: [],
    });
  }
  if (items.length === 0 && !also) return null;
  for (const x of items) {
    if (x.verdict !== "changed" && x.verdict !== "refused") continue;
    x.check = (layout?.depends ?? []).filter((d) => d.on === x.flaw.id).flatMap((d) => flaws.find((f) => f.id === d.flaw)?.label ?? []);
  }
  // Nothing said about a guess leaves it open. So do "not sure" and "not that" without an alternative.
  const open = flaws.filter((f) => f.on && !isSettled(p, f) && !items.some((x) => x.flaw.id === f.id && (x.verdict === "changed" || x.verdict === "right"))).map((f) => f.label);
  return { message, old: false, items, open, also };
}
