"use client";
import { useRef, useState } from "react";
import { FileText, MessageSquarePlus, SlidersHorizontal } from "lucide-react";
import { ModePicker } from "@/components/agent/ModePicker";
import { navigate, sectionPath } from "@/components/shell/nav";
import { MODES } from "@/lib/agent/authority";
import { fromEml } from "@/lib/agent/email";
import type { Mode } from "@/lib/state/agent";
import { MAX_MESSAGE_LENGTH } from "@/lib/state/project";
import { saveDraft, useDraft } from "@/lib/store/drafts";
import { actions } from "@/lib/store/store";
import { authorKey, RequestBox } from "./RequestBox";
import { SAMPLES } from "./samples";

export const REQUEST_DRAFT = "request";
const READING_DRAFT = "reading";
const MODE_DRAFT = "request.mode";

/** Only the client's request is needed. Everything else can wait. */
export function NewRequest({ samples = true, rows = 5 }: { samples?: boolean; rows?: number }) {
  const [reading, setReading] = useDraft(READING_DRAFT);
  const [adding, setAdding] = useState(false);
  const [savedMode, setMode] = useDraft(MODE_DRAFT); // a reload must not turn Manual back into one that reads by itself
  const mode = savedMode in MODES ? (savedMode as Mode) : "assisted";
  const [choosing, setChoosing] = useState(false);
  const [problem, setProblem] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const showReading = adding || Boolean(reading);

  const create = (text: string, extra: { thread?: string; notes?: boolean }) => {
    const id = actions.createProject(text, { mode, ...extra, interpretation: reading.trim() });
    saveDraft(REQUEST_DRAFT, "");
    saveDraft(READING_DRAFT, "");
    saveDraft(MODE_DRAFT, "");
    navigate(sectionPath(id));
  };
  const load = async (picked?: File) => {
    setProblem("");
    if (!picked) return;
    const mail = /\.eml$/i.test(picked.name);
    // An email carries its attachments inside, so it can be much larger than its text.
    if (picked.size > (mail ? 15_000_000 : 200_000)) return setProblem("That file is too large. Paste the part the client wrote.");
    const raw = await picked.text();
    const text = (mail ? fromEml(raw) : raw).replace(/\r\n/g, "\n").trim();
    if (!text || text.includes("\u0000")) return setProblem("That file has no readable text. Use a .txt, .md or .eml file.");
    if (text.length > MAX_MESSAGE_LENGTH) setProblem(`Only the first ${MAX_MESSAGE_LENGTH} characters fit. Check that nothing important is cut off.`);
    saveDraft(REQUEST_DRAFT, text.slice(0, MAX_MESSAGE_LENGTH));
  };
  const extra = "inline-flex min-h-11 items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-muted transition-colors hover:bg-panel hover:text-ink sm:min-h-9";

  return (
    <div>
      <RequestBox draftKey={REQUEST_DRAFT} rows={rows} onCreate={create} />
      <div className="mt-2 flex flex-wrap items-center gap-x-1">
        <input ref={file} type="file" accept=".txt,.md,.eml,.csv,text/plain" aria-label="Choose a text file" className="hidden" onChange={(e) => { void load(e.target.files?.[0]); e.target.value = ""; }} />
        <button type="button" className={`${extra} -ml-2.5`} onClick={() => file.current?.click()}><FileText className="size-4" aria-hidden /> Add an email or text file</button>
        {!showReading && <button type="button" className={extra} onClick={() => setAdding(true)}><MessageSquarePlus className="size-4" aria-hidden /> Add your own reading</button>}
        <button type="button" className={extra} aria-expanded={choosing} onClick={() => setChoosing(!choosing)}><SlidersHorizontal className="size-4" aria-hidden /> How the agent works</button>
      </div>
      {problem && <p role="alert" className="mt-1 text-sm text-warn">{problem}</p>}
      {showReading && (
        <div className="mt-3">
          <label htmlFor="own-reading" className="mb-1.5 block text-sm font-medium">What you think they want <span className="font-normal text-muted">(optional, compared with their words and never treated as theirs)</span></label>
          <textarea id="own-reading" rows={2} maxLength={MAX_MESSAGE_LENGTH} value={reading} autoFocus={adding && !reading} onChange={(e) => setReading(e.target.value)} placeholder="I think they want… I will deliver…" className="field-sizing-content block max-h-60 min-h-20 w-full resize-none rounded-xl border border-line bg-raised px-4 py-3 text-base leading-relaxed placeholder:text-muted sm:text-[15px]" />
        </div>
      )}
      {choosing && <div className="mt-3"><ModePicker value={mode} onChange={setMode} /></div>}
      {samples && (
        <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">No request at hand? Try one:</span>
          {SAMPLES.map((s) => (
            <button key={s.label} type="button" onClick={() => { saveDraft(REQUEST_DRAFT, s.text); saveDraft(authorKey(REQUEST_DRAFT), ""); document.querySelector<HTMLTextAreaElement>("main textarea")?.focus(); }} className="min-h-11 rounded-lg border border-line bg-raised px-3 font-medium transition-colors hover:border-accent-ink hover:text-accent-ink sm:min-h-8">
              {s.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
