import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const create = vi.fn();
vi.mock("@google/genai", () => ({ GoogleGenAI: class { interactions = { create }; } }));

const error = (status: number, message: string) => Object.assign(new Error(message), { status });
const daily = error(429, "Rate limit exceeded (limit: 20 requests per day on Free Tier). Please retry in 14h2m8s or upgrade.");
const minute = error(429, "15 requests per minute. Please retry in 20s");
const ok = { output_text: '{"a":1}' };
const asked = () => create.mock.calls.map(([body]) => body.model);

async function load() {
  vi.resetModules();
  return import("@/lib/ai/gemini");
}
const request = () => ({ system: "", input: "", jsonSchema: {}, schema: z.object({ a: z.number() }), deadline: Date.now() + 55_000 });

beforeEach(() => {
  create.mockReset();
  vi.unstubAllEnvs();
  vi.stubEnv("GEMINI_API_KEY", "test");
  vi.stubEnv("GEMINI_MODEL", "main");
  vi.stubEnv("GEMINI_BACKUP_MODEL", "backup");
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "info").mockImplementation(() => undefined);
});

describe("choosing a Gemini model", () => {
  it("asks a model of its own for previews, with the usual one behind it", async () => {
    const { generateJson, models } = await load();
    vi.stubEnv("GEMINI_PREVIEW_MODEL", "pictures");
    create.mockRejectedValueOnce(daily).mockResolvedValue(ok);
    await generateJson({ ...request(), task: "preview" });
    expect(asked()).toEqual(["pictures", "main"]);
    expect(models().all).toEqual(["main", "backup"]);
  });
  it("keeps the model with 20 requests a day for last", async () => {
    vi.stubEnv("GEMINI_MODEL", "");
    vi.stubEnv("GEMINI_BACKUP_MODEL", "");
    const { models } = await load();
    expect(models().all).toEqual(["gemini-3.1-flash-lite", "gemini-3.5-flash-lite", "gemini-helium"]);
    expect(models("preview").all).toEqual(["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-helium"]);
  });
  it("moves on before a model reaches its limit for the minute", async () => {
    vi.stubEnv("GEMINI_MAX_PER_MINUTE", "2");
    const { generateJson } = await load();
    create.mockResolvedValue(ok);
    for (let i = 0; i < 4; i++) await generateJson(request());
    expect(asked()).toEqual(["main", "main", "backup", "backup"]);
    await expect(generateJson(request())).rejects.toMatchObject({ code: "rate_limit" });
    expect(create).toHaveBeenCalledTimes(4);
  });
  it("reads how long a limit lasts", async () => {
    const { limitWait } = await load();
    expect(limitWait(daily)).toBe((14 * 3600 + 2 * 60 + 8) * 1000);
    expect(limitWait(minute)).toBe(20_000);
    expect(limitWait(error(503, "overloaded"))).toBe(0);
  });
  it("stops asking a model that is finished for the day", async () => {
    const { generateJson } = await load();
    create.mockRejectedValueOnce(daily).mockResolvedValue(ok);
    await generateJson(request());
    await generateJson(request());
    expect(asked()).toEqual(["main", "backup", "backup"]);
  });
  it("says the day's allowance is gone only when both models are out", async () => {
    const { generateJson } = await load();
    create.mockRejectedValue(daily);
    await expect(generateJson(request())).rejects.toMatchObject({ code: "daily_limit" });
    expect(asked()).toEqual(["main", "backup"]);
  });
  it("does not ask again while a per-minute limit lasts, and does not call it the day's limit", async () => {
    const { generateJson } = await load();
    create.mockRejectedValue(minute);
    await expect(generateJson(request())).rejects.toMatchObject({ code: "rate_limit" });
    await expect(generateJson(request())).rejects.toMatchObject({ code: "rate_limit" });
    expect(asked()).toEqual(["main", "backup"]);
  });
  it("asks a model that is not available once, and lets the backup answer", async () => {
    const { generateJson } = await load();
    create.mockRejectedValueOnce(error(404, "models/main is not found")).mockResolvedValue(ok);
    await expect(generateJson(request())).resolves.toEqual({ a: 1 });
    create.mockReset().mockRejectedValue(error(404, "models/x is not found"));
    await expect(generateJson(request())).rejects.toMatchObject({ code: "model_missing" });
    expect(asked()).toEqual(["main", "backup"]);
  });
  it.each([[error(400, "API key not valid. Please pass a valid API key."), "bad_key", 1], [error(401, "UNAUTHENTICATED"), "bad_key", 1], [error(400, "Invalid argument"), "bad_request", 2], [new Error("Request timed out: TimeoutError"), "timeout", 2], [new Error("Unable to make request: TypeError: fetch failed"), "unavailable", 3], [error(500, "internal"), "busy", 3]])("%s is %s, after %i calls", async (err, code, calls) => {
    const { generateJson } = await load();
    create.mockRejectedValue(err);
    await expect(generateJson(request())).rejects.toMatchObject({ code });
    expect(create).toHaveBeenCalledTimes(calls);
  });
  it("tries unreadable answers on one other model, and never makes one up", async () => {
    const { generateJson } = await load();
    create.mockResolvedValue({ output_text: "{ not json" });
    await expect(generateJson(request())).rejects.toMatchObject({ code: "bad_output" });
    expect(asked()).toEqual(["main", "backup"]);
  });
  it.each([
    ["cut off", { output_text: '{"a":1', status: "incomplete" }, "bad_output", "cut off before the end"],
    ["empty", { output_text: "", status: "completed" }, "bad_output", "empty"],
    ["missing", { status: "completed" }, "bad_output", "empty"],
    ["the wrong shape", { output_text: '{"a":"secret words"}', status: "completed" }, "bad_output", "wrong shape at a (invalid_type)"],
    ["a stopped run", { output_text: "", status: "failed" }, "unavailable", "Google stopped"],
  ])("says what was wrong with an answer that is %s, without its content", async (_, answer, code, why) => {
    const { askModel } = await load();
    create.mockResolvedValue(answer);
    await expect(askModel("main", request())).rejects.toMatchObject({ code });
    const lines = vi.mocked(console.warn).mock.calls.map(([l]) => String(l)).join("\n");
    expect(lines).toContain(why);
    expect(lines).not.toContain("secret words");
  });
  it("reads an answer inside a code fence", async () => {
    const { askModel } = await load();
    create.mockResolvedValue({ output_text: '```json\n{"a":1}\n```', status: "completed" });
    await expect(askModel("main", request())).resolves.toEqual({ a: 1 });
  });
  it("goes through every backup model before it gives up, and logs Google's reason only", async () => {
    vi.stubEnv("GEMINI_BACKUP_MODEL", "backup, third");
    const { generateJson } = await load();
    create.mockRejectedValueOnce(daily).mockRejectedValueOnce(error(503, "The model is overloaded. UNAVAILABLE private words")).mockResolvedValue(ok);
    await expect(generateJson(request())).resolves.toEqual({ a: 1 });
    expect(asked()).toEqual(["main", "backup", "third"]);
    const lines = vi.mocked(console.warn).mock.calls.map(([l]) => String(l)).join("\n");
    expect(lines).toContain("backup failed: busy (503 ");
    expect(lines).not.toContain("private words");
  });
  it("asks nothing more once the freelancer has pressed Stop", async () => {
    const { generateJson, callerSignal } = await load();
    const stop = new AbortController();
    create.mockImplementation(async () => {
      stop.abort();
      throw new Error("Request aborted by client");
    });
    await expect(callerSignal.run(stop.signal, () => generateJson(request()))).rejects.toMatchObject({ code: "timeout" });
    expect(create).toHaveBeenCalledTimes(1);
  });
  it("does nothing without a key", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const { generateJson } = await load();
    await expect(generateJson(request())).rejects.toMatchObject({ code: "missing_key" });
    expect(create).not.toHaveBeenCalled();
  });
  it("recovers when both models are briefly busy", async () => {
    const { generateJson } = await load();
    create.mockRejectedValueOnce(error(503, "overloaded")).mockRejectedValueOnce(error(503, "overloaded")).mockResolvedValue(ok);
    await expect(generateJson(request())).resolves.toEqual({ a: 1 });
    expect(asked()).toEqual(["main", "backup", "main"]);
  });
});
