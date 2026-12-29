"use client";
import { useEffect, useRef } from "react";
import { Highlighted } from "@/components/ui/Quote";
import type { Message } from "@/lib/state/project";
import { useUi } from "@/lib/store/ui";
import { ago } from "@/lib/time";

const SPEAKER: Record<Message["kind"], string> = { request: "Client's request", reply: "Client's reply", answer: "Client's answer", assistant: "Brief Ready", sent: "Your message" };

/** The words themselves. Picking a requirement marks the sentence it rests on and brings it into view. */
export function Messages({ messages, large }: { messages: Message[]; large?: boolean }) {
  const { evidence } = useUi();
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (!evidence?.messageId) return;
    const timer = setTimeout(() => {
      const el = list.current?.querySelector(".found") ?? list.current?.querySelector(`[data-message="${CSS.escape(evidence.messageId!)}"]`);
      el?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }, 80);
    return () => clearTimeout(timer);
  }, [evidence]);
  return (
    <ol ref={list} className="space-y-6">
      {messages.map((m) => {
        const client = m.kind !== "assistant" && m.kind !== "sent";
        return (
          <li key={m.id} data-message={m.id} className={client ? "" : m.kind === "sent" ? "rounded-lg bg-panel px-4 py-3" : "border-l border-line pl-4"}>
            <h3 className="mb-1 flex flex-wrap justify-between gap-x-3 text-[13px] text-muted"><span className="font-medium">{m.notes ? "Your notes of what they asked for" : SPEAKER[m.kind]}</span><time dateTime={m.at}>{ago(m.at)}</time></h3>
            {m.context && <p className="mb-1.5 text-sm text-muted">You asked: {m.context}</p>}
            <p className={`whitespace-pre-wrap [overflow-wrap:anywhere] ${client ? `font-serif leading-relaxed ${large ? "text-[17px]" : "text-base"}` : "text-[15px] leading-relaxed"}`}>
              <Highlighted text={m.text} quote={evidence?.messageId === m.id ? evidence.quote : undefined} />
            </p>
            {m.thread && (
              <details className="mt-1.5 text-sm text-muted">
                <summary className="w-fit py-2 font-medium">Show the whole conversation</summary>
                <p className="pt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{m.thread}</p>
              </details>
            )}
          </li>
        );
      })}
    </ol>
  );
}
