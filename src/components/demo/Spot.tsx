"use client";
import { useMemo, useRef, useState } from "react";
import { Approvals } from "@/components/agent/Approvals";
import { Sheet } from "@/components/client/ClientReview";
import { BadVersion } from "@/components/preview/MockPage";
import { Heading, Page } from "@/components/ui/Page";
import { Quote } from "@/components/ui/Quote";
import { reviewRef } from "@/lib/agent/interaction";
import { exclusions } from "@/lib/export/text";
import { currentLayout } from "@/lib/preview/adapt";
import { liveFlaws } from "@/lib/preview/apply";
import { withoutNotes } from "@/lib/share/link";
import { buildReply, type Answers } from "@/lib/share/reply";
import type { Project } from "@/lib/state/project";
import { actions } from "@/lib/store/store";

/** The visitor plays the client: tap a wrong guess, correct it, and watch the requirements follow. */
export function Spot({ project }: { project: Project }) {
  const [answers, setAnswers] = useState<Answers>({});
  const [picked, setPicked] = useState<string | null>(null);
  const said = useRef<string | null | undefined>(undefined); // the choice made in the open sheet
  const live = useMemo(() => liveFlaws(project), [project]);
  const layout = useMemo(() => currentLayout(project), [project]);
  const flaw = live.find((f) => f.id === picked);
  const noCheckout = exclusions(project).some((f) => f.topic === "payment-method");
  const ordersOnWhatsApp = project.facts.some((f) => f.topic === "background-whatsapp-orders");
  const settled = project.facts.filter((f) => project.preview?.flaws.some((x) => x.topic === f.topic) && f.status === "confirmed");

  // Closing the sheet hands over what was chosen in it, in the same words a client would send.
  const close = () => {
    if (flaw && typeof said.current === "string") actions.addReply(project.id, buildReply(project.preview!.flaws, { [flaw.id]: said.current }, { ref: reviewRef(project, true) }));
    said.current = undefined;
    setPicked(null);
  };
  return (
    <Page width="full" title="Spot what's wrong" intro="An early version made only from the request. The blue question marks are guesses. Tap one, as the client would, and say what is wrong.">
      <div className="grid items-start gap-8 @4xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0"><BadVersion surface={project.preview!.surface} layout={layout} flaws={live} answers={answers} activeId={picked} onPick={setPicked} /></div>
        <div className="min-w-0 space-y-8">
          {noCheckout && (
            <p role="status" className="rounded-lg bg-accent-tint px-4 py-3 text-[17px] leading-snug font-semibold">
              Online checkout excluded.{ordersOnWhatsApp && " WhatsApp ordering retained."}
              <span className="mt-1 block text-[15px] font-normal text-muted">No payment provider, checkout or order system to build. The brief now lists it as not included.</span>
            </p>
          )}
          <Approvals project={project} />
          {settled.length > 0 && (
            <section aria-labelledby="now">
              <Heading id="now">Settled now</Heading>
              <ul className="divide-y divide-line rounded-lg border border-line bg-raised">{settled.map((f) => <li key={f.id} className="px-4 py-3"><p className="font-medium">{f.text}</p>{f.quote && <Quote>{f.quote}</Quote>}</li>)}</ul>
            </section>
          )}
          {live.length > 0 && (
            <section aria-labelledby="guesses">
              <Heading id="guesses">{live.length === 1 ? "1 guess" : `${live.length} guesses`} to check</Heading>
              <ul className="divide-y divide-line rounded-lg border border-line bg-raised">
                {live.map((f) => (
                  <li key={f.id}>
                    <button type="button" onClick={() => setPicked(f.id)} className="block w-full px-4 py-3 text-left transition-colors hover:bg-page">
                      <span className="block font-medium">{f.bad}</span>
                      {f.quote ? <Quote vague>{f.quote}</Quote> : <span className="block text-sm font-medium text-warn">Assumption, not from the client</span>}
                      <span className="mt-0.5 block text-sm leading-snug text-muted">{f.why}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
      {flaw && <Sheet key={flaw.id} flaw={{ ...withoutNotes(project, [flaw])[0], screen: flaw.screen ?? "" }} current={answers[flaw.id]} onAnswer={(v) => { said.current = v; setAnswers({ ...answers, [flaw.id]: v }); }} onClose={close} />}
    </Page>
  );
}
