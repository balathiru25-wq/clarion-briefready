// The only file that talks to Gemini. Server-side only: it reads GEMINI_API_KEY.
import { AsyncLocalStorage } from "node:async_hooks";
import { GoogleGenAI } from "@google/genai";
import type { z } from "zod";
import { callsLeft, count } from "./usage";

const DEFAULT_MODEL = "gemini-3.1-flash-lite"; // 500 free requests a day
const DEFAULT_PREVIEW_MODEL = "gemini-3.5-flash-lite"; // previews ask for the most, and get an allowance of their own
const DEFAULT_BACKUP_MODELS = "gemini-3.5-flash-lite,gemini-helium"; // Helium allows only 20 a day, so it is asked last. Each has its own allowance, and one can be overloaded while the other answers
const CALL_TIMEOUT_MS = 28_000; // leaves time for the backup model inside one turn
const PER_MINUTE = 14; // the free tier allows 15 a minute for each model
const BUSY_PAUSE_MS = 1_500; // doubles each time the same model is asked again, as Google advises for a 503
export const TURN_BUDGET_MS = 55_000;

export type AiErrorCode = "missing_key" | "bad_key" | "model_missing" | "bad_request" | "busy" | "rate_limit" | "daily_limit" | "timeout" | "bad_output" | "unavailable";

/** Set for the length of one browser request, so nothing more is asked once the freelancer has pressed Stop or left. */
export const callerSignal = new AsyncLocalStorage<AbortSignal>();

export class AiError extends Error {
  constructor(public code: AiErrorCode) {
    super(code);
  }
}

const apiKey = () => {
  const key = process.env.GEMINI_API_KEY?.trim();
  return key && key !== "MY_GEMINI_API_KEY" ? key : undefined;
};
export const isAiConfigured = () => Boolean(apiKey());

export function classify(err: unknown): AiErrorCode {
  if (err instanceof AiError) return err.code;
  const e = err as { status?: unknown; statusCode?: unknown; name?: string; message?: string } | null;
  const status = Number(e?.status ?? e?.statusCode) || 0;
  const raw = `${e?.name ?? ""} ${e?.message ?? ""}`;
  // Google answers an invalid key with 400, so the message has to be checked before the status.
  if (/API[_ ]KEY/i.test(raw)) return "bad_key";
  if (status === 404 || (status === 403 && /\bmodels?\b/i.test(raw))) return "model_missing";
  if (status === 401 || status === 403 || /UNAUTHENTICATED|PERMISSION_DENIED/i.test(raw)) return "bad_key";
  if (status === 429 || /RESOURCE_EXHAUSTED/i.test(raw)) return /per ?day/i.test(raw) ? "daily_limit" : "rate_limit";
  if (status === 504 || /time.?out|timed out|abort|DEADLINE_EXCEEDED/i.test(raw)) return "timeout";
  if (status >= 500 || /overloaded/i.test(raw)) return "busy";
  if (status >= 400) return "bad_request";
  return "unavailable";
}

/** How long Google asks us to leave a model alone, or 0 when it set no limit. */
export function limitWait(err: unknown): number {
  const text = (err as { message?: string } | null)?.message ?? "";
  const code = classify(err);
  if (code !== "daily_limit" && code !== "rate_limit") return 0;
  const [, h, m, s] = text.match(/retry in (?:(\d+)h)?(?:(\d+)m(?!s))?(?:([\d.]+)s)?/i) ?? [];
  return (Number(h ?? 0) * 3600 + Number(m ?? 0) * 60 + Number(s ?? 0)) * 1000 || (code === "daily_limit" ? 3_600_000 : 30_000);
}

/** Work that may use a model of its own. */
export type AiTask = "preview";
export interface JsonRequest<T> {
  system: string;
  input: string;
  jsonSchema: Record<string, unknown>;
  schema: z.ZodType<T>;
  deadline: number;
  task?: AiTask;
  salvage?: (cut: unknown) => unknown; // what can still be used of an answer that was cut off, or nothing
}

/**
 * GEMINI_BACKUP_MODEL may name several models, separated by commas. They are asked in that order.
 * GEMINI_PREVIEW_MODEL is asked first for previews. With only GEMINI_MODEL set, that model does everything.
 */
