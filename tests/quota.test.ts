// What keeps the Gemini allowance safe: nothing real in a test, and one call when a deployment is checked.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const create = vi.fn();
vi.mock("@google/genai", () => ({ GoogleGenAI: class { interactions = { create }; } }));
import { askChecked } from "@/lib/agent/run";
import { AiError, generateJson, refusedByTestMode, TURN_BUDGET_MS } from "@/lib/ai/gemini";
import { aiRun, noUsage } from "@/lib/ai/usage";

const schema = z.object({ a: z.number() });
const request = (input: string) => ({ system: "", input, jsonSchema: {}, schema });
const busy = Object.assign(new Error("The model is overloaded"), { status: 503 });

beforeEach(() => {
  create.mockReset();
  vi.stubEnv("GEMINI_API_KEY", "test");
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "info").mockImplementation(() => undefined);
});

describe("real Gemini calls", () => {
  it("cannot leave a unit test", () => {
    expect(() => fetch("https://generativelanguage.googleapis.com/")).toThrow("Blocked");
  });
  it("cannot leave the browser tests' server, whatever the address says", () => {
    const at = (url?: string) => refusedByTestMode({ GEMINI_TEST_ONLY: "1", GOOGLE_GEMINI_BASE_URL: url });
    expect(at("http://127.0.0.1:3199")).toBe(false);
    for (const url of [undefined, "", "https://generativelanguage.googleapis.com", "http://127.0.0.1.example.com", "http://localhost.example.com/"]) expect(at(url), url).toBe(true);
    expect(refusedByTestMode({})).toBe(false); // production is not affected
  });
});

describe("a request limited to one call", () => {
  const single = <T,>(work: () => Promise<T>) => aiRun.run({ usage: noUsage(), again: false, single: true }, work);
  it("does not try a second model", async () => {
    create.mockRejectedValue(busy);
    await expect(single(() => generateJson({ ...request("one"), deadline: Date.now() + TURN_BUDGET_MS }))).rejects.toBeInstanceOf(AiError);
    expect(create).toHaveBeenCalledTimes(1);
  });
  it("does not ask for a correction, and keeps the first answer", async () => {
    create.mockResolvedValue({ output_text: '{"a":1}' });
    const { output, dropped } = await single(() => askChecked(request("two"), (raw) => ({ output: raw, problems: ["something"] })));
    expect({ output, dropped }).toEqual({ output: { a: 1 }, dropped: 1 });
    expect(create).toHaveBeenCalledTimes(1);
  });
  it("leaves every other request as it was", async () => {
    create.mockRejectedValueOnce(busy).mockResolvedValue({ output_text: '{"a":1}' });
    await generateJson({ ...request("three"), deadline: Date.now() + TURN_BUDGET_MS });
    expect(create).toHaveBeenCalledTimes(2);
  });
});
