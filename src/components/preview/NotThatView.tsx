"use client";
import { useEffect, useMemo, useState } from "react";
import { Monitor, Smartphone } from "lucide-react";
import { SignInToShare } from "@/components/account/AccountStatus";
import { Button } from "@/components/ui/Button";
import { Quote } from "@/components/ui/Quote";
import { go } from "@/components/shell/nav";
import { CopyButton } from "@/components/ui/CopyButton";
import { FullView } from "@/components/ui/FullView";
import { Heading, Page } from "@/components/ui/Page";
import { Unread } from "@/components/ui/Unread";
import { Working } from "@/components/ui/Working";
import { canShare, useAccount } from "@/lib/account/session";
import { currentLayout } from "@/lib/preview/adapt";
import { grounded } from "@/lib/preview/basis";
import { isSettled, liveFlaws } from "@/lib/preview/apply";
import { styleOf, STYLES, type Style } from "@/lib/preview/layout";
import { openTopics } from "@/lib/preview/check";
import { reviewRef } from "@/lib/agent/interaction";
import { packPreview, withoutNotes } from "@/lib/share/link";
import type { Flaw, Preview, Project } from "@/lib/state/project";
import { actions, type Busy } from "@/lib/store/store";
import { BadVersion } from "./MockPage";
import { ReviewSummary } from "./ReviewSummary";

const MESSAGE = "Hi! Before I start, I made an early version from your message. The blue question marks show where I made an assumption. Tap one to confirm or correct it, then send me your answers. Or just tell me here.";
const isLocal = () => /^(localhost|127\.|192\.168\.|10\.|\[::1\])/.test(window.location.hostname);

export function NotThatView({ project, busy }: { project: Project; busy?: Busy }) {
  const preview = project.preview;
  const canCreate = openTopics(project).length > 0;
  const changed = Boolean(preview && preview.revision !== project.revision);

  return (
    <Page
      width="full"
      title="Not That! preview"
      intro="A version that obeys every word of the request but may not be what the client meant. They tap what is wrong, and each tap settles a decision."
      actions={preview && <>{preview.flaws.length > 0 && <FullView />}{canCreate && <Button disabled={Boolean(busy)} onClick={() => actions.createPreview(project.id)}>Make a new one</Button>}</>}
    >
      <ReviewSummary project={project} />
      {busy && <Working projectId={project.id} busy={busy} />}
      {!busy && project.pending && <div className="mb-6"><Unread project={project} /></div>}
      {!preview && !busy && !(project.pending && project.revision === 0) && (canCreate ? <Button variant="primary" onClick={() => actions.createPreview(project.id)}>Make the wrong version</Button> : <p className="text-[15px]">Every decision is settled, so there is nothing left to show.</p>)}
      {preview && preview.flaws.length === 0 && !busy && (
        <div className="space-y-3 text-[15px]">
          <p>Nothing here is worth showing. Asking the client directly will work better.</p>
          <Button onClick={() => go("clarifications")}>See the questions</Button>
        </div>
      )}
      {preview && preview.flaws.length > 0 && (
        <>
          {changed && !busy && <p className="mb-5 rounded-lg bg-warn-tint px-4 py-3 text-sm text-warn">The project has changed since this was made. Decisions that are now settled have been switched off.</p>}
          <Editor key={preview.at} project={project} preview={preview} />
        </>
      )}
    </Page>
  );
}

const DIRECTION: Record<Style, string> = { editorial: "Editorial", minimal: "Minimal", corporate: "Corporate", luxury: "Luxury", playful: "Playful", functional: "Functional" };

