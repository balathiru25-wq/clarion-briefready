"use client";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Composer } from "@/components/ui/Composer";
import { readEmail } from "@/lib/agent/email";
import { saveDraft } from "@/lib/store/drafts";
import { linesOf, readThread, type Thread } from "@/lib/agent/thread";

type Props = Omit<Parameters<typeof Composer>[0], "onSubmit" | "keepText" | "children"> & {
  draftKey: string;
  onText: (text: string) => unknown;
  onThread: (thread: Thread, client: string, original: string) => unknown;
};

/** A box for a client's words that also takes a whole chat, and asks who the client is. */
export function ReplyBox({ onText, onThread, ...composer }: Props) {
  const [chat, setChat] = useState<{ thread: Thread; original: string; mail: boolean } | null>(null);
  // The text leaves its box only once it is recorded, so Cancel or a reload brings it back.
  const finish = (recorded: unknown) => {
    if (recorded !== false) saveDraft(composer.draftKey, "");
    setChat(null);
  };
  if (chat) {
    return (
      <div className="rounded-xl border border-line bg-raised p-4">
        <p className="font-medium">{chat.mail ? "This looks like an email with earlier messages in it. Who is the client?" : "This looks like a chat. Which one is the client?"}</p>
        <p className="mt-0.5 text-sm text-muted">Only the client&apos;s own lines count as evidence.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {chat.thread.speakers.filter((s) => linesOf(chat.thread, s)).map((s) => (
            <Button key={s} disabled={composer.disabled} onClick={() => finish(onThread(chat.thread, s, chat.original))}>{s}</Button>
          ))}
          <Button variant="ghost" disabled={composer.disabled} onClick={() => finish(onText(chat.original))}>All of it is the client</Button>
          <Button variant="ghost" onClick={() => setChat(null)}>Cancel</Button>
        </div>
      </div>
    );
  }
  return (
    <Composer
      {...composer}
      onSubmit={(text) => {
        const mail = readEmail(text);
        const thread = mail ?? readThread(text);
        if (thread && thread.speakers.length > 1) {
          setChat({ thread, original: text, mail: Boolean(mail) });
          return false;
        }
        // One email from one person: the lines about who sent it are not part of what they said.
        return onText(mail ? linesOf(mail, mail.speakers[0]) : text);
      }}
    />
  );
}
