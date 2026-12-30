"use client";
import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { DemoLink } from "@/components/demo/DemoLink";
import { NotThatCard } from "@/components/preview/NotThatCard";
import { ProposalItem } from "@/components/agent/Approvals";
import { stepButton } from "@/components/agent/NextStep";
import { Why } from "@/components/agent/Why";
import { ProjectSheet } from "@/components/projects/ProjectLine";
import { PaperStack } from "@/components/art/PaperStack";
import { Tilt } from "@/components/art/Tilt";
import { NavLink, resumePath, sectionPath } from "@/components/shell/nav";
import { buttonClass, Button } from "@/components/ui/Button";
import { Heading } from "@/components/ui/Page";
import { Skeleton, Working } from "@/components/ui/Working";
import { useAccount } from "@/lib/account/session";
import { plural } from "@/lib/agent/activity";
import { approvalQueue, changesSince, isLive, stepQueue } from "@/lib/agent/events";
import type { Project } from "@/lib/state/project";
import { actions, useStore } from "@/lib/store/store";
import { useUi } from "@/lib/store/ui";
import { ago } from "@/lib/time";
import { NewRequest } from "./NewRequest";

export function Home() {
  const { ready, projects } = useStore();
  const account = useAccount();
  const live = projects.filter(isLive);
  if (!ready) return <div role="status" aria-label="Opening your projects" className="mx-auto max-w-[1120px] px-4 pt-12 sm:px-8"><Skeleton lines={6} /></div>;
  if (live.length === 0 && account.status !== "member") return <FirstVisit hasOld={projects.length > 0} />;
  return <Desk projects={live} />;
}

function FirstVisit({ hasOld }: { hasOld: boolean }) {
  const { status } = useAccount();
  return (
    <div>
      <div className="night">
        <div className="mx-auto grid max-w-[1120px] items-center gap-x-10 px-4 pt-10 pb-32 sm:px-8 sm:pt-16 sm:pb-40 md:grid-cols-[1fr_auto]">
          <div>
            <h1 className="display text-[clamp(2.7rem,7vw,5.6rem)] leading-[0.92]!">What did your client ask for?</h1>
            <p className="mt-5 max-w-[52ch] text-base leading-relaxed text-muted sm:text-lg">Paste their message. You get what they confirmed, what is vague, what to ask, and a brief where every line points back to their words.</p>
          </div>
          <div className="perspective-(--depth) max-md:hidden"><Tilt degrees={9} far className="transform-3d"><PaperStack className="mx-8 origin-center scale-90" /></Tilt></div>
        </div>
      </div>
      <div className="mx-auto -mt-24 w-full max-w-[1120px] px-4 pb-14 sm:-mt-28 sm:px-8">
          <Recover />
          <NewRequest />
          <div className="mt-8"><NotThatCard /></div>
          <p className="mt-8 text-sm leading-relaxed text-muted">
            {status === "guest" && <>Your projects are saved in this browser. <Link href="/sign-up" className="font-medium text-accent-ink underline-offset-4 hover:underline">Create an account</Link> to access them on other devices. </>}
            {hasOld && <NavLink href="/projects" className="font-medium text-accent-ink underline-offset-4 hover:underline">See archived and deleted projects</NavLink>}{" "}
            <Link href="/privacy" className="font-medium text-accent-ink underline-offset-4 hover:underline">What happens to client messages</Link>
          </p>
          <DemoLink plain newTab className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-accent-ink underline-offset-4 hover:underline" />
      </div>
    </div>
  );
}

/** Offers back projects an earlier version could not open. */
function Recover() {
  const { recovered, projects } = useStore();
  const back = recovered.filter((p) => !projects.some((x) => x.id === p.id));
  if (back.length === 0) return null;
  return (
    <section aria-label="Recovered projects" className="mb-6 flex flex-wrap items-center justify-between gap-3 sheet-paper p-4">
      <div className="min-w-0 flex-1 basis-64">
        <h2 className="font-semibold">{back.length === 1 ? "1 project can be restored" : `${back.length} projects can be restored`}</h2>
        <p className="mt-0.5 text-[15px] text-muted">An earlier version could not open {back.length === 1 ? "it" : "them"}: {back.map((p) => p.title).join(", ")}.</p>
      </div>
      <div className="flex gap-2">
        <Button variant="primary" onClick={() => actions.restoreRecovered()}>Restore</Button>
        <Button variant="ghost" onClick={() => actions.hideRecovered()}>Not now</Button>
      </div>
    </section>
  );
}

