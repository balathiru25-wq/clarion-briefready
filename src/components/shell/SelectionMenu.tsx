"use client";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/store/store";
import { setUi } from "@/lib/store/ui";
import { useRoute } from "./nav";

const QUESTIONS = [
  { label: "Ask about this", question: "" },
  { label: "Is it confirmed?", question: "Is this confirmed by the client? Show me the words it rests on." },
  { label: "What does it affect?", question: "What does this affect if it changes or turns out to be wrong?" },
];

/** Appears next to text picked inside a project, so a question can start from the words themselves. */
export function SelectionMenu() {
  const { projectId, path } = useRoute();
  const ready = useStore().projects.some((p) => p.id === projectId && p.revision > 0);
  const [picked, setPicked] = useState<{ text: string; x: number; y: number; path: string } | null>(null);

  useEffect(() => {
    if (!ready) return;
    let timer: ReturnType<typeof setTimeout>;
    const look = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const selection = document.getSelection();
        const text = selection?.toString().trim() ?? "";
        const from = selection?.anchorNode?.parentElement;
        if (!selection?.rangeCount || text.length < 3 || !from?.closest("[data-askable]") || from.closest("textarea, input")) return setPicked(null);
        const box = selection.getRangeAt(0).getBoundingClientRect();
        if (!box.width) return setPicked(null);
        setPicked({ text: text.slice(0, 600), x: Math.min(window.innerWidth - 180, Math.max(180, box.left + box.width / 2)), y: box.top > 120 ? box.top - 50 : box.bottom + 10, path: window.location.pathname });
      }, 220);
    };
    const hide = () => setPicked(null);
    document.addEventListener("selectionchange", look);
    window.addEventListener("scroll", hide, { passive: true });
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", look);
      window.removeEventListener("scroll", hide);
    };
  }, [ready]);

  if (!picked || !ready || picked.path !== path) return null;
  return (
    <div role="toolbar" aria-label="Ask AI about the selected text" style={{ left: picked.x, top: picked.y }} className="fixed z-40 flex -translate-x-1/2 rounded-lg border border-line bg-raised p-0.5 shadow-pop print:hidden">
      {QUESTIONS.map((q) => (
        <button
          key={q.label}
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => {
            setUi({ assistant: true, selection: picked.text, asking: q.question });
            document.getSelection()?.removeAllRanges();
          }}
          className="min-h-10 rounded-md px-2.5 text-[13px] font-medium whitespace-nowrap hover:bg-panel sm:min-h-8"
        >
          {q.label}
        </button>
      ))}
    </div>
  );
}
