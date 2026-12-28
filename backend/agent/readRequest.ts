// Shared input checks for the agent routes.
import type { z } from 'zod';
import { MAX_MESSAGE_LENGTH, MAX_QUESTIONS, type Project } from '@/shared/types';

const MAX_BODY_CHARS = 200_000;
const MAX_REQUIREMENTS = 60;

export function errorResponse(status: number, code: 'invalid_input' | 'server_error', message: string): Response {
  return Response.json({ error: { code, message } }, { status });
}

export async function readRequest<T extends { state: Project }>(
  request: Request,
  schema: z.ZodType<T>
): Promise<{ data: T } | { error: Response }> {
  const text = await request.text();
  if (text.length > MAX_BODY_CHARS) {
    return { error: errorResponse(413, 'invalid_input', 'This project is too large to send.') };
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { error: errorResponse(400, 'invalid_input', 'The request could not be read.') };
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return { error: errorResponse(400, 'invalid_input', 'Some project details are missing or invalid.') };
  }
  const { state } = parsed.data;
  if (state.messages.some((m) => m.role === 'client' && m.text.length > MAX_MESSAGE_LENGTH)) {
    return { error: errorResponse(400, 'invalid_input', `Keep each message under ${MAX_MESSAGE_LENGTH.toLocaleString('en-US')} characters.`) };
  }
  if (state.cards.filter((c) => c.kind === 'question').length > MAX_QUESTIONS || state.requirements.length > MAX_REQUIREMENTS) {
    return { error: errorResponse(400, 'invalid_input', 'This project has more items than Clarion can check.') };
  }
  return { data: parsed.data };
}
