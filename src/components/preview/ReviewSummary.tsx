"use client";
import { Button } from "@/components/ui/Button";
import { Heading } from "@/components/ui/Page";
import { go } from "@/components/shell/nav";
import { lastReview, type Reviewed, type Verdict } from "@/lib/share/summary";
import { keyWords } from "@/lib/validation/claims";
import type { Project } from "@/lib/state/project";

const SAID: Record<Verdict, string> = { changed: "", refused: "Turned down, no alternative yet", right: "", unsure: "Not sure yet" };
const STATUS = { waiting: ["Waiting for you", "text-warn"], approved: ["Approved", "text-good"], rejected: ["You turned this down", "text-muted"], none: ["", ""] } as const;

/** Older previews could show a quote about something else, so only words on the same subject are shown. */
const about = ({ flaw }: Reviewed) => {
  const subject = new Set(keyWords(`${flaw.label} ${flaw.topic.replaceAll("-", " ")} ${flaw.bad} ${flaw.ask}`));
  return Boolean(flaw.quote) && keyWords(flaw.quote).some((w) => subject.has(w));
};

function Item({ x }: { x: Reviewed }) {
  const [status, tone] = STATUS[x.status];
  return (
    <li className="py-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <p className="font-medium">{x.flaw.label}{x.where && <span className="font-normal text-muted"> in {x.where}</span>}</p>
        {status && <span className={`text-sm font-medium ${tone}`}>{status}</span>}
      </div>
      <p className="[overflow-wrap:anywhere]">
        {x.verdict === "changed" ? <><del className="text-muted">{x.flaw.bad}</del> <ins className="font-medium no-underline">{x.wants}</ins></> : x.verdict === "refused" ? <del className="text-muted">{x.flaw.bad}</del> : x.flaw.bad}
      </p>
      {SAID[x.verdict] && <p className="text-sm font-medium text-warn">{SAID[x.verdict]}</p>}
      <p className="text-sm text-muted">{about(x) ? <>From their words <q>{x.flaw.quote}</q></> : "They had not mentioned this before"}</p>
      {x.clash && <p className="text-sm font-medium text-bad">This goes against something already recorded. Compare both before you approve.</p>}
      {x.check.length > 0 && <p className="text-sm font-medium text-warn">Look again at: {x.check.join(", ")}</p>}
    </li>
  );
}

/** The client's answers next to what they were shown. Approving happens where every other change is approved. */
export function ReviewSummary({ project }: { project: Project }) {
  const review = lastReview(project);
  if (!review) return null;
  const pick = (...verdicts: Verdict[]) => review.items.filter((x) => verdicts.includes(x.verdict));
  const changed = pick("changed");
  const undecided = pick("refused", "unsure");
  const right = pick("right");
  const waiting = review.items.filter((x) => x.status === "waiting").length;
  const silent = review.open.filter((label) => !undecided.some((x) => x.flaw.label === label));
  const list = (items: Reviewed[]) => <ul className="divide-y divide-line">{items.map((x) => <Item key={x.flaw.id} x={x} />)}</ul>;
  return (
    <section aria-labelledby="review-summary" className="mb-8 rounded-lg border border-line bg-raised p-4 text-[15px] sm:p-5">
      <Heading id="review-summary">What the client said about the preview</Heading>
      {review.old ? <p className="text-muted">Their last answers were about an earlier preview, so they are not matched to this one.</p> : (
        <div className="space-y-5">
          {changed.length > 0 && <div><h3 className="text-base font-semibold">{changed.length === 1 ? "1 change requested" : `${changed.length} changes requested`}</h3>{list(changed)}</div>}
          {undecided.length + silent.length > 0 && (
            <div>
              <h3 className="text-base font-semibold">{undecided.length + silent.length === 1 ? "1 point still to decide" : `${undecided.length + silent.length} points still to decide`}</h3>
              {list(undecided)}
              {silent.length > 0 && <p className="py-2.5"><span className="text-muted">Not answered:</span> {silent.join(", ")}</p>}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-panel px-4 py-3">
            <p>{waiting ? `${waiting === 1 ? "1 answer is" : `${waiting} answers are`} waiting for your approval. Nothing changes until you approve.` : "Nothing here is waiting for your approval."}</p>
            {waiting > 0 && <Button variant="primary" onClick={() => go("overview")}>Review and approve</Button>}
          </div>
          {review.also && <div><h3 className="text-sm font-semibold">They added</h3><p className="pt-1"><q>{review.also}</q></p></div>}
          {right.length > 0 && <div><h3 className="text-sm font-semibold">Said it is right ({right.length})</h3>{list(right)}</div>}
        </div>
      )}
    </section>
  );
}
