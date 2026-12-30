"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { NavLink, sectionPath } from "@/components/shell/nav";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Heading } from "@/components/ui/Page";
import { Evidence } from "@/components/workspace/evidence";
import { isOutOfDate, proposalKey } from "@/lib/agent/interaction";
import { proposalHeading } from "@/lib/agent/wording";
import { clearAnswers, fromOldPreview } from "@/lib/agent/propose";
import { pendingProposals, type Project, type Proposal } from "@/lib/state/project";
import { actions, useStore } from "@/lib/store/store";
import { Ways } from "./OpenDecisions";
import { Why } from "./Why";

const KIND: Record<Proposal["kind"], { label: string; tone: string; approve: string; because: string }> = {
  answer: { label: "Settles an open point", tone: "text-good", approve: "Approve", because: "The client's words answer something that was open." },
  change: { label: "Changes something confirmed", tone: "text-warn", approve: "Accept the change", because: "The client's words differ from what was confirmed before." },
  scope: { label: "New work the client asked for", tone: "text-bad", approve: "Accept into scope", because: "Nobody had mentioned this work before." },
  doubt: { label: "This may not be confirmed after all", tone: "text-warn", approve: "Mark as unclear", because: "The quote may not prove what was saved." },
};
const EXCLUDED = { label: "The client does not want this", tone: "text-warn", approve: "Approve", because: "The client ruled this out." };
const MAYBE_EXCLUDED = { label: "The client may not want this", tone: "text-warn", approve: "Keep it open", because: "The client's words touch on leaving this out, but do not settle it." };

export function Approvals({ project }: { project: Project }) {
  const all = pendingProposals(project);
  const now = all.filter((x) => !x.later);
  const later = all.filter((x) => x.later);
  const busy = Boolean(useStore().busy[project.id]);
  if (all.length === 0) return null;
  const clear = clearAnswers(project);
  const list = (items: Proposal[]) => (
    <ul className="divide-y divide-line rounded-lg border border-line bg-raised px-4 sm:px-5">
      <AnimatePresence initial={false}>{items.map((x) => <ProposalItem key={x.id} project={project} proposal={x} />)}</AnimatePresence>
    </ul>
  );
  return (
    <section aria-labelledby="approvals">
      <Heading id="approvals" aside={<span className="text-sm text-muted">Nothing changes until you approve</span>}>Waiting for your approval</Heading>
      {clear.length > 1 && (
        <details className="mb-3 rounded-lg border border-line bg-raised px-4 sm:px-5">
          <summary className="flex min-h-11 w-fit cursor-pointer items-center text-sm font-medium text-accent-ink">Approve {clear.length} clear answers together</summary>
          <ul className="space-y-1.5 text-[15px]">{clear.map((x) => <li key={x.id} className="[overflow-wrap:anywhere]">{proposalHeading(x.fact)} <q className="text-sm text-muted">{x.fact.quote}</q></li>)}</ul>
          <p className="mt-2 text-sm text-muted">Changes to agreed points and new work are not in this list. They need their own approval.</p>
          <Button variant="primary" className="my-3" disabled={busy} onClick={() => actions.approveListed(project.id, clear.map((x) => ({ id: x.id, seen: proposalKey(project, x) })))}>Approve these {clear.length}</Button>
        </details>
      )}
      {now.length > 0 && list(now)}
      {later.length > 0 && (
        <details className="mt-2" open={now.length === 0}>
          <summary className="flex min-h-11 w-fit items-center text-sm font-medium text-muted hover:text-ink">Set aside for later ({later.length})</summary>
          {list(later)}
        </details>
      )}
    </section>
  );
}

