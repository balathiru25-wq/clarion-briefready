// Turns anything that goes wrong with the AI into a clear, safe message. No key or provider text gets through.
export type AgentErrorCode = 'missing_key' | 'bad_key' | 'rate_limit' | 'timeout' | 'unavailable' | 'model_missing' | 'bad_answer' | 'blocked' | 'failed';

const INFO: Record<AgentErrorCode, { status: number; message: string }> = {
  missing_key: { status: 503, message: 'No Gemini key was found. Add GEMINI_API_KEY to .env.local, then restart the app.' },
  bad_key: { status: 502, message: 'Gemini did not accept the API key. Check GEMINI_API_KEY in .env.local, then restart the app.' },
  rate_limit: { status: 429, message: 'You have reached your Gemini usage limit for now.' },
  timeout: { status: 504, message: 'Gemini took too long to answer.' },
  unavailable: { status: 503, message: 'Gemini is busy or cannot be reached right now.' },
  model_missing: { status: 502, message: 'This Gemini model is not available for your key. Set another one with GEMINI_MODEL in .env.local.' },
  bad_answer: { status: 502, message: 'Gemini’s answer was incomplete, so it was not used.' },
  blocked: { status: 502, message: 'Gemini declined to answer this message.' },
  failed: { status: 502, message: 'The AI step did not finish.' },
};

export class AgentError extends Error {
  readonly status: number;
  constructor(readonly code: AgentErrorCode, readonly retryAfter: number | null = null) {
    super(INFO[code].message);
    this.status = INFO[code].status;
  }
}

export function toAgentError(err: unknown): AgentError {
  if (err instanceof AgentError) return err;
  const e = (err ?? {}) as { status?: unknown; statusCode?: unknown; name?: unknown; message?: unknown; body?: unknown; headers?: unknown };
  const text = `${String(e.name ?? '')} ${String(e.message ?? '')} ${typeof e.body === 'string' ? e.body : ''}`;
  const status = typeof e.status === 'number' ? e.status : typeof e.statusCode === 'number' ? e.statusCode : 0;
  if (status === 429 || /RESOURCE_EXHAUSTED/.test(text)) {
    const header = e.headers instanceof Headers ? Number(e.headers.get('retry-after')) : 0;
    const seconds = header || Number(/(?:retry in|retryDelay\W+)\s*([\d.]+)/i.exec(text)?.[1]);
    return new AgentError('rate_limit', seconds > 0 ? Math.ceil(seconds) : null);
  }
  if (status === 401 || status === 403 || /API_KEY_INVALID|API key not valid|PERMISSION_DENIED/i.test(text)) return new AgentError('bad_key');
  if (status === 404) return new AgentError('model_missing');
  if (status === 408 || status === 504 || /timed?.?out|abort/i.test(text)) return new AgentError('timeout');
  if (status >= 500 || /fetch failed|ECONN|ENOTFOUND|connection|network/i.test(text)) return new AgentError('unavailable');
  if (/SAFETY|PROHIBITED|blocked/i.test(text)) return new AgentError('blocked');
  return new AgentError('failed');
}
