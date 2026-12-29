// The same question to Gemini gets the same answer for a few minutes, and two tabs asking at once share one call.
// The key covers everything the AI would see, so any change to the project asks again. Kept in this server's memory only.
import { createHash } from "node:crypto";
import { callerSignal, generateJson, models, type JsonRequest } from "./gemini";
import { aiRun, count } from "./usage";

const KEEP_MS = 10 * 60_000;
const MAX_KEPT = 60;
const kept = new Map<string, { at: number; answer: unknown }>();
const running = new Map<string, { answer: Promise<unknown>; signal?: AbortSignal }>();

const keyOf = (r: JsonRequest<unknown>) => {
  return createHash("sha256").update(JSON.stringify([models(r.task).all, r.system, r.jsonSchema, r.input])).digest("hex");
};

export async function askOnce<T>(request: JsonRequest<T>, tries?: number): Promise<T> {
  const key = keyOf(request);
  if (!aiRun.getStore()?.again) {
    const found = kept.get(key);
    if (found && Date.now() - found.at < KEEP_MS) {
      count({ reused: 1 });
      return structuredClone(found.answer) as T;
    }
    const shared = running.get(key);
    if (shared) {
      try {
        const answer = await shared.answer;
        count({ reused: 1 });
        return structuredClone(answer) as T;
      } catch (err) {
        // The other tab was stopped or closed. That says nothing about this request.
        if (!shared.signal?.aborted || callerSignal.getStore()?.aborted) throw err;
      }
    }
  }
  const answer = generateJson(request, tries);
  const mine = { answer, signal: callerSignal.getStore() };
  running.set(key, mine);
  try {
    const value = await answer;
    kept.delete(key);
    kept.set(key, { at: Date.now(), answer: structuredClone(value) });
    for (const [k, v] of kept) if (kept.size > MAX_KEPT || Date.now() - v.at >= KEEP_MS) kept.delete(k);
    return value;
  } finally {
    if (running.get(key) === mine) running.delete(key);
  }
}
