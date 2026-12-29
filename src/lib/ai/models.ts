// Finds out whether each configured Gemini model really answers this key with structured output. Costs one short request per model.
import { z } from "zod";
import { askModel, classify, models, type AiErrorCode } from "./gemini";

export interface ModelState { model: string; role: "main" | "backup"; ok: boolean; problem?: AiErrorCode; ms: number }

const Answer = z.object({ chairs: z.number().int() });
const KEEP = 60 * 60_000; // the free tier allows few requests a day, so a result is reused for an hour
const RETRY = 60_000; // a busy moment passes quickly
let last: { at: number; keep: number; states: Promise<ModelState[]> } | null = null;

async function probe(model: string, role: ModelState["role"]): Promise<ModelState> {
  const started = Date.now();
  try {
    const { chairs } = await askModel(model, {
      system: "Return the number of chairs the client asks for.",
      input: "The client wrote: I need forty chairs by Friday.",
      jsonSchema: { type: "object", properties: { chairs: { type: "integer" } }, required: ["chairs"] },
      schema: Answer,
      deadline: started + 20_000,
    });
    return { model, role, ok: chairs === 40, ...(chairs === 40 ? {} : { problem: "bad_output" as const }), ms: Date.now() - started };
  } catch (err) {
    return { model, role, ok: false, problem: classify(err), ms: Date.now() - started };
  }
}

export function checkModels(now = Date.now()): { checkedAt: string; states: Promise<ModelState[]> } {
  if (!last || now - last.at > last.keep) {
    const { main, backup } = models();
    const check = { at: now, keep: KEEP, states: Promise.all([probe(main, "main"), ...(backup === main ? [] : [probe(backup, "backup")])]) };
    void check.states.then((s) => {
      if (s.some((m) => !m.ok && m.problem !== "daily_limit")) check.keep = RETRY;
    });
    last = check;
  }
  return { checkedAt: new Date(last.at).toISOString(), states: last.states };
}
