"use client";
import { useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { Button, buttonClass } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Page } from "@/components/ui/Page";
import { Skeleton } from "@/components/ui/Working";
import { isWebAddress, type Profile } from "@/lib/account/profile";
import { updateProfile, useAccount } from "@/lib/account/session";
import { ErrorNote, ProfileFailed } from "./AuthFlow";
import { useTask } from "./useTask";

const MAX = 20;
type Work = Profile["portfolio"][number];

export function Portfolio() {
  const account = useAccount();
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const task = useTask();
  const loading = account.status === "loading" || (account.status === "member" && account.profileState === "loading");
  const { portfolio, services, stack, expertise } = account.profile;
  const save = (next: Work[]) => task.run(() => updateProfile({ portfolio: next })).then((ok) => { if (ok) setEditing(null); });

  if (loading) return <Page title="Portfolio" width="text"><Skeleton lines={4} /></Page>;
  if (account.status !== "member") {
    return (
      <Page title="Portfolio" width="text" intro="Keep links to your best work, your services and your tools in one place.">
        <p className="mb-4 text-[15px]">A portfolio is stored in your account, so it needs one.</p>
        {account.status === "off" ? <p className="text-[15px] text-muted">Accounts are not set up on this copy of Brief Ready.</p> : <Link href="/sign-up" className={buttonClass("primary")}>{account.status === "unverified" ? "Confirm your email" : "Create a free account"}</Link>}
      </Page>
    );
  }
  if (account.profileState === "failed") return <Page title="Portfolio" width="text"><ProfileFailed /></Page>;
  return (
    <Page title="Portfolio" width="text" intro="Only you see this. Your services and tools help the AI choose what suits your work." actions={editing === null && portfolio.length < MAX && <Button variant="primary" onClick={() => setEditing("new")}>Add work</Button>}>
      <ErrorNote>{task.error}</ErrorNote>
      {editing === "new" && <Editor busy={task.busy} onCancel={() => setEditing(null)} onSave={(w) => void save([...portfolio, w])} />}
      {portfolio.length === 0 && editing === null && <p className="py-6 text-[15px] text-muted">Nothing here yet. Add a project you are proud of.</p>}
      {portfolio.length > 0 && (
        <ul className="divide-y divide-line rounded-lg border border-line bg-raised">
          {portfolio.map((w, i) => (
            <li key={`${w.url}${i}`} className="px-4 py-3 sm:px-5">
              {editing === i ? <Editor work={w} busy={task.busy} onCancel={() => setEditing(null)} onSave={(next) => void save(portfolio.map((x, n) => (n === i ? next : x)))} /> : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <a href={w.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 basis-56 hover:text-accent-ink">
                    <span className="flex items-center gap-1.5 font-medium">{w.title || w.url} <ExternalLink className="size-3.5 shrink-0 text-muted" aria-hidden /></span>
                    <span className="block truncate text-sm text-muted">{w.url.replace(/^https?:\/\//, "")}</span>
                  </a>
                  <span className="flex"><Button variant="ghost" onClick={() => setEditing(i)}>Edit</Button><Button variant="ghost" disabled={task.busy} onClick={() => void save(portfolio.filter((_, n) => n !== i))}>Remove</Button></span>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <dl className="mt-9 divide-y divide-line border-y border-line text-[15px]">
        {([["Expertise", expertise], ["Services", services.join(", ")], ["Tools", stack.join(", ")]] as const).map(([label, value]) => <div key={label} className="gap-4 py-3 sm:grid sm:grid-cols-[8rem_1fr]"><dt className="text-muted">{label}</dt><dd>{value || <span className="text-muted">Not added</span>}</dd></div>)}
      </dl>
      <Link href="/settings#professional" className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-accent-ink hover:underline">Change these in settings</Link>
    </Page>
  );
}

function Editor({ work, busy, onSave, onCancel }: { work?: Work; busy: boolean; onSave: (w: Work) => void; onCancel: () => void }) {
  const [form, setForm] = useState(work ?? { title: "", url: "" });
  const [problem, setProblem] = useState("");
  return (
    <form
      noValidate
      className="mb-4 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const url = form.url.trim();
        if (!isWebAddress(url)) return setProblem("Enter a full web address, starting with https://");
        onSave({ title: form.title.trim(), url });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" autoFocus maxLength={80} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <Field label="Web address" inputMode="url" placeholder="https://" maxLength={300} value={form.url} error={problem} onChange={(e) => { setProblem(""); setForm({ ...form, url: e.target.value }); }} />
      </div>
      <div className="flex gap-2"><Button type="submit" variant="primary" disabled={busy}>{busy ? "Saving" : "Save"}</Button><Button variant="ghost" onClick={onCancel}>Cancel</Button></div>
    </form>
  );
}
