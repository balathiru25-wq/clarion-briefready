import { z } from 'zod';
import { errorResponse, readRequest } from '@/backend/agent/readRequest';
import { runAgentTurn } from '@/backend/agent/runTurn';
import { turnRequestSchema } from '@/shared/schemas';

const schema = turnRequestSchema.extend({ preferBasic: z.boolean().optional() });

export async function POST(request: Request) {
  const input = await readRequest(request, schema);
  if ('error' in input) return input.error;
  const { projectId, revision, event, state, preferBasic } = input.data;
  try {
    return Response.json(await runAgentTurn(projectId, revision, event, state, { preferBasic }));
  } catch (error) {
    console.error('Agent turn failed', error instanceof Error ? error.name : 'unknown error');
    return errorResponse(500, 'server_error', 'Something went wrong. Your work is saved, so please try again.');
  }
}
