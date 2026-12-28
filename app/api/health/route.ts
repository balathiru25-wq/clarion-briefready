import { connection } from 'next/server';
import { hasKey } from '@/backend/agent/gemini';

export async function GET() {
  await connection();
  return Response.json({ ok: true, aiReady: hasKey() });
}
