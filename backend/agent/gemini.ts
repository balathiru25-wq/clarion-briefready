import 'server-only';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { AgentError, toAgentError } from './errors';

// Both have a free tier (checked December 2026). Change them in .env.local without touching code.
const mainModel = () => process.env.GEMINI_MODEL?.trim() || 'gemini-helium';
const spareModel = () => process.env.GEMINI_BACKUP_MODEL?.trim() || 'gemini-3.5-flash-lite';
const CALL_TIMEOUT_MS = 45_000;

const apiKey = () => process.env.GEMINI_API_KEY?.trim() || '';
export const hasKey = () => apiKey().length > 10 && !/^(MY_|your)/i.test(apiKey());

export interface ModelAnswer<T> { data: T; model: string; tokens: { input: number; output: number } }
export type AskModel = <T>(system: string, prompt: string, schema: z.ZodType<T>, deadline: number) => Promise<ModelAnswer<T>>;

/** Gemini wants plain JSON Schema without the extra keywords Zod adds. */
export function plainSchema(schema: z.ZodType): Record<string, unknown> {
  const strip = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(strip);
    if (!node || typeof node !== 'object') return node;
    return Object.fromEntries(Object.entries(node).filter(([k]) => k !== '$schema' && k !== 'additionalProperties').map(([k, v]) => [k, strip(v)]));
  };
  return strip(z.toJSONSchema(schema)) as Record<string, unknown>;
}

async function askOnce<T>(model: string, system: string, prompt: string, schema: z.ZodType<T>, deadline: number): Promise<ModelAnswer<T>> {
  const timeout = Math.min(CALL_TIMEOUT_MS, deadline - Date.now());
  if (timeout < 1_000) throw new AgentError('timeout');
  const ai = new GoogleGenAI({ apiKey: apiKey() });
  const answer = await ai.interactions.create(
    {
      model,
      input: prompt,
      system_instruction: system,
      store: false,
      generation_config: { thinking_level: 'low' },
      response_format: { type: 'text', mime_type: 'application/json', schema: plainSchema(schema) },
    },
    { timeout, maxRetries: 0, signal: AbortSignal.timeout(timeout) },
  );
  let parsed: unknown;
  try {
    parsed = JSON.parse(answer.output_text ?? '');
  } catch {
    throw new AgentError('bad_answer');
  }
  const checked = schema.safeParse(parsed);
  if (!checked.success) throw new AgentError('bad_answer');
  const usage = answer.usage as { total_input_tokens?: number; total_output_tokens?: number } | undefined;
  return { data: checked.data, model, tokens: { input: usage?.total_input_tokens ?? 0, output: usage?.total_output_tokens ?? 0 } };
}

/** One real Gemini call. A second real model is tried once when the first is full, missing or gave a broken answer. */
export const askGemini: AskModel = async (system, prompt, schema, deadline) => {
  if (!hasKey()) throw new AgentError('missing_key');
  const models = [...new Set([mainModel(), spareModel()])];
  let last = new AgentError('failed');
  for (const model of models) {
    try {
      return await askOnce(model, system, prompt, schema, deadline);
    } catch (err) {
      last = toAgentError(err);
      console.error(`[agent] ${model}: ${last.code}`);
      if (!['rate_limit', 'unavailable', 'model_missing', 'bad_answer'].includes(last.code)) break;
    }
  }
  throw last;
};