export function models(task?: AiTask) {
  const general = process.env.GEMINI_MODEL?.trim();
  const usual = general || DEFAULT_MODEL;
  const main = task === "preview" ? process.env.GEMINI_PREVIEW_MODEL?.trim() || general || DEFAULT_PREVIEW_MODEL : usual;
  const backups = (process.env.GEMINI_BACKUP_MODEL?.trim() || DEFAULT_BACKUP_MODELS).split(",").map((s) => s.trim()).filter(Boolean);
  return { main, backup: backups[0] ?? main, all: [...new Set([main, usual, ...backups])] };
}

/** What Google said went wrong, without anything the client wrote: the HTTP status and Google's own status word. */
export function reasonOf(err: unknown): string {
  const e = err as { status?: unknown; statusCode?: unknown; name?: string; message?: string } | null;
  const word = e?.message?.match(/\b(?:UNAVAILABLE|INTERNAL|RESOURCE_EXHAUSTED|DEADLINE_EXCEEDED|INVALID_ARGUMENT|FAILED_PRECONDITION|NOT_FOUND|PERMISSION_DENIED|UNAUTHENTICATED|ABORTED|service_unavailable|rate_limit_exceeded|quota_exceeded|invalid_request|internal_error|overloaded)\b/i)?.[0];
  return [Number(e?.status ?? e?.statusCode) || e?.name || "no status", word].filter(Boolean).join(" ");
}

/** The part of a cut-off JSON object that arrived whole: everything up to the last finished value, with its brackets closed. */
export function mend(text: string): unknown {
  const open: string[] = [];
  let quoted = false, end = 0, tail = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === "\\") i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === "{" || c === "[") open.push(c === "{" ? "}" : "]");
    else if (c === "}" || c === "]") {
      open.pop();
      [end, tail] = [i + 1, open.toReversed().join("")];
    }
  }
  try {
    return end ? JSON.parse(text.slice(0, end) + tail) : undefined;
  } catch {
    return undefined;
  }
}

/** Reads the answer, and says in the log what kind of answer it was when it cannot be used. Never what was in it. */
function parseAnswer<T>(model: string, { output_text: text = "", status }: { output_text?: string; status?: string }, schema: z.ZodType<T>, salvage?: (cut: unknown) => unknown): T {
  const refuse = (why: string, code: AiErrorCode = "bad_output"): never => {
    console.warn(`[ai] ${model} answer not usable: ${why} (status ${status ?? "none"}, ${text.length} characters)`);
    throw new AiError(code);
  };
  if (status === "failed" || status === "cancelled") refuse("Google stopped before finishing", "unavailable");
  if (!text.trim()) refuse(status === "incomplete" || status === "budget_exceeded" ? "cut off before the end" : "empty");
  const plain = text.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  let json: unknown;
  try {
    json = JSON.parse(plain);
  } catch {}
  if (json === undefined || status === "incomplete" || status === "budget_exceeded") {
    // What arrived whole before the cut is still a real answer. Only a task that can work with part of one keeps it.
    const kept = salvage?.(json ?? mend(plain));
    if (!kept) refuse(status === "incomplete" || status === "budget_exceeded" ? "cut off before the end" : "not JSON");
    console.warn(`[ai] ${model} answer was cut off, the finished part is used`);
    json = kept;
  }
  const read = schema.safeParse(json);
  if (!read.success) return refuse(`wrong shape at ${read.error.issues.slice(0, 4).map((i) => `${i.path.join(".") || "the top"} (${i.code})`).join(", ")}`);
  return read.data;
}

/** The browser tests set GEMINI_TEST_ONLY. Then only a stand-in on this computer may be asked, so a wrong setting can never reach Google. */
export const refusedByTestMode = (env: Record<string, string | undefined> = process.env) =>
  env.GEMINI_TEST_ONLY === "1" && !/^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?(?:\/|$)/.test(env.GOOGLE_GEMINI_BASE_URL ?? "");

