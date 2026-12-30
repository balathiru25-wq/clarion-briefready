"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { FileText, ListChecks, MessagesSquare, RotateCcw, MessageSquareX, X } from "lucide-react";
import { Boundary } from "@/components/shell/Boundary";
import { Brand } from "@/components/ui/Brand";
import { Button, buttonClass } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Working";
import { BriefView } from "@/components/workspace/BriefView";
import { RequirementsView } from "@/components/workspace/RequirementsView";
import { exampleProject } from "@/lib/demo/answers";
import { DEMO_ID } from "@/lib/demo/mode";
import { showExample, useStore } from "@/lib/store/store";
import { setUi, useUi } from "@/lib/store/ui";
import { Clarify } from "./Clarify";
import { Spot } from "./Spot";

const STAGES = [
  { id: "requirements", label: "Understand", short: "Understand", icon: ListChecks, hint: "Press any point to see the words it came from. The Pongal question stays open, because asking is not agreeing." },
  { id: "clarifications", label: "Clarify", short: "Clarify", icon: MessagesSquare, hint: "Pick the questions, change the message, then see what one reply settles." },
  { id: "preview", label: "Not That!", short: "Not That!", icon: MessageSquareX, hint: "This early version fits the request and still gets it wrong. Find the checkout nobody asked for and correct it." },
  { id: "brief", label: "Brief", short: "Brief", icon: FileText, hint: "Everything here can be edited, copied and downloaded. Open points stay listed as open." },
] as const;
type Stage = (typeof STAGES)[number]["id"];

/** The app's own links name a section. The example has four of them. */
const stageOf = (hash: string): Stage => STAGES.find((s) => s.id === hash.slice(1))?.id ?? "requirements";
const useStage = () =>
  useSyncExternalStore(
    (l) => {
      window.addEventListener("hashchange", l);
      return () => window.removeEventListener("hashchange", l);
    },
    () => stageOf(window.location.hash),
    () => "requirements" as const,
  );

const begin = () => showExample(exampleProject({ newId: () => crypto.randomUUID(), now: new Date().toISOString() }));

/** An example project to try out. It uses the app's own screens and rules with prepared answers, and it keeps nothing. */
export function Demo() {
  const stage = useStage();
  const store = useStore();
  const { wide } = useUi();
  const [round, setRound] = useState(0);
  const [hints, setHints] = useState(true);
  const main = useRef<HTMLElement>(null);
  const project = store.projects.find((p) => p.id === DEMO_ID);
  const now = STAGES.find((s) => s.id === stage)!;

  useEffect(() => {
    // This page's memory already holds real projects, so the example starts on a new page.
    if (!begin()) window.location.reload();
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
    return () => setUi({ wide: false });
  }, [stage]);

  const reset = () => {
    begin();
    setHints(true);
    setRound(round + 1);
    window.location.hash = "requirements";
  };
  const own = (className: string) => (
     
    <a href="/workspace" className={`${buttonClass("primary")} ${className}`}>Try with your own request</a>
  );
  return (
    <div className="min-h-dvh">
      <a href="#main" onClick={(e) => { e.preventDefault(); main.current?.focus(); }} className="sr-only z-50 rounded-lg bg-accent px-4 py-2 text-on-accent focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to the example</a>
      {!wide && (
        <header className="sticky top-0 z-30 border-b border-line bg-raised print:hidden">
          <div className="mx-auto flex max-w-[1400px] items-center gap-1 px-3 pt-2 sm:px-6 lg:px-8">
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" aria-label="Brief Ready, home" className="rounded-md py-2 max-sm:hidden"><Brand /></a>
            <p className="mr-auto rounded-md bg-panel px-2.5 py-1 text-sm font-medium text-muted sm:ml-3">Example data</p>
            <Button variant="ghost" onClick={reset}><RotateCcw className="size-4" aria-hidden /> <span>Reset<span className="max-sm:sr-only"> example</span></span></Button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" className={buttonClass("ghost")}><X className="size-4" aria-hidden /> <span>Exit<span className="max-sm:sr-only"> demo</span></span></a>
            {own("ml-1 max-md:hidden")}
          </div>
          <nav aria-label="Example" className="mx-auto flex max-w-[1400px] px-1 sm:gap-2 sm:px-4 lg:px-6">
            {STAGES.map((s) => (
              <a key={s.id} href={`#${s.id}`} aria-label={s.label} aria-current={s.id === stage ? "page" : undefined} className={`flex min-h-11 flex-1 items-center justify-center gap-2 border-b-2 px-1 text-sm font-medium transition-colors sm:flex-none sm:px-3 ${s.id === stage ? "border-accent text-accent-ink" : "border-transparent text-muted hover:text-ink"}`}>
                <s.icon className="size-4 max-sm:hidden" aria-hidden /> <span className="sm:hidden">{s.short}</span><span className="max-sm:hidden">{s.label}</span>
              </a>
            ))}
          </nav>
        </header>
      )}
      {wide && <Button className="fixed right-4 bottom-4 z-30 shadow-pop print:hidden" onClick={() => setUi({ wide: false })}>Leave full view</Button>}
      {store.notice && <p role="status" className="border-b border-line bg-panel px-4 py-2 text-center text-sm print:hidden">{store.notice}</p>}
      <main id="main" ref={main} tabIndex={-1} className="@container outline-none">
        {!project ? (
          <div role="status" aria-label="Opening the example" className="mx-auto max-w-[1120px] px-4 pt-16"><Skeleton lines={7} /></div>
        ) : (
          <>
            {hints && !wide && (
              <div className="mx-auto mt-4 max-w-[1400px] px-4 sm:px-6 lg:px-8 print:hidden">
                <p className="flex items-center gap-3 rounded-lg bg-accent-tint py-1.5 pr-1.5 pl-4 text-[15px] leading-snug"><span className="flex-1">{now.hint}</span><Button variant="ghost" onClick={() => setHints(false)}>Hide tips</Button></p>
              </div>
            )}
            <Boundary key={`${stage}${round}`} title="The example hit a problem">
              {stage === "requirements" && <RequirementsView project={project} />}
              {stage === "clarifications" && <Clarify project={project} busy={store.busy[project.id]} />}
              {stage === "preview" && <Spot project={project} />}
              {stage === "brief" && <BriefView project={project} busy={store.busy[project.id]} />}
            </Boundary>
          </>
        )}
      </main>
      {!wide && (
        <footer className="border-t border-line bg-raised px-4 py-10 text-center print:hidden">
          <p className="font-serif text-xl font-semibold">Have a client message of your own?</p>
          <p className="mx-auto mt-1.5 mb-5 max-w-[52ch] text-[15px] text-muted">This example uses prepared answers. With your own request, the AI reads the message and the same rules apply. No account required.</p>
          {own("")}
        </footer>
      )}
    </div>
  );
}
