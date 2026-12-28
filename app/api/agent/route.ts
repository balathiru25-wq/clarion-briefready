import { z } from 'zod';
import { AgentError, toAgentError } from '@/backend/agent/errors';
import { askGemini } from '@/backend/agent/gemini';
import { runStep } from '@/backend/agent/runStep';
import { eventSchema, projectSchema } from '@/shared/project';

export const maxDuration = 90;
const bodySchema = z.object({ project: projectSchema, event: eventSchema });
const fail = (status: number, code: string, message: string, retryAfter: number | null = null) => Response.json({ error: { code, message, retryAfter } }, { status });

export async function POST(request: Request) {
  const text = await request.text();
  if (text.length > 600_000) return fail(413, 'too_large', 'This project is too large to analyse. Start a new project for new work.');
  let body: unknown;
  try { body = JSON.parse(text); } catch { return fail(400, 'invalid', 'The request could not be read.'); }
  const input = bodySchema.safeParse(body);
  if (!input.success || !input.data.project.sources.some((s) => s.from === 'client')) return fail(400, 'invalid', 'Add a client message first.');
  try {
    return Response.json(await runStep(input.data.project, input.data.event, askGemini));
  } catch (err) {
    const error = err instanceof AgentError ? err : toAgentError(err);
    return fail(error.status, error.code, error.message, error.retryAfter);
  }
}
