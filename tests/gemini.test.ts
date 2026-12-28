// Runs the real Google SDK against a small local server, so the request format and every failure path are checked without a key.
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { askGemini } from '@/backend/agent/gemini';
import { analysisSchema } from '@/shared/analysis';
import { analysis } from './helpers';

let server: Server;
let replies: { status: number; body: unknown }[] = [];
let seen: { url: string; key: string; body: Record<string, unknown> }[] = [];
const good = () => ({ status: 200, body: { id: 'x', object: 'interaction', status: 'completed', model: 'm', usage: { total_input_tokens: 10, total_output_tokens: 20 }, steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(analysis()) }] }] } });
const error = (status: number, message: string) => ({ status, body: { error: { code: status, message, status: 'X' } } });
const run = () => askGemini('system', 'prompt', analysisSchema, Date.now() + 20_000);

beforeAll(async () => {
  server = createServer((req, res) => {
    let text = '';
    req.on('data', (c) => { text += c; });
    req.on('end', () => {
      seen.push({ url: req.url ?? '', key: String(req.headers['x-goog-api-key'] ?? ''), body: JSON.parse(text || '{}') });
      const r = replies.shift() ?? error(500, 'empty');
      res.writeHead(r.status, { 'Content-Type': 'application/json' }).end(typeof r.body === 'string' ? r.body : JSON.stringify(r.body));
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
});
afterAll(() => { server.close(); vi.unstubAllEnvs(); });
beforeEach(() => {
  seen = []; replies = [];
  vi.stubEnv('GOOGLE_GEMINI_BASE_URL', `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  vi.stubEnv('GEMINI_API_KEY', 'test-key-0123456789');
  vi.stubEnv('GEMINI_MODEL', ''); vi.stubEnv('GEMINI_BACKUP_MODEL', '');
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

it('sends a schema and returns checked data', async () => {
  replies = [good()];
  const answer = await run();
  expect(answer.data.title).toBe('Gym membership site');
  expect(answer.tokens).toEqual({ input: 10, output: 20 });
  expect(seen[0].key).toBe('test-key-0123456789');
  expect(seen[0].body).toMatchObject({ model: 'gemini-helium', store: false, system_instruction: 'system' });
  expect(JSON.stringify(seen[0].body)).not.toContain('additionalProperties');
});
it('tries the second real model once when the first is over its limit', async () => {
  replies = [error(429, 'Quota. Please retry in 12.4s.'), good()];
  expect((await run()).model).toBe('gemini-3.5-flash-lite');
  expect(seen).toHaveLength(2);
});
it('reports the wait time when both are over their limit', async () => {
  replies = [error(429, 'Please retry in 12.4s.'), error(429, 'Please retry in 12.4s.')];
  await expect(run()).rejects.toMatchObject({ code: 'rate_limit', retryAfter: 13 });
});
it('stops at once for a bad key and never repeats the key', async () => {
  replies = [error(400, 'API key not valid. Please pass a valid API key. test-key-0123456789')];
  const err = await run().catch((e: Error) => e) as Error;
  expect(err).toMatchObject({ code: 'bad_key' });
  expect(err.message).not.toContain('test-key');
  expect(seen).toHaveLength(1);
});
it('refuses an incomplete answer instead of filling it in', async () => {
  const half = good(); (half.body.steps[0].content[0]).text = '{"title":"only this"}';
  replies = [half, structuredClone(half)];
  await expect(run()).rejects.toMatchObject({ code: 'bad_answer' });
});
it('says so when there is no key, without calling anything', async () => {
  vi.stubEnv('GEMINI_API_KEY', '');
  await expect(run()).rejects.toMatchObject({ code: 'missing_key' });
  expect(seen).toHaveLength(0);
});
