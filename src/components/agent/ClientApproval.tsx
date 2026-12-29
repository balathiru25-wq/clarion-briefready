"use client";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";
import { TextField } from "@/components/ui/Field";
import { Quote } from "@/components/ui/Quote";
import { approvalRequest, clientApproval, readApproval } from "@/lib/agent/clientApproval";
import { briefMarkdown } from "@/lib/export/text";
import type { Project } from "@/lib/state/project";
import { actions } from "@/lib/store/store";

/** Shown once the freelancer has approved the brief. The client's approval is a separate step, in the client's own words. */
export function ClientApproval({ project }: { project: Project }) {
  const [words, setWords] = useState("");
  const [problem, setProblem] = useState("");
  const saved = clientApproval(project);
  if (saved?.current) {
    return (
      <div className="mt-3 text-[15px]">
        <p className="font-medium text-good">The client approved this brief on {saved.at.slice(0, 10)}</p>
        <Quote>{saved.quote}</Quote>
        {!saved.coded && <p className="mt-1 text-sm text-muted">Their words do not name this version of the brief. You recorded them as an approval of it.</p>}
      </div>
    );
  }
  return (
    <div className="mt-3 space-y-3">
      <p className="text-[15px] leading-relaxed text-muted">You approved this brief. {saved ? "The client approved an earlier version, so ask them again." : "The client has not approved it yet."}</p>
      <CopyButton text={() => `${approvalRequest(project)}\n\n${briefMarkdown(project)}`}>Copy the brief and ask for approval</CopyButton>
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          const read = readApproval(project, words);
          if (read.ok) actions.recordClientApproval(project.id, words);
          setProblem(read.ok ? "" : read.problem);
        }}
      >
        <TextField label="The client's reply" hint="Paste their exact words" maxLength={500} value={words} onChange={(e) => setWords(e.target.value)} />
        {problem && <p role="alert" className="text-sm text-bad">{problem}</p>}
        <Button type="submit" disabled={!words.trim()}>Record their approval</Button>
      </form>
    </div>
  );
}