export async function askModel<T>(model: string, req: JsonRequest<T>): Promise<T> {
  if (refusedByTestMode()) throw new AiError("missing_key");
  const key = apiKey();
  if (!key) throw new AiError("missing_key");
  const timeout = Math.min(CALL_TIMEOUT_MS, req.deadline - Date.now());
  if (timeout < 1_000) throw new AiError("timeout");

  const started = Date.now();
  const caller = callerSignal.getStore();
  // The library ignores `timeout_ms` as soon as it is given a signal, so the time limit has to be part of the signal.
  const limit = AbortSignal.timeout(timeout);
  const signal = caller ? AbortSignal.any([caller, limit]) : limit;
  // And a call that does not react to its signal is left behind, so the backup model still gets its turn.
  const stopped = new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(new AiError("timeout")), { once: true }));
  count({ calls: 1 });
  const interaction = await Promise.race([stopped, new GoogleGenAI({ apiKey: key }).interactions.create(
    {
      model,
      input: req.input,
      system_instruction: req.system,
      store: false,
      generation_config: { thinking_level: "low" },
      response_format: { type: "text", mime_type: "application/json", schema: req.jsonSchema },
    },
    { timeout_ms: timeout, retries: { strategy: "none" }, signal },
  )]).catch((err: unknown) => {
    count({ failed: 1, ms: Date.now() - started });
    throw err;
  });
  const { total_input_tokens: inputTokens = 0, total_output_tokens: outputTokens = 0 } = interaction.usage ?? {};
  count({ ms: Date.now() - started, inputTokens, outputTokens });
  // Numbers only. Client text is never logged.
  console.info(`[ai] ${model} ${Date.now() - started}ms, ${inputTokens} tokens in, ${outputTokens} out`);

  return parseAnswer(model, interaction, req.schema, req.salvage);
}

// Models that have reached a limit, and when they can be asked again. Per server process.
const limits = new Map<string, { until: number; code: AiErrorCode }>();
const resting = (model: string) => (limits.get(model)?.until ?? 0) > Date.now();

/** Rests a model for the remainder of the minute before Google has to refuse. */
const recent = new Map<string, number[]>();
function pace(model: string) {
  const now = Date.now();
  const times = [...(recent.get(model) ?? []).filter((t) => now - t < 60_000), now];
  recent.set(model, times);
  if (times.length >= (Number(process.env.GEMINI_MAX_PER_MINUTE) || PER_MINUTE)) limits.set(model, { until: times[0] + 60_000, code: "rate_limit" });
}

/** Asks each model once, in order. When all have been asked, waits and asks again only if Google was briefly unavailable. `tries` is the most calls it may make. */
export async function generateJson<T>(req: JsonRequest<T>, tries = 3): Promise<T> {
  const { all } = models(req.task);
  const useless = new Set<string>(); // asking these again would give the same refusal
  tries = callsLeft(tries);
  const signal = callerSignal.getStore();
  const asked = new Set<string>();
  let pause = BUSY_PAUSE_MS;
  let last: AiErrorCode | null = null;
  for (let attempt = 0; attempt < tries; attempt++) {
    if (signal?.aborted) throw new AiError("timeout");
    const ready = all.filter((m) => !resting(m) && !useless.has(m));
    const model = ready.find((m) => !asked.has(m)) ?? ready[0];
    if (!model) break;
    if (asked.has(model)) {
      // With one model left, an unreadable or late answer is worth one more try. A refusal is not.
      if (last !== "busy" && last !== "unavailable" && !(attempt === 1 && (last === "bad_output" || last === "timeout"))) break;
      await new Promise((resolve) => setTimeout(resolve, pause));
      pause *= 2;
      if (signal?.aborted) throw new AiError("timeout");
    }
    asked.add(model);
    if (attempt > 0 && req.deadline - Date.now() < 3_000) break;
    pace(model);
    try {
      return await askModel(model, req);
    } catch (err) {
      last = classify(err);
      const wait = limitWait(err);
      if (wait) limits.set(model, { until: Date.now() + wait, code: last });
      if (last === "model_missing" || last === "bad_request") useless.add(model);
      console.warn(`[ai] ${model} failed: ${last}${err instanceof AiError ? "" : ` (${reasonOf(err)})`}`);
      if (last === "missing_key" || last === "bad_key") break;
    }
  }
  // The day is over only when every model says so. Otherwise one of them is back within a minute.
  if (all.every(resting)) last = all.every((m) => limits.get(m)!.code === "daily_limit") ? "daily_limit" : "rate_limit";
  throw new AiError(last ?? "unavailable");
}
