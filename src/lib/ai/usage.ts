// Counts what the AI really costs: calls, waiting time and tokens. Numbers only. What a client wrote is never kept or logged here.
import { AsyncLocalStorage } from "node:async_hooks";

export interface Usage {
  calls: number;
  failed: number;
  reused: number; // answers given again without a call
  ms: number;
  inputTokens: number;
  outputTokens: number;
}
export const noUsage = (): Usage => ({ calls: 0, failed: 0, reused: 0, ms: 0, inputTokens: 0, outputTokens: 0 });

/** Set for the length of one browser request. `again` means the freelancer asked for a new answer, so no earlier one is reused. */
export const aiRun = new AsyncLocalStorage<{ usage: Usage; again: boolean; single?: boolean }>();
/** How many calls this request may still make. `single` allows one in total, with no second model and no correction. It is used to check a deployment. */
export const callsLeft = (tries: number) => {
  const run = aiRun.getStore();
  return run?.single ? Math.max(0, 1 - run.usage.calls) : tries;
};

const total = noUsage();
export const totalUsage = (): Usage => ({ ...total });

export function count(add: Partial<Usage>) {
  const run = aiRun.getStore()?.usage;
  for (const [key, n] of Object.entries(add) as [keyof Usage, number][]) {
    total[key] += n;
    if (run) run[key] += n;
  }
}

export const usageLine = (task: string, u: Usage) =>
  `[ai] ${task}: ${u.calls} calls${u.failed ? ` (${u.failed} failed)` : ""}, ${u.reused} reused, ${u.ms}ms, ${u.inputTokens} tokens in, ${u.outputTokens} out`;
