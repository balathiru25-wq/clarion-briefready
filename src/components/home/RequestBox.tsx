"use client";
import { ReplyBox } from "@/components/agent/ReplyBox";
import { Composer } from "@/components/ui/Composer";
import { linesOf } from "@/lib/agent/thread";
import { useDraft } from "@/lib/store/drafts";

/** Whose words a draft holds. Kept next to the text, so a reload never turns the freelancer's notes into the client's words. */
export const authorKey = (draftKey: string) => `${draftKey}.author`;
type Extra = { thread?: string; notes?: boolean };

/** The first words about a project: what the client wrote, or what the freelancer wrote down after talking to them. */
export function RequestBox({ draftKey, rows, onCreate }: { draftKey: string; rows: number; onCreate: (text: string, extra: Extra) => void }) {
  const [author, setAuthor] = useDraft(authorKey(draftKey));
  const notes = author === "me";
  const create = (text: string, extra: Extra) => {
    setAuthor("");
    onCreate(text, extra);
  };
  const box = { draftKey, rows, hideLabel: true, submitLabel: "Analyse request" };
  return (
    <>
      <div role="group" aria-label="Whose words are these?" className="mb-2 flex w-fit max-w-full gap-0.5 rounded-lg bg-panel p-0.5">
        {[[false, "Client's words"], [true, "My description"]].map(([mine, label]) => (
          <button key={String(label)} type="button" aria-pressed={notes === mine} onClick={() => setAuthor(mine ? "me" : "")} className={`min-h-11 rounded-md px-3 text-sm font-medium transition-colors sm:min-h-8 ${notes === mine ? "bg-raised shadow-sm" : "text-muted hover:text-ink"}`}>{label}</button>
        ))}
      </div>
      {notes ? (
        <Composer {...box} label="What the client told you" placeholder="Describe what the client asked for, in a call or a meeting. Any kind of work" hint="Marked as your notes, never as the client's words" onSubmit={(text) => create(text, { notes: true })} />
      ) : (
        <ReplyBox {...box} label="What your client wrote" placeholder="Paste the client's message, email or whole chat, exactly as they wrote it" hint="Phone numbers and emails are removed before this is sent to the AI" onText={(text) => create(text, {})} onThread={(thread, client, original) => create(linesOf(thread, client), { thread: original })} />
      )}
    </>
  );
}
