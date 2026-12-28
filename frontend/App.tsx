'use client';

import { useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { queueReassess, renameProject } from '@/shared/edits';
import { briefView } from '@/shared/briefView';
import type { AgentEvent, Next, Project } from '@/shared/project';
import { loadTheme, saveTheme } from './lib/storage';
import { EditableText } from './parts';
import { BriefScreen } from './screens/BriefScreen';
import { ClarifyScreen } from './screens/ClarifyScreen';
import { RequestScreen } from './screens/RequestScreen';
import { Start } from './screens/Start';
import { UnderstandingScreen } from './screens/UnderstandingScreen';
import { StoreProvider, useStore } from './store';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';

type Tab = 'request' | 'understanding' | 'clarify' | 'brief';
const TABS: { id: Tab; label: string }[] = [
  { id: 'request', label: 'Request' }, { id: 'understanding', label: 'Understanding' }, { id: 'clarify', label: 'Clarify' }, { id: 'brief', label: 'Brief' },
];

export default function App() {
  return <MotionConfig reducedMotion="user"><StoreProvider><Shell /></StoreProvider></MotionConfig>;
}

function Shell() {
  const store = useStore();
  const { project } = store;
  const [tab, setTab] = useState<Tab>('request');
  const [active, setActive] = useState<string | null>(null);
  const [panel, setPanel] = useState<'projects' | 'activity' | null>(null);
  const [theme, setTheme] = useState(loadTheme);

  useEffect(() => { document.documentElement.classList.toggle('dark', theme === 'dark'); saveTheme(theme); }, [theme]);

  const openProject = (id: string | null) => { store.open(id); setTab('request'); setActive(null); setPanel(null); };
  const v = project ? briefView(project) : null;
  const counts: Partial<Record<Tab, number>> = v && project ? {
    request: v.pending.filter((r) => !r.parked).length,
    understanding: project.alignment.filter((a) => a.kind === 'mismatch').length,
    clarify: v.openClient.length + v.openYou.length + project.contradictions.length,
  } : {};

  return (
    <div className="app flex h-dvh flex-col overflow-hidden">
      <header className="no-print shrink-0 bg-[var(--bar)] text-[var(--on-bar)]">
        <div className="mx-auto flex h-14 max-w-[1280px] items-center gap-3 px-4 sm:gap-5 sm:px-6">
          <button type="button" onClick={() => openProject(null)} className="shrink-0 text-[18px] font-[700] tracking-[-0.02em] [font-stretch:108%]">Brief Ready</button>
          {project && <div className="hidden min-w-0 flex-1 truncate text-[15px] text-[var(--on-bar-muted)] md:block [&_button:hover]:!bg-white/10 [&_input]:max-w-[340px] [&_input]:text-[var(--text)]"><EditableText label="project name" value={project.title} disabled={Boolean(store.busy)} onSave={(t) => store.edit((p) => renameProject(p, t))} /></div>}
          <div className="ml-auto flex items-center gap-1 text-[15px]">
            {([['projects', `Projects${store.projects.length ? ` ${store.projects.length}` : ''}`], ...(project ? [['activity', 'Agent log'] as const] : [])] as const).map(([id, label]) => (
              <button key={id} type="button" onClick={() => setPanel(id)} className="min-h-[40px] rounded-[7px] px-3 text-[var(--on-bar-muted)] hover:bg-white/10 hover:text-white">{label}</button>
            ))}
            <button type="button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} className="hidden min-h-[40px] rounded-[7px] px-3 text-[var(--on-bar-muted)] hover:bg-white/10 hover:text-white sm:block">{theme === 'dark' ? 'Light' : 'Dark'}</button>
          </div>
        </div>
        {project && (
          <nav aria-label="Project sections" className="mx-auto flex max-w-[1280px] overflow-x-auto px-1 sm:gap-1 sm:px-2">
            {TABS.map(({ id, label }) => (
              <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)} className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-t-[8px] px-3 text-[15px] font-[580] transition-colors duration-150 sm:gap-2 sm:px-4 sm:text-[16px] ${tab === id ? 'bg-[var(--page)] text-[var(--text)]' : 'text-[var(--on-bar-muted)] hover:text-white'}`}>
                {label}{counts[id] ? <span className="text-[14px] font-[500] tabular-nums opacity-70">{counts[id]}<span className="sr-only"> open</span></span> : null}
              </button>
            ))}
          </nav>
        )}
      </header>

      {!store.saved && <p role="alert" className="no-print shrink-0 bg-[var(--conflict-tint)] px-4 py-2 text-[var(--conflict)] sm:px-6">This browser is not saving your work. Copy your brief before you close the page.</p>}
      {store.ready === false && <p role="alert" className="no-print shrink-0 bg-[var(--mark-unclear)] px-4 py-2.5 sm:px-6">No Gemini key yet. Put GEMINI_API_KEY in <strong>.env.local</strong> and restart the app. Nothing here is simulated, so analysis needs it.</p>}

      <main key={project ? `${project.id}-${tab}` : 'start'} className="min-h-0 flex-1 overflow-y-auto">
        {project && <div className="z-20 lg:sticky lg:top-0"><StepBar key={project.id} project={project} tab={tab} go={setTab} /></div>}
        {!project ? <Start /> : (
          <div className="mx-auto w-full max-w-[1280px] px-4 py-7 sm:px-6 lg:py-9">
            {tab === 'request' && <RequestScreen project={project} active={active} setActive={setActive} />}
            {tab === 'understanding' && <UnderstandingScreen project={project} />}
            {tab === 'clarify' && <ClarifyScreen project={project} />}
            {tab === 'brief' && <BriefScreen project={project} showEvidence={(id) => { setActive(id); setTab('request'); }} />}
          </div>
        )}
      </main>

      <Dialog open={panel !== null} onClose={() => setPanel(null)} titleId="panel-title" variant="drawer" maxWidthClass="max-w-[440px]">
        {panel === 'projects' ? <Projects open={openProject} /> : project && <Log project={project} />}
      </Dialog>
      <div role="status" aria-live="polite" className="no-print pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-4">
        {store.toast && <p className="rounded-[8px] bg-[var(--text)] px-4 py-2.5 text-[var(--page)] shadow-[var(--shadow-overlay)]">{store.toast}</p>}
      </div>
    </div>
  );
}

const WORKING: Record<AgentEvent['type'], string> = {
  request: 'Reading the request and checking what it leaves open',
  understanding: 'Comparing your understanding with the client’s words',
  reply: 'Reading the reply and updating what it changes',
  answer: 'Working your answer into the project',
  reassess: 'Looking at the whole project again',
};
const GO: Record<Next['action'], { label: string; tab: Tab }> = {
  review_evidence: { label: 'Look at the request', tab: 'request' },
  ask_freelancer: { label: 'Answer now', tab: 'clarify' },
  ask_client: { label: 'See the questions', tab: 'clarify' },
  recommend_demo: { label: 'See what is open', tab: 'request' },
  reassess: { label: 'Look at it again', tab: 'request' },
  leave_open: { label: 'Open the brief', tab: 'brief' },
  update_brief: { label: 'Review the brief', tab: 'brief' },
};

/** What the agent is doing, what went wrong, or what it thinks you should do next. */
function StepBar({ project, tab, go }: { project: Project; tab: Tab; go: (tab: Tab) => void }) {
  const { busy, problem, retry, stop, editAndRun } = useStore();
  const [now, setNow] = useState(0);
  const wait = problem?.retryAt ? Math.max(0, Math.ceil((problem.retryAt - now) / 1000)) : 0;

  useEffect(() => {
    if (!busy && !problem?.retryAt) return;
    const start = window.setTimeout(() => setNow(Date.now()));
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { window.clearTimeout(start); window.clearInterval(id); };
  }, [busy, problem]);

  if (busy) {
    return (
      <div className="no-print shrink-0 bg-[var(--accent-tint)]" role="status">
        <div className="mx-auto flex min-h-[60px] max-w-[1280px] items-center gap-4 px-4 py-2 sm:px-6"><p className="flex-1 text-[16px] font-[600]">{WORKING[busy]}</p><Button size="sm" onClick={stop}>Stop</Button></div>
        <div className="reading" />
      </div>
    );
  }
  if (project.pending) {
    return (
      <div className="no-print bg-[var(--conflict-tint)]" role="alert"><div className="mx-auto flex min-h-[60px] max-w-[1280px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6">
        <p className="min-w-[220px] flex-1"><strong className="font-[620]">{problem?.message ?? 'The last AI step did not finish.'}</strong> Your text is saved and nothing was made up in its place.</p>
        <Button variant="primary" disabled={wait > 0 && now > 0} onClick={retry}>{wait > 0 && now > 0 ? `Try again in ${wait}s` : 'Try again'}</Button>
      </div></div>
    );
  }
  if (!project.next) return null;
  const { action, headline, reason, demo } = project.next;
  const describe = action === 'ask_freelancer' && !project.questions.some((q) => q.audience === 'freelancer' && q.status === 'open');
  const target = describe ? { label: 'Describe your plan', tab: 'understanding' as const } : GO[action];
  return (
    <div className="no-print bg-[var(--accent-tint)]">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-6 gap-y-2.5 px-4 py-3 sm:px-6">
        <div className="min-w-[240px] flex-1">
          <p className="text-[17px] leading-snug font-[640]"><span className="sr-only">Next step: </span>{headline}</p>
          <p className="mt-0.5 max-w-[95ch] text-[15px] text-[var(--muted)]">{reason}</p>
          {demo && <p className="mt-1.5 max-w-[95ch]"><strong className="font-[620]">Show them:</strong> {demo.show}{demo.decision && ` This settles ${demo.decision.charAt(0).toLowerCase()}${demo.decision.slice(1)}`}</p>}
        </div>
        <div className="flex items-center gap-4">
          <button type="button" className="textlink min-h-[40px] text-[15px]" onClick={() => editAndRun(queueReassess)}>Think again</button>
          {target.tab !== tab && <Button variant="primary" onClick={() => go(target.tab)}>{target.label}</Button>}
        </div>
      </div>
    </div>
  );
}

const PanelHead = ({ children }: { children: string }) => <h2 id="panel-title" className="title shrink-0 border-b border-[var(--border)] px-5 py-4">{children}</h2>;

function Projects({ open }: { open: (id: string | null) => void }) {
  const store = useStore();
  const [asking, setAsking] = useState<string | null>(null);
  return (
    <>
      <PanelHead>Projects</PanelHead>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        <Button variant="primary" className="w-full" onClick={() => open(null)}>New project</Button>
        {!store.projects.length && <p className="mt-5 text-[var(--muted)]">Projects you start are kept in this browser.</p>}
        <ul className="mt-4 divide-y divide-[var(--border)]">
          {store.projects.map((p) => {
            const v = briefView(p);
            return (
              <li key={p.id} className="flex items-start gap-3 py-3">
                <button type="button" onClick={() => open(p.id)} className="min-w-0 flex-1 text-left hover:text-[var(--link)]">
                  <span className="block truncate font-[600]">{p.title}</span>
                  <span className="text-[14px] text-[var(--muted)]">{v.confirmed.length} confirmed, {v.pending.length} open{p.approvals.length ? ', approved' : ''}</span>
                </button>
                {asking === p.id ? <span className="flex gap-3 text-[14px]"><button type="button" className="textlink !text-[var(--conflict)]" onClick={() => { store.remove(p.id); setAsking(null); }}>Delete it</button><button type="button" className="textlink" onClick={() => setAsking(null)}>Keep</button></span>
                  : <button type="button" className="textlink text-[14px]" aria-label={`Delete ${p.title}`} onClick={() => setAsking(p.id)}>Delete</button>}
              </li>
            );
          })}
        </ul>
        <p className="mt-8 text-[14px] text-[var(--muted)]">Made by Team Clarion</p>
      </div>
    </>
  );
}

function Log({ project }: { project: Project }) {
  const WHO = { you: 'You', agent: 'Agent', blocked: 'Stopped by a check', error: 'Problem' };
  return (
    <>
      <PanelHead>What the agent did and why</PanelHead>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        {project.model && <p className="mb-4 text-[14px] text-[var(--muted)]">Last answer from {project.model}.</p>}
        <ol className="space-y-4">
          {project.activity.toReversed().map((a) => (
            <li key={a.id}><p className="text-[14px] text-[var(--muted)]"><span className={a.kind === 'blocked' ? 'hl hl-unclear text-[var(--text)]' : a.kind === 'agent' ? 'hl hl-you text-[var(--text)]' : ''}>{WHO[a.kind]}</span> {new Date(a.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</p><p className="mt-0.5">{a.text}</p></li>
          ))}
        </ol>
      </div>
    </>
  );
}
