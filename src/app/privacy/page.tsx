import type { Metadata } from "next";
import { AccountShell } from "@/components/account/AccountShell";

export const metadata: Metadata = { title: "What happens to client messages | Brief Ready" };

const PARTS = [
  ["What is sent to the AI", "When you analyse a request, the messages in that project are sent to our server and from there to Google's Gemini API, which reads them. Google's own Gemini API terms apply to that text. Phone numbers and email addresses that we recognise are removed in your browser first. Names, addresses and anything else in the message are not removed, so take out what the AI does not need."],
  ["Where your projects are kept", "As a guest, they are kept in this browser only. With an account, they are also saved in our Firebase database, where only you can open them. The original message is saved as you pasted it, including phone numbers and emails."],
  ["What a client can see", "A client link holds the preview, the questions and the short quotes behind them. It does not hold your notes, your reading, your other projects or the full message. Anyone who has the link can open it."],
  ["Removing your data", "A project moved to Deleted can be deleted for good from the Projects page. Deleting your account in Settings removes the projects saved in it."],
];

export default function PrivacyPage() {
  return (
    <AccountShell wide>
      <h1 className="text-[30px] leading-tight font-semibold tracking-[-0.025em]">What happens to client messages</h1>
      {PARTS.map(([title, text]) => (
        <section key={title} className="mt-8">
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="mt-1.5 max-w-[68ch] text-base leading-relaxed">{text}</p>
        </section>
      ))}
    </AccountShell>
  );
}