const greeting = () => {
  const hour = new Date().getHours();
  return hour < 5 ? "Working late" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
};
const SHOWN = 4;

function Desk({ projects }: { projects: Project[] }) {
  const account = useAccount();
  const { busy } = useStore();
  const ui = useUi();
  const member = account.status === "member";
  const name = account.profile.name.trim().split(/\s+/)[0];
  const approvals = approvalQueue(projects);
  const steps = stepQueue(projects);
  const news = changesSince(projects, ui.previousVisit);
  const recent = projects.toSorted((a, b) => Number(b.shelf.pinned) - Number(a.shelf.pinned) || (ui.opened[b.id]?.at ?? b.updatedAt).localeCompare(ui.opened[a.id]?.at ?? a.updatedAt));
  const last = recent.toSorted((a, b) => (ui.opened[b.id]?.at ?? "").localeCompare(ui.opened[a.id]?.at ?? ""))[0];
  const running = projects.filter((p) => busy[p.id]);
  const waiting = approvals.length + steps.length;

  return (
    <div>
      <div className="night">
        <div className="mx-auto max-w-[1240px] px-4 pt-9 pb-10 sm:px-8 sm:pt-14 sm:pb-14">
      <h1 className="display text-[clamp(2.4rem,5.6vw,4.4rem)] leading-[0.95]!">{member ? `${greeting()}${name ? `, ${name}` : ""}` : "Welcome back"}</h1>
      <p className="mt-3 text-base text-muted sm:text-lg">
        {projects.length === 0 ? "Paste a client's request to start your first project." : waiting === 0 ? "Nothing needs you right now." : approvals.length ? `${plural(approvals.length, "change")} ${approvals.length === 1 ? "is" : "are"} waiting for your approval${steps.length ? `, and ${plural(steps.length, "project")} ${steps.length === 1 ? "has" : "have"} a next step` : ""}.` : `${plural(steps.length, "project")} ${steps.length === 1 ? "has" : "have"} a next step for you.`}
      </p>

          {recent.length > 0 && (
            <section aria-labelledby="recent" className="mt-8 sm:mt-10">
              <div className="mb-3 flex items-center justify-between gap-4"><h2 id="recent" className="text-base font-medium">Recent projects</h2><NavLink href="/projects" className="inline-flex min-h-11 items-center text-[15px] font-medium underline-offset-4 hover:underline">All projects</NavLink></div>
              <ul className="day grid gap-3 bg-transparent! sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
                {recent.slice(0, 4).map((p, i) => <li key={p.id} className={`perspective-(--depth) ${i > 1 ? "max-sm:hidden" : ""}`}><Tilt degrees={6} className="h-full"><ProjectSheet project={p} /></Tilt></li>)}
              </ul>
            </section>
          )}
        </div>
      </div>

      <div className="mx-auto grid w-full max-w-[1240px] items-start gap-x-12 gap-y-10 px-4 pt-9 pb-16 sm:px-8 sm:pt-12 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-10">
          <Recover />
          {!member && last && (
            <section className="flex flex-wrap items-center justify-between gap-3 sheet-paper p-4">
              <div className="min-w-0 flex-1 basis-56">
                <h2 className="truncate font-semibold">{last.title}</h2>
                <p className="mt-0.5 text-[15px] text-muted">You last worked on this {ago(ui.opened[last.id]?.at ?? last.updatedAt)}.</p>
              </div>
              <NavLink href={resumePath(last.id)} className={buttonClass("primary")}>Continue</NavLink>
            </section>
          )}

          {approvals.length > 0 && (
            <section aria-labelledby="queue">
              <Heading id="queue" aside={<span className="text-sm text-muted">Nothing changes until you approve</span>}>Waiting for your approval</Heading>
              <ul className="divide-y divide-line sheet-paper px-4 sm:px-5">
                {approvals.slice(0, SHOWN).map(({ project, proposal }) => <ProposalItem key={proposal.id} project={project} proposal={proposal} named />)}
              </ul>
              {approvals.length > SHOWN && <p className="mt-2 text-sm text-muted">{approvals.length - SHOWN} more, inside {[...new Set(approvals.slice(SHOWN).map((a) => a.project.title))].join(", ")}.</p>}
            </section>
          )}

          <NotThatCard project={last} />

          {steps.length > 0 && (
            <section aria-labelledby="steps">
              <Heading id="steps">What to do next</Heading>
              <ul className="divide-y divide-line sheet-paper px-4 sm:px-5">
                {steps.slice(0, SHOWN + 1).map(({ project, next }) => {
                  const button = stepButton(next.step);
                  const serious = project.mismatches.find((m) => m.status === "open" && (m.kind === "contradiction" || m.kind === "client_conflict"));
                  return (
                    <li key={project.id} className="py-4">
                      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
                        <div className="min-w-0 flex-1 basis-64">
                          <p className="truncate text-sm text-muted">{project.title}</p>
                          <h3 className="mt-0.5 font-semibold [overflow-wrap:anywhere]">{next.title}</h3>
                        </div>
                        {busy[project.id] ? null : button && <Button onClick={() => button.run(project)}>{button.label}</Button>}
                      </div>
                      {busy[project.id] ? <div className="mt-1"><Working projectId={project.id} busy={busy[project.id]} /></div> : <Why evidence={next.step === "differences" ? serious?.clientQuote : undefined} reading={next.step === "differences" ? serious?.freelancerQuote : undefined} because={next.reason} risk={next.step === "differences" ? serious?.consequence : undefined} plain={next.step !== "differences"} />}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section aria-labelledby="new">
            <Heading id="new">New request</Heading>
            <NewRequest rows={3} />
          </section>
        </div>

        <div className="min-w-0 space-y-9">
          {(running.length > 0 || news.length > 0 || ui.previousVisit) && (
            <section aria-labelledby="agent">
              <Heading id="agent" aside={<NavLink href="/activity" className="text-sm font-medium text-accent-ink hover:underline">All activity</NavLink>}>The agent</Heading>
              {running.length > 0 ? (
                <ul className="space-y-3">{running.map((p) => <li key={p.id}><p className="truncate text-sm text-muted">{p.title}</p><Working projectId={p.id} busy={busy[p.id]} /></li>)}</ul>
              ) : (
                <p className="flex items-center gap-2 text-[15px]"><CircleCheck className="size-4 text-good" aria-hidden /> Nothing is running</p>
              )}
              {ui.previousVisit && (
                <div className="mt-4">
                  <h3 className="text-sm text-muted">Since your last visit, {ago(ui.previousVisit)}</h3>
                  {news.length === 0 ? <p className="mt-1 text-[15px]">No changes.</p> : (
                    <ul className="mt-1 divide-y divide-line">
                      {news.slice(0, 4).map(({ project, items }) => (
                        <li key={project.id}>
                          <NavLink href={sectionPath(project.id, "history")} className="block py-2.5 hover:text-accent-ink">
                            <span className="line-clamp-2 text-[15px] leading-snug">{items.at(-1)!.text}</span>
                            <span className="mt-0.5 block truncate text-sm text-muted">{project.title}{items.length > 1 ? `, and ${plural(items.length - 1, "more update")}` : ""}</span>
                          </NavLink>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </section>
          )}
          {!member && account.status === "guest" && (
            <section className="text-sm leading-relaxed text-muted">
              <p>Your projects are saved in this browser. Create an account to access them on other devices and to send clients a link.</p>
              <Link href="/sign-up" className="mt-1 inline-flex min-h-11 items-center font-medium text-accent-ink hover:underline">Create a free account</Link>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
