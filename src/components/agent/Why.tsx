import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Quote } from "@/components/ui/Quote";

interface Props {
  evidence?: string; // the client's exact words
  reading?: string; // the freelancer's own words, when they matter here
  because?: string;
  risk?: string;
  recommend?: string;
  plain?: boolean; // for a step about the project as a whole, where one quote would say nothing
}

const Line = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="gap-4 sm:grid sm:grid-cols-[8.5rem_1fr]">
    <dt className="text-muted">{label}</dt>
    <dd className="[overflow-wrap:anywhere]">{children}</dd>
  </div>
);

/** The reasons behind a recommendation, shown only when asked for. */
export function Why({ evidence, reading, because, risk, recommend, plain }: Props) {
  return (
    <details className="group/why text-sm">
      <summary className="flex min-h-11 w-fit list-none items-center gap-1 font-medium text-accent-ink sm:min-h-9 [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-3.5 transition-transform group-open/why:rotate-90" aria-hidden /> Why?
      </summary>
      <dl className="space-y-2 border-l border-line py-1 pl-4 leading-relaxed">
        {!(plain && !evidence) && <Line label="The client's words">{evidence ? <Quote>{evidence}</Quote> : "The client has not mentioned this"}</Line>}
        {reading && <Line label="Your reading">{reading}</Line>}
        {because && <Line label="Reason">{because}</Line>}
        {risk && <Line label="If this goes wrong">{risk}</Line>}
        {recommend && <Line label="Recommended">{recommend}</Line>}
      </dl>
    </details>
  );
}
