// The only file that talks to the server.
import { projectSchema, type AgentEvent, type Project } from '@/shared/project';

export class StepError extends Error {
  constructor(message: string, readonly code: string, readonly retryAfter: number | null) { super(message); }
}

export async function runAgentStep(project: Project, event: AgentEvent, signal: AbortSignal): Promise<Project> {
  let res: Response;
  try {
    // Approved versions stay in the browser. The AI does not need them.
    res = await fetch('/api/agent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: { ...project, approvals: [], activity: project.activity.slice(-20) }, event }), signal: AbortSignal.any([signal, AbortSignal.timeout(95_000)]) });
  } catch (err) {
    if (signal.aborted) throw err;
    throw new StepError(navigator.onLine ? 'The app’s server did not answer.' : 'You are offline.', 'network', null);
  }
  const body = await res.json().catch(() => null) as { project?: unknown; error?: { message?: string; code?: string; retryAfter?: number | null } } | null;
  const parsed = projectSchema.safeParse(body?.project);
  if (!res.ok || !parsed.success) throw new StepError(body?.error?.message ?? 'The AI step did not finish.', body?.error?.code ?? 'failed', body?.error?.retryAfter ?? null);
  return parsed.data;
}

export async function aiReady(): Promise<boolean | null> {
  try { return ((await (await fetch('/api/health')).json()) as { aiReady: boolean }).aiReady; } catch { return null; }
}
