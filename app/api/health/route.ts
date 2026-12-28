import { connection } from 'next/server';
import { isAiConnected } from '@/backend/agent/proposer';

export async function GET() {
  await connection(); // read the setting on each request, not at build time
  return Response.json({ ok: true, aiConfigured: isAiConnected() });
}
