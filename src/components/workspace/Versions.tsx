"use client";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Heading } from "@/components/ui/Page";
import { agreedCount, compare, isCurrent } from "@/lib/agent/versions";
import { plural } from "@/lib/agent/activity";
import type { Project, Version } from "@/lib/state/project";
import { actions, type Busy } from "@/lib/store/store";
import { ago } from "@/lib/time";

/** What was agreed at each point, and a way back to it. */
export function Versions({ project, busy }: { project: Project; busy?: Busy }) {
  const [naming, setNaming] = useState(false);
  if (project.revision === 0) return null;
  const { versions } = project;
  const unsaved = !versions.some((v) => isCurrent(project, v));
  return (
    <section aria-labelledby="versions">
      <Heading id="versions" aside={!naming && unsaved && <Button variant="ghost" className="-my-2 -mr-3" onClick={() => setNaming(true)}>Save a version</Button>}>Versions</Heading>
      {naming && (
        <form className="mb-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); actions.saveVersion(project.id, String(new FormData(e.currentTarget).get("name"))); setNaming(false); }}>
          <input name="name" autoFocus aria-label="Name of this version" placeholder="Such as Before the call" maxLength={80} onKeyDown={(e) => e.key === "Escape" && setNaming(false)} className="min-h-11 min-w-0 flex-1 basis-40 rounded-lg border border-line bg-raised px-3 text-base sm:min-h-9 sm:text-[15px]" />
          <Button type="submit" variant="primary">Save</Button>
          <Button variant="ghost" onClick={() => setNaming(false)}>Cancel</Button>
        </form>
      )}
      {versions.length === 0 ? <p className="text-[15px] text-muted">A version is kept when you approve a change or the brief.</p> : (
        <ol className="divide-y divide-line border-y border-line">
          {versions.map((v, i) => <Item key={v.id} project={project} version={v} before={versions[i - 1]} busy={Boolean(busy)} />).toReversed()}
        </ol>
      )}
    </section>
  );
}

function Item({ project, version: v, before, busy }: { project: Project; version: Version; before?: Version; busy: boolean }) {
  const [asking, setAsking] = useState(false);
  const current = isCurrent(project, v);
  const { added, removed, changed } = compare(before?.saved ?? { facts: [] }, v.saved);
  const back = compare(project, v.saved);
  const differs = back.added.length + back.removed.length + back.changed.length;
  const size = added.length + removed.length + changed.length;
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3"><p className="min-w-0 text-[15px] leading-snug font-medium [overflow-wrap:anywhere]">{v.n}. {v.reason}</p>{current && <span className="text-sm font-medium text-good">Now</span>}</div>
      <p className="mt-0.5 text-sm text-muted">{ago(v.at)}, {plural(agreedCount(v.saved.facts), "confirmed point")}{v.saved.brief ? ", with a brief" : ""}</p>
      {size > 0 && (
        <details className="text-sm">
          <summary className="flex min-h-11 w-fit items-center font-medium text-muted hover:text-ink sm:min-h-8">{before ? `What changed (${size})` : `What it holds (${size})`}</summary>
          <ul className="mt-1 mb-2 space-y-1.5 text-[15px] leading-snug">
            {added.map((t) => <li key={`a${t}`}>{before && <span className="font-medium text-good">Added: </span>}{t}</li>)}
            {changed.map((c) => <li key={`c${c.after}`}><span className="font-medium text-warn">Changed: </span><s className="text-muted">{c.before}</s> {c.after}</li>)}
            {removed.map((t) => <li key={`r${t}`}><span className="font-medium text-bad">Removed: </span>{t}</li>)}
          </ul>
        </details>
      )}
      {!current && !asking && <Button variant="ghost" className="-ml-3.5" disabled={busy} onClick={() => setAsking(true)}>Go back to this version</Button>}
      {asking && (
        <div className="mt-2 rounded-lg bg-panel p-3 text-[15px]">
          <p>{differs ? `${plural(differs, "confirmed point")} will change. ` : "The confirmed points stay the same. "}Your messages stay, and the project as it is now is kept as a version.</p>
          <div className="mt-2 flex gap-2"><Button variant="primary" disabled={busy} onClick={() => { actions.restoreVersion(project.id, v.id); setAsking(false); }}>Go back</Button><Button variant="ghost" onClick={() => setAsking(false)}>Cancel</Button></div>
        </div>
      )}
    </li>
  );
}