function Editor({ project, preview }: { project: Project; preview: Preview }) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const mayShare = canShare(useAccount());
  const live = useMemo(() => liveFlaws(project), [project]);
  const sent = useMemo(() => withoutNotes(project, live), [project, live]);
  const layout = useMemo(() => currentLayout(project), [project]);
  const [phone, setPhone] = useState(false);
  const size = (on: boolean, Icon: typeof Monitor, label: string) => (
    <button type="button" aria-pressed={phone === on} onClick={() => setPhone(on)} className={`flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium sm:min-h-8 ${phone === on ? "bg-accent-tint text-accent-ink" : "text-muted hover:bg-panel hover:text-ink"}`}><Icon className="size-4" aria-hidden /> {label}</button>
  );
  return (
    <div className="grid items-start gap-8 @4xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Screen size" className="hidden gap-1 sm:flex">{size(false, Monitor, "Wide screen")}{size(true, Smartphone, "Phone")}</div>
          {layout && (
            <label className="flex items-center gap-2 text-sm text-muted">
              Direction
              <select value={styleOf(layout)} onChange={(e) => actions.setPreviewStyle(project.id, e.target.value as Style)} className="min-h-11 rounded-lg border border-line bg-raised px-2 text-ink sm:min-h-9">{STYLES.map((s) => <option key={s} value={s}>{DIRECTION[s]}</option>)}</select>
            </label>
          )}
        </div>
        {live.length > 0 ? <div className={`mx-auto transition-[max-width] duration-300 ${phone ? "max-w-[390px]" : "max-w-full"}`}><BadVersion key={String(phone)} surface={preview.surface} layout={layout} flaws={live} activeId={activeId} onPick={setActiveId} /></div> : <p className="text-[15px]">Every flaw is switched off, so there is nothing to send.</p>}
      </div>
      <div className="min-w-0 space-y-8">
        {live.length > 0 && (mayShare ? <Share surface={preview.surface} layout={layout} flaws={sent} reference={reviewRef(project, true)} /> : <SignInToShare />)}
        <section>
          <Heading>{live.length === 1 ? "1 flaw" : `${live.length} flaws`} on</Heading>
          <ul className="mt-2 divide-y divide-line">
            {preview.flaws.map((f) => grounded(project, f)).map((f) => (
              <FlawRow key={f.id} flaw={f} settled={isSettled(project, f)} active={activeId === f.id} onSelect={() => setActiveId(f.id)} onToggle={() => actions.toggleFlaw(project.id, f.id)} />
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

function FlawRow({ flaw: f, settled, active, onSelect, onToggle }: { flaw: Flaw; settled: boolean; active: boolean; onSelect: () => void; onToggle: () => void }) {
  const on = f.on && !settled;
  return (
    <li className={`flex items-start gap-3 py-3 ${active ? "bg-accent-tint" : ""}`}>
      <button type="button" onClick={onSelect} className={`min-w-0 flex-1 rounded-md px-2 text-left ${on ? "" : "opacity-60"}`}>
        <span className="block text-[15px] font-medium">{f.label}</span>
        <span className="block">{f.quote ? <Quote>{f.quote}</Quote> : <span className="text-sm font-medium text-warn">Assumption, not from the client</span>}</span>
        <span className="mt-0.5 block text-sm leading-snug text-muted">{f.why}</span>
      </button>
      {settled ? (
        <span className="shrink-0 px-2 text-sm text-good">Settled</span>
      ) : (
        <button type="button" role="switch" aria-checked={on} aria-label={`Show ${f.label}`} onClick={onToggle} className="grid min-h-11 shrink-0 place-items-center px-2 sm:min-h-9">
          <span className={`flex h-6 w-10 items-center rounded-full p-0.5 transition-colors ${on ? "bg-accent" : "bg-muted/50"}`}>
            <span className={`size-5 rounded-full bg-white transition-transform ${on ? "translate-x-4" : ""}`} />
          </span>
        </button>
      )}
    </li>
  );
}

function Share({ surface, layout, flaws, reference }: { surface: Preview["surface"]; layout?: Preview["layout"]; flaws: Flaw[]; reference: string }) {
  const [link, setLink] = useState("");
  const [message, setMessage] = useState(MESSAGE);
  // Built ahead of the click, because some browsers refuse to copy after a delay.
  useEffect(() => {
    let current = true;
    void packPreview({ surface, layout, flaws, ref: reference }).then((code) => current && setLink(`${window.location.origin}/client#${code}`));
    return () => {
      current = false;
    };
  }, [surface, layout, flaws, reference]);

  return (
    <section className="rounded-lg border border-line bg-raised p-4">
      <h2 className="text-[17px] font-semibold">Send it to your client</h2>
      <label htmlFor="client-message" className="mt-3 mb-1.5 block text-sm font-medium">Message</label>
      <textarea id="client-message" value={message} onChange={(e) => setMessage(e.target.value)} rows={4} maxLength={600} className="field-sizing-content block w-full resize-none rounded-lg border border-line bg-raised px-3 py-2 text-base leading-relaxed sm:text-[15px]" />
      {link && (
        <div className="mt-3 flex flex-wrap gap-2">
          <CopyButton text={() => `${message.trim()}\n${link}`}>Copy message</CopyButton>
          <CopyButton text={() => link}>Copy link</CopyButton>
          <a href={link} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-muted hover:bg-panel hover:text-ink sm:min-h-9">
            Preview as client
          </a>
        </div>
      )}
      <p className="mt-3 text-sm leading-relaxed text-muted">
        Anyone with the link can read the quotes shown here. Your own reading and notes are never included. The client sends their answers back as a message, and you paste it under Clarifications.
      </p>
      {link && isLocal() && <p className="mt-2 text-sm leading-relaxed text-warn">This link only opens on this computer until Brief Ready is deployed.</p>}
    </section>
  );
}
