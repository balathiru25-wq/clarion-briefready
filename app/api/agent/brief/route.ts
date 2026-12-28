import { errorResponse, readRequest } from '@/backend/agent/readRequest';
import { runBriefSynthesis } from '@/backend/agent/runTurn';
import { briefRequestSchema } from '@/shared/schemas';

export async function POST(request: Request) {
  const input = await readRequest(request, briefRequestSchema);
  if ('error' in input) return input.error;
  try {
    return Response.json(await runBriefSynthesis(input.data.state));
  } catch (error) {
    console.error('Brief summary failed', error instanceof Error ? error.name : 'unknown error');
    return errorResponse(500, 'server_error', 'The brief summary could not be written. Please try again.');
  }
}