/** One proposed change with everything needed to settle it. `named` adds the project, for lists across projects. */
export function ProposalItem({ project, proposal: x, named }: { project: Project; proposal: Proposal; named?: boolean }) {
  const busy = Boolean(useStore().busy[project.id]);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(x.fact.text);
  const excluded = x.fact.nature === "exclusion" && x.kind === "scope";
  const unsettled = excluded && x.fact.status !== "confirmed";
  const kind = unsettled ? MAYBE_EXCLUDED : excluded ? EXCLUDED : KIND[x.kind];
  const partial = x.kind !== "doubt" && x.fact.status === "unclear";
  const ways = x.kind === "doubt" ? project.agent.alternatives.find((a) => a.topic === x.fact.topic) : undefined;
  const settle = (agreed: boolean) => actions.settleProposal(project.id, x.id, agreed, proposalKey(project, x));
  return (
    <motion.li layout="position" exit={{ opacity: 0 }} className="py-4">
      <p className="flex flex-wrap items-center gap-x-3 text-sm">
        <span className={`font-medium ${kind.tone}`}>{partial && x.kind === "answer" ? "Partly answers an open point" : x.kind === "answer" && !x.before ? "Adds a detail" : kind.label}</span>
        {named && <NavLink href={sectionPath(project.id)} className="truncate text-muted hover:text-ink hover:underline">{project.title}</NavLink>}
      </p>
      {editing ? (
        <form className="mt-2 space-y-2" onSubmit={(e) => { e.preventDefault(); actions.reword(project.id, x.id, text); setEditing(false); }}>
          <TextField label="Wording of this requirement" hint="The client's quote stays as it is, so check that it still proves this" autoFocus maxLength={400} value={text} onChange={(e) => setText(e.target.value)} />
          <div className="flex gap-2"><Button type="submit" variant="primary" disabled={!text.trim()}>Save wording</Button><Button variant="ghost" onClick={() => { setText(x.fact.text); setEditing(false); }}>Cancel</Button></div>
        </form>
      ) : (
        <h3 className="mt-0.5 text-base leading-snug font-semibold [overflow-wrap:anywhere]">{proposalHeading(x.fact)}</h3>
      )}
      {x.fact.meaning && <p className="mt-0.5 text-sm text-muted">AI reads this as: {x.fact.meaning}</p>}
      {x.fact.quote && <Evidence project={project} quote={x.fact.quote} messageId={x.fact.messageId} />}
      {x.kind === "change" && x.before && <p className="mt-1.5 text-sm text-muted">Replaces: {x.before.text}{x.before.quote && <> (<q>{x.before.quote}</q>)</>}</p>}
      {isOutOfDate(project, x) && <p className="mt-1.5 text-sm text-warn">The saved requirement has changed since this was proposed.</p>}
      {fromOldPreview(project, x) && <p className="mt-1.5 text-sm text-warn">The client answered an older preview, not the current one.</p>}
      {x.impact && <p className="mt-1.5 text-[15px] leading-relaxed">{x.impact}</p>}
      {partial && x.fact.why && <p className="mt-1.5 text-sm text-warn">{x.fact.why}</p>}
      {x.kind === "doubt" && <p className="mt-1.5 text-[15px] leading-relaxed">{x.fact.why}</p>}
      {ways && <Ways ways={ways} />}
      {!editing && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button variant="primary" disabled={busy} onClick={() => settle(true)}>{kind.approve}</Button>
          <Button disabled={busy} onClick={() => settle(false)}>{x.kind === "doubt" ? "Keep it confirmed" : "Turn down"}</Button>
          {x.kind !== "doubt" && <Button variant="ghost" onClick={() => setEditing(true)}>Edit wording</Button>}
          <Button variant="ghost" onClick={() => actions.setLater(project.id, x.id, !x.later)}>{x.later ? "Bring back" : "Later"}</Button>
        </div>
      )}
      <Why
        evidence={x.fact.quote}
        reading={project.mismatches.find((m) => m.topic === x.fact.topic && m.freelancerQuote)?.freelancerQuote}
        because={x.kind === "doubt" ? x.fact.why : `${x.kind === "answer" && !x.before ? "The client gave a detail that was not recorded." : kind.because}${x.origin === "evidence" ? " Found in what they had already sent." : ""}`}
        risk={x.before?.why || (x.kind === "scope" && !excluded ? "Extra work without a changed price or date." : undefined)}
        recommend={x.kind === "doubt" ? "Mark it as unclear, and ask the client before you build it." : unsettled ? "Ask the client before you leave it out or build it." : excluded ? "Approve it, so nobody builds this by mistake." : x.kind === "scope" ? "Agree the price and the date with the client before you accept it." : x.kind === "change" ? "Check with the client if the earlier version was already started." : partial ? "Approve it, and the rest stays open." : "Approve it if the quote means the same to you."}
      />
    </motion.li>
  );
}
