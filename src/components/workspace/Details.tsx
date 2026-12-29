"use client";
import { useState } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { inputClass } from "@/components/ui/Field";
import { MAX_DETAILS, shownDetails } from "@/lib/agent/details";
import { pendingProposals, type Project } from "@/lib/state/project";
import { actions } from "@/lib/store/store";
import { quotesOverlap } from "@/lib/validation/evidence";
import { showEvidence } from "./evidence";

/** The cover sheet of a project. The labels come from the request itself, so every kind of work gets its own. */
export function Details({ project }: { project: Project }) {
  const [editing, setEditing] = useState(false);
  const details = shownDetails(project);
  // Approving the requirement also settles the detail, so the same change is asked about once.
  const waiting = pendingProposals(project).map((x) => x.fact.quote ?? "");
  const offers = details.filter((d) => d.offer && !waiting.some((q) => q && quotesOverlap(q, d.offer!.quote)));
  if (editing) return <Editor project={project} close={() => setEditing(false)} />;
  return (
    <section aria-label="Project details" className="mt-5 rounded-lg border border-line bg-raised">
      <div className="flex items-start gap-3 p-4 sm:px-5">
        <dl className="grid min-w-0 flex-1 grid-cols-2 gap-x-6 gap-y-3.5 @2xl:grid-cols-3 @4xl:grid-cols-4">
          <Line label="Kind of work">{project.kind || <span className="font-normal text-muted">Not set</span>}</Line>
          {details.filter((d) => d.value).map((d) => (
            <Line key={d.id} label={d.label}>
              {d.quote ? <button type="button" title={`From: “${d.quote}”`} onClick={() => showEvidence(project, d.quote)} className="-mx-1 rounded px-1 text-left hover:bg-accent-tint">{d.value}</button> : d.value}
              {d.by === "you" && <span className="block text-[13px] font-normal text-muted">Entered by you</span>}
            </Line>
          ))}
        </dl>
        <Button variant="ghost" className="-my-1.5 -mr-2" onClick={() => setEditing(true)}><Pencil className="size-4" /> Edit<span className="sr-only"> details</span></Button>
      </div>
      {offers.length > 0 && (
        <ul className="divide-y divide-line border-t border-line">
          {offers.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 text-[15px] sm:px-5">
              <span className="min-w-0 flex-1 basis-56 leading-snug"><span className="font-medium">{d.label}:</span> {d.value && <><s className="text-muted">{d.value}</s> </>}{d.offer!.value}<span className="block text-sm text-warn">{d.value ? "The client's words now say something else" : "New in the client's words"}</span></span>
              <span className="flex gap-2">
                <Button onClick={() => actions.settleDetail(project.id, d.id, true)}>{d.value ? "Change it" : "Add it"}</Button>
                <Button variant="ghost" onClick={() => actions.settleDetail(project.id, d.id, false)}>{d.value ? "Keep the old one" : "Leave it out"}</Button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const Line = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="min-w-0"><dt className="text-[13px] text-muted">{label}</dt><dd className="mt-0.5 text-[15px] leading-snug font-medium [overflow-wrap:anywhere]">{children}</dd></div>
);

function Editor({ project, close }: { project: Project; close: () => void }) {
  const rows = project.details.filter((d) => d.value);
  const save = (form: HTMLFormElement) => {
    const data = new FormData(form);
    const get = (name: string) => String(data.get(name) ?? "").trim();
    if (get("kind") !== project.kind) actions.setKind(project.id, get("kind"));
    for (const d of rows) if (get(`label-${d.id}`) !== d.label || get(`value-${d.id}`) !== d.value) actions.editDetail(project.id, d.id, get(`label-${d.id}`), get(`value-${d.id}`));
    actions.editDetail(project.id, null, get("label-new"), get("value-new"));
    close();
  };
  const row = "grid gap-2 @2xl:grid-cols-[11rem_minmax(0,1fr)]";
  return (
    <form className="mt-5 rounded-lg border border-line bg-raised p-4 sm:p-5" onKeyDown={(e) => e.key === "Escape" && close()} onSubmit={(e) => { e.preventDefault(); save(e.currentTarget); }}>
      <h2 className="font-semibold">Project details</h2>
      <p className="mt-0.5 mb-4 text-sm text-muted">Clear a value to remove it. What you change is marked as yours, and the requirements stay as they are.</p>
      <div className="space-y-4 @2xl:space-y-2">
        <div className={row}><label htmlFor="kind" className="self-center text-sm font-medium">Kind of work</label><input id="kind" name="kind" autoFocus maxLength={40} defaultValue={project.kind} placeholder="Such as Wedding catering" className={inputClass} /></div>
        {rows.map((d) => (
          <div key={d.id} className={row}>
            <input name={`label-${d.id}`} aria-label={`Name of ${d.label}`} maxLength={40} defaultValue={d.label} className={inputClass} />
            <input name={`value-${d.id}`} aria-label={d.label} maxLength={200} defaultValue={d.value} className={inputClass} />
          </div>
        ))}
        {project.details.length < MAX_DETAILS && (
          <div className={row}>
            <input name="label-new" aria-label="Name of a new detail" maxLength={40} placeholder="New detail" className={inputClass} />
            <input name="value-new" aria-label="Value of the new detail" maxLength={200} placeholder="Its value" className={inputClass} />
          </div>
        )}
      </div>
      <div className="mt-4 flex gap-2"><Button type="submit" variant="primary">Save details</Button><Button variant="ghost" onClick={close}>Cancel</Button></div>
    </form>
  );
}
