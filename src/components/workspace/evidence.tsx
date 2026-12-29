"use client";
import { navigate, sectionPath } from "@/components/shell/nav";
import { Quote } from "@/components/ui/Quote";
import { clientMessages, type Project } from "@/lib/state/project";
import { setUi } from "@/lib/store/ui";
import { findSource } from "@/lib/validation/evidence";

export const showEvidence = (project: Project, quote: string, messageId?: string) => {
  setUi({ evidence: { quote, messageId: messageId ?? findSource(clientMessages(project), quote)?.id } });
  navigate(sectionPath(project.id, "requirements"));
};

/** A quote that opens the message it came from. */
export function Evidence({ project, quote, messageId }: { project: Project; quote: string; messageId?: string }) {
  return (
    <button type="button" title="Show where the client said this" onClick={() => showEvidence(project, quote, messageId)} className="-mx-1 block rounded px-1 py-2 text-left sm:py-0.5 transition-colors hover:bg-accent-tint print:mx-0 print:p-0">
      <Quote>{quote}</Quote>
    </button>
  );
}
