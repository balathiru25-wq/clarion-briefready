"use client";
// Small questions asked while the freelancer is doing the thing they are about, in place of a long form at the start.
import { Button } from "@/components/ui/Button";
import { TONES, type AiPreferences } from "@/lib/account/profile";
import { remember, updateProfile, useAccount } from "@/lib/account/session";
import { clearSuggestion, SUGGESTIONS, useSuggestion } from "@/lib/account/suggest";
import { useTask } from "./useTask";

export function WorkPrompts() {
  const account = useAccount();
  const suggestion = useSuggestion();
  const { busy, error, run } = useTask();
  if (account.status !== "member" || account.profileState !== "ready") return null;
  const { profile, memories } = account;
  const text = suggestion && SUGGESTIONS[suggestion];
  const decline = (key: string) => updateProfile({ declined: [...new Set([...profile.declined, key])] });

  if (suggestion && text && !profile.declined.includes(suggestion) && !memories.some((m) => m.text === text)) {
    return (
      <Prompt title="Remember this for all your projects?" note={`“${text}”`} error={error}>
        <Button disabled={busy} onClick={() => void run(() => remember(text, "suggested")).then((ok) => ok && clearSuggestion())}>Remember</Button>
        <Button variant="ghost" disabled={busy} onClick={() => void run(() => decline(suggestion)).then((ok) => ok && clearSuggestion())}>No</Button>
      </Prompt>
    );
  }
  if (!profile.ai.tone && !profile.declined.includes("tone")) {
    return (
      <Prompt title="How should your messages to clients sound?" note="Used from the next message you plan. You can change it in settings." error={error}>
        {Object.entries(TONES).map(([tone, label]) => (
          <Button key={tone} disabled={busy} onClick={() => void run(() => updateProfile({ ai: { ...profile.ai, tone: tone as AiPreferences["tone"] } }))}>{label}</Button>
        ))}
        <Button variant="ghost" disabled={busy} onClick={() => void run(() => decline("tone"))}>No preference</Button>
      </Prompt>
    );
  }
  return null;
}

function Prompt({ title, note, error, children }: { title: string; note: string; error: string; children: React.ReactNode }) {
  return (
    <aside aria-label={title} className="rounded-lg bg-accent-tint px-3 py-3">
      <p className="text-[15px] font-medium">{title}</p>
      <p className="mt-0.5 text-sm text-muted">{note}</p>
      {error && <p role="alert" className="mt-1 text-sm text-bad">{error}</p>}
      <div className="mt-2.5 flex flex-wrap gap-2">{children}</div>
    </aside>
  );
}
