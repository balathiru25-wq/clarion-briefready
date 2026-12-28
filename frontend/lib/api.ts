import type {
  AgentEvent,
  BriefSynthesis,
  HealthResponse,
  Project,
  TurnResponse,
} from '@/shared/types';

const CLIENT_TIMEOUT_MS = 28_000;

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = CLIENT_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function checkHealth(): Promise<HealthResponse> {
  const res = await fetchWithTimeout('/api/health', { method: 'GET' }, 8_000);
  if (!res.ok) {
    throw new Error('Health check failed.');
  }
  return (await res.json()) as HealthResponse;
}

function extractApiError(body: unknown, fallback: string): string {
  if (!body || typeof body !== 'object') return fallback;
  const err = (body as { error?: unknown }).error;
  if (typeof err === 'string' && err.trim()) return err;
  if (err && typeof err === 'object') {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
}

export async function requestAgentTurn(params: {
  projectId: string;
  revision: number;
  event: AgentEvent;
  state: Project;
  preferBasic?: boolean;
}): Promise<TurnResponse> {
  const headers = { 'Content-Type': 'application/json' };

  const res = await fetchWithTimeout('/api/agent/turn', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      projectId: params.projectId,
      revision: params.revision,
      event: params.event,
      state: params.state,
      ...(params.preferBasic ? { preferBasic: true } : {}),
    }),
  });

  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const body: unknown = await res.json();
      msg = extractApiError(body, msg);
    } catch {
      // keep default message
    }
    throw new Error(msg);
  }

  return (await res.json()) as TurnResponse;
}

export async function requestBriefSynthesis(
  state: Project,
  preferBasic?: boolean
): Promise<BriefSynthesis & { mode?: 'ai' | 'basic'; errorCode?: 'ai_unavailable' }> {
  const headers = { 'Content-Type': 'application/json' };

  const res = await fetchWithTimeout('/api/agent/brief', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      state,
      ...(preferBasic ? { preferBasic: true } : {}),
    }),
  });

  if (!res.ok) {
    let msg = 'Could not generate brief summary.';
    try {
      const body: unknown = await res.json();
      msg = extractApiError(body, msg);
    } catch {
      // keep default message
    }
    throw new Error(msg);
  }

  return (await res.json()) as BriefSynthesis & {
    mode?: 'ai' | 'basic';
    errorCode?: 'ai_unavailable';
  };
}
