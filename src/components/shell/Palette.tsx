"use client";
import { useMemo, useState, type ComponentType } from "react";
import { useRouter } from "next/navigation";
import { Compass, CornerDownLeft, FolderOpen, ListChecks, MessageSquareText, Monitor, Moon, Plus, Search, Settings, Sun } from "lucide-react";
import { isLive } from "@/lib/agent/events";
import { useStore } from "@/lib/store/store";
import { setTheme } from "@/lib/store/theme";
import { setUi, useUi } from "@/lib/store/ui";
import { navigate, resumePath, sectionPath, SECTIONS, useRoute } from "./nav";
import { PAGES } from "./Shell";

interface Entry {
  id: string;
  group: string;
  label: string;
  note?: string;
  icon: ComponentType<{ className?: string }>;
  run: () => void;
}

const has = (text: string, words: string[]) => words.every((w) => text.toLowerCase().includes(w));

/** Finds a project, a section, a requirement or a command. Everything listed does something. */
export function Palette() {
  const router = useRouter();
  const { projects } = useStore();
  const { opened } = useUi();
  const { projectId } = useRoute();
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const close = () => setUi({ palette: false });

  const entries = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const live = projects.filter(isLive).toSorted((a, b) => (opened[b.id]?.at ?? b.updatedAt).localeCompare(opened[a.id]?.at ?? a.updatedAt));
    const current = live.find((p) => p.id === projectId);
    const list: Entry[] = [
      ...(current ? SECTIONS.map((s): Entry => ({ id: s.id, group: "This project", label: s.label, icon: s.icon, run: () => navigate(sectionPath(current.id, s.id)) })) : []),
      ...live.filter((p) => p.id !== projectId).map((p): Entry => ({ id: p.id, group: "Projects", label: p.title, note: p.kind, icon: FolderOpen, run: () => navigate(resumePath(p.id)) })),
      ...PAGES.map((p): Entry => ({ id: p.href, group: "Go to", label: p.label, icon: p.icon, run: () => navigate(p.href) })),
      { id: "settings", group: "Go to", label: "Settings", icon: Settings, run: () => router.push("/settings") },
      { id: "example", group: "Go to", label: "See how it works", icon: Compass, run: () => void window.open("/demo", "_blank", "noopener") },
      { id: "new", group: "Commands", label: "New project", icon: Plus, run: () => navigate("/workspace") },
      { id: "light", group: "Commands", label: "Use the light theme", icon: Sun, run: () => setTheme("light") },
      { id: "dark", group: "Commands", label: "Use the dark theme", icon: Moon, run: () => setTheme("dark") },
      { id: "system", group: "Commands", label: "Use the system theme", icon: Monitor, run: () => setTheme("system") },
    ];
    if (!words.length) return [...list.filter((e) => e.group === "Projects").slice(0, 5), ...list.filter((e) => e.group !== "Projects")];
    const facts = live
      .flatMap((p) => p.facts.filter((f) => has(`${f.text} ${f.quote ?? ""}`, words)).map((f): Entry => ({ id: `${p.id}${f.id}`, group: "Requirements", label: f.text, note: p.title, icon: ListChecks, run: () => { setUi({ evidence: f.messageId ? { messageId: f.messageId, quote: f.quote } : null }); navigate(sectionPath(p.id, "requirements")); } })))
      .slice(0, 6);
    const ask: Entry = { id: "ask", group: "Ask AI", label: `Ask: ${query.trim()}`, icon: MessageSquareText, run: () => setUi({ assistant: true, asking: query.trim() }) };
    return [...list.filter((e) => has(`${e.label} ${e.note ?? ""}`, words)), ...facts, ...(live.length ? [ask] : [])];
  }, [projects, opened, projectId, query, router]);

  const active = Math.min(at, entries.length - 1);
  const run = (e?: Entry) => {
    if (!e) return;
    close();
    e.run();
  };
  const groups = [...new Set(entries.map((e) => e.group))];
  const ordered = groups.flatMap((g) => entries.filter((e) => e.group === g));

  return (
    <dialog
      aria-label="Search and commands"
      ref={(el) => { if (el && !el.open) el.showModal(); }}
      onClose={close}
      onClick={(e) => e.target === e.currentTarget && close()}
      className="m-0 mx-auto mt-[8dvh] w-[min(40rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-line bg-raised p-0 text-ink shadow-pop backdrop:bg-black/40 sm:mt-[14dvh]"
    >
      <div className="flex items-center gap-3 border-b border-line px-4">
        <Search className="size-4 shrink-0 text-muted" aria-hidden />
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-list"
          aria-activedescendant={ordered[active] ? `palette-${active}` : undefined}
          aria-label="Search projects, requirements and commands"
          placeholder="Search projects, requirements and commands"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setAt(0); }}
          onKeyDown={(e) => {
            const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
            if (step && ordered.length) {
              e.preventDefault();
              const next = (active + step + ordered.length) % ordered.length;
              setAt(next);
              document.getElementById(`palette-${next}`)?.scrollIntoView({ block: "nearest" });
            } else if (e.key === "Enter") {
              e.preventDefault();
              run(ordered[active]);
            }
          }}
          className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
        />
        <kbd className="hidden font-mono text-xs text-muted sm:block">Esc</kbd>
      </div>
      <div id="palette-list" role="listbox" aria-label="Results" className="max-h-[min(26rem,60dvh)] overflow-y-auto p-2">
        {ordered.length === 0 && <p className="px-3 py-8 text-center text-sm text-muted">Nothing matches “{query}”.</p>}
        {ordered.map((e, i) => (
          <div key={`${e.group}${e.id}`}>
            {(i === 0 || ordered[i - 1].group !== e.group) && <p className="px-3 pt-3 pb-1 text-[13px] text-muted first:pt-1">{e.group}</p>}
            <div id={`palette-${i}`} role="option" aria-selected={i === active} onPointerMove={() => i !== active && setAt(i)} onClick={() => run(e)} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 text-sm sm:min-h-10 ${i === active ? "bg-accent-tint" : ""}`}>
              <e.icon className={`size-4 shrink-0 ${i === active ? "text-accent-ink" : "text-muted"}`} />
              <span className="min-w-0 flex-1 truncate">{e.label}</span>
              {e.note && <span className="max-w-[40%] truncate text-[13px] text-muted">{e.note}</span>}
              {i === active && <CornerDownLeft className="size-3.5 shrink-0 text-muted" aria-hidden />}
            </div>
          </div>
        ))}
      </div>
    </dialog>
  );
}
